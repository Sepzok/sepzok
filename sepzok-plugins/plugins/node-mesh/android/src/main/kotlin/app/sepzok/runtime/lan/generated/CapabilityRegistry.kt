package app.sepzok.runtime.lan.generated

/** Generated from registry-v2.json. Do not edit. */
data class BlobField(val field: String, val contentType: String)

data class CapabilityRow(
    val id: String,
    val shareClass: String,
    val consent: String,
    val sessionFreeMethods: List<String>,
    val delivery: String,
    val transport: String,
    val route: String,
    val blobFields: List<BlobField>,
)

object CapabilityRegistry {
    val rows: List<CapabilityRow> = listOf(
        CapabilityRow(
            id = "chat.reply",
            shareClass = "compute",
            consent = "none",
            sessionFreeMethods = listOf(),
            delivery = "initiator",
            transport = "rpc",
            route = "localFirst",
            blobFields = listOf(),
        ),
        CapabilityRow(
            id = "vision.ocr",
            shareClass = "compute",
            consent = "none",
            sessionFreeMethods = listOf(),
            delivery = "initiator",
            transport = "rpc",
            route = "localFirst",
            blobFields = listOf(),
        ),
        CapabilityRow(
            id = "image.generate",
            shareClass = "compute",
            consent = "none",
            sessionFreeMethods = listOf(),
            delivery = "initiator",
            transport = "rpc",
            route = "localFirst",
            blobFields = listOf(BlobField("pngBase64", "image/png")),
        ),
        CapabilityRow(
            id = "speech.asr",
            shareClass = "compute",
            consent = "none",
            sessionFreeMethods = listOf(),
            delivery = "initiator",
            transport = "rpc",
            route = "localFirst",
            blobFields = listOf(),
        ),
        CapabilityRow(
            id = "speech.tts",
            shareClass = "compute",
            consent = "none",
            sessionFreeMethods = listOf(),
            delivery = "initiator",
            transport = "rpc",
            route = "localFirst",
            blobFields = listOf(BlobField("audioBase64", "audio/mpeg")),
        ),
        CapabilityRow(
            id = "speech.mic",
            shareClass = "sensor",
            consent = "gesture",
            sessionFreeMethods = listOf("available", "status"),
            delivery = "initiator",
            transport = "session",
            route = "localDefaultSwitchable",
            blobFields = listOf(BlobField("audioBase64", "audio/wav")),
        ),
        CapabilityRow(
            id = "device.camera",
            shareClass = "sensor",
            consent = "gesture",
            sessionFreeMethods = listOf("available", "status"),
            delivery = "initiator",
            transport = "session",
            route = "localDefaultSwitchable",
            blobFields = listOf(BlobField("imageBase64", "image/jpeg")),
        ),
        CapabilityRow(
            id = "session.data",
            shareClass = "session",
            consent = "confirm",
            sessionFreeMethods = listOf(),
            delivery = "chosen",
            transport = "rpc",
            route = "includeLocalInPick",
            blobFields = listOf(),
        ),
    )

    fun row(id: String): CapabilityRow? = rows.find { it.id == id }

    fun idsByShareClass(shareClass: String): List<String> =
        rows.filter { it.shareClass == shareClass }.map { it.id }
}
