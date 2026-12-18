package app.sepzok.plugin.compositioninput

import android.content.Context
import android.content.SharedPreferences

/** Native prefs the IME can read without WebView localStorage. */
object SpeechImePrefs {
    private const val PREFS = "pocket_speech_ime"
    private const val KEY_ASR_PACK = "asrPackId"
    private const val KEY_PRESENCE = "presenceLevel"
    private const val KEY_PRESENCE_CEIL = "presenceCeil"
    private const val KEY_TITLE = "title"
    private const val KEY_HOLD = "holdLabel"
    private const val KEY_READY = "readyHint"
    private const val KEY_SECRET_PAD = "secretPad"
    private const val KEY_KEY_SOUND = "keySound"
    private const val KEY_KEY_HAPTICS = "keyHaptics"

    fun preferredAsrPackId(context: Context): String =
        prefs(context).getString(KEY_ASR_PACK, "")?.trim().orEmpty()

    fun presenceLevel(context: Context): Int =
        clampImePresenceLevel(
            prefs(context).getInt(KEY_PRESENCE, imePresenceLevelDefault()),
        )

    fun presenceCeil(context: Context): Int =
        clampImePresenceCeil(
            prefs(context).getInt(KEY_PRESENCE_CEIL, imePresenceCeilDefault()),
        )

    fun title(context: Context): String =
        SpeechImeProfile.sanitizeLabel(
            prefs(context).getString(KEY_TITLE, ""),
            SpeechImeProfile.TITLE_MAX,
        )

    fun holdLabel(context: Context): String =
        SpeechImeProfile.sanitizeLabel(
            prefs(context).getString(KEY_HOLD, ""),
            SpeechImeProfile.HOLD_MAX,
        )

    fun secretPad(context: Context): Boolean =
        prefs(context).getBoolean(KEY_SECRET_PAD, true)

    fun keySound(context: Context): Boolean =
        prefs(context).getBoolean(KEY_KEY_SOUND, true)

    fun keyHaptics(context: Context): Boolean =
        prefs(context).getBoolean(KEY_KEY_HAPTICS, true)

    fun readyHint(context: Context): String =
        SpeechImeProfile.sanitizeLabel(
            prefs(context).getString(KEY_READY, ""),
            SpeechImeProfile.HINT_MAX,
        )

    fun savePreferredAsrPackId(context: Context, packId: String?) {
        val id = packId?.trim().orEmpty()
        val editor = prefs(context).edit()
        if (id.isEmpty() || !SpeechImePacks.isOnDeviceAsr(id)) {
            editor.remove(KEY_ASR_PACK)
        } else {
            editor.putString(KEY_ASR_PACK, id)
        }
        editor.apply()
    }

    fun savePresenceLevel(context: Context, level: Int) {
        prefs(context)
            .edit()
            .putInt(KEY_PRESENCE, clampImePresenceLevel(level))
            .apply()
    }

    fun savePresenceCeil(context: Context, level: Int) {
        prefs(context)
            .edit()
            .putInt(KEY_PRESENCE_CEIL, clampImePresenceCeil(level))
            .apply()
    }

    fun saveTitle(context: Context, value: String?) {
        saveLabel(context, KEY_TITLE, value, SpeechImeProfile.TITLE_MAX)
    }

    fun saveHoldLabel(context: Context, value: String?) {
        saveLabel(context, KEY_HOLD, value, SpeechImeProfile.HOLD_MAX)
    }

    fun saveReadyHint(context: Context, value: String?) {
        saveLabel(context, KEY_READY, value, SpeechImeProfile.HINT_MAX)
    }

    fun saveSecretPad(context: Context, on: Boolean) {
        prefs(context).edit().putBoolean(KEY_SECRET_PAD, on).apply()
    }

    fun saveKeySound(context: Context, on: Boolean) {
        prefs(context).edit().putBoolean(KEY_KEY_SOUND, on).apply()
    }

    fun saveKeyHaptics(context: Context, on: Boolean) {
        prefs(context).edit().putBoolean(KEY_KEY_HAPTICS, on).apply()
    }

    fun clearProfile(context: Context) {
        prefs(context)
            .edit()
            .remove(KEY_TITLE)
            .remove(KEY_HOLD)
            .remove(KEY_READY)
            .apply()
    }

    fun registerListener(
        context: Context,
        listener: SharedPreferences.OnSharedPreferenceChangeListener,
    ) {
        prefs(context).registerOnSharedPreferenceChangeListener(listener)
    }

    fun unregisterListener(
        context: Context,
        listener: SharedPreferences.OnSharedPreferenceChangeListener,
    ) {
        prefs(context).unregisterOnSharedPreferenceChangeListener(listener)
    }

    private fun saveLabel(
        context: Context,
        key: String,
        value: String?,
        maxLen: Int,
    ) {
        val text = SpeechImeProfile.sanitizeLabel(value, maxLen)
        val editor = prefs(context).edit()
        if (text.isEmpty()) editor.remove(key) else editor.putString(key, text)
        editor.apply()
    }

    internal fun prefsForStore(context: Context) = prefs(context)

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
