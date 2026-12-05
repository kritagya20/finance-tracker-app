package export

import (
	"bytes"
	_ "embed"
	"fmt"
	"strings"

	"github.com/go-pdf/fpdf"
)

//go:embed fonts/Inter-Regular.ttf
var interRegularTTF []byte

//go:embed fonts/Inter-Bold.ttf
var interBoldTTF []byte

// BuildPDFStatement renders an A4 bank-style account statement using embedded UTF-8 fonts
// so the Indian Rupee symbol (₹) and bullet masks (•) render reliably across all OS PDF viewers.
func BuildPDFStatement(data StatementData) ([]byte, error) {
	pdf := fpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(12, 12, 12)
	pdf.SetAutoPageBreak(true, 16)
	pdf.AliasNbPages("")

	pdf.AddUTF8FontFromBytes("Inter", "", interRegularTTF)
	pdf.AddUTF8FontFromBytes("Inter", "B", interBoldTTF)

	pdf.SetTitle("Financial Statement", true)
	pdf.SetAuthor("Finance Tracker", true)

	// Footer with page numbering
	pdf.SetFooterFunc(func() {
		pdf.SetY(-11)
		pdf.SetFont("Inter", "", 8)
		pdf.SetTextColor(100, 116, 139)
		pdf.CellFormat(120, 5, fmt.Sprintf("Generated on %s  •  All amounts in INR (₹)", FormatDateDDMMMYYYY(data.Meta.GeneratedAt)), "", 0, "L", false, 0, "")
		pdf.CellFormat(66, 5, fmt.Sprintf("Page %d of {nb}", pdf.PageNo()), "", 0, "R", false, 0, "")
	})

	pdf.AddPage()
	renderPDFHeader(pdf, data.Meta)
	renderPDFKpiStrip(pdf, data.Summary)

	if len(data.Summary.CategoryBreakdown) > 0 {
		renderPDFCategoryTable(pdf, data.Summary.CategoryBreakdown)
	}

	renderPDFTransactionTable(pdf, data.Rows)

	if data.Meta.IncludeSplits && len(data.SharedBalances) > 0 {
		renderPDFSharedBalances(pdf, data.SharedBalances)
	}

	if err := pdf.Error(); err != nil {
		return nil, fmt.Errorf("pdf generation failed: %w", err)
	}

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		return nil, fmt.Errorf("failed to write pdf stream: %w", err)
	}
	return buf.Bytes(), nil
}

func renderPDFHeader(pdf *fpdf.Fpdf, meta StatementMeta) {
	// Top banner strip
	pdf.SetFillColor(15, 23, 42)
	pdf.Rect(12, 12, 186, 18, "F")
	pdf.SetXY(16, 15)
	pdf.SetTextColor(255, 255, 255)
	pdf.SetFont("Inter", "B", 13)
	pdf.CellFormat(110, 6, "ACCOUNT STATEMENT", "", 0, "L", false, 0, "")

	pdf.SetFont("Inter", "", 9)
	pdf.CellFormat(68, 6, "Currency: INR (₹)", "", 1, "R", false, 0, "")
	pdf.SetX(16)
	pdf.SetTextColor(148, 163, 184)
	pdf.SetFont("Inter", "", 8.5)
	pdf.CellFormat(178, 5, fmt.Sprintf("Statement Period: %s to %s", FormatDateDDMMMYYYY(meta.StartDate), FormatDateDDMMMYYYY(meta.EndDate)), "", 1, "L", false, 0, "")

	// Holder details box
	pdf.SetY(33)
	pdf.SetFillColor(248, 250, 252)
	pdf.SetDrawColor(226, 232, 240)
	pdf.Rect(12, 33, 186, 15, "FD")

	holder := SanitizePDFText(meta.HolderName, 60)
	if holder == "" {
		holder = "Account Holder"
	}
	contactLine := strings.TrimSpace(strings.Trim(fmt.Sprintf("%s   %s", meta.MaskedEmail, meta.MaskedMobile), " "))
	if contactLine == "" {
		contactLine = "Verified Account"
	}

	pdf.SetXY(16, 35)
	pdf.SetTextColor(15, 23, 42)
	pdf.SetFont("Inter", "B", 10)
	pdf.CellFormat(100, 5, holder, "", 0, "L", false, 0, "")
	pdf.SetFont("Inter", "", 8.5)
	pdf.SetTextColor(71, 85, 105)
	pdf.CellFormat(78, 5, "Scope: "+SanitizePDFText(meta.AccountScopeLabel, 45), "", 1, "R", false, 0, "")

	pdf.SetX(16)
	pdf.CellFormat(178, 5, contactLine, "", 1, "L", false, 0, "")
	pdf.SetY(52)
}

func renderPDFKpiStrip(pdf *fpdf.Fpdf, summary StatementSummary) {
	cards := []struct {
		Label string
		Value string
		R, G, B int
	}{
		{"TOTAL INCOME", FormatINR(summary.TotalIncomePaise), 5, 150, 105},
		{"NET SPEND", FormatINR(summary.TotalNetSpendPaise), 15, 23, 42},
		{"REFUNDS RECEIVED", FormatINR(summary.RefundsReceivedPaise), 37, 99, 235},
		{"NET SAVED", FormatINR(summary.NetSavingsPaise), 15, 23, 42},
	}

	startY := pdf.GetY()
	boxW := 44.5
	gap := 2.66
	for i, c := range cards {
		x := 12 + float64(i)*(boxW+gap)
		pdf.SetFillColor(248, 250, 252)
		pdf.SetDrawColor(226, 232, 240)
		pdf.Rect(x, startY, boxW, 15, "FD")

		pdf.SetXY(x+2.5, startY+2)
		pdf.SetFont("Inter", "B", 7)
		pdf.SetTextColor(100, 116, 139)
		pdf.CellFormat(boxW-5, 4, c.Label, "", 1, "L", false, 0, "")

		pdf.SetX(x + 2.5)
		pdf.SetFont("Inter", "B", 9.5)
		pdf.SetTextColor(c.R, c.G, c.B)
		pdf.CellFormat(boxW-5, 6, c.Value, "", 0, "L", false, 0, "")
	}
	pdf.SetY(startY + 19)
}

func renderPDFCategoryTable(pdf *fpdf.Fpdf, cats []CategorySummaryRow) {
	pdf.SetFont("Inter", "B", 9.5)
	pdf.SetTextColor(15, 23, 42)
	pdf.CellFormat(186, 6, "Category Spend Breakdown", "", 1, "L", false, 0, "")

	pdf.SetFillColor(30, 41, 59)
	pdf.SetTextColor(255, 255, 255)
	pdf.SetFont("Inter", "B", 8)
	pdf.CellFormat(86, 6, " Category", "", 0, "L", true, 0, "")
	pdf.CellFormat(24, 6, "Transactions", "", 0, "R", true, 0, "")
	pdf.CellFormat(48, 6, "Your Net Spend", "", 0, "R", true, 0, "")
	pdf.CellFormat(28, 6, "% Share ", "", 1, "R", true, 0, "")

	pdf.SetFont("Inter", "", 8)
	limit := len(cats)
	if limit > 12 {
		limit = 12 // Keep summary compact before main ledger
	}
	for i := 0; i < limit; i++ {
		c := cats[i]
		if i%2 == 1 {
			pdf.SetFillColor(248, 250, 252)
		} else {
			pdf.SetFillColor(255, 255, 255)
		}
		pdf.SetTextColor(15, 23, 42)
		pdf.CellFormat(86, 5.5, " "+SanitizePDFText(c.CategoryName, 42), "B", 0, "L", true, 0, "")
		pdf.CellFormat(24, 5.5, fmt.Sprintf("%d", c.TxCount), "B", 0, "R", true, 0, "")
		pdf.CellFormat(48, 5.5, FormatINR(c.NetSpendPaise), "B", 0, "R", true, 0, "")
		pdf.CellFormat(28, 5.5, fmt.Sprintf("%.1f%% ", c.SharePercent), "B", 1, "R", true, 0, "")
	}
	pdf.Ln(5)
}

func renderPDFTransactionTable(pdf *fpdf.Fpdf, rows []StatementRow) {
	pdf.SetFont("Inter", "B", 9.5)
	pdf.SetTextColor(15, 23, 42)
	pdf.CellFormat(186, 6, fmt.Sprintf("Transaction Ledger (%d entries)", len(rows)), "", 1, "L", false, 0, "")

	drawHeader := func() {
		pdf.SetFillColor(30, 41, 59)
		pdf.SetTextColor(255, 255, 255)
		pdf.SetFont("Inter", "B", 7.8)
		pdf.CellFormat(22, 6.5, " Date", "", 0, "L", true, 0, "")
		pdf.CellFormat(56, 6.5, " Description", "", 0, "L", true, 0, "")
		pdf.CellFormat(28, 6.5, " Category", "", 0, "L", true, 0, "")
		pdf.CellFormat(28, 6.5, " Account", "", 0, "L", true, 0, "")
		pdf.CellFormat(28, 6.5, "Debit / Credit", "", 0, "R", true, 0, "")
		pdf.CellFormat(24, 6.5, "Net Spend ", "", 1, "R", true, 0, "")
	}

	drawHeader()
	pdf.SetDrawColor(226, 232, 240)

	for i, row := range rows {
		descText := SanitizePDFText(row.Description, 46)
		if row.Tag != "" {
			descText = fmt.Sprintf("%s [%s]", SanitizePDFText(row.Description, 34), row.Tag)
		}
		if row.ReferenceAndNotes != "" {
			descText = fmt.Sprintf("%s\n%s", descText, SanitizePDFText(row.ReferenceAndNotes, MaxPDFNoteLen))
		}

		lines := pdf.SplitLines([]byte(descText), 54)
		rowHeight := float64(len(lines)) * 4.2
		if rowHeight < 6.0 {
			rowHeight = 6.0
		} else {
			rowHeight += 1.5
		}

		// Repeat header on page break
		_, pageH := pdf.GetPageSize()
		if pdf.GetY()+rowHeight > pageH-18 {
			pdf.AddPage()
			drawHeader()
		}

		yStart := pdf.GetY()
		fill := i%2 == 1
		if fill {
			pdf.SetFillColor(248, 250, 252)
		} else {
			pdf.SetFillColor(255, 255, 255)
		}
		pdf.Rect(12, yStart, 186, rowHeight, "F")

		pdf.SetTextColor(51, 65, 85)
		pdf.SetFont("Inter", "", 7.5)
		pdf.SetXY(12, yStart+0.8)
		pdf.CellFormat(22, 4.5, " "+FormatDateDDMMMYYYY(row.Date), "", 0, "L", false, 0, "")

		// Multi-line description
		pdf.SetXY(34, yStart+0.8)
		pdf.SetTextColor(15, 23, 42)
		pdf.MultiCell(56, 4.0, descText, "", "L", false)

		pdf.SetXY(90, yStart+0.8)
		pdf.SetTextColor(71, 85, 105)
		pdf.CellFormat(28, 4.5, SanitizePDFText(row.CategoryName, 18), "", 0, "L", false, 0, "")

		pdf.SetXY(118, yStart+0.8)
		pdf.CellFormat(28, 4.5, SanitizePDFText(row.AccountLabel, 18), "", 0, "L", false, 0, "")

		// Debit or Credit presentation
		pdf.SetXY(146, yStart+0.8)
		pdf.SetFont("Inter", "B", 7.8)
		if row.ReceivedCreditPaise > 0 {
			pdf.SetTextColor(5, 150, 105)
			pdf.CellFormat(28, 4.5, "+"+FormatINR(row.ReceivedCreditPaise), "", 0, "R", false, 0, "")
		} else if row.PaidDebitedPaise > 0 {
			pdf.SetTextColor(185, 28, 28)
			pdf.CellFormat(28, 4.5, "-"+FormatINR(row.PaidDebitedPaise), "", 0, "R", false, 0, "")
		} else {
			pdf.SetTextColor(100, 116, 139)
			pdf.CellFormat(28, 4.5, "₹0.00", "", 0, "R", false, 0, "")
		}

		pdf.SetXY(174, yStart+0.8)
		pdf.SetFont("Inter", "", 7.8)
		pdf.SetTextColor(15, 23, 42)
		pdf.CellFormat(24, 4.5, FormatINR(row.NetSpendPaise)+" ", "", 0, "R", false, 0, "")

		pdf.SetY(yStart + rowHeight)
		pdf.Line(12, yStart+rowHeight, 198, yStart+rowHeight)
	}
}

func renderPDFSharedBalances(pdf *fpdf.Fpdf, splits []SharedBalanceRow) {
	pdf.Ln(6)
	_, pageH := pdf.GetPageSize()
	if pdf.GetY() > pageH-40 {
		pdf.AddPage()
	}

	pdf.SetFont("Inter", "B", 9.5)
	pdf.SetTextColor(15, 23, 42)
	pdf.CellFormat(186, 6, fmt.Sprintf("Shared Balances Ledger (%d entries)", len(splits)), "", 1, "L", false, 0, "")

	pdf.SetFillColor(30, 41, 59)
	pdf.SetTextColor(255, 255, 255)
	pdf.SetFont("Inter", "B", 7.8)
	pdf.CellFormat(22, 6, " Date", "", 0, "L", true, 0, "")
	pdf.CellFormat(34, 6, " Person", "", 0, "L", true, 0, "")
	pdf.CellFormat(50, 6, " Description", "", 0, "L", true, 0, "")
	pdf.CellFormat(28, 6, "Owed / Owe", "", 0, "R", true, 0, "")
	pdf.CellFormat(28, 6, "Pending", "", 0, "R", true, 0, "")
	pdf.CellFormat(24, 6, "Status ", "", 1, "R", true, 0, "")

	pdf.SetFont("Inter", "", 7.8)
	for i, sb := range splits {
		if i%2 == 1 {
			pdf.SetFillColor(248, 250, 252)
		} else {
			pdf.SetFillColor(255, 255, 255)
		}
		pdf.SetTextColor(15, 23, 42)
		pdf.CellFormat(22, 5.5, " "+FormatDateDDMMMYYYY(sb.Date), "B", 0, "L", true, 0, "")
		pdf.CellFormat(34, 5.5, " "+SanitizePDFText(sb.PersonName, 20), "B", 0, "L", true, 0, "")
		pdf.CellFormat(50, 5.5, " "+SanitizePDFText(sb.Description, 28), "B", 0, "L", true, 0, "")

		amtLabel := FormatINR(sb.TheyOweYouPaise) + " (Get)"
		if sb.YouOwePaise > 0 {
			amtLabel = FormatINR(sb.YouOwePaise) + " (Owe)"
		}
		pdf.CellFormat(28, 5.5, amtLabel, "B", 0, "R", true, 0, "")
		pdf.CellFormat(28, 5.5, FormatINR(sb.PendingPaise), "B", 0, "R", true, 0, "")
		pdf.CellFormat(24, 5.5, sb.Status+" ", "B", 1, "R", true, 0, "")
	}
}
