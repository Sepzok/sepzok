package app.sepzok.plugin

import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AbsentPluginsTest {
    private val host =
        object : AbsentHost {
            var alerts = 0
            var deleted: String? = null

            override fun requestAlertPermissions() {
                alerts += 1
            }

            override fun notificationsEnabled(): Boolean = true

            override fun deleteRelative(path: String) {
                deleted = path
            }

            override fun shellVersion(): JSONObject =
                JSONObject().put("versionCode", 7).put("adsOmitted", false)
        }

    @After
    fun tearDown() {
        PluginRegistry.resetForTests()
    }

    @Test
    fun staticEnvelopesMatchThePreviousBridge() {
        assertJson(
            """{"ok":false,"status":501,"body":{"error":"当前安装包没有语音引擎","code":"engine_not_installed"}}""",
            AbsentPlugins.respond("ondevice-engine-sherpa", "infer", null, host),
        )
        assertJson(
            """{"ok":false,"status":501,"body":{"error":"当前安装包没有本机模型管理","code":"ondevice_base_missing"}}""",
            AbsentPlugins.respond("ondevice-base", "memory/status", null, host),
        )
        assertJson(
            """{"ok":true,"status":200,"body":{"available":false,"reason":"unsupported"}}""",
            AbsentPlugins.respond("create-video", "available", null, host),
        )
        assertJson(
            """{"ok":false,"status":501,"body":{"error":"当前安装包不能剪辑视频","code":"unsupported"}}""",
            AbsentPlugins.respond("create-video", "export", null, host),
        )
        assertJson(
            """{"ok":true,"hasTemplate":false}""",
            AbsentPlugins.respond("pack-apk", "available", null, host),
        )
        assertJson(
            """{"ok":false,"error":"当前安装包不能打成安装包"}""",
            AbsentPlugins.respond("pack-apk", "build", null, host),
        )
        assertJson(
            """{"ok":true,"status":200,"body":{"steps":false,"source":null}}""",
            AbsentPlugins.respond("step-counter", "available", null, host),
        )
        assertJson(
            """{"ok":false,"status":400,"body":{"error":"未知运动方法：jump"}}""",
            AbsentPlugins.respond("step-counter", "jump", null, host),
        )
        val ime = JSONObject(AbsentPlugins.respond("composition-input", "status", null, host))
        assertEquals(false, ime.getJSONObject("body").getBoolean("available"))
        assertEquals(280, ime.getJSONObject("body").getInt("keyboardHeightPx"))
        assertEquals(0, ime.getJSONObject("body").getJSONArray("keyboardApps").length())
        assertJson(
            """{"ok":false,"status":403,"body":{"error":"当前安装包没有输入法"}}""",
            AbsentPlugins.respond("composition-input", "enable", null, host),
        )
    }

    @Test
    fun alertAndAssetUseTheHost() {
        val pending = AbsentPlugins.respond("alert-fullscreen", "requestPermission", null, host)
        assertEquals(1, host.alerts)
        assertTrue(pending.contains("\"pending\":true"))
        val available = AbsentPlugins.respond("alert-fullscreen", "available", null, host)
        assertTrue(available.contains("\"notificationsEnabled\":true"))
        val missing = AbsentPlugins.respond("alert-fullscreen", "cancelAll", "{}", host)
        assertTrue(missing.contains("缺少 appId"))
        AbsentPlugins.respond("asset-library", "remove", null, host)
        assertEquals("asset-kits", host.deleted)
    }

    @Test
    fun ortRoutesPrefixesAndRejectsUnknownMethods() {
        val raw = AbsentPlugins.respond("ondevice-engine-ort", "ocr/available", null, host)
        assertTrue(raw.contains("还没有识字引擎"))
        val unknown = AbsentPlugins.respond("ondevice-engine-ort", "nope", null, host)
        assertJson(
            """{"ok":false,"status":400,"body":{"error":"未知方法：nope"}}""",
            unknown,
        )
    }

    private fun assertJson(expected: String, actual: String) {
        assertTrue(actual, JSONObject(expected).similar(JSONObject(actual)))
    }

    @Test
    fun fixtureAbsentKeepsVersionAndClosesUnknownMethods() {
        val specs =
            JSONObject(
                """
                {"sample-shelf":{
                  "default":{"ok":false,"status":403,"body":{"error":"closed","code":"play_store"}},
                  "methods":{"getLocalVersion":{"ok":true,"status":200,"body":{"@host":"shellVersion"}}}
                }}
                """.trimIndent(),
            )
        val version =
            JSONObject(AbsentPlugins.respondFrom(specs, "sample-shelf", "getLocalVersion", null, host))
        assertEquals(true, version.getBoolean("ok"))
        assertEquals(200, version.getInt("status"))
        assertEquals(7, version.getJSONObject("body").getInt("versionCode"))
        assertEquals(false, version.getJSONObject("body").getBoolean("adsOmitted"))
        val closed = JSONObject(AbsentPlugins.respondFrom(specs, "sample-shelf", "check", null, host))
        assertEquals(false, closed.getBoolean("ok"))
        assertEquals(403, closed.getInt("status"))
        assertEquals("play_store", closed.getJSONObject("body").getString("code"))
    }

    @Test
    fun fixtureAbsentClosesPayAndReportsUnavailable() {
        val specs =
            JSONObject(
                """
                {"sample-pay":{
                  "default":{"ok":false,"error":"closed"},
                  "methods":{
                    "available":{"ok":true,"available":false},
                    "pricingUrl":{"ok":true,"url":""}
                  }
                }}
                """.trimIndent(),
            )
        val available = JSONObject(AbsentPlugins.respondFrom(specs, "sample-pay", "available", null, host))
        assertEquals(true, available.getBoolean("ok"))
        assertEquals(false, available.getBoolean("available"))
        val pricing = JSONObject(AbsentPlugins.respondFrom(specs, "sample-pay", "pricingUrl", null, host))
        assertEquals("", pricing.getString("url"))
        val closed = JSONObject(AbsentPlugins.respondFrom(specs, "sample-pay", "pay", null, host))
        assertEquals(false, closed.getBoolean("ok"))
        assertEquals("closed", closed.getString("error"))
    }

    @Test
    fun fixtureAccountAbsentClosesStart() {
        val specs =
            JSONObject(
                """
                {"sample-account":{
                  "default":{"ok":false,"code":"unavailable"},
                  "methods":{"available":{"ok":true,"available":false},"start":{"ok":true,"code":"unavailable"}}
                }}
                """.trimIndent(),
            )
        val carrier = JSONObject(AbsentPlugins.respondFrom(specs, "sample-account", "available", null, host))
        assertEquals(true, carrier.getBoolean("ok"))
        assertEquals(false, carrier.getBoolean("available"))
        val start = JSONObject(AbsentPlugins.respondFrom(specs, "sample-account", "start", null, host))
        assertEquals("unavailable", start.getString("code"))
        val missing = JSONObject(AbsentPlugins.respondFrom(specs, "sample-account", "other", null, host))
        assertEquals(false, missing.getBoolean("ok"))
        assertEquals("unavailable", missing.getString("code"))
    }

    @Test
    fun registerLeavesAnInstalledPluginInPlace() {
        PluginRegistry.register(FnPlugin("ime") { _, _ -> "live" })
        AbsentPlugins.register(host)
        assertEquals("live", PluginRegistry.call("ime", "status", null))
        assertTrue(PluginRegistry.call("pack-apk", "available", null).contains("hasTemplate"))
    }
}
