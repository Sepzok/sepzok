package app.sepzok.plugin

import android.app.Activity
import org.json.JSONObject

fun interface RewardedAdPlayer {
    fun show(
        activity: Activity,
        appId: String,
        placement: String,
        ticket: String,
        userId: String,
        emit: (String) -> Unit,
    )
}

/**
 * Optional privacy-options entry of an ad network (for example the UMP privacy options form).
 * Networks without a regional consent form install none.
 */
interface RewardedAdPrivacyOptions {
    /** Refreshes the consent state. `required` is true when the region needs a privacy-options entry. */
    fun check(activity: Activity, done: (required: Boolean, error: String?) -> Unit)

    /** Presents the privacy options form. `error` is null once the form was dismissed. */
    fun show(activity: Activity, done: (error: String?) -> Unit)
}

/**
 * The channel's ad-network plugin installs one player.
 * A missing player means this build has no rewarded-ad plugin.
 */
object RewardedAdBridge {
    var provider: String = ""
    var appId: String = ""
    var placement: String = ""
    var player: RewardedAdPlayer? = null
    var privacyOptions: RewardedAdPrivacyOptions? = null

    fun install(
        provider: String,
        appId: String,
        placement: String,
        player: RewardedAdPlayer,
        privacyOptions: RewardedAdPrivacyOptions? = null,
    ) {
        this.provider = provider
        this.appId = appId
        this.placement = placement
        this.player = player
        this.privacyOptions = privacyOptions
    }

    fun configured(): Boolean =
        player != null && provider.isNotBlank() && appId.isNotBlank() && placement.isNotBlank()

    fun show(activity: Activity, ticket: String, userId: String, emit: (String) -> Unit) {
        val active = player
        if (!configured() || active == null) {
            emit(result("not_configured", ""))
            return
        }
        val app = appId
        val slot = placement
        activity.runOnUiThread {
            try {
                active.show(activity, app, slot, ticket, userId, emit)
            } catch (err: Throwable) {
                emit(result("error", err.message ?: "广告播放失败"))
            }
        }
    }

    /** Reports `required` or `not_required` (also when the network has no privacy options). */
    fun checkPrivacyOptions(activity: Activity, emit: (String) -> Unit) {
        val options = privacyOptions
        if (!configured() || options == null) {
            emit(privacyResult("check", "not_required", ""))
            return
        }
        activity.runOnUiThread {
            try {
                options.check(activity) { required, error ->
                    emit(
                        when {
                            error != null -> privacyResult("check", "error", error)
                            required -> privacyResult("check", "required", "")
                            else -> privacyResult("check", "not_required", "")
                        },
                    )
                }
            } catch (err: Throwable) {
                emit(privacyResult("check", "error", err.message ?: "隐私选项读取失败"))
            }
        }
    }

    /** Reports `shown` once the form was dismissed. */
    fun showPrivacyOptions(activity: Activity, emit: (String) -> Unit) {
        val options = privacyOptions
        if (!configured() || options == null) {
            emit(privacyResult("show", "error", "当前广告网络没有隐私选项"))
            return
        }
        activity.runOnUiThread {
            try {
                options.show(activity) { error ->
                    emit(
                        if (error == null) privacyResult("show", "shown", "")
                        else privacyResult("show", "error", error),
                    )
                }
            } catch (err: Throwable) {
                emit(privacyResult("show", "error", err.message ?: "隐私选项打开失败"))
            }
        }
    }

    fun privacyResult(op: String, code: String, message: String): String =
        JSONObject()
            .put("op", op)
            .put("code", code)
            .put("message", message)
            .toString()

    fun result(code: String, message: String): String =
        JSONObject()
            .put("code", code)
            .put("message", message)
            .toString()

    fun resetForTests() {
        provider = ""
        appId = ""
        placement = ""
        player = null
        privacyOptions = null
    }
}
