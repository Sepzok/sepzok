package app.sepzok.runtime.studio

/** Open host/model action table. Ids are data — keep in sync with src/lib/studio/studioEvents/catalog.json. */
object StudioEventCatalog {
    data class Action(
        val id: String,
        val emit: Set<String>,
        val effects: List<String>,
    )

    val ACTIONS: List<Action> =
        listOf(
            Action("studio.ask", setOf("model"), listOf("pause", "transcript")),
            Action("studio.ask.dismiss", setOf("host"), listOf("resume")),
            Action("studio.plan.write", setOf("model"), listOf("gate.plan")),
            Action("studio.plan.revise", setOf("model"), listOf("gate.plan")),
            Action("studio.plan.quote", setOf("host"), listOf("quote.set")),
            Action("studio.spec.quote", setOf("host"), listOf("quote.set")),
            Action("studio.app.make", setOf("host"), listOf("gate.app", "gate.plan", "hint.make")),
            Action("studio.app.modify", setOf("host"), listOf("gate.app", "hint.modify")),
            Action("studio.turn.finish", setOf("model", "host"), listOf("seal")),
            Action("studio.idea.adopt", setOf("host"), listOf("transcript")),
            Action("studio.run.continue", setOf("host"), listOf("resume")),
            Action("studio.http_gateway.setup", setOf("host"), listOf("resume")),
        )

    private val byId = ACTIONS.associateBy { it.id }

    fun def(id: String): Action? = byId[id]

    fun exists(id: String): Boolean = byId.containsKey(id)

    fun canEmit(id: String, from: String): Boolean = byId[id]?.emit?.contains(from) == true

    fun isHostEmittable(id: String): Boolean = canEmit(id, "host")

    fun planGateAction(hadUsable: Boolean): String =
        if (hadUsable) "studio.plan.revise" else "studio.plan.write"
}
