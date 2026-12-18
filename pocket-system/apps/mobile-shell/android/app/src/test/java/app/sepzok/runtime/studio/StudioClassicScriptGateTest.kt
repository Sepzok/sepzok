package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StudioClassicScriptGateTest {
    @Test
    fun hostCaptureCallIsRejected() {
        assertEquals(
            "host_capture",
            StudioClassicScriptGate.violation(
                "main.js",
                "navigator.mediaDevices.getUserMedia({ audio: true })\n",
            ),
        )
        assertEquals(
            "host_capture",
            StudioClassicScriptGate.violation(
                "main.js",
                "var rec = new MediaRecorder(stream)\n",
            ),
        )
    }

    @Test
    fun commentMentionDoesNotReject() {
        assertNull(
            StudioClassicScriptGate.violation(
                "main.js",
                "// 勿在 iframe 里 getUserMedia / MediaRecorder\nfunction byId(id){ return id; }\n",
            ),
        )
    }

    @Test
    fun classicEsmStillClassic() {
        assertEquals(
            "classic",
            StudioClassicScriptGate.violation(
                "main.js",
                "import * as THREE from 'three'\n",
            ),
        )
    }
}
