package logger

import (
	"context"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"

	"github.com/google/uuid"
	"gopkg.in/natefinch/lumberjack.v2"
)

type ctxKey string

const requestMetaKey ctxKey = "logger_request_meta"

var validCorrIDRe = regexp.MustCompile(`^[A-Za-z0-9._-]{8,64}$`)

// Options controls structured slog output and lumberjack daily/size log rotation.
type Options struct {
	Environment string // development | staging | production
	LogFilePath string // e.g. "logs/api.log"; empty disables file output
	Level       string // debug | info | warn | error
	MaxSizeMB   int
	MaxBackups  int
	MaxAgeDays  int
	Compress    bool
}

// RequestMeta holds mutable per-request observability fields shared across middlewares.
type RequestMeta struct {
	mu            sync.RWMutex
	CorrelationID string
	UserID        string
}

func (m *RequestMeta) SetUserID(uid string) {
	if m == nil {
		return
	}
	m.mu.Lock()
	m.UserID = uid
	m.mu.Unlock()
}

func (m *RequestMeta) GetUserID() string {
	if m == nil {
		return ""
	}
	m.mu.RLock()
	uid := m.UserID
	m.mu.RUnlock()
	return uid
}

type noopCloser struct{}

func (noopCloser) Close() error { return nil }

// Init configures slog with console stdout output and optional lumberjack rotating JSON file logs.
func Init(opts Options) (*slog.Logger, io.Closer) {
	level := parseLevel(opts.Level)
	handlerOpts := &slog.HandlerOptions{Level: level}

	isProd := strings.EqualFold(opts.Environment, "production") || strings.EqualFold(opts.Environment, "staging")

	var stdoutHandler slog.Handler
	if isProd {
		stdoutHandler = slog.NewJSONHandler(os.Stdout, handlerOpts)
	} else {
		stdoutHandler = slog.NewTextHandler(os.Stdout, handlerOpts)
	}

	handlers := []slog.Handler{stdoutHandler}
	var closer io.Closer = noopCloser{}

	if path := strings.TrimSpace(opts.LogFilePath); path != "" {
		dir := filepath.Dir(path)
		if mkErr := os.MkdirAll(dir, 0o750); mkErr == nil {
			maxSize := opts.MaxSizeMB
			if maxSize <= 0 {
				maxSize = 50
			}
			maxBackups := opts.MaxBackups
			if maxBackups <= 0 {
				maxBackups = 14
			}
			maxAge := opts.MaxAgeDays
			if maxAge <= 0 {
				maxAge = 30
			}
			lj := &lumberjack.Logger{
				Filename:   path,
				MaxSize:    maxSize,
				MaxBackups: maxBackups,
				MaxAge:     maxAge,
				Compress:   opts.Compress,
			}
			closer = lj
			// Always persist machine-searchable JSON lines to rotating file logs (Laravel daily equivalent)
			handlers = append(handlers, slog.NewJSONHandler(lj, handlerOpts))
		}
	}

	var rootHandler slog.Handler
	if len(handlers) == 1 {
		rootHandler = handlers[0]
	} else {
		rootHandler = fanoutHandler{handlers: handlers}
	}
	l := slog.New(rootHandler)
	slog.SetDefault(l)
	return l, closer
}

func parseLevel(raw string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

// GenerateCorrelationID generates a time-ordered UUIDv7 (falling back to UUIDv4 if needed).
func GenerateCorrelationID() string {
	if id, err := uuid.NewV7(); err == nil {
		return id.String()
	}
	return uuid.NewString()
}

// SanitizeCorrelationID accepts only safe ASCII correlation tokens (8-64 chars) to block CRLF log forging.
func SanitizeCorrelationID(raw string) (string, bool) {
	trimmed := strings.TrimSpace(raw)
	if !validCorrIDRe.MatchString(trimmed) {
		return "", false
	}
	return trimmed, true
}

func WithRequestMeta(ctx context.Context, meta *RequestMeta) context.Context {
	if ctx == nil {
		ctx = context.Background()
	}
	return context.WithValue(ctx, requestMetaKey, meta)
}

func GetRequestMeta(ctx context.Context) *RequestMeta {
	if ctx == nil {
		return nil
	}
	meta, _ := ctx.Value(requestMetaKey).(*RequestMeta)
	return meta
}

func WithCorrelationID(ctx context.Context, corrID string) context.Context {
	if meta := GetRequestMeta(ctx); meta != nil {
		meta.CorrelationID = corrID
		return ctx
	}
	return WithRequestMeta(ctx, &RequestMeta{CorrelationID: corrID})
}

func GetCorrelationID(ctx context.Context) string {
	if meta := GetRequestMeta(ctx); meta != nil {
		return meta.CorrelationID
	}
	return ""
}

func SetContextUserID(ctx context.Context, userID uuid.UUID) context.Context {
	if userID == uuid.Nil {
		return ctx
	}
	if meta := GetRequestMeta(ctx); meta != nil {
		meta.SetUserID(userID.String())
		return ctx
	}
	return WithRequestMeta(ctx, &RequestMeta{UserID: userID.String()})
}

// FromContext returns slog.Default enriched with the request's correlation_id and user_id when set.
func FromContext(ctx context.Context) *slog.Logger {
	base := slog.Default()
	meta := GetRequestMeta(ctx)
	if meta == nil {
		return base
	}
	var attrs []any
	if meta.CorrelationID != "" {
		attrs = append(attrs, slog.String("correlation_id", meta.CorrelationID))
	}
	if uid := meta.GetUserID(); uid != "" {
		attrs = append(attrs, slog.String("user_id", uid))
	}
	if len(attrs) == 0 {
		return base
	}
	return base.With(attrs...)
}

type fanoutHandler struct {
	handlers []slog.Handler
}

func (f fanoutHandler) Enabled(ctx context.Context, lvl slog.Level) bool {
	for _, h := range f.handlers {
		if h.Enabled(ctx, lvl) {
			return true
		}
	}
	return false
}

func (f fanoutHandler) Handle(ctx context.Context, rec slog.Record) error {
	var firstErr error
	for _, h := range f.handlers {
		if h.Enabled(ctx, rec.Level) {
			if err := h.Handle(ctx, rec.Clone()); err != nil && firstErr == nil {
				firstErr = err
			}
		}
	}
	return firstErr
}

func (f fanoutHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	next := make([]slog.Handler, len(f.handlers))
	for i, h := range f.handlers {
		next[i] = h.WithAttrs(attrs)
	}
	return fanoutHandler{handlers: next}
}

func (f fanoutHandler) WithGroup(name string) slog.Handler {
	next := make([]slog.Handler, len(f.handlers))
	for i, h := range f.handlers {
		next[i] = h.WithGroup(name)
	}
	return fanoutHandler{handlers: next}
}
