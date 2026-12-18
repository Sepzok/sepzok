package app.sepzok.runtime.bridge

import android.app.ActivityManager
import android.content.Context
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.PocketBridgeGuard
import app.sepzok.runtime.studio.StudioAgentCore
import app.sepzok.runtime.studio.StudioHeapPressure
import app.sepzok.runtime.studio.StudioHeapSample
import org.json.JSONObject

/** Body for [PocketBridge.memoryInfo]. Entry stays on [PocketBridge]. */
internal object BridgeMemoryInfo {
    fun handle(activity: MainActivity): String =
        try {
            val am =
                activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val sys = ActivityManager.MemoryInfo()
            am.getMemoryInfo(sys)
            val proc = am.getProcessMemoryInfo(intArrayOf(android.os.Process.myPid()))
            val pssKb = if (proc.isNotEmpty()) proc[0].totalPss else -1
            val studio = StudioAgentCore.hotCopyStats()
            val heap = StudioHeapPressure.runtimeUsedAndMax()
            JSONObject()
                .put("pssMB", if (pssKb >= 0) pssKb / 1024 else -1)
                .put("availMB", sys.availMem / (1024L * 1024L))
                .put("totalMB", sys.totalMem / (1024L * 1024L))
                .put("thresholdMB", sys.threshold / (1024L * 1024L))
                .put("lowMem", if (sys.lowMemory) 1 else 0)
                .put("javaUsedMB", StudioHeapSample.bytesToMb(heap.first))
                .put("javaMaxMB", StudioHeapSample.bytesToMb(heap.second))
                .put("studioHotFileCount", studio.optInt("studioHotFileCount"))
                .put("studioHotFileChars", studio.optInt("studioHotFileChars"))
                .toString()
        } catch (e: Throwable) {
            PocketBridgeGuard.simpleError("内存信息读取失败", e)
        }
}
