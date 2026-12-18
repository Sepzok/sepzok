package app.sepzok.plugin.stepcounter

import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * Day / session / boot step totals from [android.hardware.Sensor.TYPE_STEP_COUNTER].
 * The sensor value is cumulative since last reboot. "Today" is that value minus a
 * persisted same-boot baseline taken on the first sample of the local calendar day.
 */
object StepTotals {
    data class DayBaseline(
        val bootCount: Int,
        val dayKey: String,
        val counterAtDayStart: Long,
        val baselineAtMs: Long,
    )

    data class Resolved(
        val today: Long,
        val boot: Long,
        val session: Long,
        val sinceMs: Long,
        val completeDay: Boolean,
        val nextBaseline: DayBaseline,
    )

    fun dayKey(nowMs: Long, timeZone: TimeZone): String {
        val cal = Calendar.getInstance(timeZone)
        cal.timeInMillis = nowMs
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH),
        )
    }

    fun minutesFromLocalMidnight(nowMs: Long, timeZone: TimeZone): Int {
        val cal = Calendar.getInstance(timeZone)
        cal.timeInMillis = nowMs
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    }

    fun resolve(
        nowMs: Long,
        bootCount: Int,
        currentCounter: Long,
        stored: DayBaseline?,
        sessionStart: Long,
        timeZone: TimeZone,
        completeDayMinutes: Int = 15,
    ): Resolved {
        val counter = currentCounter.coerceAtLeast(0L)
        val day = dayKey(nowMs, timeZone)
        val reboot = stored == null || stored.bootCount != bootCount
        val newDay = stored == null || stored.dayKey != day || reboot
        val next =
            if (newDay) {
                DayBaseline(
                    bootCount = bootCount,
                    dayKey = day,
                    counterAtDayStart = counter,
                    baselineAtMs = nowMs,
                )
            } else {
                stored!!
            }
        val completeDay =
            minutesFromLocalMidnight(next.baselineAtMs, timeZone) <= completeDayMinutes &&
                (stored == null || stored.bootCount == bootCount)
        return Resolved(
            today = (counter - next.counterAtDayStart).coerceAtLeast(0L),
            boot = counter,
            session = (counter - sessionStart).coerceAtLeast(0L),
            sinceMs = next.baselineAtMs,
            completeDay = completeDay,
            nextBaseline = next,
        )
    }
}
