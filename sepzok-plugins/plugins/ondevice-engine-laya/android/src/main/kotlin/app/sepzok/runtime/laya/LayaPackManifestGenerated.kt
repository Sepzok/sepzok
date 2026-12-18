package app.sepzok.runtime.laya

/** Generated from the laya engine plugin. Do not edit. */
internal object LayaPackManifestGenerated {
    const val MIN_TOTAL_RAM_MB = 4_500L
    const val MIN_AVAIL_MB = 1_200L

    val ENTRIES: List<LayaPackManifest.Entry> = listOf(
        LayaPackManifest.Entry(
            id = "laya-ondevice-multilingual",
            minAvailMb = MIN_AVAIL_MB,
            minTotalRamMb = MIN_TOTAL_RAM_MB,
            maxLen = 1024,
            headMaxLen = 256,
            files = listOf(
                LayaPackManifest.FileEntry(
                    path = "model.onnx",
                    role = "model",
                    sha256 = "0b095e005a4c295cae74d47b7eb6931c369d48f5b720b45278d774165798310c",
                    sizeBytes = 646_870_871L,
                ),
                LayaPackManifest.FileEntry(
                    path = "rl_agent_config.json",
                    role = "agent",
                    sha256 = "9a669a70961064c3c6cc76d2afb8bc5fb10dcd8349bb66e5f7b9b1afb74440d5",
                    sizeBytes = 473L,
                ),
                LayaPackManifest.FileEntry(
                    path = "tokenizer.json",
                    role = "tokenizer",
                    sha256 = "609d8f4c067cd3950f88594c5a802616cea245823836ef5848ee4fc40aab5b6f",
                    sizeBytes = 34_363_188L,
                ),
                LayaPackManifest.FileEntry(
                    path = "tokenizer_config.json",
                    role = "tokenizerConfig",
                    sha256 = "6c6b2d8e3c84ce0e671c129cd6b374b235d6f9863042a5836358d00a89bbb5a1",
                    sizeBytes = 524L,
                ),
            ),
        ),
    )
}
