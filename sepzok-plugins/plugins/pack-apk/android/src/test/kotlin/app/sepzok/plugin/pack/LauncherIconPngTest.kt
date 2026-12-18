package app.sepzok.plugin.pack

import org.junit.Assert.assertEquals
import org.junit.Test

class LauncherIconPngTest {
    @Test
    fun firstGlyphUsesFirstCharacter() {
        assertEquals("记", LauncherIconPng.firstGlyph("记账本"))
        assertEquals("应", LauncherIconPng.firstGlyph("  "))
    }

    @Test
    fun parseHexAcceptsRgb() {
        assertEquals(0xFF336699.toInt(), LauncherIconPng.parseHex("#336699", 0))
        assertEquals(0x11, LauncherIconPng.parseHex("nope", 0x11))
    }

    @Test
    fun launcherPngMatchesMipmapSizes() {
        assertEquals(true, LauncherIconPng.isLauncherPng("ic_launcher_foreground.png"))
        assertEquals(false, LauncherIconPng.isLauncherPng("ic_launcher_background.png"))
        assertEquals(
            48,
            LauncherIconPng.sizeForZipPath("res/mipmap-mdpi-v4/ic_launcher.png"),
        )
        assertEquals(
            192,
            LauncherIconPng.sizeForZipPath("res/mipmap-xxxhdpi-v4/ic_launcher_round.png"),
        )
        assertEquals(
            144,
            LauncherIconPng.sizeForZipPath("res/mipmap-xxhdpi-v4/ic_launcher_foreground.png"),
        )
        assertEquals(null, LauncherIconPng.sizeForZipPath("res/mipmap-xxhdpi-v4/other.png"))
        assertEquals(null, LauncherIconPng.sizeForZipPath("res/Gc.png"))
    }

    @Test
    fun sizeForEntryUsesArscPathAndPngHeader() {
        val png = ByteArray(24)
        png[0] = 0x89.toByte()
        png[1] = 'P'.code.toByte()
        png[2] = 'N'.code.toByte()
        png[3] = 'G'.code.toByte()
        png[16] = 0
        png[17] = 0
        png[18] = 0
        png[19] = 144.toByte()
        png[20] = 0
        png[21] = 0
        png[22] = 0
        png[23] = 144.toByte()
        assertEquals(144, LauncherIconPng.pngPixelSize(png))
        assertEquals(
            144,
            LauncherIconPng.sizeForEntry("res/Gc.png", png, setOf("res/Gc.png")),
        )
        assertEquals(
            null,
            LauncherIconPng.sizeForEntry("res/Gc.png", png, emptySet()),
        )
        assertEquals(
            192,
            LauncherIconPng.sizeForEntry(
                "res/mipmap-xxxhdpi-v4/ic_launcher.png",
                png,
                emptySet(),
            ),
        )
    }
}
