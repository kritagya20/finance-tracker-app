package importer

import (
	"archive/zip"
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/xuri/excelize/v2"
	"golang.org/x/net/html"
)

const (
	MaxUploadBytes       = 5 << 20        // 5 MB hard multipart cap
	MaxZipEntries        = 250            // Reject archive entry bombs
	MaxUncompressedBytes = 25 << 20       // 25 MB total uncompressed cap
	MaxXMLBytes          = 10 << 20       // 10 MB per worksheet XML cap
	MaxScannedRows       = 6000           // Cap rows read from any single sheet
	MaxParsedRows        = 2000           // Cap preview rows returned
	MaxColsPerRow        = 40             // Guard ultra-wide malformed sheets
	MaxSheetsScanned     = 48             // Cap sheets inspected per workbook (covers multi-year monthly + savings tabs)
	MaxAmountPaise       = 10_000_000_00  // ₹10 Crore single-transaction ceiling
	MaxMerchantLen       = 150
	MaxRefLen            = 100
)

var (
	ErrEmptyStatement            = errors.New("Uploaded statement file is empty")
	ErrFileTooLarge              = errors.New("Statement file exceeds the 5 MB limit")
	ErrPdfNotSupported           = errors.New("PDF statements are not supported yet; upload Excel (.xlsx/.xls) or CSV")
	ErrLegacyBinaryXls           = errors.New("Legacy binary .xls format is not supported; re-save as .xlsx or .csv in Excel")
	ErrUnsupportedBinary         = errors.New("Invalid or corrupted file; please upload a valid Excel (.xlsx/.xls) or CSV statement")
	ErrZipBombDetected           = errors.New("Spreadsheet rejected due to unsafe compression ratio or size")
	ErrNoTransactionsFound       = errors.New("No valid transaction rows found; check date, narration, and amount columns")
	ErrTooManyRows               = errors.New("Statement exceeds 2,000 rows; split it into smaller monthly files")
)

type ColumnMapping struct {
	DateIndex      int  `json:"date_index"`
	NarrationIndex int  `json:"narration_index"`
	DebitIndex     int  `json:"debit_index"`
	CreditIndex    int  `json:"credit_index"`
	AmountIndex    *int `json:"amount_index,omitempty"`
	DrCrIndex      *int `json:"dr_cr_index,omitempty"`
	RefIndex       *int `json:"ref_index,omitempty"`
}

type ParseOptions struct {
	Preset        string         `json:"preset"`
	SheetName     string         `json:"sheet_name,omitempty"` // "" or "ALL" merges all transaction sheets
	CustomMapping *ColumnMapping `json:"custom_mapping,omitempty"`
}

type ParsedRow struct {
	RowIndex          int    `json:"row_index"`
	SheetName         string `json:"sheet_name,omitempty"`
	Date              string `json:"date"` // RFC3339 UTC
	MerchantName      string `json:"merchant_name"`
	Amount            int64  `json:"amount"` // paise
	Type              string `json:"type"`   // EXPENSE | INCOME | TRANSFER
	ReferenceID       string `json:"reference_id,omitempty"`
	IsRefund          bool   `json:"is_refund"`
	IsCreditCardBill  bool   `json:"is_credit_card_bill"`
	IsDuplicate       bool   `json:"is_duplicate"`
	DuplicateReason   string `json:"duplicate_reason,omitempty"`
	SuggestedSeriesID string `json:"suggested_series_id,omitempty"`
	SuggestedSeries   string `json:"suggested_series_title,omitempty"`
	RawLineSummary    string `json:"raw_line_summary"`
}

type ParsedStatement struct {
	FileFormat        string        `json:"file_format"`   // XLSX | HTML_XLS | CSV | TSV
	DetectedBank      string        `json:"detected_bank"` // AUTO-detected HDFC | ICICI | SBI | AXIS | KOTAK | CUSTOM
	SheetName         string        `json:"sheet_name,omitempty"`
	AvailableSheets   []string      `json:"available_sheets,omitempty"`
	SelectedSheet     string        `json:"selected_sheet,omitempty"`
	Headers           []string      `json:"headers"`
	SampleRow         []string      `json:"sample_row,omitempty"`
	Mapping           ColumnMapping `json:"mapping"`
	Rows              []ParsedRow   `json:"rows"`
	ValidCount        int           `json:"valid_count"`
	DuplicateCount    int           `json:"duplicate_count"`
	SkippedInvalid    int           `json:"skipped_invalid_count"`
	TotalDebitedPaise int64         `json:"total_debited_paise"`
	TotalCreditPaise  int64         `json:"total_credited_paise"`
}

var (
	ccBillRegex     = regexp.MustCompile(`(?i)(cred\s*pay|credit\s*card\s*(bill|payment)|cc\s*payment|bbps.*card)`)
	atmRegex        = regexp.MustCompile(`(?i)\b(atm\s*wdl|atm\s*cash|cash\s*withdrawal)\b`)
	refundRegex     = regexp.MustCompile(`(?i)(refund|reversal|rev[-/]|cashback)`)
	incomeNarrRegex = regexp.MustCompile(`(?i)\b(salary|payroll|stipend|bonus|dividend|interest\s*(cr|credit|earned|received)?|refund|reversal|cashback|reimbursement|freelance\s*income|income)\b`)
	openingRowRegex = regexp.MustCompile(`(?i)^(opening|closing|previous|brought\s*forward|carried\s*forward|net\s*(amount|balance)|total\s*(credit|debit|savings|income|expense|amount)|grand\s*total|sub\s*total|\*+)`)
	openingNarrRe   = regexp.MustCompile(`(?i)^((previous|opening|closing|brought\s*forward|carried\s*forward|net)\s*(balance|amount)?|b/?f|c/?f|total\s*(credit|debit|savings|income|expense|amount)|grand\s*total|sub\s*total|available)$`)
	summarySheetRe  = regexp.MustCompile(`(?i)\b(yearly\s*analysis|annual\s*summary|summary|overview|dashboard|charts?|graphs?|consolidated|net\s*worth)\b`)
	dateYMDRe       = regexp.MustCompile(`^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$`)
	dateDMYRe       = regexp.MustCompile(`^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$`)
	dateDMonYRe     = regexp.MustCompile(`^(\d{1,2})[-/\s]([A-Za-z]{3,9})[-/\s](\d{2,4})$`)
	htmlTagStripRe  = regexp.MustCompile(`(?s)<[^>]*>`)
	zeroRefRe         = regexp.MustCompile(`^0+$`)
	trivialSerialRef  = regexp.MustCompile(`^\d{1,2}$`)
	drCrValueRe       = regexp.MustCompile(`(?i)^(dr|cr|debit|credit|income|expense|inflow|outflow|savings?|investments?|invest|in|out|c|d|\+|\-)$`)
)

var monthLookup = map[string]time.Month{
	"jan": time.January, "january": time.January,
	"feb": time.February, "february": time.February,
	"mar": time.March, "march": time.March,
	"apr": time.April, "april": time.April,
	"may": time.May,
	"jun": time.June, "june": time.June,
	"jul": time.July, "july": time.July,
	"aug": time.August, "august": time.August,
	"sep": time.September, "sept": time.September, "september": time.September,
	"oct": time.October, "october": time.October,
	"nov": time.November, "november": time.November,
	"dec": time.December, "december": time.December,
}

// DetectAndParseStatement parses an uploaded statement byte slice completely in RAM.
// It sniffs file magic bytes rather than trusting the filename extension.
func DetectAndParseStatement(raw []byte, opts ParseOptions) (*ParsedStatement, error) {
	if len(raw) == 0 {
		return nil, ErrEmptyStatement
	}
	if len(raw) > MaxUploadBytes {
		return nil, ErrFileTooLarge
	}

	if err := rejectDisallowedBinaries(raw); err != nil {
		return nil, err
	}

	// 1. ZIP container -> XLSX OpenXML check
	if bytes.HasPrefix(raw, []byte{'P', 'K', 0x03, 0x04}) || bytes.HasPrefix(raw, []byte{'P', 'K', 0x05, 0x06}) {
		return parseXlsxBytes(raw, opts)
	}

	// 2. Validate UTF-8 / text stream (strip BOM if present)
	if bytes.IndexByte(raw, 0x00) >= 0 {
		return nil, ErrUnsupportedBinary
	}
	trimmed := bytes.TrimPrefix(raw, []byte{0xEF, 0xBB, 0xBF})
	if !utf8.Valid(trimmed) {
		return nil, ErrUnsupportedBinary
	}
	if len(bytes.TrimSpace(trimmed)) == 0 {
		return nil, ErrEmptyStatement
	}

	// 3. HTML table disguised as .xls (very common from HDFC / ICICI / Axis / Kotak portals)
	if looksLikeHTMLTable(trimmed) {
		grid, err := extractHTMLTableGrid(trimmed)
		if err != nil {
			return nil, ErrUnsupportedBinary
		}
		return parseGrid(grid, "HTML_XLS", "", opts)
	}

	// 4. Delimited text (CSV or tab-separated .xls from SBI)
	format, grid, err := parseDelimitedTextGrid(string(trimmed))
	if err != nil {
		return nil, ErrUnsupportedBinary
	}
	return parseGrid(grid, format, "", opts)
}

func rejectDisallowedBinaries(raw []byte) error {
	head := raw
	if len(head) > 64 {
		head = head[:64]
	}
	if bytes.HasPrefix(bytes.TrimLeft(head, " \t\r\n"), []byte("%PDF-")) {
		return ErrPdfNotSupported
	}
	// Legacy OLE2 Compound Binary (.xls / .doc / .ppt)
	if bytes.HasPrefix(head, []byte{0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1}) {
		return ErrLegacyBinaryXls
	}
	// ELF / Mach-O / PE / image / other compressed formats
	disallowedPrefixes := [][]byte{
		{0x7F, 'E', 'L', 'F'},
		{'M', 'Z'},
		{0xFE, 0xED, 0xFA, 0xCE},
		{0xFE, 0xED, 0xFA, 0xCF},
		{0xCF, 0xFA, 0xED, 0xFE},
		{0xCE, 0xFA, 0xED, 0xFE},
		{0xCA, 0xFE, 0xBA, 0xBE},
		{0x89, 'P', 'N', 'G'},
		{0xFF, 0xD8, 0xFF},
		{'G', 'I', 'F', '8'},
		{0x1F, 0x8B},
		{'R', 'a', 'r', '!'},
		{'7', 'z', 0xBC, 0xAF},
	}
	for _, p := range disallowedPrefixes {
		if bytes.HasPrefix(head, p) {
			return ErrUnsupportedBinary
		}
	}
	return nil
}

func inspectZipSafety(raw []byte) error {
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return ErrUnsupportedBinary
	}
	if len(zr.File) == 0 || len(zr.File) > MaxZipEntries {
		return ErrZipBombDetected
	}

	var totalDeclared uint64
	var hasWorkbook bool
	var hasContentTypes bool

	for _, f := range zr.File {
		// Guard ZIP Slip / directory traversal paths
		if strings.Contains(f.Name, "..") || strings.HasPrefix(f.Name, "/") || strings.HasPrefix(f.Name, `\`) {
			return ErrZipBombDetected
		}
		if f.Name == "[Content_Types].xml" {
			hasContentTypes = true
		}
		if strings.HasPrefix(f.Name, "xl/workbook") {
			hasWorkbook = true
		}
		totalDeclared += f.UncompressedSize64
		if totalDeclared > MaxUncompressedBytes {
			return ErrZipBombDetected
		}
		if f.CompressedSize64 > 0 && f.UncompressedSize64 > (1<<20) {
			ratio := f.UncompressedSize64 / f.CompressedSize64
			if ratio > 100 {
				return ErrZipBombDetected
			}
		}
	}

	if !hasContentTypes || !hasWorkbook {
		return ErrUnsupportedBinary
	}
	return nil
}

func parseXlsxBytes(raw []byte, opts ParseOptions) (*ParsedStatement, error) {
	if err := inspectZipSafety(raw); err != nil {
		return nil, err
	}

	f, err := excelize.OpenReader(bytes.NewReader(raw), excelize.Options{
		UnzipSizeLimit:    MaxUncompressedBytes,
		UnzipXMLSizeLimit: MaxXMLBytes,
	})
	if err != nil {
		return nil, ErrUnsupportedBinary
	}
	defer func() { _ = f.Close() }()

	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return nil, ErrNoTransactionsFound
	}
	if len(sheets) > MaxSheetsScanned {
		sheets = sheets[:MaxSheetsScanned]
	}

	requestedSheet := strings.TrimSpace(opts.SheetName)
	mergeAllSheets := requestedSheet == "" || strings.EqualFold(requestedSheet, "ALL")

	availableSheets := make([]string, 0, len(sheets))
	var firstFallbackErr error
	var merged *ParsedStatement

	for _, sheet := range sheets {
		// Skip consolidated analysis/summary/chart tabs unless explicitly requested
		if summarySheetRe.MatchString(strings.TrimSpace(sheet)) && !strings.EqualFold(sheet, requestedSheet) {
			continue
		}
		rows, err := f.GetRows(sheet)
		if err != nil || len(rows) == 0 {
			continue
		}
		if len(rows) > MaxScannedRows {
			return nil, ErrTooManyRows
		}
		if rawRows, rawErr := f.GetRows(sheet, excelize.Options{RawCellValue: true}); rawErr == nil {
			normalizeExcelSerialDates(rows, rawRows)
		}
		grid := clampGrid(rows)
		parsed, err := parseGrid(grid, "XLSX", sheet, opts)
		if err != nil {
			if firstFallbackErr == nil {
				firstFallbackErr = err
			}
			continue
		}
		if len(parsed.Rows) == 0 && opts.CustomMapping == nil {
			continue
		}

		availableSheets = append(availableSheets, sheet)

		if !mergeAllSheets && !strings.EqualFold(sheet, requestedSheet) {
			continue
		}

		for i := range parsed.Rows {
			parsed.Rows[i].SheetName = sheet
		}

		if merged == nil {
			merged = parsed
		} else {
			if len(merged.Rows)+len(parsed.Rows) > MaxParsedRows {
				return nil, ErrTooManyRows
			}
			merged.Rows = append(merged.Rows, parsed.Rows...)
			merged.ValidCount += parsed.ValidCount
			merged.DuplicateCount += parsed.DuplicateCount
			merged.SkippedInvalid += parsed.SkippedInvalid
			merged.TotalDebitedPaise += parsed.TotalDebitedPaise
			merged.TotalCreditPaise += parsed.TotalCreditPaise
		}
	}

	if merged != nil {
		merged.AvailableSheets = availableSheets
		if mergeAllSheets {
			merged.SelectedSheet = "ALL"
			if len(availableSheets) > 1 {
				merged.SheetName = fmt.Sprintf("%d sheets", len(availableSheets))
			}
		} else {
			merged.SelectedSheet = merged.SheetName
		}
		return merged, nil
	}

	if firstFallbackErr != nil {
		return nil, firstFallbackErr
	}
	return nil, ErrNoTransactionsFound
}

func clampGrid(rows [][]string) [][]string {
	limit := len(rows)
	if limit > MaxScannedRows {
		limit = MaxScannedRows
	}
	out := make([][]string, 0, limit)
	for i := 0; i < limit; i++ {
		r := rows[i]
		colLimit := len(r)
		if colLimit > MaxColsPerRow {
			colLimit = MaxColsPerRow
		}
		cleanRow := make([]string, colLimit)
		hasNonEmpty := false
		for j := 0; j < colLimit; j++ {
			c := sanitizeControlAndBidi(r[j])
			cleanRow[j] = c
			if c != "" {
				hasNonEmpty = true
			}
		}
		if hasNonEmpty {
			out = append(out, cleanRow)
		}
	}
	return out
}

func looksLikeHTMLTable(raw []byte) bool {
	sampleLen := len(raw)
	if sampleLen > 2048 {
		sampleLen = 2048
	}
	lower := strings.ToLower(strings.TrimSpace(string(raw[:sampleLen])))
	return strings.Contains(lower, "<html") ||
		strings.Contains(lower, "<!doctype html") ||
		(strings.Contains(lower, "<table") && strings.Contains(lower, "<tr"))
}

func extractHTMLTableGrid(raw []byte) ([][]string, error) {
	doc, err := html.Parse(bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}

	var grid [][]string
	var walk func(n *html.Node)
	walk = func(n *html.Node) {
		if len(grid) >= MaxScannedRows {
			return
		}
		if n.Type == html.ElementNode {
			switch strings.ToLower(n.Data) {
			case "script", "style", "head", "noscript", "svg":
				return
			case "tr":
				var row []string
				for c := n.FirstChild; c != nil; c = c.NextSibling {
					if c.Type == html.ElementNode {
						tag := strings.ToLower(c.Data)
						if tag == "td" || tag == "th" {
							if len(row) < MaxColsPerRow {
								row = append(row, sanitizeControlAndBidi(extractNodeText(c)))
							}
						}
					}
				}
				if len(row) > 0 {
					hasText := false
					for _, cell := range row {
						if cell != "" {
							hasText = true
							break
						}
					}
					if hasText {
						grid = append(grid, row)
					}
				}
				return
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(doc)

	if len(grid) == 0 {
		return nil, ErrNoTransactionsFound
	}
	return grid, nil
}

func extractNodeText(n *html.Node) string {
	var b strings.Builder
	var rec func(*html.Node)
	rec = func(cur *html.Node) {
		if cur.Type == html.ElementNode {
			tag := strings.ToLower(cur.Data)
			if tag == "script" || tag == "style" || tag == "noscript" {
				return
			}
			if tag == "br" {
				b.WriteByte(' ')
			}
		} else if cur.Type == html.TextNode {
			b.WriteString(cur.Data)
			b.WriteByte(' ')
		}
		for ch := cur.FirstChild; ch != nil; ch = ch.NextSibling {
			rec(ch)
		}
	}
	rec(n)
	return b.String()
}

func parseDelimitedTextGrid(text string) (string, [][]string, error) {
	delim := ','
	format := "CSV"

	lines := strings.SplitN(text, "\n", 15)
	tabScore, commaScore, semiScore := 0, 0, 0
	for _, l := range lines {
		tabScore += strings.Count(l, "\t")
		commaScore += strings.Count(l, ",")
		semiScore += strings.Count(l, ";")
	}
	if tabScore > commaScore && tabScore >= semiScore {
		delim = '\t'
		format = "TSV"
	} else if semiScore > commaScore && commaScore == 0 {
		delim = ';'
	}

	r := csv.NewReader(strings.NewReader(text))
	r.Comma = delim
	r.LazyQuotes = true
	r.FieldsPerRecord = -1
	r.TrimLeadingSpace = true

	var rawRows [][]string
	for len(rawRows) <= MaxScannedRows {
		rec, err := r.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			continue
		}
		rawRows = append(rawRows, rec)
	}
	if len(rawRows) > MaxScannedRows {
		return "", nil, ErrTooManyRows
	}
	grid := clampGrid(rawRows)
	if len(grid) == 0 {
		return "", nil, ErrNoTransactionsFound
	}
	return format, grid, nil
}

func sanitizeControlAndBidi(s string) string {
	s = htmlTagStripRe.ReplaceAllString(s, " ")
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range s {
		if r == 0 || (r < 0x20 && r != ' ') {
			b.WriteByte(' ')
			continue
		}
		// Strip C1 controls, zero-width spoofing marks (0x200B..0x200F), and Unicode bidi overrides
		if (r >= 0x7F && r <= 0x9F) || (r >= 0x200B && r <= 0x200F) || (r >= 0x202A && r <= 0x202E) || (r >= 0x2066 && r <= 0x2069) || r == 0xFEFF {
			continue
		}
		b.WriteRune(r)
	}
	return strings.Join(strings.Fields(b.String()), " ")
}

// SanitizeSpreadsheetText strips control/bidi characters and neutralizes Excel/CSV formula
// injection triggers (=, @, +, -, tab, CR) by escaping with a leading single quote per OWASP.
func SanitizeSpreadsheetText(raw string, maxRunes int) string {
	cleaned := sanitizeControlAndBidi(raw)
	if len(cleaned) > 0 {
		switch cleaned[0] {
		case '=', '@', '+', '-', '\t', '\r':
			cleaned = "'" + cleaned
		}
	}
	runes := []rune(cleaned)
	if maxRunes > 0 && len(runes) > maxRunes {
		cleaned = string(runes[:maxRunes])
	}
	return strings.TrimSpace(cleaned)
}

func detectHeadersAndMapping(grid [][]string, preset string) (int, []string, string, ColumnMapping) {
	headerRowIdx := -1
	var headers []string

	scanLimit := len(grid)
	if scanLimit > 60 {
		scanLimit = 60
	}

	dateRe := regexp.MustCompile(`(?i)\b(date|txn\s*date|transaction\s*date|value\s*date|posting\s*date)\b`)
	descRe := regexp.MustCompile(`(?i)(narration|transaction\s*remarks|remarks|description|particulars|details|merchant|item|title|payee|spent\s*on|purpose|reason|name|category|notes?|memo|expense|summary)`)
	amtRe := regexp.MustCompile(`(?i)(withdrawal|debit|deposit|credit|amount|outflow|spent|spend|paid|cost|price|total|\bdr\b|\bcr\b)`)

	bestScore := -1
	for i := 0; i < scanLimit; i++ {
		cols := grid[i]
		if len(cols) < 3 {
			continue
		}
		joined := strings.ToLower(strings.Join(cols, "|"))
		hasDate := dateRe.MatchString(joined)
		hasDesc := descRe.MatchString(joined)
		hasAmt := amtRe.MatchString(joined)
		if !hasDate || (!hasDesc && !hasAmt) {
			continue
		}

		// Score candidate header rows so clean sub-headers beat merged group titles
		freq := make(map[string]int)
		nonEmpty := 0
		for _, c := range cols {
			lc := strings.ToLower(strings.TrimSpace(c))
			if lc != "" {
				nonEmpty++
				freq[lc]++
			}
		}
		score := 0
		if hasDate {
			score += 4
		}
		if hasDesc {
			score += 3
		}
		if hasAmt {
			score += 3
		}
		if nonEmpty > 6 {
			score += 6
		} else {
			score += nonEmpty
		}
		for _, count := range freq {
			if count > 1 {
				score -= count * 2 // Penalize merged repeated headers like "Transactions | Transactions"
			}
		}
		if score > bestScore {
			bestScore = score
			headerRowIdx = i
			headers = cols
		}
	}

	if headerRowIdx == -1 && len(grid) > 0 {
		headerRowIdx = 0
		headers = grid[0]
	}

	// Ensure header list covers the widest data row across the sheet so unlabelled columns remain pickable.
	maxCols := len(headers)
	for i := headerRowIdx + 1; i < len(grid); i++ {
		if len(grid[i]) > maxCols {
			maxCols = len(grid[i])
		}
	}
	if maxCols > MaxColsPerRow {
		maxCols = MaxColsPerRow
	}
	paddedHeaders := make([]string, maxCols)
	for idx := 0; idx < maxCols; idx++ {
		var h string
		if idx < len(headers) {
			h = strings.TrimSpace(headers[idx])
		}
		if h == "" {
			colLetter, _ := excelize.ColumnNumberToName(idx + 1)
			if colLetter == "" {
				colLetter = fmt.Sprintf("%d", idx+1)
			}
			h = "Column " + colLetter
		}
		paddedHeaders[idx] = h
	}
	headers = paddedHeaders

	norm := make([]string, len(headers))
	for i, h := range headers {
		norm[i] = strings.ToLower(strings.TrimSpace(h))
	}
	findCol := func(patterns ...string) int {
		for _, p := range patterns {
			re := regexp.MustCompile("(?i)" + p)
			for idx, h := range norm {
				if re.MatchString(h) {
					return idx
				}
			}
		}
		return -1
	}

	detectedBank := strings.ToUpper(strings.TrimSpace(preset))
	if detectedBank == "" || detectedBank == "AUTO" {
		detectedBank = "CUSTOM"
		joinedNorm := strings.Join(norm, " ")
		switch {
		case strings.Contains(joinedNorm, "chq./ref.no.") || (strings.Contains(joinedNorm, "narration") && strings.Contains(joinedNorm, "withdrawal amt")):
			detectedBank = "HDFC"
		case strings.Contains(joinedNorm, "transaction remarks") || strings.Contains(joinedNorm, "withdrawal amount (inr)"):
			detectedBank = "ICICI"
		case strings.Contains(joinedNorm, "txn date") && strings.Contains(joinedNorm, "description"):
			detectedBank = "SBI"
		case strings.Contains(joinedNorm, "particulars") && strings.Contains(joinedNorm, "tran date"):
			detectedBank = "AXIS"
		case strings.Contains(joinedNorm, "chq / ref no") || strings.Contains(joinedNorm, "value date"):
			detectedBank = "KOTAK"
		}
	}

	dateIdx := findCol(`^date$`, `txn\s*date`, `transaction\s*date`, `tran\s*date`, `posting\s*date`, `value\s*date`)
	if dateIdx < 0 {
		dateIdx = 0
	}
	narrIdx := findCol(`narration`, `transaction\s*remarks`, `remarks`, `description`, `particulars`, `merchant`, `details`, `item`, `title`, `payee`, `spent\s*on`, `purpose`, `reason`, `category`, `notes?`, `memo`, `expense`, `summary`, `\bname\b`)
	debitIdx := findCol(`withdrawal`, `debit`, `outflow`, `spent`, `spend`, `^dr$`, `dr\s*amt`)
	creditIdx := findCol(`deposit`, `credit`, `inflow`, `income`, `^cr$`, `cr\s*amt`)
	amtIdx := findCol(`^amount$`, `txn\s*amount`, `transaction\s*amount`, `amount\s*\(`, `total\s*amount`, `^total$`, `^value$`, `^cost$`, `^price$`)
	drCrIdx := findCol(`dr\s*/?\s*cr`, `cr\s*/?\s*dr`, `^type$`, `txn\s*type`, `transaction\s*type`, `indicator`, `flow`, `kind`, `in\s*/?\s*out`)
	refIdx := findCol(`chq\.?\s*/?\s*ref`, `cheque\s*num`, `cheque\s*no`, `ref\s*no`, `^ref$`, `utr`, `reference`)

	// Auto-detect unlabelled Dr/Cr / Income-Expense columns by inspecting data values
	if drCrIdx < 0 && len(grid) > headerRowIdx+1 {
		sampleEnd := headerRowIdx + 16
		if sampleEnd > len(grid) {
			sampleEnd = len(grid)
		}
		for c := 0; c < len(headers); c++ {
			if c == dateIdx || c == debitIdx || c == creditIdx || c == amtIdx || c == refIdx {
				continue
			}
			matches, nonEmpty := 0, 0
			for r := headerRowIdx + 1; r < sampleEnd; r++ {
				if c < len(grid[r]) {
					val := strings.TrimSpace(grid[r][c])
					if val != "" {
						nonEmpty++
						if drCrValueRe.MatchString(val) {
							matches++
						}
					}
				}
			}
			if nonEmpty >= 2 && matches*10 >= nonEmpty*6 {
				drCrIdx = c
				break
			}
		}
	}

	if narrIdx < 0 {
		serialRe := regexp.MustCompile(`(?i)^(s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|#|id|day)$`)
		for idx, h := range norm {
			if idx == dateIdx || idx == debitIdx || idx == creditIdx || idx == amtIdx || idx == drCrIdx || idx == refIdx {
				continue
			}
			if serialRe.MatchString(h) {
				continue
			}
			narrIdx = idx
			break
		}
		if narrIdx < 0 {
			if dateIdx == 0 && len(headers) > 1 {
				narrIdx = 1
			} else {
				narrIdx = 0
			}
		}
	}

	mapping := ColumnMapping{
		DateIndex:      dateIdx,
		NarrationIndex: narrIdx,
		DebitIndex:     debitIdx,
		CreditIndex:    creditIdx,
	}
	if amtIdx >= 0 {
		v := amtIdx
		mapping.AmountIndex = &v
	}
	if drCrIdx >= 0 {
		v := drCrIdx
		mapping.DrCrIndex = &v
	}
	if refIdx >= 0 {
		v := refIdx
		mapping.RefIndex = &v
	}

	return headerRowIdx, headers, detectedBank, mapping
}

func parseGrid(grid [][]string, format, sheetName string, opts ParseOptions) (*ParsedStatement, error) {
	if len(grid) == 0 {
		return nil, ErrNoTransactionsFound
	}

	headerIdx, headers, detectedBank, autoMap := detectHeadersAndMapping(grid, opts.Preset)
	mapping := autoMap
	if opts.CustomMapping != nil {
		mapping = *opts.CustomMapping
	}

	var sampleRow []string
	for sIdx := headerIdx + 1; sIdx < len(grid) && sIdx < headerIdx+15; sIdx++ {
		r := grid[sIdx]
		nonEmpty := 0
		for _, cell := range r {
			if strings.TrimSpace(cell) != "" {
				nonEmpty++
			}
		}
		if nonEmpty >= 2 &&
			(len(r) == 0 || !openingRowRegex.MatchString(strings.TrimSpace(r[0]))) &&
			!openingNarrRe.MatchString(strings.TrimSpace(colAt(r, mapping.NarrationIndex))) {
			sampleRow = make([]string, len(headers))
			for cIdx := 0; cIdx < len(headers); cIdx++ {
				if cIdx < len(r) {
					sampleRow[cIdx] = truncateRunes(SanitizeSpreadsheetText(r[cIdx], 40), 32)
				}
			}
			break
		}
	}

	res := &ParsedStatement{
		FileFormat:   format,
		DetectedBank: detectedBank,
		SheetName:    sheetName,
		Headers:      headers,
		SampleRow:    sampleRow,
		Mapping:      mapping,
		Rows:         make([]ParsedRow, 0),
	}

	now := time.Now().UTC()
	minDate := time.Date(1990, 1, 1, 0, 0, 0, 0, time.UTC)
	maxDate := now.Add(31 * 24 * time.Hour)

	preferMDY := inferColumnMDY(grid, headerIdx, mapping.DateIndex, sheetName)
	hasExplicitNegatives := false
	if mapping.AmountIndex != nil && *mapping.AmountIndex >= 0 {
		for i := headerIdx + 1; i < len(grid); i++ {
			rawAmt := strings.TrimSpace(colAt(grid[i], *mapping.AmountIndex))
			if isNegativeAmountToken(rawAmt) {
				hasExplicitNegatives = true
				break
			}
		}
	}

	seenRefs := make(map[string]struct{})

	for i := headerIdx + 1; i < len(grid); i++ {
		cols := grid[i]
		if len(cols) < 2 {
			res.SkippedInvalid++
			continue
		}

		rawDate := colAt(cols, mapping.DateIndex)
		if rawDate == "" || openingRowRegex.MatchString(rawDate) {
			res.SkippedInvalid++
			continue
		}
		parsedTime, ok := parseStatementDateWithOrder(rawDate, preferMDY)
		if !ok || parsedTime.Before(minDate) || parsedTime.After(maxDate) {
			res.SkippedInvalid++
			continue
		}

		narr := SanitizeSpreadsheetText(colAt(cols, mapping.NarrationIndex), 250)
		if narr == "" || openingNarrRe.MatchString(narr) {
			res.SkippedInvalid++
			continue
		}
		lowerNarr := strings.ToLower(narr)

		var debitPaise, creditPaise int64
		if mapping.DebitIndex >= 0 {
			debitPaise = parseAmountToPaise(colAt(cols, mapping.DebitIndex))
		}
		if mapping.CreditIndex >= 0 {
			creditPaise = parseAmountToPaise(colAt(cols, mapping.CreditIndex))
		}

		if debitPaise == 0 && creditPaise == 0 && mapping.AmountIndex != nil && *mapping.AmountIndex >= 0 {
			rawAmtStr := strings.TrimSpace(colAt(cols, *mapping.AmountIndex))
			amt := parseAmountToPaise(rawAmtStr)
			if amt > 0 {
				rawInd := ""
				if mapping.DrCrIndex != nil && *mapping.DrCrIndex >= 0 {
					rawInd = colAt(cols, *mapping.DrCrIndex)
				}
				switch {
				case isCreditIndicator(rawInd):
					creditPaise = amt
				case isDebitIndicator(rawInd):
					debitPaise = amt
				case isNegativeAmountToken(rawAmtStr):
					debitPaise = amt
				case strings.Contains(rawAmtStr, "+"):
					creditPaise = amt
				case hasExplicitNegatives:
					creditPaise = amt
				case incomeNarrRegex.MatchString(lowerNarr) && !strings.Contains(lowerNarr, "paid"):
					creditPaise = amt
				default:
					debitPaise = amt
				}
			}
		}

		if debitPaise <= 0 && creditPaise <= 0 {
			res.SkippedInvalid++
			continue
		}

		isCredit := creditPaise > 0
		amount := debitPaise
		if isCredit {
			amount = creditPaise
		}
		if amount <= 0 || amount > MaxAmountPaise {
			res.SkippedInvalid++
			continue
		}

		isCCBill := !isCredit && ccBillRegex.MatchString(lowerNarr)
		isAtm := !isCredit && atmRegex.MatchString(lowerNarr)
		isRefund := isCredit && refundRegex.MatchString(lowerNarr)

		txType := "EXPENSE"
		if isCredit {
			txType = "INCOME"
		} else if isCCBill || isAtm {
			txType = "TRANSFER"
		}

		var refID string
		if mapping.RefIndex != nil && *mapping.RefIndex >= 0 {
			r := SanitizeSpreadsheetText(colAt(cols, *mapping.RefIndex), MaxRefLen)
			// Skip zero-only strings and 1-2 digit pure serial numbers (e.g. S.NO 0..99)
			// so accidentally mapping a serial column never causes false REF_ID collisions.
			if r != "" && !zeroRefRe.MatchString(r) && !trivialSerialRef.MatchString(r) {
				refID = r
			}
		}

		merchant := extractMerchantName(narr)
		dateISO := parsedTime.UTC().Format(time.RFC3339)

		isDup := false
		dupReason := ""
		refLower := strings.ToLower(refID)
		if refLower != "" {
			if _, exists := seenRefs[refLower]; exists {
				isDup = true
				dupReason = "REF_ID"
			}
			seenRefs[refLower] = struct{}{}
		}

		if isDup {
			res.DuplicateCount++
		} else {
			res.ValidCount++
			if isCredit {
				res.TotalCreditPaise += amount
			} else {
				res.TotalDebitedPaise += amount
			}
		}

		res.Rows = append(res.Rows, ParsedRow{
			RowIndex:         i + 1,
			Date:             dateISO,
			MerchantName:     merchant,
			Amount:           amount,
			Type:             txType,
			ReferenceID:      refID,
			IsRefund:         isRefund,
			IsCreditCardBill: isCCBill,
			IsDuplicate:      isDup,
			DuplicateReason:  dupReason,
			RawLineSummary:   truncateRunes(narr, 120),
		})

		if len(res.Rows) >= MaxParsedRows {
			return nil, ErrTooManyRows
		}
	}

	if len(res.Rows) == 0 && opts.CustomMapping == nil {
		return nil, ErrNoTransactionsFound
	}
	return res, nil
}

func colAt(cols []string, idx int) string {
	if idx < 0 || idx >= len(cols) {
		return ""
	}
	return strings.TrimSpace(cols[idx])
}

func BuildExactSignature(t time.Time, amount int64, merchant string) string {
	day := t.UTC().Format("2006-01-02")
	var b strings.Builder
	for _, r := range strings.ToLower(merchant) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			if b.Len() >= 24 {
				break
			}
		}
	}
	return fmt.Sprintf("%s|%d|%s", day, amount, b.String())
}

func parseStatementDate(raw string) (time.Time, bool) {
	return parseStatementDateWithOrder(raw, false)
}

func parseStatementDateWithOrder(raw string, preferMDY bool) (time.Time, bool) {
	clean := strings.Trim(strings.TrimSpace(raw), `"'`)
	if clean == "" {
		return time.Time{}, false
	}
	// Strip trailing time token if separated cleanly (unless DD MMM YYYY)
	fields := strings.Fields(clean)
	firstTok := fields[0]

	if m := dateYMDRe.FindStringSubmatch(firstTok); m != nil {
		y, _ := strconv.Atoi(m[1])
		mo, _ := strconv.Atoi(m[2])
		d, _ := strconv.Atoi(m[3])
		return safeUTCDate(y, time.Month(mo), d)
	}
	if m := dateDMYRe.FindStringSubmatch(firstTok); m != nil {
		p1, _ := strconv.Atoi(m[1])
		p2, _ := strconv.Atoi(m[2])
		y, _ := strconv.Atoi(m[3])
		if y < 100 {
			y += 2000
		}
		d, mo := p1, p2
		if p2 > 12 || (preferMDY && p1 <= 12) {
			mo, d = p1, p2
		}
		return safeUTCDate(y, time.Month(mo), d)
	}
	// Handles "04 Dec 2026" or "04-Dec-2026"
	dateCandidate := clean
	if len(fields) >= 3 && len(fields[1]) >= 3 && unicode.IsLetter(rune(fields[1][0])) {
		dateCandidate = strings.Join(fields[:3], " ")
	}
	if m := dateDMonYRe.FindStringSubmatch(dateCandidate); m != nil {
		d, _ := strconv.Atoi(m[1])
		mo, ok := monthLookup[strings.ToLower(m[2])]
		if !ok {
			return time.Time{}, false
		}
		y, _ := strconv.Atoi(m[3])
		if y < 100 {
			y += 2000
		}
		return safeUTCDate(y, mo, d)
	}

	// RFC3339 or ISO date-time
	if t, err := time.Parse(time.RFC3339, firstTok); err == nil {
		return t.UTC(), true
	}

	// Excel numeric serial date (days since 1899-12-30), e.g., 45658..48000 (years ~2025..2031, or 32874..55000 = 1990..2050)
	if serial, err := strconv.ParseFloat(firstTok, 64); err == nil && !math.IsNaN(serial) && !math.IsInf(serial, 0) {
		if serial >= 32874 && serial <= 55000 {
			if dt, err := excelize.ExcelDateToTime(serial, false); err == nil {
				return time.Date(dt.Year(), dt.Month(), dt.Day(), 12, 0, 0, 0, time.UTC), true
			}
		}
	}
	return time.Time{}, false
}

func safeUTCDate(y int, mo time.Month, d int) (time.Time, bool) {
	if y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 {
		return time.Time{}, false
	}
	t := time.Date(y, mo, d, 12, 0, 0, 0, time.UTC)
	if t.Year() != y || t.Month() != mo || t.Day() != d {
		return time.Time{}, false // Reject rollover like 31 Feb -> 03 Mar
	}
	return t, true
}

func parseAmountToPaise(raw string) int64 {
	s := strings.TrimSpace(raw)
	if s == "" {
		return 0
	}
	// Strip accounting parentheses, currency symbols, commas, spaces, trailing Dr/Cr tags
	s = strings.NewReplacer("₹", "", "$", "", ",", "", "INR", "", "Rs.", "", "Rs", "", "(", "", ")", "").Replace(s)
	s = strings.TrimSpace(s)
	// Strip trailing DR/CR markers cleanly
	lower := strings.ToLower(s)
	lower = strings.TrimSuffix(strings.TrimSuffix(lower, "dr"), "cr")
	lower = strings.TrimSpace(lower)
	if lower == "" || lower == "-" || lower == "." || lower == "+" {
		return 0
	}
	val, err := strconv.ParseFloat(lower, 64)
	if err != nil || math.IsNaN(val) || math.IsInf(val, 0) || val == 0 {
		return 0
	}
	absVal := math.Abs(val)
	if absVal*100 > float64(MaxAmountPaise) {
		return MaxAmountPaise + 1 // Caught by caller bounds check
	}
	return int64(math.Round(absVal * 100))
}

func extractMerchantName(narration string) string {
	clean := SanitizeSpreadsheetText(narration, MaxMerchantLen)
	if clean == "" {
		return "Bank Transaction"
	}
	if strings.HasPrefix(strings.ToLower(clean), "upi/") || strings.HasPrefix(strings.ToLower(clean), "upi-") {
		parts := regexp.MustCompile(`[-/]+`).Split(clean, -1)
		skipRe := regexp.MustCompile(`(?i)^(upi|p2m|p2a|dr|cr|pay|okicici|okhdfcbank|oksbi|ybl|ibl)$`)
		digitsRe := regexp.MustCompile(`^\d{6,}$`)
		for _, p := range parts {
			p = strings.TrimSpace(p)
			if p != "" && !skipRe.MatchString(p) && !digitsRe.MatchString(p) {
				return truncateRunes(p, 60)
			}
		}
	}
	return truncateRunes(clean, 60)
}

func truncateRunes(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max])
}

// normalizeExcelSerialDates replaces locale-formatted Excel date text (which may use MM/DD/YY)
// with canonical YYYY-MM-DD when the underlying raw cell value is an Excel date serial.
func normalizeExcelSerialDates(rows, rawRows [][]string) {
	for r := 0; r < len(rows) && r < len(rawRows); r++ {
		for c := 0; c < len(rows[r]) && c < len(rawRows[r]); c++ {
			disp := strings.TrimSpace(rows[r][c])
			if disp == "" {
				continue
			}
			// Require a non-leading date separator (/ or -) so negative or plain amounts are never converted
			sepIdx := strings.IndexAny(disp, "/-")
			if sepIdx <= 0 {
				continue
			}
			rawStr := strings.TrimSpace(rawRows[r][c])
			if rawStr == "" || strings.ContainsAny(rawStr, "/-:") {
				continue
			}
			serial, err := strconv.ParseFloat(rawStr, 64)
			if err != nil || math.IsNaN(serial) || math.IsInf(serial, 0) || serial < 32874 || serial > 55000 {
				continue
			}
			if dt, dtErr := excelize.ExcelDateToTime(serial, false); dtErr == nil && dt.Year() >= 1990 && dt.Year() <= 2100 {
				rows[r][c] = dt.Format("2006-01-02")
			}
		}
	}
}

// inferColumnMDY determines whether slash/hyphenated numeric dates in a column follow MM/DD vs DD/MM
// by checking >12 day tokens and sheet-name month cues (e.g. "Dec26" with 12/04/2026..12/07/2026).
func inferColumnMDY(grid [][]string, headerIdx, dateCol int, sheetName string) bool {
	if dateCol < 0 {
		return false
	}
	dmyProof, mdyProof := 0, 0
	sheetMonth := extractMonthFromSheetName(sheetName)
	p1SheetHits, p2SheetHits := 0, 0

	for i := headerIdx + 1; i < len(grid); i++ {
		raw := strings.Trim(strings.TrimSpace(colAt(grid[i], dateCol)), `"'`)
		if raw == "" {
			continue
		}
		fields := strings.Fields(raw)
		m := dateDMYRe.FindStringSubmatch(fields[0])
		if m == nil {
			continue
		}
		p1, _ := strconv.Atoi(m[1])
		p2, _ := strconv.Atoi(m[2])
		if p1 > 12 && p2 <= 12 {
			dmyProof++
		} else if p2 > 12 && p1 <= 12 {
			mdyProof++
		}
		if sheetMonth > 0 {
			if p1 == sheetMonth && p2 != sheetMonth {
				p1SheetHits++
			} else if p2 == sheetMonth && p1 != sheetMonth {
				p2SheetHits++
			}
		}
	}

	if mdyProof > 0 && dmyProof == 0 {
		return true
	}
	if dmyProof > 0 && mdyProof == 0 {
		return false
	}
	if sheetMonth > 0 && p1SheetHits > p2SheetHits {
		return true
	}
	return false
}

func extractMonthFromSheetName(sheetName string) int {
	lower := strings.ToLower(strings.TrimSpace(sheetName))
	if lower == "" {
		return 0
	}
	// Match full month names or 3-letter prefixes like "Dec26", "Nov-2026", "Apr"
	for name, mo := range monthLookup {
		if len(name) >= 3 && strings.Contains(lower, name) {
			return int(mo)
		}
	}
	return 0
}

func isNegativeAmountToken(raw string) bool {
	clean := strings.TrimSpace(raw)
	if clean == "" {
		return false
	}
	if strings.HasPrefix(clean, "(") && strings.HasSuffix(clean, ")") {
		return true
	}
	noCurr := strings.TrimSpace(strings.NewReplacer("₹", "", "$", "", "INR", "", "Rs.", "", "Rs", "").Replace(clean))
	return strings.HasPrefix(noCurr, "-")
}

func isCreditIndicator(raw string) bool {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" {
		return false
	}
	if s == "cr" || s == "c" || s == "in" || s == "+" || strings.HasPrefix(s, "+") {
		return true
	}
	return strings.Contains(s, "credit") ||
		strings.Contains(s, "deposit") ||
		strings.Contains(s, "income") ||
		strings.Contains(s, "inflow") ||
		strings.Contains(s, "received") ||
		strings.Contains(s, "receipt") ||
		strings.Contains(s, "salary") ||
		strings.Contains(s, "refund") ||
		strings.Contains(s, "cashback")
}

func isDebitIndicator(raw string) bool {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" {
		return false
	}
	if s == "dr" || s == "d" || s == "out" || s == "-" || strings.HasPrefix(s, "-") {
		return true
	}
	return strings.Contains(s, "debit") ||
		strings.Contains(s, "withdrawal") ||
		strings.Contains(s, "expense") ||
		strings.Contains(s, "outflow") ||
		strings.Contains(s, "saving") ||
		strings.Contains(s, "invest") ||
		strings.Contains(s, "paid") ||
		strings.Contains(s, "spent") ||
		strings.Contains(s, "deduct")
}
