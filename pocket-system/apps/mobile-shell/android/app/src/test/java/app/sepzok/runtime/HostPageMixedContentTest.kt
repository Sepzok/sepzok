package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Test

class HostPageMixedContentTest {
    @Test
    fun fullBuildAllowsLanHttpFromTheHttpsHostPage() {
        assertEquals(
            HostPageMixedContentMode.ALLOW,
            HostPageMixedContent.mode(cleartextHttp = true),
        )
    }

    @Test
    fun storeBuildKeepsMixedContentBlocked() {
        assertEquals(
            HostPageMixedContentMode.BLOCK,
            HostPageMixedContent.mode(cleartextHttp = false),
        )
    }
}
