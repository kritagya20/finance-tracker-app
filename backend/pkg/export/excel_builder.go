package export

import (
	"bytes"
	"fmt"

	"github.com/xuri/excelize/v2"
)

// BuildExcelStatement generates a bank-grade multi-sheet .xlsx workbook containing:
// 1. Transactions (8 consumer bank-style columns with numeric INR cells & SUM footer)
// 2. Summary (Period KPIs & Category Breakdown matching effective spend rules)
// 3. Optional Shared Balances (included only when IncludeSplits is enabled)
func BuildExcelStatement(data StatementData) ([]byte, error) {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	styles, err := createWorkbookStyles(f)
	if err != nil {
		return nil, fmt.Errorf("failed to create excel styles: %w", err)
	}

	// Rename default "Sheet1" to "Transactions"
	const txSheet = "Transactions"
	if err := f.SetSheetName("Sheet1", txSheet); err != nil {
		return nil, err
	}

	if err := buildTransactionsSheet(f, txSheet, data, styles); err != nil {
		return nil, err
	}

	const summarySheet = "Summary"
	if _, err := f.NewSheet(summarySheet); err != nil {
		return nil, err
	}
	if err := buildSummarySheet(f, summarySheet, data, styles); err != nil {
		return nil, err
	}

	if data.Meta.IncludeSplits {
		const splitsSheet = "Shared Balances"
		if _, err := f.NewSheet(splitsSheet); err != nil {
			return nil, err
		}
		if err := buildSharedBalancesSheet(f, splitsSheet, data, styles); err != nil {
			return nil, err
		}
	}

	if txIdx, err := f.GetSheetIndex(txSheet); err == nil {
		f.SetActiveSheet(txIdx)
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, fmt.Errorf("failed to serialize xlsx workbook: %w", err)
	}
	return buf.Bytes(), nil
}

type workbookStyles struct {
	header      int
	sectionHead int
	textEven    int
	textOdd     int
	moneyEven   int
	moneyOdd    int
	totalLabel  int
	totalMoney  int
	percent     int
	metaLabel   int
	metaValue   int
}

func createWorkbookStyles(f *excelize.File) (*workbookStyles, error) {
	border := []excelize.Border{
		{Type: "bottom", Color: "E2E8F0", Style: 1},
	}

	header, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "FFFFFF", Size: 10, Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"1E293B"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", WrapText: true},
	})
	if err != nil {
		return nil, err
	}

	sectionHead, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "0F172A", Size: 12, Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"E2E8F0"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	textEven, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
		Border:    border,
		Alignment: &excelize.Alignment{Vertical: "center", WrapText: true},
	})
	if err != nil {
		return nil, err
	}

	textOdd, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"F8FAFC"}, Pattern: 1},
		Border:    border,
		Alignment: &excelize.Alignment{Vertical: "center", WrapText: true},
	})
	if err != nil {
		return nil, err
	}

	numFmt := "#,##0.00"
	moneyEven, err := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
		Border:       border,
		CustomNumFmt: &numFmt,
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	moneyOdd, err := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
		Fill:         excelize.Fill{Type: "pattern", Color: []string{"F8FAFC"}, Pattern: 1},
		Border:       border,
		CustomNumFmt: &numFmt,
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	totalLabel, err := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 10, Color: "0F172A", Family: "Calibri"},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"E2E8F0"}, Pattern: 1},
		Border: []excelize.Border{
			{Type: "top", Color: "94A3B8", Style: 2},
			{Type: "bottom", Color: "94A3B8", Style: 2},
		},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	totalMoney, err := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Bold: true, Size: 10, Color: "0F172A", Family: "Calibri"},
		Fill:         excelize.Fill{Type: "pattern", Color: []string{"E2E8F0"}, Pattern: 1},
		CustomNumFmt: &numFmt,
		Border: []excelize.Border{
			{Type: "top", Color: "94A3B8", Style: 2},
			{Type: "bottom", Color: "94A3B8", Style: 2},
		},
		Alignment: &excelize.Alignment{Horizontal: "right", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	pctFmt := "0.0%"
	percent, err := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Size: 10, Color: "334155", Family: "Calibri"},
		Border:       border,
		CustomNumFmt: &pctFmt,
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	metaLabel, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: "475569", Family: "Calibri"},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	metaValue, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: "0F172A", Family: "Calibri"},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	if err != nil {
		return nil, err
	}

	return &workbookStyles{
		header:      header,
		sectionHead: sectionHead,
		textEven:    textEven,
		textOdd:     textOdd,
		moneyEven:   moneyEven,
		moneyOdd:    moneyOdd,
		totalLabel:  totalLabel,
		totalMoney:  totalMoney,
		percent:     percent,
		metaLabel:   metaLabel,
		metaValue:   metaValue,
	}, nil
}

func buildTransactionsSheet(f *excelize.File, sheet string, data StatementData, s *workbookStyles) error {
	headers := []string{
		"Date",
		"Particulars / Description",
		"Category",
		"Account",
		"Paid / Debited (INR)",
		"Received / Credited (INR)",
		"Your Net Spend (INR)",
		"Ref / Notes",
	}

	for colIdx, title := range headers {
		cell, _ := excelize.CoordinatesToCellName(colIdx+1, 1)
		_ = f.SetCellStr(sheet, cell, title)
		_ = f.SetCellStyle(sheet, cell, cell, s.header)
	}
	_ = f.SetRowHeight(sheet, 1, 24)

	// Freeze header row for clean scrolling
	_ = f.SetPanes(sheet, &excelize.Panes{
		Freeze:      true,
		Split:       false,
		XSplit:      0,
		YSplit:      1,
		TopLeftCell: "A2",
		ActivePane:  "bottomLeft",
	})

	for idx, row := range data.Rows {
		excelRow := idx + 2
		tStyle := s.textEven
		mStyle := s.moneyEven
		if idx%2 == 1 {
			tStyle = s.textOdd
			mStyle = s.moneyOdd
		}

		desc := row.Description
		if row.Tag != "" {
			desc = fmt.Sprintf("%s [%s]", desc, row.Tag)
		}

		_ = f.SetCellStr(sheet, cellRef(1, excelRow), FormatDateDDMMMYYYY(row.Date))
		_ = f.SetCellStr(sheet, cellRef(2, excelRow), SanitizeExcelText(desc, 160))
		_ = f.SetCellStr(sheet, cellRef(3, excelRow), SanitizeExcelText(row.CategoryName, 64))
		_ = f.SetCellStr(sheet, cellRef(4, excelRow), SanitizeExcelText(row.AccountLabel, 64))

		_ = f.SetCellFloat(sheet, cellRef(5, excelRow), float64(row.PaidDebitedPaise)/100.0, 2, 64)
		_ = f.SetCellFloat(sheet, cellRef(6, excelRow), float64(row.ReceivedCreditPaise)/100.0, 2, 64)
		_ = f.SetCellFloat(sheet, cellRef(7, excelRow), float64(row.NetSpendPaise)/100.0, 2, 64)

		notesVal := SanitizeExcelText(row.ReferenceAndNotes, MaxXLSXNoteLen)
		if notesVal == "" {
			notesVal = "-"
		}
		_ = f.SetCellStr(sheet, cellRef(8, excelRow), notesVal)

		_ = f.SetCellStyle(sheet, cellRef(1, excelRow), cellRef(4, excelRow), tStyle)
		_ = f.SetCellStyle(sheet, cellRef(5, excelRow), cellRef(7, excelRow), mStyle)
		_ = f.SetCellStyle(sheet, cellRef(8, excelRow), cellRef(8, excelRow), tStyle)
	}

	// Totals footer row using real Excel SUM formulas
	if len(data.Rows) > 0 {
		lastDataRow := len(data.Rows) + 1
		totalRow := lastDataRow + 1

		_ = f.SetCellStr(sheet, cellRef(1, totalRow), "TOTAL")
		_ = f.SetCellStr(sheet, cellRef(2, totalRow), fmt.Sprintf("%d transactions", len(data.Rows)))
		_ = f.SetCellStr(sheet, cellRef(3, totalRow), "")
		_ = f.SetCellStr(sheet, cellRef(4, totalRow), "")

		_ = f.SetCellFormula(sheet, cellRef(5, totalRow), fmt.Sprintf("SUM(E2:E%d)", lastDataRow))
		_ = f.SetCellFormula(sheet, cellRef(6, totalRow), fmt.Sprintf("SUM(F2:F%d)", lastDataRow))
		_ = f.SetCellFormula(sheet, cellRef(7, totalRow), fmt.Sprintf("SUM(G2:G%d)", lastDataRow))
		_ = f.SetCellStr(sheet, cellRef(8, totalRow), "")

		_ = f.SetCellStyle(sheet, cellRef(1, totalRow), cellRef(4, totalRow), s.totalLabel)
		_ = f.SetCellStyle(sheet, cellRef(5, totalRow), cellRef(7, totalRow), s.totalMoney)
		_ = f.SetCellStyle(sheet, cellRef(8, totalRow), cellRef(8, totalRow), s.totalLabel)
		_ = f.SetRowHeight(sheet, totalRow, 22)
	}

	widths := map[string]float64{
		"A": 14,
		"B": 36,
		"C": 20,
		"D": 24,
		"E": 20,
		"F": 22,
		"G": 20,
		"H": 34,
	}
	for col, w := range widths {
		_ = f.SetColWidth(sheet, col, col, w)
	}
	return nil
}

func buildSummarySheet(f *excelize.File, sheet string, data StatementData, s *workbookStyles) error {
	_ = f.SetCellStr(sheet, "A1", "FINANCIAL STATEMENT SUMMARY")
	_ = f.MergeCell(sheet, "A1", "D1")
	_ = f.SetCellStyle(sheet, "A1", "D1", s.sectionHead)
	_ = f.SetRowHeight(sheet, 1, 24)

	metaRows := [][2]string{
		{"Account Holder", SanitizeExcelText(data.Meta.HolderName, 80)},
		{"Statement Period", fmt.Sprintf("%s to %s", FormatDateDDMMMYYYY(data.Meta.StartDate), FormatDateDDMMMYYYY(data.Meta.EndDate))},
		{"Account Scope", SanitizeExcelText(data.Meta.AccountScopeLabel, 80)},
		{"Currency", "INR (₹)"},
		{"Transactions Count", fmt.Sprintf("%d", data.Summary.TotalTransactions)},
		{"Generated On", FormatDateDDMMMYYYY(data.Meta.GeneratedAt)},
	}
	for i, mr := range metaRows {
		r := i + 2
		_ = f.SetCellStr(sheet, cellRef(1, r), mr[0])
		_ = f.SetCellStr(sheet, cellRef(2, r), mr[1])
		_ = f.SetCellStyle(sheet, cellRef(1, r), cellRef(1, r), s.metaLabel)
		_ = f.SetCellStyle(sheet, cellRef(2, r), cellRef(2, r), s.metaValue)
	}

	// Period KPI Summary
	kpiStart := 9
	_ = f.SetCellStr(sheet, cellRef(1, kpiStart), "Period Metric")
	_ = f.SetCellStr(sheet, cellRef(2, kpiStart), "Amount (INR)")
	_ = f.SetCellStyle(sheet, cellRef(1, kpiStart), cellRef(2, kpiStart), s.header)

	kpiEntries := []struct {
		Label string
		Paise int64
	}{
		{"Total Income (INR)", data.Summary.TotalIncomePaise},
		{"Total Paid / Outflow (INR)", data.Summary.TotalOutflowPaise},
		{"Your Net Spend (INR)", data.Summary.TotalNetSpendPaise},
		{"Refunds Received (INR)", data.Summary.RefundsReceivedPaise},
		{"Net Savings (INR)", data.Summary.NetSavingsPaise},
	}

	for i, kpi := range kpiEntries {
		r := kpiStart + 1 + i
		_ = f.SetCellStr(sheet, cellRef(1, r), kpi.Label)
		_ = f.SetCellFloat(sheet, cellRef(2, r), float64(kpi.Paise)/100.0, 2, 64)
		_ = f.SetCellStyle(sheet, cellRef(1, r), cellRef(1, r), s.textEven)
		_ = f.SetCellStyle(sheet, cellRef(2, r), cellRef(2, r), s.moneyEven)
	}

	// Category Breakdown Section
	catHeaderRow := kpiStart + 1 + len(kpiEntries) + 2
	_ = f.SetCellStr(sheet, cellRef(1, catHeaderRow), "CATEGORY SPEND BREAKDOWN")
	_ = f.MergeCell(sheet, cellRef(1, catHeaderRow), cellRef(4, catHeaderRow))
	_ = f.SetCellStyle(sheet, cellRef(1, catHeaderRow), cellRef(4, catHeaderRow), s.sectionHead)

	tableHeaderRow := catHeaderRow + 1
	catCols := []string{"Category", "Tx Count", "Your Net Spend (INR)", "% Share"}
	for i, c := range catCols {
		_ = f.SetCellStr(sheet, cellRef(i+1, tableHeaderRow), c)
	}
	_ = f.SetCellStyle(sheet, cellRef(1, tableHeaderRow), cellRef(4, tableHeaderRow), s.header)

	firstCatRow := tableHeaderRow + 1
	for idx, cat := range data.Summary.CategoryBreakdown {
		r := firstCatRow + idx
		_ = f.SetCellStr(sheet, cellRef(1, r), SanitizeExcelText(cat.CategoryName, 64))
		_ = f.SetCellInt(sheet, cellRef(2, r), int64(cat.TxCount))
		_ = f.SetCellFloat(sheet, cellRef(3, r), float64(cat.NetSpendPaise)/100.0, 2, 64)
		_ = f.SetCellFloat(sheet, cellRef(4, r), cat.SharePercent/100.0, 4, 64)

		_ = f.SetCellStyle(sheet, cellRef(1, r), cellRef(2, r), s.textEven)
		_ = f.SetCellStyle(sheet, cellRef(3, r), cellRef(3, r), s.moneyEven)
		_ = f.SetCellStyle(sheet, cellRef(4, r), cellRef(4, r), s.percent)
	}

	if len(data.Summary.CategoryBreakdown) > 0 {
		lastCatRow := firstCatRow + len(data.Summary.CategoryBreakdown) - 1
		totRow := lastCatRow + 1
		_ = f.SetCellStr(sheet, cellRef(1, totRow), "TOTAL NET SPEND")
		_ = f.SetCellFormula(sheet, cellRef(2, totRow), fmt.Sprintf("SUM(B%d:B%d)", firstCatRow, lastCatRow))
		_ = f.SetCellFormula(sheet, cellRef(3, totRow), fmt.Sprintf("SUM(C%d:C%d)", firstCatRow, lastCatRow))
		_ = f.SetCellFloat(sheet, cellRef(4, totRow), 1.0, 4, 64)
		_ = f.SetCellStyle(sheet, cellRef(1, totRow), cellRef(2, totRow), s.totalLabel)
		_ = f.SetCellStyle(sheet, cellRef(3, totRow), cellRef(4, totRow), s.totalMoney)
	}

	_ = f.SetColWidth(sheet, "A", "A", 30)
	_ = f.SetColWidth(sheet, "B", "B", 26)
	_ = f.SetColWidth(sheet, "C", "C", 24)
	_ = f.SetColWidth(sheet, "D", "D", 14)
	return nil
}

func buildSharedBalancesSheet(f *excelize.File, sheet string, data StatementData, s *workbookStyles) error {
	headers := []string{
		"Date",
		"Person",
		"Description",
		"They Owe You (INR)",
		"You Owe (INR)",
		"Settled (INR)",
		"Pending (INR)",
		"Status",
	}
	for idx, title := range headers {
		c := cellRef(idx+1, 1)
		_ = f.SetCellStr(sheet, c, title)
		_ = f.SetCellStyle(sheet, c, c, s.header)
	}
	_ = f.SetRowHeight(sheet, 1, 24)

	if len(data.SharedBalances) == 0 {
		_ = f.SetCellStr(sheet, "A2", "No shared split entries recorded in the selected scope.")
		_ = f.SetCellStyle(sheet, "A2", "A2", s.textEven)
	} else {
		for idx, sb := range data.SharedBalances {
			r := idx + 2
			tStyle := s.textEven
			mStyle := s.moneyEven
			if idx%2 == 1 {
				tStyle = s.textOdd
				mStyle = s.moneyOdd
			}
			_ = f.SetCellStr(sheet, cellRef(1, r), FormatDateDDMMMYYYY(sb.Date))
			_ = f.SetCellStr(sheet, cellRef(2, r), SanitizeExcelText(sb.PersonName, 64))
			_ = f.SetCellStr(sheet, cellRef(3, r), SanitizeExcelText(sb.Description, 140))
			_ = f.SetCellFloat(sheet, cellRef(4, r), float64(sb.TheyOweYouPaise)/100.0, 2, 64)
			_ = f.SetCellFloat(sheet, cellRef(5, r), float64(sb.YouOwePaise)/100.0, 2, 64)
			_ = f.SetCellFloat(sheet, cellRef(6, r), float64(sb.SettledPaise)/100.0, 2, 64)
			_ = f.SetCellFloat(sheet, cellRef(7, r), float64(sb.PendingPaise)/100.0, 2, 64)
			_ = f.SetCellStr(sheet, cellRef(8, r), SanitizeExcelText(sb.Status, 20))

			_ = f.SetCellStyle(sheet, cellRef(1, r), cellRef(3, r), tStyle)
			_ = f.SetCellStyle(sheet, cellRef(4, r), cellRef(7, r), mStyle)
			_ = f.SetCellStyle(sheet, cellRef(8, r), cellRef(8, r), tStyle)
		}

		lastRow := len(data.SharedBalances) + 1
		totRow := lastRow + 1
		_ = f.SetCellStr(sheet, cellRef(1, totRow), "TOTAL")
		_ = f.SetCellStr(sheet, cellRef(2, totRow), "")
		_ = f.SetCellStr(sheet, cellRef(3, totRow), "")
		_ = f.SetCellFormula(sheet, cellRef(4, totRow), fmt.Sprintf("SUM(D2:D%d)", lastRow))
		_ = f.SetCellFormula(sheet, cellRef(5, totRow), fmt.Sprintf("SUM(E2:E%d)", lastRow))
		_ = f.SetCellFormula(sheet, cellRef(6, totRow), fmt.Sprintf("SUM(F2:F%d)", lastRow))
		_ = f.SetCellFormula(sheet, cellRef(7, totRow), fmt.Sprintf("SUM(G2:G%d)", lastRow))
		_ = f.SetCellStr(sheet, cellRef(8, totRow), "")
		_ = f.SetCellStyle(sheet, cellRef(1, totRow), cellRef(3, totRow), s.totalLabel)
		_ = f.SetCellStyle(sheet, cellRef(4, totRow), cellRef(7, totRow), s.totalMoney)
		_ = f.SetCellStyle(sheet, cellRef(8, totRow), cellRef(8, totRow), s.totalLabel)
	}

	widths := map[string]float64{
		"A": 14,
		"B": 22,
		"C": 32,
		"D": 18,
		"E": 16,
		"F": 16,
		"G": 16,
		"H": 14,
	}
	for col, w := range widths {
		_ = f.SetColWidth(sheet, col, col, w)
	}
	return nil
}

func cellRef(col, row int) string {
	ref, _ := excelize.CoordinatesToCellName(col, row)
	return ref
}
