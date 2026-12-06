package __PACKAGE_NAME__.sms

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class SecureSmsConfigStore private constructor(context: Context) {

  private val prefs: SharedPreferences = createEncryptedPrefs(context.applicationContext)

  @Synchronized
  fun setConfig(enabled: Boolean, apiBaseUrl: String, ingestKey: String) {
    prefs.edit()
      .putBoolean(KEY_ENABLED, enabled)
      .putString(KEY_API_BASE_URL, apiBaseUrl.trimEnd('/'))
      .putString(KEY_INGEST_KEY, ingestKey.trim())
      .apply()
  }

  @Synchronized
  fun clearConfig() {
    prefs.edit()
      .putBoolean(KEY_ENABLED, false)
      .remove(KEY_INGEST_KEY)
      .putInt(KEY_QUEUE_COUNT, 0)
      .apply()
  }

  fun isEnabled(): Boolean = prefs.getBoolean(KEY_ENABLED, false)

  fun getApiBaseUrl(): String = prefs.getString(KEY_API_BASE_URL, "") ?: ""

  fun getIngestKey(): String = prefs.getString(KEY_INGEST_KEY, "") ?: ""

  fun hasIngestKey(): Boolean = getIngestKey().isNotEmpty()

  @Synchronized
  fun incrementQueueCount() {
    val current = prefs.getInt(KEY_QUEUE_COUNT, 0)
    prefs.edit().putInt(KEY_QUEUE_COUNT, current + 1).apply()
  }

  @Synchronized
  fun decrementQueueCount() {
    val current = prefs.getInt(KEY_QUEUE_COUNT, 0)
    prefs.edit().putInt(KEY_QUEUE_COUNT, maxOf(0, current - 1)).apply()
  }

  fun getQueueCount(): Int = prefs.getInt(KEY_QUEUE_COUNT, 0)

  @Synchronized
  fun markCapturedNow() {
    prefs.edit().putLong(KEY_LAST_CAPTURED_AT, System.currentTimeMillis()).apply()
  }

  fun getLastCapturedAt(): Long = prefs.getLong(KEY_LAST_CAPTURED_AT, 0L)

  companion object {
    private const val PREFS_NAME = "ft_sms_capture_secure_prefs"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_API_BASE_URL = "api_base_url"
    private const val KEY_INGEST_KEY = "ingest_key"
    private const val KEY_QUEUE_COUNT = "queue_count"
    private const val KEY_LAST_CAPTURED_AT = "last_captured_at"

    @Volatile
    private var instance: SecureSmsConfigStore? = null

    fun getInstance(context: Context): SecureSmsConfigStore {
      return instance ?: synchronized(this) {
        instance ?: SecureSmsConfigStore(context).also { instance = it }
      }
    }

    private fun createEncryptedPrefs(context: Context): SharedPreferences {
      return try {
        buildEncryptedPrefs(context)
      } catch (_: Exception) {
        // Recover cleanly if Android Keystore key becomes invalidated after backup restore
        context.deleteSharedPreferences(PREFS_NAME)
        buildEncryptedPrefs(context)
      }
    }

    private fun buildEncryptedPrefs(context: Context): SharedPreferences {
      val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

      return EncryptedSharedPreferences.create(
        context,
        PREFS_NAME,
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
      )
    }
  }
}
