package app.sepzok.plugin.compositioninput

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.SoundEffectConstants
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import app.sepzok.plugin.compositioninput.R

/** Native password / PIN pad, or everyday QWERTY. Claimed documents never host this. */
class ImeSecretKeyboardView(
    context: Context,
) : LinearLayout(context) {
    interface Listener {
        fun onSecretChar(text: String)

        fun onSecretDelete()

        fun onSecretEnter()

        fun onSecretSwitch()

        fun onSecretSwitchLong()

        fun onSecretCompose(text: String)
    }

    var listener: Listener? = null

    private val main = Handler(Looper.getMainLooper())
    private val pointers = ImeKeyPointerTracker<View>()
    private var pin = false
    private var symbols = false
    private var shifted = false
    private var chinese = false
    private var appearance = ImePadChrome.Appearance.SECRET
    private var enterKind = ImeSecretKeys.EnterKind.DONE
    private var pinyinBound = false
    private var candidateHost: LinearLayout? = null
    private var candidateScroll: View? = null
    private var passTouchToChildren = false
    private var switchLongFired = false
    private val startSwitchLong =
        Runnable {
            switchLongFired = true
            flushPinyin()
            listener?.onSecretSwitchLong()
        }
    private val repeatDelete =
        object : Runnable {
            override fun run() {
                tapFeedback(withSound = false)
                onDeleteKey()
                main.postDelayed(this, DELETE_REPEAT_MS)
            }
        }

    init {
        orientation = VERTICAL
        isMotionEventSplittingEnabled = false
        setBackgroundResource(R.drawable.ime_panel_bg)
        val pad = dp(6)
        setPadding(pad, dp(8), pad, pad)
        layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
    }

    fun configure(
        pinField: Boolean,
        editorAction: Int = EditorInfo.IME_ACTION_DONE,
        reset: Boolean = false,
        appearance: ImePadChrome.Appearance = ImePadChrome.Appearance.SECRET,
    ) {
        val nextKind = ImeSecretKeys.enterKind(editorAction)
        val wasEveryday = this.appearance == ImePadChrome.Appearance.EVERYDAY && !pin
        val nowEveryday = appearance == ImePadChrome.Appearance.EVERYDAY && !pinField
        val needRebuild =
            reset ||
                pin != pinField ||
                nextKind != enterKind ||
                this.appearance != appearance ||
                childCount == 0
        pin = pinField
        enterKind = nextKind
        this.appearance = appearance
        if (reset) {
            symbols = false
            shifted = false
            clearPinyin()
        }
        chinese =
            when {
                !nowEveryday -> false
                reset || !wasEveryday -> true
                else -> chinese
            }
        if (!nowEveryday) clearPinyin()
        if (needRebuild) rebuild()
        else if (nowEveryday) renderCandidates()
    }

    /** Drop in-progress pinyin without committing it into the current field. */
    fun abandonCompose() {
        if (!pinyinBound || session().snap(updateCompose = false).composing.isEmpty()) return
        clearPinyin()
        listener?.onSecretCompose("")
        renderCandidates()
    }

    /** Commit the current pinyin (first candidate or raw) before leaving this pad. */
    fun flushCompose() {
        flushPinyin()
    }

    private fun rebuild() {
        resetPointers(unpress = false)
        removeAllViews()
        candidateHost = null
        candidateScroll = null
        setBackgroundResource(ImePadChrome.panelBg(appearance))
        if (showsPinyinBar()) addView(makeCandidateBar())
        val langToggle = appearance == ImePadChrome.Appearance.EVERYDAY && !pin
        val rows =
            when {
                pin -> ImeSecretKeys.pinRows()
                symbols -> ImeSecretKeys.symbolRows(langToggle)
                else -> ImeSecretKeys.letterRows(langToggle)
            }
        val keyH = if (pin) dp(52) else dp(46)
        for (row in rows) {
            val line = LinearLayout(context)
            line.orientation = HORIZONTAL
            line.gravity = Gravity.CENTER
            line.layoutParams =
                LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
                    topMargin = dp(4)
                }
            for (spec in row) {
                line.addView(makeKey(spec, keyH))
            }
            addView(line)
        }
        renderCandidates()
    }

    private fun makeKey(spec: ImeSecretKeys.Spec, keyH: Int): View {
        if (spec.kind == ImeSecretKeys.Kind.EMPTY) {
            val spacer = View(context)
            spacer.layoutParams = LinearLayout.LayoutParams(0, keyH, spec.weight)
            spacer.isClickable = false
            spacer.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
            return spacer
        }
        if (spec.kind == ImeSecretKeys.Kind.SPACE && ImePadChrome.showsPopalMark(appearance)) {
            return makeEverydaySpaceKey(spec, keyH)
        }
        val key = TextView(context)
        key.layoutParams =
            LinearLayout.LayoutParams(0, keyH, spec.weight).apply {
                marginStart = dp(2)
                marginEnd = dp(2)
            }
        key.gravity = Gravity.CENTER
        key.minHeight = keyH
        key.isFocusable = false
        key.isClickable = true
        key.tag = spec
        key.setSingleLine(true)
        key.setTextSize(TypedValue.COMPLEX_UNIT_SP, if (pin) 20f else 16f)
        applyKeyChrome(key, spec)
        bindA11yClick(key, spec)
        return key
    }

    private fun makeEverydaySpaceKey(spec: ImeSecretKeys.Spec, keyH: Int): View {
        val row = LinearLayout(context)
        row.orientation = HORIZONTAL
        row.gravity = Gravity.CENTER
        row.layoutParams =
            LinearLayout.LayoutParams(0, keyH, spec.weight).apply {
                marginStart = dp(2)
                marginEnd = dp(2)
            }
        row.setBackgroundResource(ImePadChrome.letterKey(appearance))
        row.isFocusable = false
        row.isClickable = true
        row.tag = spec
        row.contentDescription = context.getString(R.string.ime_key_space)
        val face = ImageView(context)
        val faceSize = dp(18)
        face.layoutParams =
            LinearLayout.LayoutParams(faceSize, faceSize).apply { marginEnd = dp(6) }
        face.setImageResource(R.drawable.ime_qwerty_popal)
        face.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
        val label = TextView(context)
        label.layoutParams =
            LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT)
        label.gravity = Gravity.CENTER
        label.isFocusable = false
        label.isClickable = false
        label.setSingleLine(true)
        label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
        label.setTextColor(context.getColor(ImePadChrome.mutedRes(appearance)))
        label.text = context.getString(R.string.ime_key_space)
        label.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
        row.addView(face)
        row.addView(label)
        bindA11yClick(row, spec)
        return row
    }

    private fun bindA11yClick(view: View, spec: ImeSecretKeys.Spec) {
        view.setOnClickListener {
            if (!pointers.isEmpty) return@setOnClickListener
            tapFeedback()
            if (spec.kind == ImeSecretKeys.Kind.DELETE) onDeleteKey()
            else onKey(spec)
        }
    }

    private val startRepeat =
        Runnable {
            repeatDelete.run()
        }

    private fun session(): ImePinyinSession {
        pinyinBound = true
        return ImePinyinGate.session(context)
    }

    private fun clearPinyin() {
        if (!pinyinBound) return
        session().clear()
        pinyinBound = false
    }

    private fun pinyinActive(): Boolean =
        appearance == ImePadChrome.Appearance.EVERYDAY && !pin && chinese && !symbols

    private fun showsPinyinBar(): Boolean =
        appearance == ImePadChrome.Appearance.EVERYDAY && !pin && chinese

    private fun onCharKey(spec: ImeSecretKeys.Spec) {
        val glyph = ImeSecretKeys.glyph(spec, shifted && !symbols && !pin)
        if (glyph.isEmpty()) return
        val letter = glyph[0]
        if (pinyinActive() && !shifted && glyph.length == 1 && letter.isLetter()) {
            val step = session().type(letter.toString())
            if (step != null) {
                listener?.onSecretCompose(step.composing)
                renderCandidates()
                return
            }
        }
        listener?.onSecretChar(glyph)
        if (shifted && !pin && !symbols) {
            shifted = false
            rebuild()
        }
    }

    private fun onSpaceKey() {
        if (showsPinyinBar() && composing().isNotEmpty()) {
            emitStep(session().finish())
            return
        }
        listener?.onSecretChar(" ")
    }

    private fun onEnterKey() {
        if (showsPinyinBar() && composing().isNotEmpty()) {
            emitStep(session().finish())
            return
        }
        listener?.onSecretEnter()
    }

    private fun onDeleteKey() {
        if (showsPinyinBar() && composing().isNotEmpty()) {
            val step = session().delete()
            listener?.onSecretCompose(step.composing)
            renderCandidates()
            return
        }
        listener?.onSecretDelete()
    }

    private fun composing(): String =
        if (pinyinBound) session().snap(updateCompose = false).composing else ""

    private fun flushPinyin() {
        if (composing().isEmpty()) return
        emitStep(session().finish())
    }

    private fun emitStep(step: ImePinyinSession.Step) {
        if (step.commit.isNotEmpty()) listener?.onSecretChar(step.commit)
        if (step.composing.isNotEmpty() || step.commit.isEmpty()) {
            listener?.onSecretCompose(step.composing)
        }
        renderCandidates()
    }

    private fun makeCandidateBar(): View {
        val scroll = HorizontalScrollView(context)
        scroll.layoutParams =
            LayoutParams(LayoutParams.MATCH_PARENT, dp(40)).apply { topMargin = dp(2) }
        scroll.isHorizontalScrollBarEnabled = false
        scroll.isFillViewport = true
        val row = LinearLayout(context)
        row.orientation = HORIZONTAL
        row.gravity = Gravity.CENTER_VERTICAL
        row.layoutParams =
            LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.MATCH_PARENT)
        scroll.addView(row)
        candidateHost = row
        candidateScroll = scroll
        return scroll
    }

    private fun renderCandidates() {
        val host = candidateHost ?: return
        host.removeAllViews()
        if (!showsPinyinBar()) return
        val snap = if (pinyinBound) session().snap(updateCompose = false) else null
        val items =
            if (snap == null || snap.composing.isEmpty()) {
                emptyList()
            } else {
                snap.candidates
            }
        for ((index, item) in items.withIndex()) {
            val chip = TextView(context)
            chip.layoutParams =
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    dp(36),
                ).apply {
                    marginStart = dp(4)
                    marginEnd = dp(4)
                }
            chip.gravity = Gravity.CENTER
            chip.minWidth = dp(40)
            chip.setPadding(dp(10), 0, dp(10), 0)
            chip.setSingleLine(true)
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            chip.setTextColor(context.getColor(ImePadChrome.inkRes(appearance)))
            chip.setBackgroundResource(ImePadChrome.letterKey(appearance))
            chip.text = item.word
            chip.contentDescription = item.word
            chip.isFocusable = false
            chip.isClickable = true
            chip.setOnClickListener {
                tapFeedback()
                emitStep(session().pick(index))
            }
            host.addView(chip)
        }
    }

    private fun onKey(spec: ImeSecretKeys.Spec) {
        when (spec.kind) {
            ImeSecretKeys.Kind.CHAR -> onCharKey(spec)
            ImeSecretKeys.Kind.SHIFT -> {
                shifted = !shifted
                rebuild()
            }
            ImeSecretKeys.Kind.SYMBOLS -> {
                symbols = true
                shifted = false
                rebuild()
            }
            ImeSecretKeys.Kind.LETTERS -> {
                symbols = false
                rebuild()
            }
            ImeSecretKeys.Kind.SPACE -> onSpaceKey()
            ImeSecretKeys.Kind.ENTER -> onEnterKey()
            ImeSecretKeys.Kind.SWITCH -> {
                flushPinyin()
                if (switchLongFired) listener?.onSecretSwitchLong()
                else listener?.onSecretSwitch()
            }
            ImeSecretKeys.Kind.LANG -> {
                flushPinyin()
                chinese = !chinese
                shifted = false
                rebuild()
            }
            ImeSecretKeys.Kind.DELETE, ImeSecretKeys.Kind.EMPTY -> Unit
        }
    }


    private fun tapFeedback(withSound: Boolean = true) {
        if (SpeechImePrefs.keyHaptics(context)) {
            performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        }
        if (withSound && SpeechImePrefs.keySound(context)) {
            playSoundEffect(SoundEffectConstants.CLICK)
        }
    }

    private fun enterLabel(kind: ImeSecretKeys.EnterKind): String =
        context.getString(ImeSecretKeys.enterLabelRes(kind))

    private fun applyKeyChrome(key: TextView, spec: ImeSecretKeys.Spec) {
        val ink = context.getColor(ImePadChrome.inkRes(appearance))
        when (spec.kind) {
            ImeSecretKeys.Kind.ENTER -> {
                key.setBackgroundResource(ImePadChrome.enterKey(appearance))
                key.setTextColor(context.getColor(ImePadChrome.enterInkRes(appearance)))
                key.text = enterLabel(enterKind)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.DELETE -> {
                key.setBackgroundResource(ImePadChrome.specialKey(appearance))
                key.setTextColor(ink)
                key.text = context.getString(R.string.ime_key_delete)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.SHIFT -> {
                key.setBackgroundResource(ImePadChrome.specialKey(appearance))
                key.isSelected = shifted
                key.setTextColor(ink)
                key.text = context.getString(R.string.ime_key_shift)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.SYMBOLS -> {
                key.setBackgroundResource(ImePadChrome.specialKey(appearance))
                key.setTextColor(ink)
                key.text = context.getString(R.string.ime_key_symbols)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.LETTERS -> {
                key.setBackgroundResource(ImePadChrome.specialKey(appearance))
                key.setTextColor(ink)
                key.text = context.getString(R.string.ime_key_letters)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.SWITCH -> {
                key.setBackgroundResource(ImePadChrome.specialKey(appearance))
                key.setTextColor(ink)
                key.text = context.getString(R.string.ime_key_switch)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.LANG -> {
                key.setBackgroundResource(ImePadChrome.specialKey(appearance))
                key.isSelected = chinese
                key.setTextColor(ink)
                key.text =
                    context.getString(
                        if (chinese) R.string.ime_key_lang_zh else R.string.ime_key_lang_en,
                    )
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.SPACE -> {
                key.setBackgroundResource(ImePadChrome.letterKey(appearance))
                key.setTextColor(context.getColor(ImePadChrome.mutedRes(appearance)))
                key.text = context.getString(R.string.ime_key_space)
                key.contentDescription = key.text
            }
            ImeSecretKeys.Kind.CHAR -> {
                key.setBackgroundResource(ImePadChrome.letterKey(appearance))
                key.setTextColor(ink)
                val glyph = ImeSecretKeys.glyph(spec, shifted && !symbols)
                key.text = glyph
                key.contentDescription = glyph
            }
            ImeSecretKeys.Kind.EMPTY -> Unit
        }
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                resetPointers(unpress = true)
                val index = ev.actionIndex
                val key = findKeyAt(ev.getX(index), ev.getY(index))
                if (key == null) {
                    val handled = super.dispatchTouchEvent(ev)
                    passTouchToChildren = handled
                    return handled
                }
                parent?.requestDisallowInterceptTouchEvent(true)
                applyPointerEffects(pointers.down(ev.getPointerId(index), key))
                return true
            }
            MotionEvent.ACTION_POINTER_DOWN -> {
                if (passTouchToChildren) return super.dispatchTouchEvent(ev)
                val index = ev.actionIndex
                applyPointerEffects(pointers.down(ev.getPointerId(index), findKeyAt(ev.getX(index), ev.getY(index))))
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> {
                if (passTouchToChildren) {
                    if (ev.actionMasked == MotionEvent.ACTION_UP) passTouchToChildren = false
                    return super.dispatchTouchEvent(ev)
                }
                applyPointerEffects(pointers.up(ev.getPointerId(ev.actionIndex)))
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                if (passTouchToChildren) {
                    passTouchToChildren = false
                    return super.dispatchTouchEvent(ev)
                }
                resetPointers(unpress = true)
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                if (passTouchToChildren) return super.dispatchTouchEvent(ev)
                return true
            }
            else -> return super.dispatchTouchEvent(ev)
        }
    }

    override fun onDetachedFromWindow() {
        resetPointers(unpress = false)
        super.onDetachedFromWindow()
    }

    private fun findKeyAt(x: Float, y: Float): View? = findKeyIn(this, x, y)

    private fun findKeyIn(group: ViewGroup, x: Float, y: Float): View? {
        for (i in 0 until group.childCount) {
            val child = group.getChildAt(i)
            if (x < child.left || x >= child.right || y < child.top || y >= child.bottom) continue
            if (child === candidateScroll) return null
            if (child.tag is ImeSecretKeys.Spec) return child
            if (child is ViewGroup) {
                findKeyIn(child, x - child.left, y - child.top)?.let { return it }
            }
        }
        return null
    }

    private fun applyPointerEffects(effects: List<ImeKeyPointerTracker.Effect<View>>) {
        for (effect in effects) {
            when (effect) {
                is ImeKeyPointerTracker.Effect.Press -> pressKey(effect.key)
                is ImeKeyPointerTracker.Effect.Release -> releaseKey(effect.key)
            }
        }
    }

    private fun pressKey(key: View) {
        key.isPressed = true
        val spec = key.tag as? ImeSecretKeys.Spec ?: return
        tapFeedback()
        if (spec.kind == ImeSecretKeys.Kind.DELETE) {
            onDeleteKey()
            main.postDelayed(startRepeat, DELETE_HOLD_MS)
        } else if (spec.kind == ImeSecretKeys.Kind.SWITCH) {
            switchLongFired = false
            main.postDelayed(startSwitchLong, DELETE_HOLD_MS)
        } else {
            onKey(spec)
        }
    }

    private fun releaseKey(key: View) {
        key.isPressed = false
        val spec = key.tag as? ImeSecretKeys.Spec
        if (spec?.kind == ImeSecretKeys.Kind.DELETE) {
            main.removeCallbacks(startRepeat)
            main.removeCallbacks(repeatDelete)
        }
        if (spec?.kind == ImeSecretKeys.Kind.SWITCH) {
            main.removeCallbacks(startSwitchLong)
            if (!switchLongFired) onKey(spec)
            switchLongFired = false
        }
    }

    private fun resetPointers(unpress: Boolean) {
        val leftover = pointers.cancelAll()
        main.removeCallbacks(startRepeat)
        main.removeCallbacks(repeatDelete)
        main.removeCallbacks(startSwitchLong)
        if (unpress) applyPointerEffects(leftover)
        switchLongFired = false
        passTouchToChildren = false
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics,
        ).toInt()

    companion object {
        private const val DELETE_HOLD_MS = 400L
        private const val DELETE_REPEAT_MS = 50L
    }
}