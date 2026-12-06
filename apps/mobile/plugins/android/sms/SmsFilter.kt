package __PACKAGE_NAME__.sms

object SmsFilter {
  private const val MAX_BODY_CHARS = 1000

  private val OTP_REGEX = Regex(
    "\\b(?:otp|one\\s*time\\s*password|verification\\s*code|cvv|do\\s+not\\s+share)\\b",
    RegexOption.IGNORE_CASE
  )
  private val DUE_REGEX = Regex(
    "\\b(?:bill\\s+due|payment\\s+due|due\\s+on|minimum\\s+due|total\\s+due|will\\s+be\\s+debited|auto\\s*-?\\s*pay\\s+reminder|upcoming\\s+mandate|collect\\s+request)\\b",
    RegexOption.IGNORE_CASE
  )
  private val FAILED_REGEX = Regex(
    "\\b(?:failed|declined|unsuccessful|could\\s+not\\s+be\\s+processed|insufficient\\s+(?:funds|balance)|rejected)\\b",
    RegexOption.IGNORE_CASE
  )
  private val REFUND_REGEX = Regex(
    "\\b(?:refund|refunded|reversal|reversed|chargeback)\\b",
    RegexOption.IGNORE_CASE
  )
  private val AMOUNT_REGEX = Regex(
    "(?:Rs\\.?|INR|₹)\\s*[0-9,]+(?:\\.[0-9]{1,4})?",
    RegexOption.IGNORE_CASE
  )
  private val TX_ACTION_REGEX = Regex(
    "\\b(?:debited|credited|spent|paid|withdrawn|received|deposited|refund|refunded|sent|deducted|transferred)\\b",
    RegexOption.IGNORE_CASE
  )

  fun isLikelyFinancialTransaction(rawBody: String?): Boolean {
    if (rawBody.isNullOrBlank()) return false
    val bounded = rawBody.take(MAX_BODY_CHARS).trim()
    if (bounded.length < 15) return false

    // Strict non-transaction rejection (OTPs and personal texts never leave device)
    if (OTP_REGEX.containsMatchIn(bounded)) return false
    if (DUE_REGEX.containsMatchIn(bounded)) return false

    val isRefund = REFUND_REGEX.containsMatchIn(bounded)
    if (FAILED_REGEX.containsMatchIn(bounded) && !isRefund) return false

    return AMOUNT_REGEX.containsMatchIn(bounded) && TX_ACTION_REGEX.containsMatchIn(bounded)
  }
}
