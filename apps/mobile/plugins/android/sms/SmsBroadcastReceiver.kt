package __PACKAGE_NAME__.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

class SmsBroadcastReceiver : BroadcastReceiver() {

  override fun onReceive(context: Context?, intent: Intent?) {
    if (context == null || intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) {
      return
    }

    val store = SecureSmsConfigStore.getInstance(context)
    if (!store.isEnabled() || !store.hasIngestKey() || store.getApiBaseUrl().isEmpty()) {
      return
    }

    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
    if (messages.isNullOrEmpty()) {
      return
    }

    val fullBody = messages.joinToString(separator = "") { it.displayMessageBody ?: "" }
      .take(1000)
      .trim()

    if (!SmsFilter.isLikelyFinancialTransaction(fullBody)) {
      return
    }

    val sender = (messages[0]?.displayOriginatingAddress ?: "SMS-CAPTURE")
      .replace(Regex("[\\r\\n\\t]+"), " ")
      .take(40)
      .trim()
      .ifEmpty { "SMS-CAPTURE" }

    val timestampMillis = messages[0]?.timestampMillis?.takeIf { it > 0L }
      ?: System.currentTimeMillis()
    val timestampIso = formatUtcIso(timestampMillis)
    val timestampBucket = timestampMillis / 1000L
    val idempotencyKey = "bg_${sha256Hex("$sender|$timestampBucket|$fullBody").take(32)}"

    val workData = Data.Builder()
      .putString(SmsSyncWorker.KEY_SENDER, sender)
      .putString(SmsSyncWorker.KEY_BODY, fullBody)
      .putString(SmsSyncWorker.KEY_TIMESTAMP_ISO, timestampIso)
      .putString(SmsSyncWorker.KEY_IDEMPOTENCY_KEY, idempotencyKey)
      .build()

    val constraints = Constraints.Builder()
      .setRequiredNetworkType(NetworkType.CONNECTED)
      .build()

    val workRequest = OneTimeWorkRequestBuilder<SmsSyncWorker>()
      .setInputData(workData)
      .setConstraints(constraints)
      .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
      .build()

    store.incrementQueueCount()
    WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
      "sms_ingest_$idempotencyKey",
      ExistingWorkPolicy.KEEP,
      workRequest
    )
  }

  private fun formatUtcIso(millis: Long): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date(millis))
  }

  private fun sha256Hex(input: String): String {
    val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
    return digest.joinToString("") { "%02x".format(it) }
  }
}
