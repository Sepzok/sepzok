package app.sepzok.plugin.pack

/**
 * Release player templates shorten zip paths (`res/Gc.png`).
 * The launcher mipmaps are still named `ic_launcher*` in resources.arsc.
 */
object ArscLauncherIcons {
    private const val RES_STRING_POOL = 0x0001
    private const val RES_TABLE = 0x0002
    private const val RES_TABLE_PACKAGE = 0x0200
    private const val RES_TABLE_TYPE = 0x0201
    private const val UTF8_FLAG = 1 shl 8
    private const val FLAG_SPARSE = 0x01
    private const val FLAG_OFFSET16 = 0x02
    private const val FLAG_COMPLEX = 0x0001
    private const val TYPE_STRING = 0x03
    private val LAUNCHER_KEYS =
        setOf("ic_launcher", "ic_launcher_round", "ic_launcher_foreground")

    fun zipPaths(arsc: ByteArray?): Set<String> {
        if (arsc == null || arsc.size < 12) return emptySet()
        if (u16(arsc, 0) != RES_TABLE) return emptySet()
        val tableSize = u32(arsc, 4)
        if (tableSize <= 0 || tableSize > arsc.size) return emptySet()
        val out = LinkedHashSet<String>()
        var offset = u16(arsc, 2)
        var global: List<String>? = null
        while (offset + 8 <= tableSize) {
            val type = u16(arsc, offset)
            val size = u32(arsc, offset + 4)
            if (size < 8 || offset + size > tableSize) break
            when (type) {
                RES_STRING_POOL -> {
                    if (global == null) {
                        global = readStringPool(arsc, offset) ?: return emptySet()
                    }
                }
                RES_TABLE_PACKAGE -> {
                    collectPackage(arsc, offset, global ?: return emptySet(), out)
                }
            }
            offset += size
        }
        return out
    }

    private fun collectPackage(
        data: ByteArray,
        pkgOffset: Int,
        global: List<String>,
        out: MutableSet<String>,
    ) {
        val headerSize = u16(data, pkgOffset + 2)
        val pkgSize = u32(data, pkgOffset + 4)
        if (headerSize < 288 || pkgSize < headerSize) return
        val typePool = readStringPool(data, pkgOffset + u32(data, pkgOffset + 268)) ?: return
        val keyPool = readStringPool(data, pkgOffset + u32(data, pkgOffset + 276)) ?: return
        val mipmapTypeId = typePool.indexOf("mipmap") + 1
        if (mipmapTypeId <= 0) return
        var inner = pkgOffset + headerSize
        val end = pkgOffset + pkgSize
        while (inner + 8 <= end) {
            val type = u16(data, inner)
            val size = u32(data, inner + 4)
            if (size < 8 || inner + size > end) break
            if (type == RES_TABLE_TYPE) {
                collectType(data, inner, mipmapTypeId, global, keyPool, out)
            }
            inner += size
        }
    }

    private fun collectType(
        data: ByteArray,
        offset: Int,
        mipmapTypeId: Int,
        global: List<String>,
        keyPool: List<String>,
        out: MutableSet<String>,
    ) {
        if (u8(data, offset + 8) != mipmapTypeId) return
        val flags = u8(data, offset + 9)
        val entryCount = u32(data, offset + 12)
        val entriesStart = u32(data, offset + 16)
        val headerSize = u16(data, offset + 2)
        val chunkSize = u32(data, offset + 4)
        if (entryCount < 0 || entryCount > 4096) return
        if (headerSize < 20 || entriesStart < headerSize || offset + chunkSize > data.size) return
        if (flags and FLAG_SPARSE != 0) {
            if (headerSize + entryCount * 4 > chunkSize) return
            for (i in 0 until entryCount) {
                val eoff = u16(data, offset + headerSize + i * 4 + 2) * 4
                readEntry(data, offset + entriesStart + eoff, global, keyPool, out)
            }
            return
        }
        val offsetWidth = if (flags and FLAG_OFFSET16 != 0) 2 else 4
        if (headerSize + entryCount * offsetWidth > chunkSize) return
        for (i in 0 until entryCount) {
            val eoff =
                if (offsetWidth == 2) {
                    u16(data, offset + headerSize + i * 2)
                } else {
                    u32(data, offset + headerSize + i * 4)
                }
            if (eoff < 0 || eoff == -1 || eoff == 0xFFFF) continue
            readEntry(data, offset + entriesStart + eoff, global, keyPool, out)
        }
    }

    private fun readEntry(
        data: ByteArray,
        entryPos: Int,
        global: List<String>,
        keyPool: List<String>,
        out: MutableSet<String>,
    ) {
        if (entryPos < 0 || entryPos + 8 > data.size) return
        val entrySize = u16(data, entryPos)
        val entryFlags = u16(data, entryPos + 2)
        val key = u32(data, entryPos + 4)
        if (key < 0 || key >= keyPool.size) return
        if (keyPool[key] !in LAUNCHER_KEYS) return
        if (entryFlags and FLAG_COMPLEX != 0) return
        val valuePos = entryPos + entrySize
        if (valuePos + 8 > data.size) return
        if (u8(data, valuePos + 3) != TYPE_STRING) return
        val index = u32(data, valuePos + 4)
        if (index < 0 || index >= global.size) return
        val path = global[index].trim()
        if (path.startsWith("res/") && path.endsWith(".png") && !path.endsWith(".9.png")) {
            out.add(path)
        }
    }

    private fun readStringPool(data: ByteArray, offset: Int): List<String>? {
        if (offset < 0 || offset + 28 > data.size) return null
        if (u16(data, offset) != RES_STRING_POOL) return null
        val size = u32(data, offset + 4)
        val stringCount = u32(data, offset + 8)
        val flags = u32(data, offset + 16)
        val stringsStart = u32(data, offset + 20)
        if (stringCount < 0 || stringCount > 200_000) return null
        if (size < 28 || offset + size > data.size) return null
        if (stringsStart < 28 + stringCount * 4) return null
        val utf8 = flags and UTF8_FLAG != 0
        val out = ArrayList<String>(stringCount)
        for (i in 0 until stringCount) {
            val rel = u32(data, offset + 28 + i * 4)
            val at = offset + stringsStart + rel
            val text = if (utf8) readUtf8(data, at) else readUtf16(data, at)
            if (text == null) return null
            out.add(text)
        }
        return out
    }

    private fun readUtf8(data: ByteArray, start: Int): String? {
        var p = start
        val chars = readUtf8Length(data, p) ?: return null
        p = chars.second
        val bytes = readUtf8Length(data, p) ?: return null
        p = bytes.second
        if (p < 0 || bytes.first < 0 || p + bytes.first > data.size) return null
        return String(data, p, bytes.first, Charsets.UTF_8)
    }

    private fun readUtf8Length(data: ByteArray, pos: Int): Pair<Int, Int>? {
        if (pos < 0 || pos >= data.size) return null
        val first = data[pos].toInt() and 0xff
        return if (first and 0x80 != 0) {
            if (pos + 1 >= data.size) null
            else Pair(((first and 0x7f) shl 8) or (data[pos + 1].toInt() and 0xff), pos + 2)
        } else {
            Pair(first, pos + 1)
        }
    }

    private fun readUtf16(data: ByteArray, start: Int): String? {
        if (start + 2 > data.size) return null
        var n = u16(data, start)
        var p = start + 2
        if (n and 0x8000 != 0) {
            if (p + 2 > data.size) return null
            n = ((n and 0x7fff) shl 16) or u16(data, p)
            p += 2
        }
        if (n < 0 || p + n * 2 > data.size) return null
        return String(data, p, n * 2, Charsets.UTF_16LE)
    }

    private fun u8(data: ByteArray, offset: Int): Int = data[offset].toInt() and 0xff

    private fun u16(data: ByteArray, offset: Int): Int {
        return (data[offset].toInt() and 0xff) or
            ((data[offset + 1].toInt() and 0xff) shl 8)
    }

    private fun u32(data: ByteArray, offset: Int): Int {
        return (data[offset].toInt() and 0xff) or
            ((data[offset + 1].toInt() and 0xff) shl 8) or
            ((data[offset + 2].toInt() and 0xff) shl 16) or
            ((data[offset + 3].toInt() and 0xff) shl 24)
    }
}
