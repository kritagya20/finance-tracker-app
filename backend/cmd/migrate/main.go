package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/joho/godotenv"
)

type migrationFile struct {
	Version string
	Name    string
	Path    string
}

func resolveMigrationsDir(flagDir string) (string, error) {
	candidates := []string{}
	if strings.TrimSpace(flagDir) != "" {
		candidates = append(candidates, flagDir)
	} else {
		candidates = append(candidates, "./migrations", "/app/migrations", "./backend/migrations")
	}

	for _, dir := range candidates {
		info, err := os.Stat(dir)
		if err == nil && info.IsDir() {
			return dir, nil
		}
	}
	return "", fmt.Errorf("no valid migrations directory found (checked: %v)", candidates)
}

func discoverUpMigrations(dir string) ([]migrationFile, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("read migrations directory %q: %w", dir, err)
	}

	var files []migrationFile
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		if !strings.HasSuffix(name, ".up.sql") {
			continue
		}
		parts := strings.SplitN(name, "_", 2)
		if len(parts) < 2 || strings.TrimSpace(parts[0]) == "" {
			return nil, fmt.Errorf("invalid migration filename %q: expected <version>_<name>.up.sql", name)
		}
		files = append(files, migrationFile{
			Version: parts[0],
			Name:    name,
			Path:    filepath.Join(dir, name),
		})
	}

	sort.Slice(files, func(i, j int) bool {
		if files[i].Version == files[j].Version {
			return files[i].Name < files[j].Name
		}
		return files[i].Version < files[j].Version
	})

	if len(files) == 0 {
		return nil, fmt.Errorf("no *.up.sql migration files found in %q", dir)
	}
	return files, nil
}

func runMigrations(ctx context.Context, databaseURL string, migrationsDir string) (int, error) {
	if strings.TrimSpace(databaseURL) == "" {
		return 0, fmt.Errorf("DATABASE_URL environment variable is required")
	}

	dir, err := resolveMigrationsDir(migrationsDir)
	if err != nil {
		return 0, err
	}

	files, err := discoverUpMigrations(dir)
	if err != nil {
		return 0, err
	}

	conn, err := pgx.Connect(ctx, databaseURL)
	if err != nil {
		return 0, fmt.Errorf("connect postgres: %w", err)
	}
	defer func() { _ = conn.Close(ctx) }()

	_, err = conn.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version VARCHAR(32) PRIMARY KEY,
			filename VARCHAR(255) NOT NULL,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`)
	if err != nil {
		return 0, fmt.Errorf("ensure schema_migrations table: %w", err)
	}

	applied := 0
	for _, mf := range files {
		var exists bool
		err := conn.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = $1)", mf.Version).Scan(&exists)
		if err != nil {
			return applied, fmt.Errorf("check migration %s: %w", mf.Version, err)
		}
		if exists {
			log.Printf("SKIP migration %s (%s) — already recorded", mf.Version, mf.Name)
			continue
		}

		sqlBytes, readErr := os.ReadFile(mf.Path)
		if readErr != nil {
			return applied, fmt.Errorf("read %s: %w", mf.Path, readErr)
		}

		tx, txErr := conn.Begin(ctx)
		if txErr != nil {
			return applied, fmt.Errorf("begin tx for %s: %w", mf.Name, txErr)
		}

		// Multi-statement .sql files require PostgreSQL simple query protocol via PgConn inside the active tx.
		if _, execErr := tx.Conn().PgConn().Exec(ctx, string(sqlBytes)).ReadAll(); execErr != nil {
			_ = tx.Rollback(ctx)
			return applied, fmt.Errorf("execute %s: %w", mf.Name, execErr)
		}

		if _, recErr := tx.Exec(
			ctx,
			"INSERT INTO schema_migrations (version, filename) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING",
			mf.Version,
			mf.Name,
		); recErr != nil {
			_ = tx.Rollback(ctx)
			return applied, fmt.Errorf("record %s: %w", mf.Name, recErr)
		}

		if commitErr := tx.Commit(ctx); commitErr != nil {
			return applied, fmt.Errorf("commit %s: %w", mf.Name, commitErr)
		}
		log.Printf("APPLIED migration %s (%s)", mf.Version, mf.Name)
		applied++
	}

	return applied, nil
}

func main() {
	_ = godotenv.Load()
	dirFlag := flag.String("dir", "", "Optional path to SQL migrations directory")
	timeoutFlag := flag.Duration("timeout", 60*time.Second, "Overall migration timeout")
	flag.Parse()

	ctx, cancel := context.WithTimeout(context.Background(), *timeoutFlag)
	defer cancel()

	applied, err := runMigrations(ctx, os.Getenv("DATABASE_URL"), *dirFlag)
	if err != nil {
		log.Fatalf("Migration failed: %v", err)
	}
	log.Printf("Database migrations up to date (%d newly applied).", applied)
}
