package app.sepzok.runtime

import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.util.Base64

private const val SHORT_LABEL_MAX = 25
private const val LONG_LABEL_MAX = 100
/** Raw base64 length cap for pin-shortcut PNG (~512KB). */
private const val MAX_SHORTCUT_ICON_BASE64 = 512 * 1024
private const val MAX_SHORTCUT_ICON_BYTES = 384 * 1024

fun MainActivity.canPinShortcut(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val sm = getSystemService(ShortcutManager::class.java) ?: return false
    return sm.isRequestPinShortcutSupported
}

fun MainActivity.pinnedShortcutId(appId: String): String = "pocket-app-$appId"

fun MainActivity.isShortcutPinned(appId: String): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val id = appId.trim()
    if (id.isEmpty()) return false
    val sm = getSystemService(ShortcutManager::class.java) ?: return false
    val shortcutId = pinnedShortcutId(id)
    return sm.pinnedShortcuts.any { it.id == shortcutId }
}

fun MainActivity.requestPinShortcut(appId: String, label: String, iconPngBase64: String? = null) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val sm = getSystemService(ShortcutManager::class.java) ?: return
    if (!sm.isRequestPinShortcutSupported) return

    val uri = Uri.parse("https://${MainActivity.ASSET_DOMAIN}/index.html")
        .buildUpon()
        .appendQueryParameter("open", appId)
        .build()

    val icon = decodeShortcutIcon(iconPngBase64)
        ?: Icon.createWithResource(this, R.mipmap.ic_launcher)

    val shortcut = ShortcutInfo.Builder(this, pinnedShortcutId(appId))
        .setShortLabel(label.take(SHORT_LABEL_MAX))
        .setLongLabel(label.take(LONG_LABEL_MAX))
        .setIcon(icon)
        .setIntent(
            Intent(this, MainActivity::class.java).apply {
                action = Intent.ACTION_VIEW
                data = uri
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
        )
        .build()

    try {
        sm.updateShortcuts(listOf(shortcut))
    } catch (_: Exception) {
        // Not yet pinned / not dynamic — ignore; requestPin still runs.
    }

    if (sm.pinnedShortcuts.any { it.id == shortcut.id }) return

    sm.requestPinShortcut(shortcut, null)
}

private fun decodeShortcutIcon(iconPngBase64: String?): Icon? {
    val raw = iconPngBase64?.trim().orEmpty()
    if (raw.isEmpty()) return null
    if (raw.length > MAX_SHORTCUT_ICON_BASE64) return null
    return try {
        val bytes = Base64.decode(raw, Base64.DEFAULT)
        if (bytes.isEmpty() || bytes.size > MAX_SHORTCUT_ICON_BYTES) return null
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        Icon.createWithBitmap(bitmap)
    } catch (_: Exception) {
        null
    }
}
