package app.sepzok.runtime.studio

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Cloud `/v1/web-page` — same path as JS `fetchSharedPage`. */
class StudioCloudWebPage(
    private val apiBase: String,
    private val accessToken: String,
) : StudioHttpRunner {
    private val http =
        OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(45, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .build()

    override fun getText(url: String): String {
        if (apiBase.isBlank() || accessToken.isBlank()) {
            throw IllegalStateException("未登录线上服务")
        }
        val payload = JSONObject().put("url", url).toString()
        val request =
            Request.Builder()
                .url("${apiBase.trimEnd('/')}/v1/web-page")
                .addHeader("Authorization", "Bearer $accessToken")
                .addHeader("Content-Type", "application/json")
                .post(payload.toRequestBody("application/json".toMediaType()))
                .build()
        http.newCall(request).execute().use { resp ->
            val raw = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) {
                throw IllegalStateException("取网页失败 ${resp.code}")
            }
            val page = JSONObject(raw)
            val finalUrl =
                page.optString("finalUrl").ifEmpty { page.optString("url", url) }
            val title = page.optString("title").trim()
            val text = page.optString("text").trim()
            val lines = ArrayList<String>()
            lines.add("链接：$finalUrl")
            if (title.isNotEmpty()) lines.add("标题：$title")
            if (text.isNotEmpty()) {
                lines.add(text.take(8_000))
            } else {
                lines.add("页面没有可读正文。")
            }
            return lines.joinToString("\n")
        }
    }
}
