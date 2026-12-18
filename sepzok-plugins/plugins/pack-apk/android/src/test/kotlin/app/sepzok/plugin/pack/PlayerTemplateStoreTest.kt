package app.sepzok.plugin.pack

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class PlayerTemplateStoreTest {
    @Test
    fun everyRegionRefusesTheLoginTemplate() {
        for (region in listOf("oss", "cn", "intl")) {
            val err =
                assertThrows(PackException::class.java) {
                    PlayerTemplateStore.resolvePackTemplateKind(region, "cloud")
                }
            assertEquals("不能打包需要账号的应用", err.message)
            assertEquals(
                PlayerTemplateStore.Kind.LOCAL,
                PlayerTemplateStore.resolvePackTemplateKind(region, "local"),
            )
            assertEquals(
                PlayerTemplateStore.Kind.LOCAL,
                PlayerTemplateStore.resolvePackTemplateKind(region, null),
            )
        }
    }
}
