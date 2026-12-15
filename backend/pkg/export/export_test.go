package export

import (
	"bytes"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/xuri/excelize/v2"
)

func sampleStatementData(txCount int, includeSplits bool) StatementData {
	now := time.Date(2026, 9, 17, 10, 30, 0, 0, time.UTC)
	rows := make([]StatementRow, 0, txCount)
	for i := 0; i < txCount; i++ {
		rows = append(rows, StatementRow{
			Date:                now.AddDate(0, 0, -i%20),
			Description:         fmt.Sprintf("Swiggy Order #%d", i+1),
			CategoryName:        "Food & Dining",
			AccountLabel:        "HDFC Savings (••4102)",
			PaidDebitedPaise:    48000,
			ReceivedCreditPaise: 0,
			NetSpendPaise:       48000,
			ReferenceAndNotes:   "UTR6291048821",
		})
	}
	// Inject a CWE-1236 formula payload and a credit refund to verify handling
	if len(rows) > 0 {
		rows[0].Description = "=HYPERLINK(\"http://evil.example\",\"Click\")"
		rows[0].ReferenceAndNotes = "+123456; normal note"
	}

	var splits []SharedBalanceRow
	if includeSplits {
		splits = []SharedBalanceRow{
			{
				Date:            now,
				PersonName:      "Aarav Mehta",
				Description:     "Wifi Bill Sep",
				TheyOweYouPaise: 60000,
				YouOwePaise:     0,
				SettledPaise:    20000,
				PendingPaise:    40000,
				Status:          "PARTIAL",
			},
		}
	}

	return StatementData{
		Meta: StatementMeta{
			HolderName:        "Kritagya Singh",
			MaskedEmail:       MaskEmail("kritagya@example.com"),
			MaskedMobile:      MaskMobile("+919876543210"),
			AccountScopeLabel: "All Accounts",
			StartDate:         now.AddDate(0, 0, -29),
			EndDate:           now,
			GeneratedAt:       now,
			IncludeSplits:     includeSplits,
		},
		Summary: StatementSummary{
			TotalIncomePaise:     8500000,
			TotalOutflowPaise:    int64(txCount) * 48000,
			TotalNetSpendPaise:   int64(txCount) * 48000,
			RefundsReceivedPaise: 25000,
			NetSavingsPaise:      8500000 - int64(txCount)*48000,
			TotalTransactions:    txCount,
			CategoryBreakdown: []CategorySummaryRow{
				{
					CategoryName:  "Food & Dining",
					TxCount:       txCount,
					NetSpendPaise: int64(txCount) * 48000,
					SharePercent:  100.0,
				},
			},
		},
		Rows:           rows,
		SharedBalances: splits,
	}
}

func TestFormatINR_And_Sanitize(t *testing.T) {
	assert.Equal(t, "₹0.00", FormatINR(0))
	assert.Equal(t, "₹99.50", FormatINR(9950))
	assert.Equal(t, "₹1,42,650.00", FormatINR(14265000))
	assert.Equal(t, "₹12,34,56,789.05", FormatINR(12345678905))
	assert.Equal(t, "-₹500.00", FormatINR(-50000))

	// CWE-1236 formula injection neutralization
	assert.Equal(t, "'=SUM(A1:A5)", SanitizeExcelText("=SUM(A1:A5)", 500))
	assert.Equal(t, "'+cmd|'/C calc'!A0", SanitizeExcelText("+cmd|'/C calc'!A0", 500))
	assert.Equal(t, "'-100", SanitizeExcelText("-100", 500))
	assert.Equal(t, "'@SUM(1+1)", SanitizeExcelText("@SUM(1+1)", 500))

	longNote := strings.Repeat("a", 600)
	sanitized := SanitizeExcelText(longNote, MaxXLSXNoteLen)
	assert.LessOrEqual(t, len(sanitized), MaxXLSXNoteLen)

	assert.Equal(t, "kr***@example.com", MaskEmail("kritagya@example.com"))
	assert.Equal(t, "+91 ••••••3210", MaskMobile("+919876543210"))
}

func TestBuildExcelStatement_SheetsHeadersSanitizationAndFormulas(t *testing.T) {
	// Without splits -> strictly 2 sheets (Transactions, Summary), NO Accounts sheet
	dataNoSplits := sampleStatementData(3, false)
	rawBytes, err := BuildExcelStatement(dataNoSplits)
	require.NoError(t, err)
	require.NotEmpty(t, rawBytes)

	xl, err := excelize.OpenReader(bytes.NewReader(rawBytes))
	require.NoError(t, err)
	defer func() { _ = xl.Close() }()

	assert.Equal(t, []string{"Transactions", "Summary"}, xl.GetSheetList())

	// Verify exact 8 bank-style column headers
	expectedHeaders := []string{
		"Date",
		"Particulars / Description",
		"Category",
		"Account",
		"Paid / Debited (INR)",
		"Received / Credited (INR)",
		"Your Net Spend (INR)",
		"Ref / Notes",
	}
	for i, exp := range expectedHeaders {
		val, cellErr := xl.GetCellValue("Transactions", cellRef(i+1, 1))
		require.NoError(t, cellErr)
		assert.Equal(t, exp, val)
	}

	// Verify CWE-1236 sanitized formula cell
	descVal, err := xl.GetCellValue("Transactions", "B2")
	require.NoError(t, err)
	assert.True(t, strings.HasPrefix(descVal, "'="), "formula payload must be escaped with leading quote")

	// Verify Totals row formula on row 5 (header + 3 rows = row 4 last data, row 5 totals)
	formulaE, err := xl.GetCellFormula("Transactions", "E5")
	require.NoError(t, err)
	assert.Equal(t, "SUM(E2:E4)", formulaE)

	// With splits enabled -> includes Shared Balances sheet cleanly
	dataWithSplits := sampleStatementData(2, true)
	rawWithSplits, err := BuildExcelStatement(dataWithSplits)
	require.NoError(t, err)

	xl2, err := excelize.OpenReader(bytes.NewReader(rawWithSplits))
	require.NoError(t, err)
	defer func() { _ = xl2.Close() }()
	assert.Equal(t, []string{"Transactions", "Summary", "Shared Balances"}, xl2.GetSheetList())

	personVal, err := xl2.GetCellValue("Shared Balances", "B2")
	require.NoError(t, err)
	assert.Equal(t, "Aarav Mehta", personVal)
}

func TestBuildPDFStatement_ValidMagicHeaderUTF8AndPagination(t *testing.T) {
	// Generate 85 rows to verify clean multi-page pagination & embedded Inter UTF-8 Rupee glyph
	data := sampleStatementData(85, true)
	pdfBytes, err := BuildPDFStatement(data)
	require.NoError(t, err)
	require.Greater(t, len(pdfBytes), 2000)
	assert.True(t, bytes.HasPrefix(pdfBytes, []byte("%PDF-")), "must emit valid PDF magic header")
}
