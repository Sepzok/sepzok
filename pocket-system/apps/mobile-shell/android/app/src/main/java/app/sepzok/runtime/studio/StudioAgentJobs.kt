package app.sepzok.runtime.studio

import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** Background Studio jobs. Same table as jobs.ts. */
class StudioAgentJobs(
    private val ownerId: String,
    private val runner: Executor = Executor { it.run() },
) {
    data class Job(
        val id: String,
        val name: String,
        val startedAt: Long = System.currentTimeMillis(),
        var status: String = "running",
        var content: String = "",
        var isError: Boolean = false,
        var images: List<String> = emptyList(),
    )

    data class Start(
        val ok: Boolean,
        val id: String = "",
        val content: String,
    )

    companion object {
        const val MAX_OWNER_JOBS = 2
        const val DEFAULT_TIMEOUT_MS = 90_000L
        val BACKGROUND_TOOLS =
            setOf(
                "check_preview",
                "run_tests",
                "ensure_asset_module",
                "ensure_art_media",
                "fetch_web_page",
                "sprite_build",
                "explore_readonly",
            )

        private val TIMEOUT_MS =
            mapOf(
                "check_preview" to 60_000L,
                "run_tests" to 60_000L,
                "ensure_asset_module" to 5 * 60_000L,
                "ensure_art_media" to 5 * 60_000L,
                "fetch_web_page" to 90_000L,
                "sprite_build" to 3 * 60_000L,
                "explore_readonly" to 2 * 60_000L,
            )

        fun isBackground(name: String): Boolean = name in BACKGROUND_TOOLS

        fun timeoutMs(name: String): Long = TIMEOUT_MS[name] ?: DEFAULT_TIMEOUT_MS

        fun timedOutMessage(name: String): String =
            "后台任务超时（$name）。已中止等待；请缩小范围或稍后再试。"

        fun formatStarted(name: String, id: String): String =
            "已开始 $name（id $id）。完成后下一回合会收到结果。"

        fun formatDone(jobs: List<Job>): String =
            jobs.joinToString("\n\n") { job ->
                val flag = if (job.isError) "失败" else "完成"
                val body = job.content.ifBlank { "（无正文）" }
                "【任务$flag ${job.name} id=${job.id}】\n$body"
            }
    }

    private var seq = 0
    private val lock = Any()
    private val running = LinkedHashMap<String, Job>()
    private val latches = LinkedHashMap<String, CountDownLatch>()
    private val completed = ArrayList<Job>()
    private val aborted = AtomicBoolean(false)

    fun tryStart(name: String, run: () -> StudioToolResult): Start {
        synchronized(lock) {
            if (aborted.get()) return Start(ok = false, content = "任务已取消。")
            val live = running.values.count { it.status == "running" }
            if (live >= MAX_OWNER_JOBS) {
                return Start(ok = false, content = "同时最多 $MAX_OWNER_JOBS 个后台任务。请等上一件完成。")
            }
            seq += 1
            val id = "job_$seq"
            val job = Job(id = id, name = name)
            val latch = CountDownLatch(1)
            running[id] = job
            latches[id] = latch
            runner.execute {
                try {
                    if (aborted.get() || job.status != "running") return@execute
                    val result = run()
                    synchronized(lock) {
                        if (aborted.get() || job.status != "running") return@synchronized
                        job.status = "done"
                        job.content = result.content
                        job.isError = result.isError
                        job.images = result.images
                        completed.add(job)
                    }
                } catch (err: Throwable) {
                    synchronized(lock) {
                        if (aborted.get() || job.status != "running") return@synchronized
                        job.status = "done"
                        job.content = err.message ?: "任务失败"
                        job.isError = true
                        completed.add(job)
                    }
                } finally {
                    synchronized(lock) {
                        running.remove(id)
                        latches.remove(id)
                    }
                    latch.countDown()
                }
            }
            return Start(ok = true, id = id, content = formatStarted(name, id))
        }
    }

    /** Mark overdue running jobs as failed so the loop can surface them. */
    fun failOverdue(now: Long = System.currentTimeMillis()): List<Job> {
        synchronized(lock) {
            val failed = ArrayList<Job>()
            for (job in running.values.toList()) {
                if (job.status != "running") continue
                if (now - job.startedAt < timeoutMs(job.name)) continue
                job.status = "done"
                job.content = timedOutMessage(job.name)
                job.isError = true
                completed.add(job)
                running.remove(job.id)
                latches.remove(job.id)?.countDown()
                failed.add(job)
            }
            return failed
        }
    }

    fun awaitCompleted(): List<Job> {
        failOverdue()
        val waitFor =
            synchronized(lock) {
                running.keys.mapNotNull { id ->
                    val latch = latches[id] ?: return@mapNotNull null
                    id to latch
                }
            }
        if (waitFor.isNotEmpty()) {
            val remaining =
                synchronized(lock) {
                    running.values.minOfOrNull { job ->
                        (timeoutMs(job.name) - (System.currentTimeMillis() - job.startedAt))
                            .coerceAtLeast(0L)
                    } ?: 0L
                }
            val wake = CountDownLatch(1)
            for ((_, latch) in waitFor) {
                Thread {
                    try {
                        latch.await()
                    } finally {
                        wake.countDown()
                    }
                }.apply {
                    isDaemon = true
                    start()
                }
            }
            wake.await(remaining + 1, TimeUnit.MILLISECONDS)
            failOverdue()
        }
        synchronized(lock) {
            val out = completed.toList()
            completed.clear()
            return out.filter { it.status == "done" }
        }
    }

    fun cancelAll() {
        aborted.set(true)
        synchronized(lock) {
            running.values.forEach { it.status = "cancelled" }
            completed.clear()
            latches.values.forEach { it.countDown() }
            latches.clear()
            running.clear()
        }
    }
}
