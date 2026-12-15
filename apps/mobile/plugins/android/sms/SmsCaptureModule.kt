package __PACKAGE_NAME__.sms

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class SmsCaptureModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "SmsCaptureModule"

  @ReactMethod
  fun setConfig(enabled: Boolean, apiBaseUrl: String, ingestKey: String, promise: Promise) {
    try {
      val store = SecureSmsConfigStore.getInstance(reactApplicationContext)
      store.setConfig(enabled, apiBaseUrl, ingestKey)
      promise.resolve(null)
    } catch (err: Exception) {
      promise.reject("SMS_CONFIG_ERROR", err.message ?: "Failed to save SMS capture config", err)
    }
  }

  @ReactMethod
  fun clearConfig(promise: Promise) {
    try {
      val store = SecureSmsConfigStore.getInstance(reactApplicationContext)
      store.clearConfig()
      promise.resolve(null)
    } catch (err: Exception) {
      promise.reject("SMS_CLEAR_ERROR", err.message ?: "Failed to clear SMS capture config", err)
    }
  }

  @ReactMethod
  fun getStatus(promise: Promise) {
    try {
      val store = SecureSmsConfigStore.getInstance(reactApplicationContext)
      val map = Arguments.createMap().apply {
        putBoolean("enabled", store.isEnabled())
        putBoolean("hasIngestKey", store.hasIngestKey())
        putInt("queueCount", store.getQueueCount())
        putDouble("lastCapturedAt", store.getLastCapturedAt().toDouble())
      }
      promise.resolve(map)
    } catch (err: Exception) {
      promise.reject("SMS_STATUS_ERROR", err.message ?: "Failed to inspect SMS capture status", err)
    }
  }
}
