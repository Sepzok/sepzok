package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

@RunWith(Parameterized::class)
class StudioLoopDecideTest(
    private val caseId: String,
    private val row: JSONObject,
) {
    @Test
    fun matchesSharedCase() {
        val fn = row.getString("fn")
        val input = row.getJSONObject("input")
        when (fn) {
            "looksLikeUserQuestion" -> {
                assertEquals(
                    row.getBoolean("expectBool"),
                    StudioLoopDecide.looksLikeUserQuestion(input.optString("text")),
                )
            }
            "canNudgeFinish" -> {
                assertEquals(
                    row.getBoolean("expectBool"),
                    StudioLoopDecide.canNudgeFinish(
                        mutated = input.optBoolean("mutated"),
                        workspaceTag = input.optString("workspaceTag"),
                        awaiting = input.optBoolean("awaiting"),
                        finished = input.optBoolean("finished"),
                    ),
                )
            }
            "deriveRetryNoToolTextOnce" -> {
                assertEquals(
                    row.getBoolean("expectBool"),
                    StudioLoopDecide.deriveRetryNoToolTextOnce(
                        packId = input.optString("packId"),
                        workspace = input.optString("workspace"),
                        domain = input.optString("domain"),
                    ),
                )
            }
            "deriveRunEndCheck" -> {
                assertEquals(
                    row.getBoolean("expectBool"),
                    StudioLoopDecide.deriveRunEndCheck(
                        packId = input.optString("packId"),
                        workspace = input.optString("workspace"),
                        domain = input.optString("domain"),
                    ),
                )
            }
            "decideSuiteChatAfterReply" -> {
                assertDecision(
                    StudioLoopDecide.decideSuiteChatAfterReply(
                        locale = input.optString("locale", "zh-CN"),
                        salvaged = input.optBoolean("salvaged"),
                        emptyStarter = input.optBoolean("emptyStarter"),
                        truncated = input.optBoolean("truncated"),
                        lengthContinues = input.optInt("lengthContinues"),
                    ),
                )
            }
            "decideAfterTools" -> {
                assertDecision(
                    StudioLoopDecide.decideAfterTools(
                        StudioLoopDecide.AfterToolsInput(
                            awaiting = input.optBoolean("awaiting"),
                            finished = input.optBoolean("finished"),
                            atMaxTurns = input.optBoolean("atMaxTurns"),
                            waitingConfirm = input.optBoolean("waitingConfirm"),
                        ),
                    ),
                )
            }
            else -> {
                assertDecision(
                    StudioLoopDecide.decideNoToolCalls(
                        StudioLoopDecide.NoToolCallsInput(
                            locale = input.optString("locale", "zh-CN"),
                            workspaceTag = input.optString("workspaceTag"),
                            mutated = input.optBoolean("mutated"),
                            hasFiles = input.optBoolean("hasFiles"),
                            hasAssistantText = input.optBoolean("hasAssistantText"),
                            assistantText = input.optString("assistantText"),
                            finishReason = input.optString("finishReason", "stop"),
                            lengthContinues = input.optInt("lengthContinues"),
                            finishNudged = input.optBoolean("finishNudged"),
                            retryNoToolTextOnce = input.optBoolean("retryNoToolTextOnce"),
                            pageRetried = input.optBoolean("pageRetried"),
                            awaiting = input.optBoolean("awaiting"),
                            finished = input.optBoolean("finished"),
                            previewOk = input.optBoolean("previewOk"),
                            finishReady =
                                if (input.has("finishReady")) {
                                    input.optBoolean("finishReady")
                                } else {
                                    input.optBoolean("previewOk")
                                },
                            skipNudge = input.optBoolean("skipNudge"),
                            packId = input.optString("packId"),
                            emptyVoxelIsland = input.optBoolean("emptyVoxelIsland"),
                        ),
                    ),
                )
            }
        }
    }

    private fun assertDecision(got: StudioLoopDecide.Decision) {
        val action = StudioLoopDecide.actionName(got)
        if (row.has("forbidAction")) {
            assertNotEquals(row.getString("forbidAction"), action)
        }
        if (row.has("expectAction")) {
            assertEquals(row.getString("expectAction"), action)
        }
        if (row.has("expectEndReason") && got is StudioLoopDecide.Decision.Done) {
            assertEquals(row.getString("expectEndReason"), got.endReason)
        }
        if (row.has("expectKind") && got is StudioLoopDecide.Decision.ErrorKind) {
            assertEquals(row.getString("expectKind"), got.kind)
        }
        if (row.has("expectHintContains")) {
            val hint =
                when (got) {
                    is StudioLoopDecide.Decision.NudgeFinish -> got.hint
                    is StudioLoopDecide.Decision.ForceFinish -> got.hint
                    is StudioLoopDecide.Decision.PageRetry -> got.hint
                    else -> {
                        fail("hint on ${StudioLoopDecide.actionName(got)}")
                        ""
                    }
                }
            assertTrue(hint.contains(row.getString("expectHintContains")))
        }
    }

    companion object {
        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun cases(): List<Array<Any>> {
            val raw =
                StudioLoopDecideTest::class.java.classLoader!!
                    .getResourceAsStream("studio/loopDecide.cases.json")!!
                    .bufferedReader()
                    .readText()
            val arr = JSONObject(raw).getJSONArray("cases")
            val out = ArrayList<Array<Any>>(arr.length())
            for (i in 0 until arr.length()) {
                val row = arr.getJSONObject(i)
                out.add(arrayOf(row.getString("id"), row))
            }
            return out
        }
    }
}
