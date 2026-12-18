package app.sepzok.plugin.compositioninput

import app.sepzok.plugin.compositioninput.R

/** Password pad stays cool gray. Everyday QWERTY uses Popal dough paint. */
object ImePadChrome {
    enum class Appearance {
        SECRET,
        EVERYDAY,
    }

    fun panelBg(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) {
            R.drawable.ime_qwerty_panel_bg
        } else {
            R.drawable.ime_panel_bg
        }

    fun letterKey(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) {
            R.drawable.ime_qwerty_key
        } else {
            R.drawable.ime_key
        }

    fun specialKey(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) {
            R.drawable.ime_qwerty_key_special
        } else {
            R.drawable.ime_key_special
        }

    fun enterKey(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) {
            R.drawable.ime_qwerty_key_enter
        } else {
            R.drawable.ime_key_enter
        }

    fun inkRes(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) R.color.ime_qwerty_ink else R.color.ime_secret_ink

    fun mutedRes(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) R.color.ime_qwerty_muted else R.color.ime_secret_muted

    fun enterInkRes(appearance: Appearance): Int =
        if (appearance == Appearance.EVERYDAY) {
            R.color.ime_qwerty_enter_ink
        } else {
            R.color.ime_secret_enter_ink
        }

    fun showsPopalMark(appearance: Appearance): Boolean = appearance == Appearance.EVERYDAY
}
