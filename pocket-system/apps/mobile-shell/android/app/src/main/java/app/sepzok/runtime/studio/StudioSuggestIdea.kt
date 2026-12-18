package app.sepzok.runtime.studio

import org.json.JSONObject
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

fun interface StudioIdeaComplete {
    fun complete(system: String, user: String, temperature: Double): String
}

/**
 * Native [suggest_idea] — keep in sync with generateIdea.ts / resolveSuggestIdeaOpts.
 */
object StudioSuggestIdea {
    const val CUSTOM_STORE_ID = "custom"
    const val IDEA_ANY_TOPIC_ID = "any"
    const val IDEA_EXCLUDE_CAP = 8
    const val IDEA_GOAL_STEM_LEN = 24
    const val IDEA_PARSE_RETRY_TEMPERATURE = 0.7
    val IDEA_TEMPERATURES = doubleArrayOf(0.85, 1.0, 1.15, 1.25)

    /** Stable prefix — do not interpolate request-specific fields here. */
    const val CREATE_IDEA_SYSTEM =
        """你为随造轻应用想一条可立刻动手做的想法。
当前版本默认只用单页内的触控、输入、绘图、计算、前台计时和本地存储。额外功能只用本次「能力」「联动」或「调用动作」明确列出的项目；未列出就不要依赖。手机硬件、方向词、示例和用户愿望都不能证明功能可用。不要假设能后台运行、控制其他应用、获取实时数据或生成媒体。逐条核对关键操作，超出范围时保留目的，改用手动输入、选择或本地计算。
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"title":"…","goal":"…"}
title：不超过 12 个汉字或 6 个英文词。
goal：一句自然话（跟用户消息的语言走），说明做什么、关键操作；40～90 字。
必须是单页轻应用：数据留在这台设备，不要自建后端。
不要默认做成限时挑战、倒计时或「做完一轮」；只有题材本身就是计时（番茄钟、组间休息）才加计时。
不要默认做成必须会说话或会整理的对话；只有这对用的人明显更省事时才写进 goal。
禁止联机对战、账号社交、完整游戏引擎、未成年人交友或社区、儿童账号。
不要复述这些要求。"""

    const val CREATE_IDEA_SYSTEM_EN =
        """Invent one Sepzok light-app idea that can be built immediately.
In this version, assume only touch, input, drawing, computation, foreground timers and local storage on one page. Use extra features only when explicitly listed under Capabilities, Connect or Invoke actions for this request. Hardware, keywords, examples and wishes do not establish support. Never assume background execution, control of other apps, live data or media generation. Check each key action and preserve the goal with manual input, choices or local computation when needed.
Output one JSON object only, no markdown, no explanation. Shape: {"title":"…","goal":"…"}
title: at most 6 English words. Write title and goal in English; no Chinese unless the user note is Chinese.
goal: one natural English sentence describing what it does and the key action; 12–28 words.
Must be a single-page light app: data stays on this device, no custom backend.
Do not default to timed challenges, countdowns, or "one round"; add a timer only if the topic is timing (pomodoro, rest between sets).
Do not default to a talking or organizing chat; put that in the goal only when it clearly saves the user work.
No online PvP, account social, full game engines, underage dating/community, or child accounts.
Do not restate these rules."""

    /** Stable prefix — MiniCPM standalone HTML. Do not mix into CREATE_IDEA_SYSTEM. */
    const val CREATE_IDEA_SYSTEM_MINICPM =
        """你为随造独立网页想一条可立刻动手做的想法。
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"title":"…","goal":"…"}
title：不超过 12 个汉字或 6 个英文词。
goal：一句自然话（跟用户消息的语言走），说明做什么；40～90 字。
必须是能单独打开的完整 HTML 页（介绍、菜单、活动页）。数据留在这台设备。
不要登录、联网后台、3D、游戏、摄像头或语音能力。
不要复述这些要求。"""

    const val CREATE_IDEA_SYSTEM_MINICPM_EN =
        """Invent one Sepzok standalone webpage idea that can be built immediately.
Output one JSON object only, no markdown, no explanation. Shape: {"title":"…","goal":"…"}
title: at most 6 English words. Write title and goal in English; no Chinese unless the user note is Chinese.
goal: one natural English sentence describing what it does; 12–28 words.
Must be a complete HTML page that opens on its own (intro, menu, event page). Data stays on this device.
No login, networked backend, 3D, games, camera, or speech capabilities.
Do not restate these rules."""

    fun createIdeaSystem(packId: String, locale: String = "zh-CN"): String {
        val english = locale == "en"
        return if (StudioLoopDecide.isMinicpmFamily(packId)) {
            if (english) CREATE_IDEA_SYSTEM_MINICPM_EN else CREATE_IDEA_SYSTEM_MINICPM
        } else {
            if (english) CREATE_IDEA_SYSTEM_EN else CREATE_IDEA_SYSTEM
        }
    }

    data class Category(val id: String, val titleZh: String, val titleEn: String)

    data class Topic(
        val id: String,
        val category: String,
        val titleZh: String,
        val titleEn: String,
        val heavy: Boolean = false,
        val voxel: Boolean = false,
    )

    data class CustomTopic(
        val categoryTitle: String,
        val topicTitle: String,
        val categoryId: String?,
    )

    data class Capability(val id: String, val titleZh: String, val titleEn: String)

    data class Combo(val id: String, val titleZh: String, val titleEn: String, val members: List<String>)

    data class Resolved(
        val categoryId: String?,
        val categoryIds: List<String>?,
        val topicId: String?,
        val topicIds: List<String>?,
        val capabilityIds: List<String>?,
        val customTopic: CustomTopic?,
        val excludeTitles: List<String>?,
        val excludeGoals: List<String>?,
        val freshnessPriorCount: Int?,
        val historyNotes: List<String>?,
        val prefHints: String?,
        val actionHints: String?,
        val opinion: String?,
        val allowHeavy: Boolean,
        val allowVoxel: Boolean,
        val sparkKeywords: List<String>? = null,
        /** Titles for generation-plugin ids the host sent (no static row here). */
        val capabilityLabels: Map<String, Pair<String, String>> = emptyMap(),
    )

    data class IdeaCard(val title: String, val goal: String, val topic: Topic)

    internal const val GAMES_POOL_ID = "games"

    private val LEGACY_DOMAIN_ALIAS =
        mapOf(
            "boardGames" to "games",
            "lightGames" to "games",
            "healthNews" to "health",
            "journalLife" to "life",
            "productivity" to "tools",
            "parentLearn" to "learn",
            "heavy3d" to "creative",
            "heavy2d" to "creative",
        )

    private val LEGACY_L1 =
        mapOf(
            "tools" to ("app" to "工具"),
            "life" to ("app" to "生活"),
            "office" to ("app" to "办公"),
            "finance" to ("app" to "财经"),
            "health" to ("app" to "健康"),
            "learn" to ("app" to "学习"),
            "entertainment" to ("app" to "娱乐"),
            "social" to ("app" to "社交"),
            "info" to ("app" to "资讯"),
            "creative" to ("app" to "创意"),
        )

    private val LEGACY_TOPICS =
        listOf(
            Triple("efficiency", "tools", "效率"),
            Triple("focus", "tools", "计时"),
            Triple("convert", "tools", "换算"),
            Triple("checklist", "tools", "清单"),
            Triple("system", "tools", "系统"),
            Triple("daily", "life", "日常"),
            Triple("habit", "life", "习惯"),
            Triple("journal", "life", "日记"),
            Triple("chores", "life", "家务"),
            Triple("memo", "life", "备忘"),
            Triple("travel", "life", "出行"),
            Triple("docs", "office", "文档"),
            Triple("calendar", "office", "日程"),
            Triple("meeting", "office", "会议"),
            Triple("collab", "office", "协作"),
            Triple("notes", "office", "笔记"),
            Triple("ledger", "finance", "收支"),
            Triple("budget", "finance", "预算"),
            Triple("invest", "finance", "投资"),
            Triple("fx", "finance", "汇率"),
            Triple("bills", "finance", "账单"),
            Triple("workout", "health", "运动"),
            Triple("diet", "health", "饮食"),
            Triple("sleep", "health", "作息"),
            Triple("meditate", "health", "冥想"),
            Triple("cycle", "health", "经期"),
            Triple("words", "learn", "单词"),
            Triple("quiz", "learn", "测验"),
            Triple("course", "learn", "课程"),
            Triple("parent", "learn", "亲子"),
            Triple("exam", "learn", "备考"),
            Triple("music", "entertainment", "音乐"),
            Triple("video", "entertainment", "视频"),
            Triple("comics", "entertainment", "漫画"),
            Triple("fun", "entertainment", "趣味"),
            Triple("radio", "entertainment", "广播"),
            Triple("casual", "games", "休闲"),
            Triple("puzzle", "games", "益智"),
            Triple("board-games", "games", "棋牌"),
            Triple("action", "games", "动作"),
            Triple("sim", "games", "模拟"),
            Triple("chat", "social", "聊天"),
            Triple("circle", "social", "圈子"),
            Triple("comms", "social", "通讯"),
            Triple("news", "info", "新闻"),
            Triple("reading", "info", "阅读"),
            Triple("collect", "info", "收藏"),
            Triple("draw", "creative", "绘画"),
            Triple("photo", "creative", "拍照"),
            Triple("write", "creative", "写作"),
            Triple("design", "creative", "设计"),
            Triple("scene-3d", "creative", "立体"),
        )

    private fun directionCategoryId(tree: String, zh: String) = "$tree:$zh"

    private fun directionTopicId(tree: String, l1: String, l2: String) = "$tree:$l1/$l2"

    fun canonicalDomainId(domain: String): String {
        val aliased = LEGACY_DOMAIN_ALIAS[domain] ?: domain
        if (aliased == GAMES_POOL_ID) return GAMES_POOL_ID
        val l1 = LEGACY_L1[aliased] ?: return aliased
        return directionCategoryId(l1.first, l1.second)
    }

    private fun buildGuideTables(): Pair<List<Category>, List<Topic>> {
        val categories = ArrayList<Category>()
        val topics = ArrayList<Topic>()
        for (l0 in StudioDirectionTaxonomy.children(null)) {
            for (l1 in StudioDirectionTaxonomy.children(l0.id)) {
                val catId = directionCategoryId(l1.tree, l1.labelZh)
                categories.add(Category(catId, l1.labelZh, l1.labelEn))
                for (l2 in StudioDirectionTaxonomy.children(l1.id)) {
                    topics.add(
                        Topic(
                            directionTopicId(l1.tree, l1.labelZh, l2.labelZh),
                            catId,
                            l2.labelZh,
                            l2.labelEn,
                            heavy = l1.labelZh == "创意" && l2.labelZh == "立体",
                        ),
                    )
                }
                if (l1.tree == "game" && l1.labelZh == "生存建造") {
                    topics.add(
                        Topic("voxel-world", catId, "方块世界", "Voxel", voxel = true),
                    )
                }
            }
        }
        return categories to topics
    }

    private val GUIDE_TABLES by lazy { buildGuideTables() }

    val CATEGORIES: List<Category>
        get() = GUIDE_TABLES.first

    val TOPICS: List<Topic>
        get() = GUIDE_TABLES.second

    val CAPABILITIES =
        listOf(
            Capability("speech_recognize", "语音识别", "Speech recognition"),
            Capability("speech_recognize_online", "在线听写", "Online dictation"),
            Capability("speech_synthesis", "语音播放", "Speech playback"),
            Capability("speech_synthesis_online", "在线朗读", "Online speech"),
            Capability("slm", "本地 AI", "On-device AI"),
            Capability("llm", "在线 AI", "Online AI"),
            Capability("translate", "本地翻译", "On-device translate"),
            Capability("translate_online", "在线翻译", "Online translate"),
            Capability("media", "拍照选图", "Camera and album"),
            Capability("camera", "实时画面", "Live view"),
            Capability("mic_record", "录音", "Record audio"),
            Capability("ocr", "文字识别", "Text recognition"),
            Capability("detect", "找脸与物体", "Faces and objects"),
            Capability("decision", "本机决策", "On-device decisions"),
            Capability("activity", "步数", "Steps"),
            Capability("motion", "体感", "Motion"),
            Capability("shake", "摇动", "Shake"),
            Capability("haptic", "触感", "Haptics"),
            Capability("remind", "提醒", "Reminders"),
            Capability("share", "分享", "Share"),
            Capability("web_search", "联网搜索", "Web search"),
            Capability("provide_actions", "可供调用", "Callable"),
        )

    val COMBOS =
        listOf(
            Combo("voice-chat", "语音对话", "Voice chat", listOf("speech_recognize", "slm", "speech_synthesis")),
            Combo("voice-chat-online", "在线语音对话", "Online voice chat", listOf("speech_recognize_online", "llm", "speech_synthesis_online")),
            Combo("look-read", "看图识字", "Read from photo", listOf("ocr", "media")),
            Combo("dictate-speak", "听写朗读", "Dictation and speech", listOf("speech_recognize", "speech_synthesis")),
            Combo("dictate-speak-online", "在线听写朗读", "Online dictation and speech", listOf("speech_recognize_online", "speech_synthesis_online")),
            Combo("steps-remind", "计步提醒", "Step reminders", listOf("activity", "remind")),
        )

    val ANY_TOPIC = Topic(IDEA_ANY_TOPIC_ID, "app:工具", "不限", "Any")

    internal val CAPABILITY_IDS = CAPABILITIES.map { it.id }.toSet()

    fun isCustomStoreId(id: String?): Boolean = id == CUSTOM_STORE_ID

    fun luckyCustomTopic(
        categoryId: String?,
        topicId: String?,
        categoryCustom: String,
        topicCustom: String,
    ): CustomTopic? {
        if (!isCustomStoreId(categoryId) && !isCustomStoreId(topicId)) return null
        val categoryTitle = categoryCustom.trim()
        val topicTitle = topicCustom.trim()
        if (categoryTitle.isEmpty() && topicTitle.isEmpty()) return null
        return CustomTopic(
            categoryTitle = categoryTitle.ifEmpty { topicTitle },
            topicTitle = topicTitle.ifEmpty { categoryTitle },
            categoryId = categoryId?.takeIf { isCreateDomainId(it) },
        )
    }

    fun resolve(hint: JSONObject, note: String): Resolved {
        val custom =
            luckyCustomTopic(
                hint.optString("categoryId").trim().takeIf { it.isNotEmpty() },
                hint.optString("topicId").trim().takeIf { it.isNotEmpty() },
                hint.optString("categoryCustom"),
                hint.optString("topicCustom"),
            )
        val excludeTitles = stringList(hint, "excludeTitles")
        val excludeGoals = stringList(hint, "excludeGoals")
        val freshnessPriorCount =
            if (hint.has("freshnessPriorCount") && !hint.isNull("freshnessPriorCount")) {
                hint.optInt("freshnessPriorCount").coerceAtLeast(0)
            } else {
                null
            }
        val historyNotes = stringList(hint, "historyNotes")
        val categoryIds =
            stringList(hint, "categoryIds").filter { it.isNotEmpty() && !isCustomStoreId(it) }
        val topicIds = stringList(hint, "topicIds")
        val capabilityLabels = capabilityLabelsFrom(hint)
        val capabilityIds =
            stringList(hint, "capabilityIds")
                .filter { it in CAPABILITY_IDS || it in capabilityLabels }
                .distinct()
        val ideaNotes = hint.optString("ideaNotes").trim()
        val sparkKeywords = stringList(hint, "sparkPicks").map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(6)
        val categoryIdRaw = hint.optString("categoryId").trim()
        val topicIdRaw = hint.optString("topicId").trim()
        val prefHints = hint.optString("prefHints").trim()
        val actionHints = hint.optString("actionHints").trim()
        return Resolved(
            categoryId =
                if (custom != null || categoryIdRaw.isEmpty() || isCustomStoreId(categoryIdRaw)) {
                    null
                } else {
                    categoryIdRaw
                },
            categoryIds = if (custom != null || categoryIds.isEmpty()) null else categoryIds,
            topicId =
                if (custom != null || topicIdRaw.isEmpty() || isCustomStoreId(topicIdRaw)) {
                    null
                } else {
                    topicIdRaw
                },
            topicIds = if (custom != null || topicIds.isEmpty()) null else topicIds,
            capabilityIds = capabilityIds.takeIf { it.isNotEmpty() },
            capabilityLabels = capabilityLabels,
            customTopic = custom,
            excludeTitles = excludeTitles.takeIf { it.isNotEmpty() },
            excludeGoals = excludeGoals.takeIf { it.isNotEmpty() },
            freshnessPriorCount = freshnessPriorCount,
            historyNotes = historyNotes.takeIf { it.isNotEmpty() },
            prefHints = prefHints.ifEmpty { null },
            actionHints = actionHints.ifEmpty { null },
            opinion = note.trim().ifEmpty { ideaNotes }.ifEmpty { null },
            allowHeavy = hint.optBoolean("allowHeavy", false),
            allowVoxel = hint.optBoolean("allowVoxel", false),
            sparkKeywords = sparkKeywords.takeIf { it.isNotEmpty() },
        )
    }

    private fun topicIsListed(topic: Topic, allowHeavy: Boolean, allowVoxel: Boolean): Boolean {
        if (topic.heavy && !allowHeavy) return false
        if (topic.voxel && !allowVoxel) return false
        return true
    }

    fun isCreateDomainId(id: String): Boolean {
        if (id == GAMES_POOL_ID) return true
        if (id in LEGACY_L1 || id in LEGACY_DOMAIN_ALIAS) return true
        return CATEGORIES.any { it.id == id }
    }

    fun getTopicById(id: String, allowHeavy: Boolean, allowVoxel: Boolean): Topic? {
        val listed = topicsForGuide(allowHeavy, allowVoxel)
        listed.firstOrNull { it.id == id }?.let { return it }
        val hint = LEGACY_TOPICS.firstOrNull { it.first == id } ?: return null
        val cat = canonicalDomainId(hint.second)
        val pool =
            if (cat == GAMES_POOL_ID) {
                listed.filter { it.category.startsWith("game:") }
            } else {
                listed.filter { it.category == cat }
            }
        pool.firstOrNull { it.titleZh == hint.third }?.let { return it }
        if (hint.second == GAMES_POOL_ID) {
            val catId = directionCategoryId("game", hint.third)
            val l1 = CATEGORIES.firstOrNull { it.id == catId }
            if (l1 != null) {
                return Topic(catId, catId, hint.third, l1.titleEn)
            }
        }
        val unrestricted = topicsForGuide(true, true)
        val known =
            if (cat == GAMES_POOL_ID) {
                unrestricted.any { it.titleZh == hint.third && it.category.startsWith("game:") }
            } else {
                unrestricted.any { it.category == cat && it.titleZh == hint.third }
            }
        if (!known && cat != GAMES_POOL_ID) {
            return Topic(hint.first, cat, hint.third, hint.third)
        }
        return null
    }

    fun topicsForGuide(allowHeavy: Boolean, allowVoxel: Boolean = false): List<Topic> =
        TOPICS.filter { topicIsListed(it, allowHeavy, allowVoxel) }

    fun topicsForCategory(category: String, allowHeavy: Boolean, allowVoxel: Boolean = false): List<Topic> {
        val canonical = canonicalDomainId(category)
        return TOPICS.filter { topic ->
            if (!topicIsListed(topic, allowHeavy, allowVoxel)) return@filter false
            if (canonical == GAMES_POOL_ID) topic.category.startsWith("game:")
            else topic.category == canonical
        }
    }

    fun topicsForCategories(
        categories: List<String>,
        allowHeavy: Boolean,
        allowVoxel: Boolean = false,
    ): List<Topic> {
        val seen = HashSet<String>()
        val out = ArrayList<Topic>()
        for (raw in categories) {
            if (!isCreateDomainId(raw) && !isCreateDomainId(canonicalDomainId(raw))) continue
            for (topic in topicsForCategory(raw, allowHeavy, allowVoxel)) {
                if (!seen.add(topic.id)) continue
                out.add(topic)
            }
        }
        return out
    }

    fun pickRandomTopic(
        resolved: Resolved,
        random: () -> Double = { Math.random() },
    ): Topic? {
        val allowHeavy = resolved.allowHeavy
        val allowVoxel = resolved.allowVoxel
        // Same mapping as generateCreateIdea: topicIds win; else category union;
        // a lone written-back topicId is a pool only when categoryIds is empty.
        val topicIds =
            resolved.topicIds?.takeIf { it.isNotEmpty() }
                ?: if (resolved.categoryIds.isNullOrEmpty() && !resolved.topicId.isNullOrBlank()) {
                    listOf(resolved.topicId!!)
                } else {
                    null
                }
        val categories =
            resolved.categoryIds?.takeIf { it.isNotEmpty() }
                ?: resolved.categoryId?.let { listOf(it) }
        val pool =
            (
                topicIds?.let { ids ->
                    ids.mapNotNull { getTopicById(it, allowHeavy, allowVoxel) }
                }
                    ?: categories?.let { topicsForCategories(it, allowHeavy, allowVoxel) }
                    ?: topicsForGuide(allowHeavy, allowVoxel)
            ).toList()
        if (pool.isEmpty()) return null
        val idx =
            min(pool.size - 1, max(0, floor(random() * pool.size).toInt()))
        return pool[idx]
    }

    fun buildCustomIdeaTopic(custom: CustomTopic): Topic {
        val topicTitle = custom.topicTitle.trim().ifEmpty { custom.categoryTitle.trim() }
        val categoryTitle = custom.categoryTitle.trim().ifEmpty { topicTitle }
        return Topic(
            id = CUSTOM_STORE_ID,
            category = custom.categoryId ?: "tools",
            titleZh = topicTitle.ifEmpty { categoryTitle },
            titleEn = topicTitle.ifEmpty { categoryTitle },
        )
    }

    fun ideaGoalStem(goal: String): String {
        val trimmed = goal.trim()
        if (trimmed.isEmpty()) return ""
        val clause = trimmed.split(Regex("[，。；;,]")).firstOrNull()?.trim().orEmpty().ifEmpty { trimmed }
        return clause.take(IDEA_GOAL_STEM_LEN)
    }

    fun ideaFreshnessLevel(priorCount: Int): Int =
        when {
            priorCount <= 0 -> 0
            priorCount == 1 -> 1
            priorCount == 2 -> 2
            else -> 3
        }

    fun ideaTemperature(level: Int): Double = IDEA_TEMPERATURES[level.coerceIn(0, 3)]

    fun ideaFreshnessLine(locale: String, level: Int): String {
        val i = level.coerceIn(0, 3)
        return if (locale == "en") {
            arrayOf(
                "Give one concrete hook. Avoid the most common template for this topic (generic list, quiz, or timer unless the topic is that).",
                "Retry 2. Change the hook or mechanic, not just the title.",
                "Retry 3. Shift the audience, setting, or the one surprising interaction.",
                "Retry 4+. Push a less obvious angle. Still a single-page local app.",
            )[i]
        } else {
            arrayOf(
                "给一个具体切入点。避开这类题材最常见的模板（除非题材本身就是清单、测验或计时）。",
                "第 2 次。换切入点或玩法，不要只改标题。",
                "第 3 次。换使用对象、场景，或一个出人意料的操作。",
                "第 4 次起。再偏一点，仍是单页本地轻应用。",
            )[i]
        }
    }

    /** Host-supplied titles for generation ids: { id: { zh, en } }. Core ids are not expected here. */
    fun capabilityLabelsFrom(hint: JSONObject): Map<String, Pair<String, String>> {
        val obj = hint.optJSONObject("capabilityLabels") ?: return emptyMap()
        val out = LinkedHashMap<String, Pair<String, String>>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val id = keys.next().trim()
            val row = obj.optJSONObject(id) ?: continue
            val zh = row.optString("zh").trim()
            val en = row.optString("en").trim()
            if (id.isNotEmpty() && zh.isNotEmpty() && en.isNotEmpty()) out[id] = zh to en
        }
        return out
    }

    fun capabilityLabel(
        id: String,
        locale: String,
        extra: Map<String, Pair<String, String>> = emptyMap(),
    ): String {
        extra[id]?.let { (zh, en) -> return if (locale == "en") en else zh }
        val row = CAPABILITIES.firstOrNull { it.id == id } ?: return ""
        return if (locale == "en") row.titleEn else row.titleZh
    }

    fun matchedCombo(ids: List<String>): Combo? {
        val selected = ids.toSet()
        return COMBOS.firstOrNull { combo ->
            combo.members.size == selected.size && combo.members.all { it in selected }
        }
    }

    fun shouldWriteBackIdeaTopic(topicId: String): Boolean =
        topicId != CUSTOM_STORE_ID && topicId != IDEA_ANY_TOPIC_ID


    fun stringList(obj: JSONObject, key: String): List<String> {
        val arr = obj.optJSONArray(key) ?: return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val row = arr.optString(i).trim()
            if (row.isNotEmpty()) out.add(row)
        }
        return out
    }

}
