package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioSuggestIdeaTest {
    @Test
    fun restrictIdeasToSelectedFeatures() {
        assertTrue(StudioSuggestIdea.createIdeaSystem("official.app").contains("未列出就不要依赖"))
        assertTrue(StudioSuggestIdea.createIdeaSystem("official.app", "en").contains("only when explicitly listed"))
    }

    @Test
    fun staticTableHasNoGenerationCapability() {
        assertFalse(StudioSuggestIdea.CAPABILITY_IDS.contains("image"))
        assertFalse(StudioSuggestIdea.CAPABILITY_IDS.contains("video"))
        assertFalse(StudioSuggestIdea.CAPABILITY_IDS.contains("3d"))
        assertFalse(StudioSuggestIdea.CAPABILITY_IDS.contains("gameAssets"))
    }

    @Test
    fun generationIdWithoutHostLabelIsDropped() {
        val resolved =
            StudioSuggestIdea.resolve(
                JSONObject().put("capabilityIds", JSONArray().put("image").put("camera")),
                "",
            )
        assertEquals(listOf("camera"), resolved.capabilityIds)
        val msg =
            StudioSuggestIdeaGen.buildIdeaUserMessage(
                topic = StudioSuggestIdea.ANY_TOPIC,
                locale = "zh-CN",
                capabilityIds = listOf("image", "camera"),
            )
        assertFalse(msg.contains("本机出图"))
    }

    @Test
    fun generationIdWithHostLabelIsKept() {
        val hint =
            JSONObject()
                .put("capabilityIds", JSONArray().put("image"))
                .put(
                    "capabilityLabels",
                    JSONObject().put("image", JSONObject().put("zh", "本机出图").put("en", "On-device images")),
                )
        val resolved = StudioSuggestIdea.resolve(hint, "")
        assertEquals(listOf("image"), resolved.capabilityIds)
        val msg =
            StudioSuggestIdeaGen.buildIdeaUserMessage(
                topic = StudioSuggestIdea.ANY_TOPIC,
                locale = "zh-CN",
                capabilityIds = resolved.capabilityIds,
                capabilityLabels = resolved.capabilityLabels,
            )
        assertTrue(msg.contains("能力：本机出图"))
        val en =
            StudioSuggestIdeaGen.buildIdeaUserMessage(
                topic = StudioSuggestIdea.ANY_TOPIC,
                locale = "en",
                capabilityIds = resolved.capabilityIds,
                capabilityLabels = resolved.capabilityLabels,
            )
        assertTrue(en.contains("Capabilities: On-device images"))
    }

    @Test
    fun resolveKeepsMultiSelectPoolAndExtraNotes() {
        val hint =
            JSONObject()
                .put("categoryId", "finance")
                .put("topicId", "ledger")
                .put("categoryIds", JSONArray().put("finance").put("life"))
                .put("topicIds", JSONArray().put("ledger"))
                .put("ideaNotes", "只要提醒")
        val resolved = StudioSuggestIdea.resolve(hint, "")
        assertEquals(listOf("finance", "life"), resolved.categoryIds)
        assertEquals(listOf("ledger"), resolved.topicIds)
        assertEquals("只要提醒", resolved.opinion)
        assertEquals(null, resolved.customTopic)
    }

    @Test
    fun toolNoteWinsOverIdeaNotes() {
        val hint = JSONObject().put("ideaNotes", "只要提醒")
        val resolved = StudioSuggestIdea.resolve(hint, "出个点子")
        assertEquals("出个点子", resolved.opinion)
    }

    @Test
    fun pickUsesCategoryUnionWhenNoTopicIds() {
        val resolved =
            StudioSuggestIdea.resolve(
                JSONObject()
                    .put("categoryIds", JSONArray().put("finance").put("life"))
                    .put("topicId", "ledger"),
                "",
            )
        val ids = HashSet<String>()
        for (i in 0 until 40) {
            val topic = StudioSuggestIdea.pickRandomTopic(resolved) { i / 40.0 } ?: continue
            ids.add(topic.id)
        }
        assertTrue(ids.isNotEmpty())
        assertTrue(ids.any { it.startsWith("app:") })
        val pool = StudioSuggestIdea.topicsForCategories(listOf("finance", "life"), false)
        assertTrue(pool.isNotEmpty())
        assertTrue(ids.all { id -> pool.any { it.id == id } })
        val onlyLedger =
            StudioSuggestIdea.resolve(
                JSONObject()
                    .put("categoryIds", JSONArray().put("finance"))
                    .put("topicIds", JSONArray().put("ledger"))
                    .put("topicId", "budget"),
                "",
            )
        val ledger = StudioSuggestIdea.getTopicById("ledger", false, false)!!
        val picked = StudioSuggestIdea.pickRandomTopic(onlyLedger) { 0.0 }
        assertEquals(ledger.id, picked?.id)
    }

    @Test
    fun pickUsesLegacyTopicIdWhenNoCategoryIds() {
        val onlyTopic =
            StudioSuggestIdea.resolve(JSONObject().put("topicId", "ledger"), "")
        val ledger = StudioSuggestIdea.getTopicById("ledger", false, false)!!
        assertEquals(ledger.id, StudioSuggestIdea.pickRandomTopic(onlyTopic) { 0.999 }?.id)

        val topicAndCategory =
            StudioSuggestIdea.resolve(
                JSONObject().put("categoryId", "finance").put("topicId", "ledger"),
                "",
            )
        assertEquals(
            ledger.id,
            StudioSuggestIdea.pickRandomTopic(topicAndCategory) { 0.999 }?.id,
        )
    }

    @Test
    fun writtenBackTopicIdIsNotThePoolWhenCategoryIdsExist() {
        val resolved =
            StudioSuggestIdea.resolve(
                JSONObject()
                    .put("categoryIds", JSONArray().put("finance").put("life"))
                    .put("topicId", "ledger"),
                "",
            )
        assertEquals(null, resolved.topicIds)
        val pool = StudioSuggestIdea.topicsForCategories(listOf("finance", "life"), false)
        assertTrue(pool.size > 1)
        val last = pool.last()
        val picked = StudioSuggestIdea.pickRandomTopic(resolved) { 0.999 }
        assertEquals(last.id, picked?.id)
    }

    @Test
    fun generateCallsLlmAndReturnsCardJson() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<p>ok</p>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("suggest_idea"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                createIdeaHintJson =
                    JSONObject()
                        .put("categoryIds", JSONArray().put("finance"))
                        .put("topicIds", JSONArray().put("ledger"))
                        .put("ideaNotes", "只要提醒")
                        .toString(),
                locale = "zh-CN",
            )
        val captured = ArrayList<String>()
        val complete =
            StudioIdeaComplete { system, user, temperature ->
                captured.add("$temperature")
                assertTrue(system.contains("只输出一个 JSON"))
                assertTrue(user.contains("用户意见：只要提醒"))
                assertTrue(user.contains("收支"))
                """{"title":"记花销","goal":"记下每一笔花销"}"""
            }
        val result =
            StudioExtraTools.execute(
                "suggest_idea",
                "{}",
                workspace,
                ideaComplete = complete,
            )
        assertFalse(result.isError)
        val card = JSONObject(result.content)
        assertEquals("记花销", card.getString("title"))
        assertEquals("记下每一笔花销", card.getString("goal"))
        assertFalse(result.content.contains("打开就能用"))
        assertEquals("0.85", captured[0])
    }

    @Test
    fun retriesParseThenErrorsWithoutFabricating() {
        val workspace = ideaWorkspace(null)
        var calls = 0
        val complete =
            StudioIdeaComplete { _, _, _ ->
                calls += 1
                "not-json"
            }
        val result =
            StudioExtraTools.execute("suggest_idea", "{}", workspace, ideaComplete = complete)
        assertTrue(result.isError)
        assertEquals("idea_no_topic", result.content)
        assertEquals(0, calls)
        assertFalse(result.content.contains("打开就能用"))
    }

    @Test
    fun emptyCompleteIsIdeaParseNotACard() {
        val workspace = ideaWorkspace(null)
        var calls = 0
        val complete =
            StudioIdeaComplete { _, _, _ ->
                calls += 1
                ""
            }
        val result =
            StudioExtraTools.execute("suggest_idea", "{}", workspace, ideaComplete = complete)
        assertTrue(result.isError)
        assertEquals("idea_no_topic", result.content)
        assertEquals(0, calls)
        assertFalse(result.content.contains("打开就能用"))
    }

    @Test
    fun missingCompleteDoesNotFabricateACard() {
        val workspace = ideaWorkspace("""{"topicId":"ledger"}""")
        val result = StudioExtraTools.execute("suggest_idea", "{}", workspace)
        assertTrue(result.isError)
        assertEquals("想词失败", result.content)
        assertFalse(result.content.contains("打开就能用"))
    }

    @Test
    fun suggestIdeaBlockedWhenUsablePlanExists() {
        var calls = 0
        val complete =
            StudioIdeaComplete { _, _, _ ->
                calls += 1
                """{"title":"新点子","goal":"不该生成"}"""
            }
        val workspace = ideaWorkspace(null)
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "喝水提醒")
                .put(
                    "items",
                    JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "到点提醒"))
                        .put(JSONObject().put("id", "b").put("label", "倒数")),
                )
                .toString()
        val result =
            StudioExtraTools.execute("suggest_idea", "{}", workspace, ideaComplete = complete)
        assertTrue(result.isError)
        assertTrue(result.content.contains("已经有计划"))
        assertTrue(result.content.contains("不要 suggest_idea"))
        assertEquals(0, calls)
    }

    @Test
    fun resolveKeepsCapabilityIdsAndAnyTopicPrompt() {
        val hint =
            JSONObject()
                .put(
                    "capabilityIds",
                    JSONArray()
                        .put("speech_recognize")
                        .put("slm")
                        .put("speech_synthesis")
                        .put("bogus"),
                )
        val resolved = StudioSuggestIdea.resolve(hint, "")
        assertEquals(
            listOf("speech_recognize", "slm", "speech_synthesis"),
            resolved.capabilityIds,
        )
        val user =
            StudioSuggestIdeaGen.buildIdeaUserMessage(
                topic = StudioSuggestIdea.ANY_TOPIC,
                locale = "zh-CN",
                capabilityIds = resolved.capabilityIds,
            )
        assertTrue(user.contains("不限大类"))
        assertFalse(user.contains("大类："))
        assertTrue(user.contains("能力：语音识别、本地 AI、语音播放"))
        assertTrue(user.contains("配套：语音对话"))
        assertTrue(user.contains("关键操作"))
        assertFalse(StudioSuggestIdea.shouldWriteBackIdeaTopic("any"))
        assertFalse(StudioSuggestIdea.shouldWriteBackIdeaTopic("custom"))
        assertTrue(StudioSuggestIdea.shouldWriteBackIdeaTopic("ledger"))
        val generated =
            StudioSuggestIdeaGen.generate(
                hint.toString(),
                "",
                "zh-CN",
                { _, _, _ -> """{"title":"拍字记下","goal":"对着纸拍一张，认出字后记在本机。"}""" },
            )
        assertEquals("any", generated.topic.id)
    }

    @Test
    fun hidesHeavyTopicUnlessAllowHeavy() {
        assertFalse(
            StudioSuggestIdea.topicsForCategories(listOf("creative"), false).any { it.titleZh == "立体" },
        )
        val heavy =
            StudioSuggestIdea.resolve(
                JSONObject().put("categoryIds", JSONArray().put("creative")).put("allowHeavy", true),
                "",
            )
        assertTrue(heavy.allowHeavy)
        assertTrue(StudioSuggestIdea.topicsForCategories(listOf("creative"), true).any { it.titleZh == "立体" })
    }

    @Test
    fun hidesVoxelTopicUnlessAllowVoxel() {
        assertFalse(
            StudioSuggestIdea.topicsForCategory("games", false).any { it.id == "voxel-world" },
        )
        assertTrue(
            StudioSuggestIdea.topicsForCategory("games", false, true).any { it.id == "voxel-world" },
        )
        val resolved =
            StudioSuggestIdea.resolve(
                JSONObject()
                    .put("topicIds", JSONArray().put("voxel-world"))
                    .put("allowVoxel", true),
                "",
            )
        assertTrue(resolved.allowVoxel)
        assertEquals(
            "voxel-world",
            StudioSuggestIdea.pickRandomTopic(resolved) { 0.0 }?.id,
        )
        val hidden =
            StudioSuggestIdea.resolve(
                JSONObject().put("topicIds", JSONArray().put("voxel-world")),
                "",
            )
        assertEquals(null, StudioSuggestIdea.pickRandomTopic(hidden) { 0.0 })
        val user =
            StudioSuggestIdeaGen.buildIdeaUserMessage(
                topic = StudioSuggestIdea.TOPICS.first { it.id == "voxel-world" },
                locale = "zh-CN",
            )
        assertTrue(user.contains("做成方块世界"))
        assertTrue(user.contains("打开即走进这个世界"))
        assertFalse(StudioSuggestIdea.CREATE_IDEA_SYSTEM.contains("方块世界"))
    }

    @Test
    fun minicpmPackUsesStandaloneHtmlIdeaSystem() {
        assertEquals(
            StudioSuggestIdea.CREATE_IDEA_SYSTEM_MINICPM,
            StudioSuggestIdea.createIdeaSystem(StudioLoopDecide.MINICPM_PACK_ID),
        )
        assertEquals(
            StudioSuggestIdea.CREATE_IDEA_SYSTEM_MINICPM,
            StudioSuggestIdea.createIdeaSystem(StudioLoopDecide.MINICPM2B_PACK_ID),
        )
        assertEquals(
            StudioSuggestIdea.CREATE_IDEA_SYSTEM,
            StudioSuggestIdea.createIdeaSystem("official.app"),
        )
        val systems = mutableListOf<String>()
        val idea =
            StudioSuggestIdeaGen.generate(
                JSONObject().put("topicId", "ledger").toString(),
                "",
                "zh-CN",
                { system, _, _ ->
                    systems.add(system)
                    """{"title":"菜单页","goal":"一页列出今日套餐，点一项看做法。"}"""
                },
                packId = StudioLoopDecide.MINICPM_PACK_ID,
            )
        assertEquals("菜单页", idea.title)
        assertEquals(listOf(StudioSuggestIdea.CREATE_IDEA_SYSTEM_MINICPM), systems)
    }

    @Test
    fun englishLocaleUsesEnglishIdeaSystem() {
        assertEquals(
            StudioSuggestIdea.CREATE_IDEA_SYSTEM_EN,
            StudioSuggestIdea.createIdeaSystem("official.app", "en"),
        )
        assertEquals(
            StudioSuggestIdea.CREATE_IDEA_SYSTEM_MINICPM_EN,
            StudioSuggestIdea.createIdeaSystem(StudioLoopDecide.MINICPM_PACK_ID, "en"),
        )
        assertEquals(
            StudioSuggestIdea.CREATE_IDEA_SYSTEM,
            StudioSuggestIdea.createIdeaSystem("official.app", "zh-CN"),
        )
        val systems = mutableListOf<String>()
        val idea =
            StudioSuggestIdeaGen.generate(
                JSONObject().put("topicId", "ledger").toString(),
                "",
                "en",
                { system, user, _ ->
                    systems.add(system)
                    assertTrue(user.contains("Language: en"))
                    """{"title":"Water cue","goal":"Tap when you drank; data stays on this phone."}"""
                },
            )
        assertEquals("Water cue", idea.title)
        assertEquals(listOf(StudioSuggestIdea.CREATE_IDEA_SYSTEM_EN), systems)
    }

    @Test
    fun sparkPicksAloneOpenAnyTopicAndLandOnTheWords() {
        val hint = JSONObject().put("sparkPicks", JSONArray().put("夜跑").put("发票").put(" "))
        val resolved = StudioSuggestIdea.resolve(hint, "")
        assertEquals(listOf("夜跑", "发票"), resolved.sparkKeywords)
        val user =
            StudioSuggestIdeaGen.buildIdeaUserMessage(
                topic = StudioSuggestIdea.ANY_TOPIC,
                locale = "zh-CN",
                sparkKeywords = resolved.sparkKeywords,
            )
        assertTrue(user.contains("不限大类"))
        assertTrue(user.contains("关键词：夜跑、发票"))
        assertTrue(user.contains("想法必须落在这些词上"))
        val idea =
            StudioSuggestIdeaGen.generate(
                hint.toString(),
                "",
                "zh-CN",
                { _, message, _ ->
                    assertTrue(message.contains("关键词：夜跑、发票"))
                    """{"title":"夜跑记账","goal":"跑完把这一趟的花费记在本机。"}"""
                },
            )
        assertEquals("夜跑记账", idea.title)
        assertEquals(StudioSuggestIdea.IDEA_ANY_TOPIC_ID, idea.topic.id)
    }

    private fun ideaWorkspace(hintJson: String?): StudioWorkspace =
        StudioWorkspace(
            files = mutableMapOf("index.html" to "<p>ok</p>"),
            entry = "index.html",
            name = "t",
            description = "",
            tools = setOf("suggest_idea"),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
            createIdeaHintJson = hintJson,
        )
}
