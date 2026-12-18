package app.sepzok.plugin

import android.os.Build

object DeviceEnvironment {
    fun isEmulator(
        product: String = Build.PRODUCT,
        hardware: String = Build.HARDWARE,
        model: String = Build.MODEL,
        fingerprint: String = Build.FINGERPRINT,
    ): Boolean {
        val blob = "$product $hardware $model $fingerprint".lowercase()
        return blob.contains("sdk_gphone") ||
            blob.contains("ranchu") ||
            blob.contains("goldfish") ||
            blob.contains("emulator") ||
            product.startsWith("sdk", ignoreCase = true)
    }
}
