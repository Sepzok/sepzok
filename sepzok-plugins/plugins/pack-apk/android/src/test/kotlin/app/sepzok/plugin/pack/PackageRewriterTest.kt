package app.sepzok.plugin.pack

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PackageRewriterTest {
    @Test
    fun packageNameIsPlaceholderLength() {
        val name = PackageRewriter.packageNameFor("acct", "note-1", 30)
        assertEquals("app.xxxxxxxx.play.x00000000000", PackageRewriter.PLACEHOLDER_PACKAGE)
        assertEquals(30, PackageRewriter.PLACEHOLDER_PACKAGE.toByteArray(Charsets.UTF_8).size)
        assertEquals(28, PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE.toByteArray(Charsets.UTF_8).size)
        assertEquals(28, PackageRewriter.LEGACY_ZAOGET_PLACEHOLDER_PACKAGE.toByteArray(Charsets.UTF_8).size)
        assertEquals(30, name.toByteArray(Charsets.UTF_8).size)
        assertTrue(name.startsWith("app.u"))
        assertTrue(name.contains(".play.x"))
        assertTrue(!name.contains("sepzap"))
        assertTrue(!name.contains("pocket"))
        assertTrue(name.substringAfterLast('.').first().isLetter())
        assertNotEquals(PackageRewriter.PLACEHOLDER_PACKAGE, name)
    }

    @Test
    fun packageNameUsesStableAccountHashNotDisplayName() {
        val a = PackageRewriter.packageNameFor("user-42", "note-1", 30)
        val b = PackageRewriter.packageNameFor("user-42", "note-1", 30)
        val other = PackageRewriter.packageNameFor("user-99", "note-1", 30)
        assertEquals(a, b)
        assertTrue(a != other)
        assertTrue(!a.contains("阿饼"))
        assertTrue(!PackageRewriter.packageNameFor("阿饼", "note-1", 30).contains("阿饼"))
        val guest = PackageRewriter.packageNameFor("", "note-1", 30)
        assertTrue(guest.startsWith("app.localusr.play.x"))
        val legacy = PackageRewriter.packageNameFor("user-42", "note-1", 28)
        assertEquals(28, legacy.toByteArray(Charsets.UTF_8).size)
        assertEquals(
            a.removePrefix("app.").substringBefore(".play.x").take(6),
            legacy.removePrefix("app.").substringBefore(".play.x"),
        )
        assertTrue(!legacy.contains("sepzap"))
        assertTrue(!legacy.contains("pocket"))
    }

    @Test
    fun sameLengthRewriteChangesPackageAndAuthority() {
        val seed = PackageRewriter.PLACEHOLDER_PACKAGE + ".fileprovider"
        val nextPkg = PackageRewriter.packageNameFor("demo")
        val out = PackageRewriter.rewritePlayerIdentity(
            seed.toByteArray(Charsets.UTF_8),
            nextPkg,
            "日记",
        )
        val text = String(out, Charsets.UTF_8)
        assertTrue(text.contains("$nextPkg.fileprovider"))
        assertTrue(!text.contains(PackageRewriter.PLACEHOLDER_PACKAGE))
        assertTrue(!text.contains(PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE))
    }

    @Test
    fun sameLengthRewriteChangesLegacyPocketPlaceholder() {
        val seed = PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE + ".fileprovider"
        val nextPkg = PackageRewriter.packageNameFor("", "demo-legacy", 28)
        val out = PackageRewriter.rewritePlayerIdentity(
            seed.toByteArray(Charsets.UTF_8),
            nextPkg,
            "日记",
        )
        val text = String(out, Charsets.UTF_8)
        assertTrue(text.contains("$nextPkg.fileprovider"))
        assertTrue(!text.contains(PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE))
        assertTrue(!text.contains(PackageRewriter.PLACEHOLDER_PACKAGE))
    }

    @Test
    fun sameLengthRewriteChangesLegacyZaogetPlaceholder() {
        val seed = PackageRewriter.LEGACY_ZAOGET_PLACEHOLDER_PACKAGE + ".fileprovider"
        val nextPkg = PackageRewriter.packageNameFor("", "demo-sepzap", 28)
        val out = PackageRewriter.rewritePlayerIdentity(
            seed.toByteArray(Charsets.UTF_8),
            nextPkg,
            "日记",
        )
        val text = String(out, Charsets.UTF_8)
        assertTrue(text.contains("$nextPkg.fileprovider"))
        assertTrue(!text.contains(PackageRewriter.LEGACY_ZAOGET_PLACEHOLDER_PACKAGE))
        assertTrue(!text.contains("sepzap"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsLengthMismatch() {
        PackageRewriter.replaceUtf8SameLength(
            "abc".toByteArray(),
            "aa",
            "b",
        )
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsUnsupportedPackageNameLength() {
        PackageRewriter.rewritePlayerIdentity(
            PackageRewriter.PLACEHOLDER_PACKAGE.toByteArray(),
            "app.short",
            "名",
        )
    }

    @Test
    fun doesNotRewriteAlertOrRemindActions() {
        val blob = (
            PackageRewriter.PLACEHOLDER_PACKAGE +
                "|" +
                PackageRewriter.ALERT_FIRE +
                "|" +
                PackageRewriter.REMIND_FIRE
            ).toByteArray(Charsets.UTF_8)
        val after = PackageRewriter.rewritePlayerIdentity(
            blob,
            PackageRewriter.packageNameFor("x"),
            "名",
        )
        assertTrue(PackageRewriter.protectedActionsUnchanged(blob, after))
        assertEquals(1, PackageRewriter.countAscii(after, PackageRewriter.ALERT_FIRE))
        assertEquals(1, PackageRewriter.countAscii(after, PackageRewriter.REMIND_FIRE))
    }

    @Test
    fun shippingFireActionsFollowTheNeutralTemplate() {
        assertEquals("app.packrun.runtime.alert.FIRE", PackageRewriter.ALERT_FIRE)
        assertEquals("app.packrun.runtime.remind.FIRE", PackageRewriter.REMIND_FIRE)
    }

    @Test
    fun paddedLabelKeepsPlaceholderByteLength() {
        val padded = PackageRewriter.padLabel("记账")
        assertEquals(
            PackageRewriter.LABEL_PLACEHOLDER.toByteArray(Charsets.UTF_8).size,
            padded.toByteArray(Charsets.UTF_8).size,
        )
        assertEquals(
            PackageRewriter.LABEL_PLACEHOLDER.length,
            PackageRewriter.padLabelUtf16("记账").length,
        )
        // CJK uses more than one UTF-8 byte per char, so UTF-16 length shrinks.
        assertTrue(padded.length < PackageRewriter.LABEL_PLACEHOLDER.length)
    }

    @Test
    fun playerZipLeavesDexBytesUntouchedEvenWhenPackagePlaceholderPresent() {
        val pkg = PackageRewriter.packageNameFor("dex-skip")
        val dex = ("dex\n" + PackageRewriter.PLACEHOLDER_PACKAGE).toByteArray(Charsets.UTF_8)
        val out =
            PlayerZipRewriter.rewriteEntry(
                "classes3.dex",
                dex,
                PlayerZipRewriter.Request(
                    packageJson = "{}",
                    name = "试玩",
                    appId = "id",
                    packageName = pkg,
                    versionCode = 1,
                    versionName = PackageRewriter.padVersionName("1.0.0", 1),
                    iconPng = null,
                    iconBackground = "",
                    iconColor = "",
                ),
                emptySet(),
            ) { _, _, _ -> byteArrayOf(0) }
        assertTrue(out.contentEquals(dex))
    }

    @Test
    fun dexRewriteLeavesLabelAloneSoUtf16SizeStaysValid() {
        val placeholder = PackageRewriter.LABEL_PLACEHOLDER
        val dexLike =
            byteArrayOf(placeholder.length.toByte()) +
                placeholder.toByteArray(Charsets.UTF_8) +
                byteArrayOf(0)
        val out =
            PackageRewriter.rewritePlayerIdentity(
                dexLike,
                PackageRewriter.packageNameFor("demo"),
                "试玩白屏",
                rewriteLabel = false,
            )
        assertEquals(placeholder.length.toByte(), out[0])
        assertTrue(String(out, Charsets.UTF_8).contains(placeholder))
    }

    @Test
    fun utf8StringPoolCharLenFollowsCjkLabel() {
        val placeholder = PackageRewriter.LABEL_PLACEHOLDER
        val padded = PackageRewriter.padLabel("试玩白屏")
        val pool =
            byteArrayOf(placeholder.length.toByte(), placeholder.toByteArray(Charsets.UTF_8).size.toByte()) +
                placeholder.toByteArray(Charsets.UTF_8) +
                byteArrayOf(0)
        val out = PackageRewriter.replaceUtf8StringPoolEntry(pool, placeholder, padded)
        assertEquals(padded.length.toByte(), out[0])
        assertEquals(placeholder.toByteArray(Charsets.UTF_8).size.toByte(), out[1])
        val payload = out.copyOfRange(2, 2 + padded.toByteArray(Charsets.UTF_8).size)
        assertEquals(padded, String(payload, Charsets.UTF_8))
    }

    @Test
    fun utf16LeRewriteChangesPackageAndAuthority() {
        val nextPkg = PackageRewriter.packageNameFor("demo")
        val seed = (PackageRewriter.PLACEHOLDER_PACKAGE + ".fileprovider")
            .toByteArray(Charsets.UTF_16LE)
        val out = PackageRewriter.rewritePlayerIdentity(seed, nextPkg, "日记")
        val text = String(out, Charsets.UTF_16LE)
        assertTrue(text.contains("$nextPkg.fileprovider"))
        assertTrue(!text.contains(PackageRewriter.PLACEHOLDER_PACKAGE))
    }

    @Test
    fun repairDexHeaderUpdatesChecksumAndSha1() {
        val dex = ByteArray(64) { i -> (i * 7).toByte() }
        dex[0] = 'd'.code.toByte()
        dex[1] = 'e'.code.toByte()
        dex[2] = 'x'.code.toByte()
        dex[3] = '\n'.code.toByte()
        dex[8] = 1
        dex[9] = 2
        dex[10] = 3
        dex[11] = 4
        val repaired = PackageRewriter.repairDexHeader(dex)
        val sha1 =
            java.security.MessageDigest.getInstance("SHA-1")
                .digest(repaired.copyOfRange(32, repaired.size))
        assertTrue(sha1.contentEquals(repaired.copyOfRange(12, 32)))
        val adler = java.util.zip.Adler32()
        adler.update(repaired, 12, repaired.size - 12)
        val sum = adler.value.toInt()
        assertEquals(sum and 0xff, repaired[8].toInt() and 0xff)
        assertEquals(sum shr 8 and 0xff, repaired[9].toInt() and 0xff)
        assertEquals(sum shr 16 and 0xff, repaired[10].toInt() and 0xff)
        assertEquals(sum shr 24 and 0xff, repaired[11].toInt() and 0xff)
        assertTrue(PackageRewriter.repairDexHeader(byteArrayOf(1, 2, 3)).contentEquals(byteArrayOf(1, 2, 3)))
    }

    @Test
    fun paddedVersionNameSortsBeforeDexLabelPlaceholder() {
        val label = PackageRewriter.LABEL_PLACEHOLDER
        val versionPlaceholder = PackageRewriter.PLACEHOLDER_VERSION_NAME
        assertTrue(label < versionPlaceholder)
        val padded = PackageRewriter.padVersionName("1.0.0", 1)
        assertTrue(
            "rewriting version inside DEX would break string_ids order",
            padded < label,
        )
    }

    @Test
    fun versionNameKeepsPlaceholderLength() {
        val padded = PackageRewriter.padVersionName("1.0.0", 3)
        assertEquals(PackageRewriter.PLACEHOLDER_VERSION_NAME.length, padded.length)
        assertEquals(
            PackageRewriter.PLACEHOLDER_VERSION_NAME.toByteArray(Charsets.UTF_8).size,
            padded.toByteArray(Charsets.UTF_8).size,
        )
        assertEquals("1.0.0".padEnd(PackageRewriter.PLACEHOLDER_VERSION_NAME.length, ' '), padded)
    }

    @Test
    fun versionNameUsesDefaultWhenEmpty() {
        val padded = PackageRewriter.padVersionName("  记账  ", 1)
        assertEquals("1.0.0".padEnd(PackageRewriter.PLACEHOLDER_VERSION_NAME.length, ' '), padded)
    }

    @Test
    fun versionNameRewriteIsSameLengthAscii() {
        val next = PackageRewriter.padVersionName("2.3.1", 8)
        val blob = ("ver=" + PackageRewriter.PLACEHOLDER_VERSION_NAME).toByteArray(Charsets.UTF_8)
        val out = PackageRewriter.rewriteVersionName(blob, next)
        assertEquals("ver=$next", String(out, Charsets.UTF_8))
        assertTrue(!String(out, Charsets.UTF_8).contains(PackageRewriter.PLACEHOLDER_VERSION_NAME))
    }

    @Test
    fun versionCodeIntReplaceIsLittleEndian() {
        val blob = byteArrayOf(0x11, 0x52, 0x59, 0x4C, 0x50, 0x22)
        val out = PackageRewriter.replaceIntLe(
            blob,
            PackageRewriter.PLACEHOLDER_VERSION_CODE,
            7,
        )
        assertEquals(0x11.toByte(), out[0])
        assertEquals(7.toByte(), out[1])
        assertEquals(0.toByte(), out[2])
        assertEquals(0.toByte(), out[3])
        assertEquals(0.toByte(), out[4])
        assertEquals(0x22.toByte(), out[5])
    }
}
