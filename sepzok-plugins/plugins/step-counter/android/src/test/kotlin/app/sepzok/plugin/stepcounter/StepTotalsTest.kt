package app.sepzok.plugin.stepcounter

import java.util.Calendar
import java.util.TimeZone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StepTotalsTest {
    private val tz: TimeZone = TimeZone.getTimeZone("Asia/Shanghai")

    private fun at(year: Int, month: Int, day: Int, hour: Int, minute: Int): Long {
        val cal = Calendar.getInstance(tz)
        cal.set(Calendar.YEAR, year)
        cal.set(Calendar.MONTH, month - 1)
        cal.set(Calendar.DAY_OF_MONTH, day)
        cal.set(Calendar.HOUR_OF_DAY, hour)
        cal.set(Calendar.MINUTE, minute)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    @Test
    fun dayKeyUsesLocalCalendar() {
        assertEquals("2026-08-23", StepTotals.dayKey(at(2026, 8, 23, 8, 0), tz))
        assertEquals("2026-08-24", StepTotals.dayKey(at(2026, 8, 23, 23, 30) + 40 * 60_000L, tz))
    }

    @Test
    fun firstReadStartsTodayAtZero() {
        val now = at(2026, 8, 23, 8, 0)
        val r =
            StepTotals.resolve(
                nowMs = now,
                bootCount = 3,
                currentCounter = 12_000,
                stored = null,
                sessionStart = 12_000,
                timeZone = tz,
            )
        assertEquals(0L, r.today)
        assertEquals(12_000L, r.boot)
        assertEquals(0L, r.session)
        assertFalse(r.completeDay)
        assertEquals(3, r.nextBaseline.bootCount)
        assertEquals("2026-08-23", r.nextBaseline.dayKey)
        assertEquals(12_000L, r.nextBaseline.counterAtDayStart)
    }

    @Test
    fun sameDayAccumulatesFromBaseline() {
        val baselineAt = at(2026, 8, 23, 8, 0)
        val stored =
            StepTotals.DayBaseline(
                bootCount = 3,
                dayKey = "2026-08-23",
                counterAtDayStart = 12_000,
                baselineAtMs = baselineAt,
            )
        val r =
            StepTotals.resolve(
                nowMs = at(2026, 8, 23, 18, 0),
                bootCount = 3,
                currentCounter = 16_400,
                stored = stored,
                sessionStart = 12_000,
                timeZone = tz,
            )
        assertEquals(4_400L, r.today)
        assertEquals(16_400L, r.boot)
        assertEquals(4_400L, r.session)
        assertFalse(r.completeDay)
        assertEquals(stored, r.nextBaseline)
    }

    @Test
    fun midnightBaselineMarksCompleteDay() {
        val stored =
            StepTotals.DayBaseline(
                bootCount = 1,
                dayKey = "2026-08-23",
                counterAtDayStart = 100,
                baselineAtMs = at(2026, 8, 23, 0, 4),
            )
        val r =
            StepTotals.resolve(
                nowMs = at(2026, 8, 23, 12, 0),
                bootCount = 1,
                currentCounter = 9_100,
                stored = stored,
                sessionStart = 100,
                timeZone = tz,
            )
        assertEquals(9_000L, r.today)
        assertTrue(r.completeDay)
    }

    @Test
    fun rebootResetsToday() {
        val stored =
            StepTotals.DayBaseline(
                bootCount = 1,
                dayKey = "2026-08-23",
                counterAtDayStart = 8_000,
                baselineAtMs = at(2026, 8, 23, 0, 2),
            )
        val now = at(2026, 8, 23, 15, 0)
        val r =
            StepTotals.resolve(
                nowMs = now,
                bootCount = 2,
                currentCounter = 40,
                stored = stored,
                sessionStart = 40,
                timeZone = tz,
            )
        assertEquals(0L, r.today)
        assertEquals(40L, r.boot)
        assertFalse(r.completeDay)
        assertEquals(2, r.nextBaseline.bootCount)
        assertEquals(40L, r.nextBaseline.counterAtDayStart)
    }

    @Test
    fun rebootNearMidnightIsNotCompleteDay() {
        val stored =
            StepTotals.DayBaseline(
                bootCount = 1,
                dayKey = "2026-08-23",
                counterAtDayStart = 8_000,
                baselineAtMs = at(2026, 8, 23, 0, 2),
            )
        val r =
            StepTotals.resolve(
                nowMs = at(2026, 8, 23, 0, 6),
                bootCount = 2,
                currentCounter = 12,
                stored = stored,
                sessionStart = 12,
                timeZone = tz,
            )
        assertEquals(0L, r.today)
        assertFalse(r.completeDay)
    }

    @Test
    fun newLocalDayStartsFreshBaseline() {
        val stored =
            StepTotals.DayBaseline(
                bootCount = 4,
                dayKey = "2026-08-22",
                counterAtDayStart = 1_000,
                baselineAtMs = at(2026, 8, 22, 7, 0),
            )
        val r =
            StepTotals.resolve(
                nowMs = at(2026, 8, 23, 9, 0),
                bootCount = 4,
                currentCounter = 6_000,
                stored = stored,
                sessionStart = 5_500,
                timeZone = tz,
            )
        assertEquals(0L, r.today)
        assertEquals(500L, r.session)
        assertEquals("2026-08-23", r.nextBaseline.dayKey)
        assertEquals(6_000L, r.nextBaseline.counterAtDayStart)
        assertFalse(r.completeDay)
    }
}
