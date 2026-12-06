package __PACKAGE_NAME__.sms

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.io.BufferedReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class SmsSyncWorker(
  appContext: Context,
  params: WorkerParameters
) : Worker(appContext, params) {

  override fun doWork(): Result {
    val store = SecureSmsConfigStore.getInstance(applicationContext)
    if (!store.isEnabled() || !store.hasIngestKey() || store.getApiBaseUrl().isEmpty()) {
      store.decrementQueueCount()
      return Result.failure()
    }

    val sender = inputData.getString(KEY_SENDER) ?: "SMS-CAPTURE"
    val body = inputData.getString(KEY_BODY) ?: return Result.failure()
    val timestampIso = inputData.getString(KEY_TIMESTAMP_ISO) ?: ""
    val idempotencyKey = inputData.getString(KEY_IDEMPOTENCY_KEY) ?: ""

    var conn: HttpURLConnection? = null
    return try {
      val endpoint = URL("${store.getApiBaseUrl()}/api/v1/sms/ingest")
      conn = (endpoint.openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 10_000
        readTimeout = 15_000
        doOutput = true
        setRequestProperty("Content-Type", "application/json; charset=UTF-8")
        setRequestProperty("X-Ingest-Key", store.getIngestKey())
        if (idempotencyKey.isNotEmpty()) {
          setRequestProperty("Idempotency-Key", idempotencyKey)
        }
      }

      val payload = JSONObject().apply {
        put("sender", sender)
        put("body", body)
        put("mode", "auto")
        if (timestampIso.isNotEmpty()) {
          put("timestamp", timestampIso)
        }
      }

      OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
        writer.write(payload.toString())
        writer.flush()
      }

      val code = conn.responseCode
      when {
        code in 200..299 -> {
          val responseBody = try {
            conn.inputStream.bufferedReader().use(BufferedReader::readText)
          } catch (_: Exception) {
            ""
          }
          store.decrementQueueCount()
          store.markCapturedNow()
          postCapturedNotification(responseBody)
          Result.success()
        }
        code == 401 || code == 403 -> {
          // Key revoked or Auto-Detect disabled on server: stop local capture cleanly
          store.clearConfig()
          Result.failure()
        }
        code in 400..499 -> {
          // Duplicate or non-transaction alert rejected cleanly without retry loop
          store.decrementQueueCount()
          Result.success()
        }
        else -> {
          if (runAttemptCount < MAX_RETRIES) {
            Result.retry()
          } else {
            store.decrementQueueCount()
            Result.failure()
          }
        }
      }
    } catch (_: Exception) {
      if (runAttemptCount < MAX_RETRIES) {
        Result.retry()
      } else {
        store.decrementQueueCount()
        Result.failure()
      }
    } finally {
      conn?.disconnect()
    }
  }

  private fun postCapturedNotification(responseJson: String) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        applicationContext,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    ensureChannel()

    var merchant = "Merchant Transaction"
    var txType = "EXPENSE"
    try {
      val data = JSONObject(responseJson).optJSONObject("data")
      val parsedMerchant = data?.optString("merchant_name")?.trim()
      if (!parsedMerchant.isNullOrEmpty()) {
        merchant = parsedMerchant.take(48)
      }
      val parsedType = data?.optString("type")?.trim()
      if (!parsedType.isNullOrEmpty()) {
        txType = parsedType
      }
    } catch (_: Exception) {
      // Fall back to generic privacy-safe title
    }

    val title = when (txType) {
      "INCOME" -> "Income Recorded"
      "TRANSFER" -> "Transfer Recorded"
      else -> "Expense Recorded"
    }

    // Never expose raw SMS text, account masks, or balances on lock screen
    val contentText = "$merchant captured automatically. Tap to review."

    val tapIntent = Intent(
      Intent.ACTION_VIEW,
      Uri.parse("financetracker:///(tabs)/activity")
    ).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }

    val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val pendingIntent = PendingIntent.getActivity(applicationContext, 0, tapIntent, pendingFlags)

    val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle(title)
      .setContentText(contentText)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    NotificationManagerCompat.from(applicationContext).notify(
      (System.currentTimeMillis() % Int.MAX_VALUE).toInt(),
      notification
    )
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "Captured Transactions",
          NotificationManager.IMPORTANCE_HIGH
        )
        nm.createNotificationChannel(channel)
      }
    }
  }

  companion object {
    const val KEY_SENDER = "sender"
    const val KEY_BODY = "body"
    const val KEY_TIMESTAMP_ISO = "timestamp_iso"
    const val KEY_IDEMPOTENCY_KEY = "idempotency_key"
    private const val CHANNEL_ID = "finance-transactions"
    private const val MAX_RETRIES = 5
  }
}
