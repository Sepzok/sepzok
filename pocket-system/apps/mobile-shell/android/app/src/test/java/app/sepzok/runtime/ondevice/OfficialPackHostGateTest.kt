package app.sepzok.runtime.ondevice

import app.sepzok.plugin.OfficialHostPolicy
import app.sepzok.plugin.PackHostAllowList
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OfficialPackHostGateTest {
    @After
    fun reset() {
        OfficialHostPolicy.reset()
        PackHostAllowList.reset()
    }

    @Test
    fun refuseProfileBlocksInjectedSuffixes() {
        val hosted = "https://cdn.fixture.test/ondevice-models/qwen/model.gguf"
        PackHostAllowList.reset()
        assertFalse(OnDevicePackHosts.isAllowedUrl(hosted, "channel-allow"))
        PackHostAllowList.replace(setOf("cdn.fixture.test", "en.fixture.test"))
        OfficialHostPolicy.install(listOf("fixture.test"), "channel-refuse")
        assertFalse(OnDevicePackHosts.isAllowedUrl(hosted, "channel-refuse"))
        assertTrue(OnDevicePackHosts.isAllowedUrl(hosted, "channel-allow"))
        assertTrue(
            OnDevicePackHosts.isAllowedUrl(
                "https://www.modelscope.cn/models/example/resolve/main/model.gguf",
                "channel-refuse",
            ),
        )
        assertFalse(OnDevicePackHosts.isAllowedUrl("https://en.fixture.test/pay", "channel-refuse"))
        assertFalse(OnDevicePackHosts.isAllowedUrl("https://nodes.fixture.test/claim", "channel-refuse"))
        assertFalse(OnDevicePackHosts.isAllowedUrl("https://example.fixture.test/rest/v1", "channel-refuse"))
        assertTrue(OnDevicePackHosts.isAllowedUrl("https://en.fixture.test/pay", "channel-allow"))
    }

    @Test
    fun emptySuffixListDoesNotRefuse() {
        PackHostAllowList.replace(setOf("cdn.fixture.test"))
        OfficialHostPolicy.install(emptyList(), "channel-refuse")
        assertTrue(OnDevicePackHosts.isAllowedUrl("https://cdn.fixture.test/model.gguf", "channel-refuse"))
        OfficialHostPolicy.install(listOf("fixture.test"), "channel-refuse")
        assertFalse(OnDevicePackHosts.isAllowedUrl("https://cdn.fixture.test/model.gguf", "channel-refuse"))
    }
}
