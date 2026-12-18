package app.sepzok.plugin.compositioninput

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.inputmethod.InputConnection
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Live InputConnection for pocket.ime while the IME panel is showing. */
object ImeInputGate {
    private val main = Handler(Looper.getMainLooper())

    data class Surrounding(
        val before: String,
        val after: String,
        val selected: String,
    )

    @Volatile
    var active: Boolean = false
        private set

    @Volatile
    var secret: Boolean = false
        private set

    @Volatile
    var inputType: Int = 0
        private set

    @Volatile
    private var connection: InputConnection? = null

    fun bind(ic: InputConnection?, secretField: Boolean, type: Int) {
        connection = ic
        secret = secretField
        inputType = type
        active = ic != null
    }

    fun unbind() {
        connection = null
        active = false
        secret = false
        inputType = 0
    }

    fun commitText(text: String): Boolean {
        if (secret || text.isEmpty()) return false
        return onConnection { ic ->
            ic.commitText(text, 1)
            true
        }
    }

    fun deleteBackward(count: Int): Boolean {
        if (secret) return false
        val n = count.coerceIn(1, 512)
        return onConnection { ic ->
            ic.deleteSurroundingText(n, 0)
            true
        }
    }

    fun surrounding(before: Int, after: Int): Surrounding? {
        if (secret) return null
        val beforeN = before.coerceIn(0, 512)
        val afterN = after.coerceIn(0, 512)
        return onConnectionValue { ic ->
            Surrounding(
                before = ic.getTextBeforeCursor(beforeN, 0)?.toString().orEmpty(),
                after = ic.getTextAfterCursor(afterN, 0)?.toString().orEmpty(),
                selected = ic.getSelectedText(0)?.toString().orEmpty(),
            )
        }
    }

    fun setComposingText(text: String, cursor: Int): Boolean {
        if (secret || text.isEmpty()) return false
        return onConnection { ic ->
            ic.setComposingText(text, cursor.coerceIn(1, text.length.coerceAtLeast(1)))
            true
        }
    }

    fun finishComposing(): Boolean {
        if (secret) return false
        return onConnection { ic ->
            ic.finishComposingText()
            true
        }
    }

    fun clearComposing(): Boolean {
        if (secret) return false
        return onConnection { ic ->
            ic.commitText("", 1)
            true
        }
    }

    fun sendKey(keyCode: Int, action: String): Boolean {
        if (secret && keyCode != KeyEvent.KEYCODE_BACK) return false
        if (keyCode <= 0) return false
        return onConnection { ic ->
            val now = SystemClock.uptimeMillis()
            when (action) {
                "down" -> ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
                "up" -> ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
                else -> {
                    ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
                    ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
                }
            }
            true
        }
    }

    fun resolveKeyCode(raw: Any?): Int {
        if (raw is Number && raw.toInt() > 0) return raw.toInt()
        val token = raw?.toString()?.trim().orEmpty()
        if (token.isEmpty()) return 0
        token.toIntOrNull()?.let { if (it > 0) return it }
        return when (token.uppercase()) {
            "DEL", "DELETE", "BACKSPACE" -> KeyEvent.KEYCODE_DEL
            "ENTER", "RETURN" -> KeyEvent.KEYCODE_ENTER
            "SPACE" -> KeyEvent.KEYCODE_SPACE
            "BACK" -> KeyEvent.KEYCODE_BACK
            else -> 0
        }
    }

    private fun onConnection(block: (InputConnection) -> Boolean): Boolean =
        onConnectionValue(block) == true

    private fun <T> onConnectionValue(block: (InputConnection) -> T): T? {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            val ic = connection ?: return null
            return try {
                block(ic)
            } catch (_: Throwable) {
                null
            }
        }
        val latch = CountDownLatch(1)
        var out: T? = null
        main.post {
            try {
                val ic = connection
                if (ic != null) out = block(ic)
            } catch (_: Throwable) {
                out = null
            } finally {
                latch.countDown()
            }
        }
        latch.await(1, TimeUnit.SECONDS)
        return out
    }
}
