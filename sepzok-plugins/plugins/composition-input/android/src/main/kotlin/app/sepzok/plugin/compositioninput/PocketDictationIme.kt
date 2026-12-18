package app.sepzok.plugin.compositioninput

import android.annotation.SuppressLint
import android.content.Intent
import android.content.SharedPreferences
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.util.Log
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodManager
import android.content.pm.PackageManager
import android.widget.TextView
import app.sepzok.plugin.HostContract
import app.sepzok.plugin.ImeBridge
import app.sepzok.plugin.ImeRecorder
import app.sepzok.plugin.compositioninput.R
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * System IME: claimed keyboard or hold-to-talk.
 * Password / PIN fields use a built-in pad; claimed documents never load.
 */
class PocketDictationIme : InputMethodService() {
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newSingleThreadExecutor()

    private lateinit var record: ImeRecorder
    private var titleView: TextView? = null
    private var statusView: TextView? = null
    private var holdView: TextView? = null
    private var actionView: TextView? = null
    private var deleteView: TextView? = null
    private var spaceView: TextView? = null
    private var enterView: TextView? = null
    private var switchView: TextView? = null

    private var secretField = false
    private var pinField = false
    private var editorAction = EditorInfo.IME_ACTION_DONE
    private var noEnterAction = false
    private var recordSessionId = ""
    private var recognizing = false
    private var nativeRoot: View? = null
    private var keyboardWeb: ImeKeyboardWebView? = null
    private var secretRoot: ImeSecretKeyboardView? = null
    private var shownSurface = Surface.DICTATION
    private var dictationDeleteRepeat: Runnable? = null
    private var dictationDeleteStart: Runnable? = null
    private val prefsListener =
        SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
            main.post { refreshUi() }
        }

    override fun onCreate() {
        super.onCreate()
        // Service Context is not attached during field init; the recorder
        // reads applicationContext immediately and would NPE here.
        record = openImeRecorder(applicationContext)
        SpeechImePrefs.registerListener(this, prefsListener)
    }

    override fun onCreateInputView(): View {
        val view = layoutInflater.inflate(R.layout.ime_dictation, null)
        nativeRoot = view
        titleView = view.findViewById(R.id.ime_title)
        statusView = view.findViewById(R.id.ime_status)
        holdView = view.findViewById(R.id.ime_hold)
        actionView = view.findViewById(R.id.ime_action)
        deleteView = view.findViewById(R.id.ime_delete)
        spaceView = view.findViewById(R.id.ime_space)
        enterView = view.findViewById(R.id.ime_enter)
        switchView = view.findViewById(R.id.ime_switch)
        holdView?.setOnTouchListener { v, event -> onHoldTouch(v, event) }
        actionView?.setOnClickListener { onActionClick() }
        bindDictationDelete(deleteView)
        spaceView?.setOnClickListener { typeDictation(" ") }
        enterView?.setOnClickListener { performDictationEnter() }
        switchView?.setOnClickListener { cyclePocketKeyboard() }
        switchView?.setOnLongClickListener {
            switchAway()
            true
        }
        secretRoot =
            ImeSecretKeyboardView(this).also { pad ->
                pad.listener =
                    object : ImeSecretKeyboardView.Listener {
                        override fun onSecretChar(text: String) = typePad(text)

                        override fun onSecretDelete() = deletePad()

                        override fun onSecretEnter() = performPadEnter()

                        override fun onSecretSwitch() = onPadSwitch()

                        override fun onSecretSwitchLong() = switchAway()

                        override fun onSecretCompose(text: String) = composePad(text)
                    }
            }
        return pickInputView()
    }

    override fun onEvaluateFullscreenMode(): Boolean = false

    override fun onStartInput(info: EditorInfo?, restarting: Boolean) {
        super.onStartInput(info, restarting)
        bindEditor(info)
        if (secretField) cancelCapture()
        if (!restarting) {
            secretRoot?.abandonCompose()
            ImePinyinGate.abandon()
        }
        refreshUi()
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        ImeBridge.inputViewActive = true
        bindEditor(info)
        if (secretField) cancelCapture()
        if (secretField) secretRoot?.configure(pinField, editorAction, reset = true)
        if (!restarting) {
            secretRoot?.abandonCompose()
            ImePinyinGate.abandon()
        }
        applyInputView()
        refreshUi()
    }

    override fun onFinishInputView(finishingInput: Boolean) {
        cancelCapture()
        if (finishingInput) secretRoot?.flushCompose() else secretRoot?.abandonCompose()
        ImePinyinGate.abandon()
        ImeBridge.inputViewActive = false
        ImeInputGate.unbind()
        super.onFinishInputView(finishingInput)
    }

    override fun onFinishInput() {
        cancelCapture()
        secretRoot?.abandonCompose()
        ImePinyinGate.abandon()
        ImeInputGate.unbind()
        super.onFinishInput()
    }

    override fun onDestroy() {
        cancelCapture()
        ImeBridge.inputViewActive = false
        ImeInputGate.unbind()
        SpeechImePrefs.unregisterListener(this, prefsListener)
        dictationDeleteStart?.let { main.removeCallbacks(it) }
        dictationDeleteRepeat?.let { main.removeCallbacks(it) }
        keyboardWeb?.destroy()
        keyboardWeb = null
        secretRoot = null
        record.shutdown()
        work.shutdownNow()
        super.onDestroy()
    }

    private fun bindEditor(info: EditorInfo?) {
        secretField = isSecret(info)
        pinField = isPin(info)
        val options = info?.imeOptions ?: 0
        editorAction = options and EditorInfo.IME_MASK_ACTION
        noEnterAction = options and EditorInfo.IME_FLAG_NO_ENTER_ACTION != 0
        ImeInputGate.bind(
            currentInputConnection,
            secretField,
            info?.inputType ?: 0,
        )
    }

    private fun desiredSurface(): Surface =
        when {
            secretField && !SpeechImePrefs.secretPad(this) -> Surface.DICTATION
            secretField -> Surface.SECRET
            SpeechImeKeyboardStore.currentAppId(this) == SpeechImeKeyboardStore.QWERTY_APP_ID ->
                Surface.QWERTY
            SpeechImeKeyboardStore.hasKeyboard(this) &&
                SpeechImeKeyboardStore.readCurrentDocument(this) != null -> Surface.KEYBOARD_APP
            else -> Surface.DICTATION
        }

    private fun pickInputView(): View {
        val fallback = nativeRoot ?: layoutInflater.inflate(R.layout.ime_dictation, null)
        val surface = desiredSurface()
        shownSurface = surface
        return when (surface) {
            Surface.SECRET -> {
                secretRoot?.configure(pinField, editorAction, reset = true)
                secretRoot ?: fallback
            }
            Surface.QWERTY -> {
                secretRoot?.configure(
                    false,
                    editorAction,
                    reset = true,
                    appearance = ImePadChrome.Appearance.EVERYDAY,
                )
                secretRoot ?: fallback
            }
            Surface.KEYBOARD_APP -> {
                val kb = ensureKeyboardWeb()
                if (!kb.loadClaimed(this)) {
                    shownSurface = Surface.DICTATION
                    fallback
                } else {
                    kb.view
                }
            }
            Surface.DICTATION -> fallback
        }
    }

    private fun applyInputView(force: Boolean = false) {
        val fallback = nativeRoot ?: return
        val next = desiredSurface()
        if (shownSurface == Surface.QWERTY && next != Surface.QWERTY) {
            secretRoot?.flushCompose()
        }
        if (shownSurface == Surface.KEYBOARD_APP && next != Surface.KEYBOARD_APP) {
            ImePinyinGate.abandon()
        }
        if (!force && next == shownSurface) {
            if (next == Surface.KEYBOARD_APP) {
                val kb = ensureKeyboardWeb()
                if (!kb.loadClaimed(this)) {
                    shownSurface = Surface.DICTATION
                    setInputView(fallback)
                    return
                }
                kb.applyHeight(this)
            } else if (next == Surface.SECRET) {
                secretRoot?.configure(pinField, editorAction)
            } else if (next == Surface.QWERTY) {
                secretRoot?.configure(
                    false,
                    editorAction,
                    appearance = ImePadChrome.Appearance.EVERYDAY,
                )
            }
            return
        }
        setInputView(pickInputView())
    }

    private fun ensureKeyboardWeb(): ImeKeyboardWebView {
        return keyboardWeb ?: ImeKeyboardWebView(this).also { keyboardWeb = it }
    }

    private fun isSecret(info: EditorInfo?): Boolean {
        if (info == null) return false
        return EditorInfoSecrets.isSecretField(info.inputType, autofillHints(info))
    }

    private fun isPin(info: EditorInfo?): Boolean {
        if (info == null) return false
        return EditorInfoSecrets.isPinField(info.inputType, autofillHints(info))
    }

    private fun padActive(): Boolean =
        shownSurface == Surface.SECRET || shownSurface == Surface.QWERTY

    private fun typePad(text: String) {
        if (!padActive() || text.isEmpty()) return
        val ic = currentInputConnection ?: return
        if (secretField && pinField && text.length == 1 && text[0] in '0'..'9') {
            sendKey(ic, KeyEvent.KEYCODE_0 + (text[0] - '0'))
            return
        }
        ic.commitText(text, 1)
    }

    private fun composePad(text: String) {
        if (!padActive()) return
        val ic = currentInputConnection ?: return
        if (text.isEmpty()) {
            ic.commitText("", 1)
            return
        }
        ic.setComposingText(text, 1)
    }

    private fun deletePad() {
        if (!padActive()) return
        val ic = currentInputConnection ?: return
        sendKey(ic, KeyEvent.KEYCODE_DEL)
    }

    private fun performPadEnter() {
        if (!padActive()) return
        performEnter(currentInputConnection ?: return)
    }

    private fun typeDictation(text: String) {
        if (shownSurface != Surface.DICTATION || text.isEmpty()) return
        currentInputConnection?.commitText(text, 1)
    }

    private fun deleteDictation() {
        if (shownSurface != Surface.DICTATION) return
        val ic = currentInputConnection ?: return
        sendKey(ic, KeyEvent.KEYCODE_DEL)
    }

    private fun performDictationEnter() {
        if (shownSurface != Surface.DICTATION) return
        performEnter(currentInputConnection ?: return)
    }

    private fun performEnter(ic: InputConnection) {
        if (
            !noEnterAction &&
            editorAction != EditorInfo.IME_ACTION_NONE &&
            editorAction != EditorInfo.IME_ACTION_UNSPECIFIED &&
            ic.performEditorAction(editorAction)
        ) {
            return
        }
        sendKey(ic, KeyEvent.KEYCODE_ENTER)
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun bindDictationDelete(view: TextView?) {
        if (view == null) return
        val repeat =
            object : Runnable {
                override fun run() {
                    deleteDictation()
                    main.postDelayed(this, DELETE_REPEAT_MS)
                }
            }
        val startRepeat = Runnable { repeat.run() }
        dictationDeleteRepeat = repeat
        dictationDeleteStart = startRepeat
        view.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    v.isPressed = true
                    deleteDictation()
                    main.postDelayed(startRepeat, DELETE_HOLD_MS)
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    v.isPressed = false
                    main.removeCallbacks(startRepeat)
                    main.removeCallbacks(repeat)
                    true
                }
                else -> false
            }
        }
    }

    private fun sendKey(ic: InputConnection, code: Int) {
        val now = SystemClock.uptimeMillis()
        ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0))
        ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0))
    }

    private fun autofillHints(info: EditorInfo): Array<String>? {
        if (Build.VERSION.SDK_INT < 26) return null
        return try {
            val method = EditorInfo::class.java.getMethod("getAutofillHints")
            @Suppress("UNCHECKED_CAST")
            method.invoke(info) as? Array<String>
        } catch (_: Throwable) {
            null
        }
    }

    private fun onHoldTouch(view: View, event: MotionEvent): Boolean {
        if (secretField || !canDictate()) return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                view.isPressed = true
                holdView?.setBackgroundResource(R.drawable.ime_hold_btn_active)
                startCapture()
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                view.isPressed = false
                holdView?.setBackgroundResource(R.drawable.ime_hold_btn)
                val commit = event.actionMasked == MotionEvent.ACTION_UP
                finishCapture(commit)
                return true
            }
        }
        return false
    }

    private fun openHost() {
        val name =
            try {
                packageManager
                    .getApplicationInfo(packageName, PackageManager.GET_META_DATA)
                    .metaData
                    ?.getString(HostContract.LAUNCH_ACTIVITY_META)
                    ?.trim()
                    .orEmpty()
            } catch (_: Throwable) {
                ""
            }
        if (name.isEmpty()) return
        startActivity(
            Intent().setClassName(this, name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }

    private fun onActionClick() {
        when {
            secretField -> return
            !SpeechImeStatus.micGranted(this) -> {
                startActivity(
                    Intent(this, SpeechImePermissionActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            }
            !imeEngineInstalled(this) ||
                SpeechImePacks.pick(
                    SpeechImeStatus.installedAsrPacks(this),
                    SpeechImePrefs.preferredAsrPackId(this),
                ) == null -> openHost()
        }
    }

    private fun canDictate(): Boolean {
        if (secretField) return false
        if (!SpeechImeStatus.micGranted(this)) return false
        if (!imeEngineInstalled(this)) return false
        return SpeechImePacks.pick(
            SpeechImeStatus.installedAsrPacks(this),
            SpeechImePrefs.preferredAsrPackId(this),
        ) != null
    }

    private fun startCapture() {
        if (secretField || recognizing) return
        val raw = record.rpc("start", null)
        val env = parseEnvelope(raw)
        if (!env.ok) {
            setStatus(env.error.ifBlank { getString(R.string.ime_error) })
            return
        }
        recordSessionId = env.body.optString("sessionId", "")
        if (recordSessionId.isEmpty()) {
            setStatus(getString(R.string.ime_error))
            return
        }
        setStatus(getString(R.string.ime_listening))
    }

    private fun finishCapture(commit: Boolean) {
        val sessionId = recordSessionId
        recordSessionId = ""
        if (sessionId.isEmpty()) {
            refreshUi()
            return
        }
        if (!commit || secretField) {
            record.rpc(
                "cancel",
                JSONObject().put("sessionId", sessionId).toString(),
            )
            refreshUi()
            return
        }
        recognizing = true
        setStatus(getString(R.string.ime_working))
        work.execute {
            val stopRaw =
                record.rpc(
                    "stop",
                    JSONObject().put("sessionId", sessionId).toString(),
                )
            val stop = parseEnvelope(stopRaw)
            if (!stop.ok) {
                postStatus(stop.error.ifBlank { getString(R.string.ime_error) })
                return@execute
            }
            if (secretField) {
                postRefresh()
                return@execute
            }
            val audio = stop.body.optString("audioBase64", "")
            if (audio.isEmpty()) {
                postStatus(getString(R.string.ime_empty))
                return@execute
            }
            val packId =
                SpeechImePacks.pick(
                    SpeechImeStatus.installedAsrPacks(this),
                    SpeechImePrefs.preferredAsrPackId(this),
                )
            if (packId == null || !imeEngineInstalled(this)) {
                postRefresh()
                return@execute
            }
            val recognize = ImeBridge.recognize
            if (recognize == null) {
                postStatus(getString(R.string.ime_error))
                return@execute
            }
            val recRaw =
                recognize(
                    "recognize",
                    JSONObject()
                        .put("audioBase64", audio)
                        .put("packId", packId)
                        .put("format", stop.body.optString("format", "wav"))
                        .put(
                            "sampleRate",
                            stop.body.optInt("sampleRate", ImeBridge.recordSampleRate),
                        )
                        .put("presenceLevel", SpeechImePrefs.presenceLevel(this))
                        .toString(),
                )
            val rec = parseEnvelope(recRaw)
            if (!rec.ok) {
                postStatus(rec.error.ifBlank { getString(R.string.ime_error) })
                return@execute
            }
            if (secretField) {
                postRefresh()
                return@execute
            }
            val sanitize = ImeBridge.sanitizeAsr
            if (sanitize == null) {
                postStatus(getString(R.string.ime_error))
                return@execute
            }
            val text = sanitize(rec.body.optString("text", ""))
            if (text.isEmpty()) {
                postStatus(getString(R.string.ime_empty))
                return@execute
            }
            main.post {
                recognizing = false
                if (!secretField) {
                    currentInputConnection?.commitText(text, 1)
                }
                refreshUi()
            }
        }
    }

    private fun cancelCapture() {
        val sessionId = recordSessionId
        recordSessionId = ""
        recognizing = false
        if (sessionId.isNotEmpty()) {
            record.rpc(
                "cancel",
                JSONObject().put("sessionId", sessionId).toString(),
            )
        }
    }

    private fun refreshUi() {
        try {
            refreshUiInner()
        } catch (e: Throwable) {
            Log.e(TAG, "refreshUi", e)
        }
    }

    private fun refreshUiInner() {
        val next = desiredSurface()
        val showing = isInputViewShown
        if (showing || next != shownSurface) {
            applyInputView(force = next != shownSurface)
        } else if (next == Surface.SECRET) {
            secretRoot?.configure(pinField, editorAction)
        } else if (next == Surface.QWERTY) {
            secretRoot?.configure(
                false,
                editorAction,
                appearance = ImePadChrome.Appearance.EVERYDAY,
            )
        }
        if (!showing || next == Surface.SECRET || next == Surface.QWERTY) return
        val customTitle = SpeechImePrefs.title(this)
        titleView?.text = customTitle.ifBlank { getString(R.string.ime_label) }
        val customHold = SpeechImePrefs.holdLabel(this)
        holdView?.text = customHold.ifBlank { getString(R.string.ime_hold) }
        holdView?.contentDescription = holdView?.text
        holdView?.setBackgroundResource(R.drawable.ime_hold_btn)
        enterView?.text = dictationEnterLabel()
        enterView?.contentDescription = enterView?.text
        when {
            secretField -> {
                setStatus(getString(R.string.ime_secret_off))
                holdView?.visibility = View.GONE
                actionView?.visibility = View.GONE
            }
            !SpeechImeStatus.micGranted(this) -> {
                setStatus(getString(R.string.ime_need_mic))
                holdView?.visibility = View.GONE
                actionView?.visibility = View.VISIBLE
                actionView?.text = getString(R.string.ime_allow_mic)
            }
            !imeEngineInstalled(this) -> {
                setStatus(getString(R.string.ime_need_engine))
                holdView?.visibility = View.GONE
                actionView?.visibility = View.VISIBLE
                actionView?.text = getString(R.string.ime_open_app)
            }
            SpeechImePacks.pick(
                SpeechImeStatus.installedAsrPacks(this),
                SpeechImePrefs.preferredAsrPackId(this),
            ) == null -> {
                setStatus(getString(R.string.ime_need_pack))
                holdView?.visibility = View.GONE
                actionView?.visibility = View.VISIBLE
                actionView?.text = getString(R.string.ime_open_app)
            }
            else -> {
                val customReady = SpeechImePrefs.readyHint(this)
                setStatus(customReady.ifBlank { getString(R.string.ime_status_ready) })
                holdView?.visibility = View.VISIBLE
                actionView?.visibility = View.GONE
            }
        }
    }

    private fun setStatus(text: String) {
        statusView?.text = text
    }

    private fun postStatus(text: String) {
        main.post {
            recognizing = false
            setStatus(text)
            holdView?.setBackgroundResource(R.drawable.ime_hold_btn)
        }
    }

    private fun postRefresh() {
        main.post { refreshUi() }
    }

    private fun onPadSwitch() {
        if (secretField) {
            switchAway()
            return
        }
        cyclePocketKeyboard()
    }

    private fun cyclePocketKeyboard() {
        cancelCapture()
        SpeechImeKeyboardStore.cycleCurrent(this)
        applyInputView()
        refreshUi()
    }

    private fun switchAway() {
        cancelCapture()
        if (Build.VERSION.SDK_INT >= 28 && switchToPreviousInputMethod()) {
            ImeInputGate.unbind()
            ImeBridge.inputViewActive = false
            return
        }
        val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.showInputMethodPicker()
    }

    private fun parseEnvelope(raw: String): Envelope {
        return try {
            val root = JSONObject(raw)
            val body = root.optJSONObject("body") ?: JSONObject()
            Envelope(
                ok = root.optBoolean("ok"),
                body = body,
                error = body.optString("error", ""),
            )
        } catch (_: Throwable) {
            Envelope(false, JSONObject(), getString(R.string.ime_error))
        }
    }

    private data class Envelope(
        val ok: Boolean,
        val body: JSONObject,
        val error: String,
    )

    private enum class Surface {
        DICTATION,
        KEYBOARD_APP,
        SECRET,
        QWERTY,
    }

    private fun dictationEnterLabel(): String =
        getString(ImeSecretKeys.enterLabelRes(ImeSecretKeys.enterKind(editorAction)))

    companion object {
        private const val TAG = "PocketIme"
        private const val DELETE_HOLD_MS = 400L
        private const val DELETE_REPEAT_MS = 50L
    }
}
