package app.sepzok.runtime.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioHostBridgeContractTest {
    /** The other app can be absent; app code answers that rejection itself. */
    private val absentPeer = "function onLinkFailed(err){ if (err && err.code === 'not_installed') return }\n"

    private fun workspace(files: MutableMap<String, String>, locale: String = "zh-CN"): StudioWorkspace =
        StudioWorkspace(
            files = files,
            entry = "index.html",
            name = "t",
            description = "",
            tools = setOf("finish"),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
            locale = locale,
        )

    @Test
    fun consumeWithoutMetaIsBlocked() {
        val ws =
            workspace(
                mutableMapOf("main.js" to "sepzok.quickAction.consume()\n"),
            )
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertTrue(gate!!.contains("light-app-action-provide"))
        ws.quickActionsJson = """[{"id":"compose","label":"按描述编曲"}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun oneshotChatWithoutExtractIsBlocked() {
        val ws =
            workspace(
                mutableMapOf(
                    "engine-compose.js" to
                        "async function go(){ var raw = await sepzok.ai.chat({messages:[]}); return raw.text }\n",
                ),
            )
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertTrue(gate!!.contains("choices[0].message.content"))
        assertTrue(gate.contains("ai-chat-oneshot"))
    }

    @Test
    fun chatStreamIsNotFlagged() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "for await (const d of sepzok.ai.chatStream({messages:[]})) { out.textContent += d }\n",
                ),
            )
        ws.requestedCapabilitiesJson = """[{"connectionId":"sepzok-llm","capabilities":["chat_completions"]}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun planDocsAreIgnored() {
        val ws =
            workspace(
                mutableMapOf(
                    "plans/1.md" to "sepzok.quickAction.consume(); sepzok.ai.chat({text})",
                    "main.js" to "const n = 1\n",
                ),
            )
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun commentSetMetaDoesNotCountAsDeclared() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "sepzok.quickAction.consume()\n// set_meta({ quickActions: [{ id: \"write\", label: \"记\" }] })\n",
                ),
            )
        assertFalse(StudioHostBridgeContract.hasDeclaredQuickActions(ws.quickActionsJson))
        assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("set_meta"))
    }

    @Test
    fun envelopeExtractPasses() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "var result = await sepzok.ai.chat({messages:[]}); var t = result.data.choices[0].message.content\n",
                ),
            )
        ws.requestedCapabilitiesJson = """[{"connectionId":"sepzok-llm","capabilities":["chat_completions"]}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun declaredRequiresIdAndLabel() {
        assertFalse(StudioHostBridgeContract.hasDeclaredQuickActions(null))
        assertFalse(StudioHostBridgeContract.hasDeclaredQuickActions("[]"))
        assertFalse(StudioHostBridgeContract.hasDeclaredQuickActions("""[{"id":"a","label":""}]"""))
        assertTrue(
            StudioHostBridgeContract.hasDeclaredQuickActions(
                """[{"id":"compose","label":"按描述编曲"}]""",
            ),
        )
    }

    @Test
    fun invokeActionsWithoutCallIsBlocked() {
        val ws =
            workspace(
                mutableMapOf("main.js" to "function save(){ localStorage.setItem('k','v') }\n"),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"pkg:notes","name":"write"}]}"""
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertTrue(gate!!.contains("capability.invoke"))
        assertTrue(gate.contains("light-app-action-invoke"))
        ws.files["main.js"] =
            "sepzok.capability.invoke('pkg:notes', 'write', { arguments: {} })\n" + absentPeer
        assertNull(StudioHostBridgeContract.finishGate(ws))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed","optional":true}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun requestedLightAppWithoutCallIsBlocked() {
        val ws = workspace(mutableMapOf("main.js" to "const n = 1\n"))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed"}]"""
        assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("capability.invoke"))
    }

    @Test
    fun scriptedReplayKeepsLightAppInvokeGateIdenticalToLiveRuns() {
        val promoDoc =
            """
            {"format":"sepzap-studio-loop-fixture","id":"promo-s4-list","appId":"app-list","phases":{}}
            """.trimIndent()
        StudioCreateReplayLab.setProductDocument(promoDoc)
        try {
            val ws = workspace(mutableMapOf("main.js" to "const n = 1\n"))
            ws.createPlanJson =
                """{"invokeActions":[{"connectionId":"pkg:ledger.spend","name":"write"}]}"""
            ws.requestedCapabilitiesJson =
                """[{"connectionId":"pkg:ledger.spend","optional":true}]"""
            assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("capability.invoke"))
            ws.lastPreviewCheckOk = true
            assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("capability.invoke"))
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun withoutReplayInvokeGateStillAppliesWhenPreviewPassed() {
        StudioCreateReplayLab.clear()
        val ws = workspace(mutableMapOf("main.js" to "const n = 1\n"))
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"pkg:ledger.spend","name":"write"}]}"""
        ws.lastPreviewCheckOk = true
        assertNotNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun invokeChipWithoutCallIsBlocked() {
        val ws = workspace(mutableMapOf("main.js" to "const n = 1\n"))
        ws.createIdeaHintJson = """{"invokeActionKeys":["pkg:notes::write"]}"""
        assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("capability.invoke"))
    }

    @Test
    fun commentInvokeDoesNotCount() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "// sepzok.capability.invoke(\"pkg:notes\", \"write\", {})\nconst n = 1\n",
                ),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"pkg:notes","name":"write"}]}"""
        assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("capability.invoke"))
    }

    @Test
    fun listCapabilitiesWithoutLiteralPasses() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "var caps = await sepzok.capability.listCapabilities(); sepzok.capability.invoke(caps[0].connectionId, caps[0].name, {})\n" + absentPeer,
                ),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed","name":"create-list"}]}"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun invokeWrongIdWithoutListIsBlocked() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "sepzok.capability.invoke('pkg:notes', 'write', {})\n",
                ),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed","name":"create-list"}]}"""
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertTrue(gate!!.contains("connectionId"))
        assertTrue(gate.contains("listCapabilities"))
    }

    @Test
    fun planDocsQuoteInvokeIsIgnored() {
        val ws =
            workspace(
                mutableMapOf(
                    "plans/1.md" to "sepzok.capability.invoke('pkg:notes', 'write')",
                    "main.js" to "const n = 1\n",
                ),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"pkg:notes","name":"write"}]}"""
        assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("capability.invoke"))
    }

    @Test
    fun undeclaredHostCapabilityUseIsBlockedUntilSetMeta() {
        val ws = workspace(mutableMapOf("main.js" to "sepzok.speech.speak({ text: '1' })\n"))
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertTrue(gate!!.contains("sepzok-speech"))
        assertTrue(gate.contains("speech_synthesis"))
        assertTrue(gate.contains("optional"))
        ws.requestedCapabilitiesJson = "[]"
        assertNotNull(StudioHostBridgeContract.finishGate(ws))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"sepzok-speech","capabilities":["speech_synthesis"],"optional":true}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"sepzok-speech","capabilities":["speech_synthesis"]}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun anotherConnectionDoesNotCoverUndeclaredUse() {
        val ws = workspace(mutableMapOf("main.js" to "sepzok.speech.speak({ text: '1' })\n"))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"sepzok-llm","capabilities":["chat_completions"]}]"""
        assertTrue(StudioHostBridgeContract.finishGate(ws)!!.contains("sepzok-speech"))
    }

    @Test
    fun commentOnlyHostCallNeedsNoDeclaration() {
        val ws =
            workspace(mutableMapOf("main.js" to "// sepzok.speech.speak({ text: '1' })\nconst n = 1\n"))
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun gatewayCapabilityDoesNotTriggerLightAppInvokeGate() {
        val ws = workspace(mutableMapOf("main.js" to "const n = 1\n"))
        ws.requestedCapabilitiesJson = """[{"connectionId":"sepzok-llm"}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun emptyCatchAroundInvokeIsBlocked() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "var p = sepzok.capability.invoke('pkg:notes', 'write', { arguments: {} }); p.catch(function () {})\n",
                ),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"pkg:notes","name":"write"}]}"""
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertTrue(gate!!.contains("空 catch"))
        assertTrue(gate.contains("light-app-action-invoke"))
    }

    @Test
    fun unrelatedEmptyPromiseCatchDoesNotBlockInvoke() {
        val ws =
            workspace(
                mutableMapOf(
                    "main.js" to
                        "try { JSON.parse(raw) } catch (e) {}\n" +
                            "sepzok.capability.invoke('pkg:notes', 'write', { arguments: {} })\n" +
                            "Promise.resolve().catch(function () {})\n" + absentPeer,
                ),
            )
        ws.createPlanJson =
            """{"invokeActions":[{"connectionId":"pkg:notes","name":"write"}]}"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun lightAppRowThatIsNotOptionalIsBlocked() {
        val ws = workspace(mutableMapOf("main.js" to "sepzok.capability.invoke('pkg:notes', 'write', {})\n" + absentPeer))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"pkg:notes","capabilities":["write"]}]"""
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertNotNull(gate)
        assertTrue(gate!!.contains("optional: true"))
        assertTrue(gate.contains("pkg:notes"))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"pkg:notes","capabilities":["write"],"optional":true},{"connectionId":"pkg:notes","capabilities":["week-total"]}]"""
        assertNotNull(StudioHostBridgeContract.finishGate(ws))
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"pkg:notes","capabilities":["write"],"optional":true}]"""
        assertNull(StudioHostBridgeContract.finishGate(ws))
    }

    @Test
    fun invokeWithoutNotInstalledBranchIsBlocked() {
        val ws =
            workspace(
                mutableMapOf("main.js" to "sepzok.capability.invoke('pkg:notes', 'write', {})\n"),
            )
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"pkg:notes","capabilities":["write"],"optional":true}]"""
        val gate = StudioHostBridgeContract.finishGate(ws)
        assertNotNull(gate)
        assertTrue(gate!!.contains("not_installed"))
        ws.files["main.js"] =
            "sepzok.capability.invoke('pkg:notes', 'write', {})\n// err.code === 'not_installed'\n"
        assertNotNull(StudioHostBridgeContract.finishGate(ws))
        val en =
            workspace(
                mutableMapOf("main.js" to "sepzok.capability.invoke('pkg:notes', 'write', {})\n"),
                locale = "en",
            )
        en.requestedCapabilitiesJson = ws.requestedCapabilitiesJson
        assertTrue(StudioHostBridgeContract.finishGate(en)!!.contains("may not be installed"))
    }
}
