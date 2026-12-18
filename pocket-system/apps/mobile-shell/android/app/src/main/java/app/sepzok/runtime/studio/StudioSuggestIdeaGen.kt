package app.sepzok.runtime.studio

import org.json.JSONObject
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Native [suggest_idea] — keep in sync with generateIdea.ts / resolveSuggestIdeaOpts.
 */
object StudioSuggestIdeaGen {
    fun buildIdeaUserMessage(
        topic: StudioSuggestIdea.Topic,
        locale: String,
        excludeTitles: List<String>? = null,
        excludeGoals: List<String>? = null,
        freshnessPriorCount: Int? = null,
        categoryTitle: String? = null,
        prefHints: String? = null,
        actionHints: String? = null,
        historyNotes: List<String>? = null,
        opinion: String? = null,
        capabilityIds: List<String>? = null,
        sparkKeywords: List<String>? = null,
        capabilityLabels: Map<String, Pair<String, String>> = emptyMap(),
    ): String {
        val category =
            StudioSuggestIdea.CATEGORIES.firstOrNull { it.id == topic.category }
                ?: if (topic.category == StudioSuggestIdea.GAMES_POOL_ID) {
                    StudioSuggestIdea.Category(StudioSuggestIdea.GAMES_POOL_ID, "游戏", "Games")
                } else {
                    null
                }
        val catTitle =
            categoryTitle?.trim()?.ifEmpty { null }
                ?: if (locale == "en") category?.titleEn ?: topic.category else category?.titleZh ?: topic.category
        val topicTitle = if (locale == "en") topic.titleEn else topic.titleZh
        val excluded =
            (excludeTitles ?: emptyList())
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .takeLast(StudioSuggestIdea.IDEA_EXCLUDE_CAP)
        val goalStems =
            (excludeGoals ?: emptyList())
                .map { StudioSuggestIdea.ideaGoalStem(it) }
                .filter { it.isNotEmpty() }
                .takeLast(StudioSuggestIdea.IDEA_EXCLUDE_CAP)
        val priorCount = freshnessPriorCount ?: max(excluded.size, goalStems.size)
        val level = StudioSuggestIdea.ideaFreshnessLevel(priorCount)
        val lines = ArrayList<String>()
        val anyTopic = topic.id == StudioSuggestIdea.IDEA_ANY_TOPIC_ID
        if (anyTopic) {
            lines.add(if (locale == "en") "Any category." else "不限大类。")
            lines.add(if (locale == "en") "Language: en" else "语言：zh-CN")
        } else if (locale == "en") {
            lines.add("StudioSuggestIdea.Category: $catTitle (${topic.category})")
            lines.add("StudioSuggestIdea.Topic: $topicTitle (${topic.id})")
            lines.add("Language: en")
        } else {
            lines.add("大类：$catTitle（${topic.category}）")
            lines.add("小类：$topicTitle（${topic.id}）")
            lines.add("语言：zh-CN")
        }
        lines.add(StudioSuggestIdea.ideaFreshnessLine(locale, level))
        if (topic.id == "voxel-world") {
            lines.add(
                if (locale == "en") {
                    "Make a voxel world: opening walks into this world; build terrain and play from the request; do not make a webpage list."
                } else {
                    "做成方块世界：打开即走进这个世界，按题目搭地形和玩法，不要做成普通网页列表。"
                },
            )
        }
        val caps =
            (capabilityIds ?: emptyList())
                .filter { it in StudioSuggestIdea.CAPABILITY_IDS || it in capabilityLabels }
                .distinct()
        if (caps.isNotEmpty()) {
            val labels = caps.map { StudioSuggestIdea.capabilityLabel(it, locale, capabilityLabels) }
            lines.add(
                if (locale == "en") {
                    "Capabilities: ${labels.joinToString(", ")}"
                } else {
                    "能力：${labels.joinToString("、")}"
                },
            )
            val combo = StudioSuggestIdea.matchedCombo(caps)
            if (combo != null) {
                lines.add(
                    if (locale == "en") "Together: ${combo.titleEn}" else "配套：${combo.titleZh}",
                )
            }
            lines.add(
                if (locale == "en") {
                    "Make the selected capabilities the key interaction, not decoration."
                } else {
                    "想法必须把选中的能力当成关键操作，不要只当摆设。"
                },
            )
            if (caps.contains("shake")) {
                lines.add(
                    if (locale == "en") {
                        "Shake: use the host shake event (sepzok.shake). Do not compute shake from accelerometer readings."
                    } else {
                        "摇动：用宿主摇动事件（sepzok.shake），不要自己用加速度计算。"
                    },
                )
            }
            if (caps.contains("camera")) {
                lines.add(
                    if (locale == "en") {
                        "Live view: use sepzok.camera (host preview). Do not call getUserMedia inside the iframe. Close each transferred ImageBitmap."
                    } else {
                        "实时画面：用 sepzok.camera（宿主开镜），不要在 iframe 里 getUserMedia。过户的 ImageBitmap 用完必须 close。"
                    },
                )
            }
            if (caps.contains("detect")) {
                lines.add(
                    if (locale == "en") {
                        "Faces and objects: use sepzok.detect (boxes only). Do not send pixels or invent a face API."
                    } else {
                        "找脸与物体：用 sepzok.detect（只出框），不要传像素或自造人脸接口。"
                    },
                )
            }
            if (caps.contains("decision")) {
                lines.add(
                    if (locale == "en") {
                        "Decisions: use sepzok.decision.systemOne (choice / score / yes-no). Do not invent a cloud decision API."
                    } else {
                        "决策：用 sepzok.decision.systemOne（选择题 / 打分 / 是否），不要自造云端决策接口。"
                    },
                )
            }
            if (caps.contains("mic_record")) {
                lines.add(
                    if (locale == "en") {
                        "Record audio: use sepzok.speech.record. For transcription also pick Speech recognition. Do not open the microphone in the iframe."
                    } else {
                        "录音：用 sepzok.speech.record；要转写再点语音识别。不要在 iframe 里开麦。"
                    },
                )
            }
            if (caps.contains("speech_recognize_online") || caps.contains("speech_synthesis_online")) {
                lines.add(
                    if (locale == "en") {
                        "Online dictation and speech: still use sepzok.speech. The host routes to the online engine. Do not add a cloud speech SDK."
                    } else {
                        "在线听写朗读：仍用 sepzok.speech，宿主会走网上听写或朗读。不要另接云语音 SDK。"
                    },
                )
            }
            if (caps.contains("translate_online")) {
                lines.add(
                    if (locale == "en") {
                        "Online translate: still use sepzok.translate. Do not call sepzok.ai or sepzok.reply to translate."
                    } else {
                        "在线翻译：仍用 sepzok.translate，不要用 sepzok.ai 或 sepzok.reply 冒充翻译。"
                    },
                )
            }
            if (caps.contains("provide_actions")) {
                lines.add(
                    if (locale == "en") {
                        "Callable: expose set_meta quickActions (and input ports if needed). Other apps invoke via sepzok.capability.invoke with pkg:/light: after the user grants. Read light-app-action-provide."
                    } else {
                        "可供调用：用 set_meta quickActions（需要时再加接收口）。其它应用经用户授权后用 sepzok.capability.invoke 打 pkg:/light:。先读 light-app-action-provide。"
                    },
                )
            }
        }
        val prefs = prefHints?.trim().orEmpty()
        if (prefs.isNotEmpty()) {
            lines.add(if (locale == "en") "Making preferences: $prefs" else "制作偏好：$prefs")
        }
        val actions = actionHints?.trim().orEmpty()
        if (actions.isNotEmpty()) lines.add(actions)
        val history = (historyNotes ?: emptyList()).map { it.trim() }.filter { it.isNotEmpty() }
        if (history.isNotEmpty()) {
            lines.add(
                if (locale == "en") {
                    "Already said: ${history.joinToString(" · ")}"
                } else {
                    "用户已说：${history.joinToString(" · ")}"
                },
            )
        }
        val sparks =
            (sparkKeywords ?: emptyList()).map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(6)
        if (sparks.isNotEmpty()) {
            lines.add(
                if (locale == "en") {
                    "Keywords: ${sparks.joinToString(", ")}"
                } else {
                    "关键词：${sparks.joinToString("、")}"
                },
            )
            lines.add(
                if (locale == "en") {
                    "The idea must land on these words."
                } else {
                    "想法必须落在这些词上。"
                },
            )
        }
        val note = opinion?.trim().orEmpty()
        if (note.isNotEmpty()) {
            lines.add(if (locale == "en") "User note: $note" else "用户意见：$note")
        }
        if (excluded.isNotEmpty()) {
            lines.add(
                if (locale == "en") {
                    "Do not reuse these titles: ${excluded.joinToString(" / ")}"
                } else {
                    "不要再用这些标题：${excluded.joinToString(" / ")}"
                },
            )
        }
        if (goalStems.isNotEmpty()) {
            lines.add(
                if (locale == "en") {
                    "Do not reuse these hooks: ${goalStems.joinToString(" / ")}"
                } else {
                    "不要再用这些做法：${goalStems.joinToString(" / ")}"
                },
            )
        }
        return lines.joinToString("\n")
    }

    fun promptLooksMinorTargeted(text: String): Boolean {
        val lower = text.lowercase()
        return text.contains("儿童社区") ||
            text.contains("未成年人交友") ||
            text.contains("儿童账号") ||
            Regex("kids?\\s*social", RegexOption.IGNORE_CASE).containsMatchIn(text) ||
            Regex("under-?18\\s*dating", RegexOption.IGNORE_CASE).containsMatchIn(lower)
    }

    fun parseIdeaJson(raw: String): Pair<String, String> {
        val text = stripFence(raw)
        val parsed =
            try {
                JSONObject(text)
            } catch (_: Exception) {
                val start = text.indexOf('{')
                val end = text.lastIndexOf('}')
                if (start < 0 || end <= start) throw IllegalStateException("idea_parse")
                try {
                    JSONObject(text.substring(start, end + 1))
                } catch (_: Exception) {
                    throw IllegalStateException("idea_parse")
                }
            }
        val title = parsed.optString("title").trim()
        val goal = parsed.optString("goal").trim()
        if (title.isEmpty() || goal.isEmpty()) throw IllegalStateException("idea_parse")
        if (promptLooksMinorTargeted("$title $goal")) throw IllegalStateException("idea_forbidden")
        return title to goal
    }

    fun generate(
        hintJson: String?,
        note: String,
        locale: String,
        complete: StudioIdeaComplete,
        random: () -> Double = { Math.random() },
        packId: String = "",
    ): StudioSuggestIdea.IdeaCard {
        val hint =
            try {
                if (hintJson.isNullOrBlank()) JSONObject() else JSONObject(hintJson)
            } catch (_: Exception) {
                JSONObject()
            }
        val resolved = StudioSuggestIdea.resolve(hint, note)
        val custom = resolved.customTopic
        val customReady =
            custom != null &&
                (custom.topicTitle.trim().isNotEmpty() || custom.categoryTitle.trim().isNotEmpty())
        val hasCategoryPool =
            !resolved.categoryIds.isNullOrEmpty() ||
                !resolved.categoryId.isNullOrBlank() ||
                !resolved.topicIds.isNullOrEmpty() ||
                !resolved.topicId.isNullOrBlank()
        val picked = if (hasCategoryPool) StudioSuggestIdea.pickRandomTopic(resolved, random) else null
        val topic =
            if (customReady) {
                StudioSuggestIdea.buildCustomIdeaTopic(custom!!)
            } else {
                picked
                    ?: if (
                        !resolved.capabilityIds.isNullOrEmpty() ||
                        !resolved.sparkKeywords.isNullOrEmpty() ||
                        !resolved.opinion.isNullOrBlank()
                    ) {
                        StudioSuggestIdea.ANY_TOPIC
                    } else {
                        throw IllegalStateException("idea_no_topic")
                    }
            }
        val user =
            buildIdeaUserMessage(
                topic = topic,
                locale = if (locale == "en") "en" else "zh-CN",
                excludeTitles = resolved.excludeTitles,
                excludeGoals = resolved.excludeGoals,
                freshnessPriorCount = resolved.freshnessPriorCount,
                categoryTitle = if (customReady) custom!!.categoryTitle.trim() else null,
                prefHints = resolved.prefHints,
                actionHints = resolved.actionHints,
                historyNotes = resolved.historyNotes,
                opinion = resolved.opinion,
                capabilityIds = resolved.capabilityIds,
                capabilityLabels = resolved.capabilityLabels,
                sparkKeywords = resolved.sparkKeywords,
            )
        val priorCount =
            resolved.freshnessPriorCount
                ?: max(
                    (resolved.excludeTitles ?: emptyList()).map { it.trim() }.count { it.isNotEmpty() },
                    (resolved.excludeGoals ?: emptyList()).map { StudioSuggestIdea.ideaGoalStem(it) }.count { it.isNotEmpty() },
                )
        val temperature = StudioSuggestIdea.ideaTemperature(StudioSuggestIdea.ideaFreshnessLevel(priorCount))
        val system = StudioSuggestIdea.createIdeaSystem(packId, if (locale == "en") "en" else "zh-CN")
        val raw = complete.complete(system, user, temperature)
        return try {
            val parsed = parseIdeaJson(raw)
            StudioSuggestIdea.IdeaCard(parsed.first, parsed.second, topic)
        } catch (err: IllegalStateException) {
            if (err.message != "idea_parse") throw err
            val retry = complete.complete(system, user, StudioSuggestIdea.IDEA_PARSE_RETRY_TEMPERATURE)
            val parsed = parseIdeaJson(retry)
            StudioSuggestIdea.IdeaCard(parsed.first, parsed.second, topic)
        }
    }

    fun cardJson(idea: StudioSuggestIdea.IdeaCard): String =
        JSONObject().put("title", idea.title).put("goal", idea.goal).toString()

    private fun stripFence(raw: String): String {
        val trimmed = raw.trim()
        val fenced = Regex("^```(?:json)?\\s*([\\s\\S]*?)\\s*```$", RegexOption.IGNORE_CASE).matchEntire(trimmed)
        return (fenced?.groupValues?.getOrNull(1) ?: trimmed).trim()
    }
}
