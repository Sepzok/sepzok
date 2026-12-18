package app.sepzok.runtime.alert

import app.sepzok.plugin.pack.PackageRewriter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/** Host alarm actions stay on the host namespace. The packer protects the template's. */
class AlertFireActionsTest {
    @Test
    fun hostActionsStayOnTheHostNamespace() {
        val remindFire = "app.sepzok.runtime.remind.FIRE"
        val alertFire = "app.sepzok.runtime.alert.FIRE"
        assertNotEquals(alertFire, PackageRewriter.ALERT_FIRE)
        assertNotEquals(remindFire, PackageRewriter.REMIND_FIRE)
        assertEquals("app.packrun.runtime.alert.FIRE", PackageRewriter.ALERT_FIRE)
        assertEquals("app.packrun.runtime.remind.FIRE", PackageRewriter.REMIND_FIRE)
    }
}
