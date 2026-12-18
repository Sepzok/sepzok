package app.sepzok.runtime.lan

import app.sepzok.runtime.lan.generated.BlobField
import app.sepzok.runtime.lan.generated.CapabilityRow
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class CapabilityVerdictVectorsTest {
    private val vectorDigest =
        "f0f09856bb584ae7e14a0e33f9030516a6302f163840911afcc637cda1423c51"

    @Test
    fun vectorsMatchSharedFile() {
        assertEquals(64, vectorDigest.length)
        val raw =
            javaClass.classLoader
                ?.getResourceAsStream("conformance-vectors-v2.json")
                ?.bufferedReader()
                ?.readText()
                ?: error("conformance-vectors-v2.json missing from test resources")
        val cases = JSONObject(raw).getJSONArray("cases")
        for (i in 0 until cases.length()) {
            val item = cases.getJSONObject(i)
            val ctx = item.getJSONObject("ctx")
            val share = ctx.getJSONObject("share")
            val session = ctx.optJSONObject("session")
            val code =
                CapabilityVerdict.verdict(
                    row = rowOrNull(item),
                    role = ctx.getString("role"),
                    inMineCircle = ctx.getBoolean("inMineCircle"),
                    method = ctx.getString("method"),
                    allowCompute = share.getBoolean("allowCompute"),
                    allowSensors = share.getBoolean("allowSensors"),
                    allowSession = share.getBoolean("allowSession"),
                    hasSession = session != null,
                    sessionSlot = session?.optString("slot") ?: "",
                    sessionConsented = session?.optBoolean("consented") == true,
                    sessionClosed = session?.optBoolean("closed") == true,
                    sessionPeerOrigin = session?.optString("peerOrigin") ?: "",
                    callerPeerOrigin = ctx.optString("callerPeerOrigin"),
                    moduleInstalled = ctx.getBoolean("moduleInstalled"),
                    appDeclared = ctx.getBoolean("appDeclared"),
                )
            assertEquals(item.getString("id"), item.getString("expect"), code)
        }
    }

    private fun rowOrNull(item: JSONObject): CapabilityRow? {
        if (item.isNull("row")) return null
        val row = item.getJSONObject("row")
        val free = row.getJSONArray("sessionFreeMethods")
        val methods = (0 until free.length()).map { free.getString(it) }
        val blobs = row.getJSONArray("blobFields")
        val fields =
            (0 until blobs.length()).map {
                val blob = blobs.getJSONObject(it)
                BlobField(blob.getString("field"), blob.getString("contentType"))
            }
        return CapabilityRow(
            id = row.getString("id"),
            shareClass = row.getString("shareClass"),
            consent = row.getString("consent"),
            sessionFreeMethods = methods,
            delivery = row.getString("delivery"),
            transport = row.getString("transport"),
            route = row.getString("route"),
            blobFields = fields,
        )
    }
}
