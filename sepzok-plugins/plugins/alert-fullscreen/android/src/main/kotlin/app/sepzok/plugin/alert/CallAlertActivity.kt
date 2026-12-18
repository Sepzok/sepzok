package app.sepzok.plugin.alert

import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import app.sepzok.plugin.HostContract
import org.json.JSONObject

/**
 * Lock-screen / full-screen-intent UI for sepzok.alert when the SPA is not resumed.
 */
class CallAlertActivity : AppCompatActivity() {
    private var alertId: String = ""
    private var appId: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }

        val raw = intent.getStringExtra(AlertCore.EXTRA_ALERT_JSON).orEmpty()
        val record =
            try {
                JSONObject(raw)
            } catch (_: Exception) {
                finish()
                return
            }

        alertId = record.optString("id")
        appId = record.optString("appId")
        val title =
            record.optString("title").ifBlank { hostString("call_alert_default_title") }
        val body = record.optString("body")

        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setBackgroundColor(Color.parseColor("#0B1210"))
                setPadding(48, 96, 48, 96)
                layoutParams =
                    ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    )
            }

        val kicker =
            TextView(this).apply {
                text = hostString("call_alert_kicker")
                setTextColor(Color.parseColor("#A8B5AE"))
                textSize = 12f
                gravity = Gravity.CENTER
            }
        val titleView =
            TextView(this).apply {
                text = title
                setTextColor(Color.WHITE)
                textSize = 24f
                gravity = Gravity.CENTER
                setPadding(0, 24, 0, 16)
            }
        val bodyView =
            TextView(this).apply {
                text = body.ifBlank { hostString("call_alert_empty_body") }
                setTextColor(Color.parseColor("#D0D8D4"))
                textSize = 16f
                gravity = Gravity.CENTER
                setPadding(0, 0, 0, 48)
            }

        val actions =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
            }

        val dismiss =
            Button(this).apply {
                text = hostString("call_alert_dismiss")
                setOnClickListener { dismissAlert() }
            }
        val accept =
            Button(this).apply {
                text = hostString("call_alert_accept")
                setOnClickListener { acceptAlert() }
            }

        val lp =
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginStart = 12
                marginEnd = 12
            }
        actions.addView(dismiss, lp)
        actions.addView(accept, lp)

        root.addView(kicker)
        root.addView(titleView)
        root.addView(bodyView)
        root.addView(actions)
        setContentView(root)
    }

    private fun dismissAlert() {
        AlertCore(applicationContext).dismissNotification(alertId)
        AlertCore(applicationContext).rpc(
            "cancel",
            JSONObject().put("appId", appId).put("id", alertId).toString(),
        )
        finish()
    }

    private fun acceptAlert() {
        AlertCore(applicationContext).dismissNotification(alertId)
        AlertCore(applicationContext).rpc(
            "cancel",
            JSONObject().put("appId", appId).put("id", alertId).toString(),
        )
        val open =
            Intent(this, launchActivityClass()).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(HostContract.OPEN_EXTRA, appId)
            }
        startActivity(open)
        finish()
    }

    private fun hostString(name: String): String {
        val id = resources.getIdentifier(name, "string", packageName)
        if (id == 0) error("缺少文案 $name")
        return getString(id)
    }

    private fun launchActivityClass(): Class<*> {
        val info =
            packageManager.getApplicationInfo(packageName, PackageManager.GET_META_DATA)
        val name = info.metaData?.getString(HostContract.LAUNCH_ACTIVITY_META)?.trim().orEmpty()
        if (name.isEmpty()) error("缺少启动页")
        return Class.forName(name)
    }
}
