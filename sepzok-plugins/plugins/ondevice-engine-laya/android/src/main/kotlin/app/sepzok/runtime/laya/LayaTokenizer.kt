package app.sepzok.runtime.laya

import ai.djl.huggingface.tokenizers.HuggingFaceTokenizer
import java.io.File
import java.nio.file.Paths

/** Thin wrapper over DJL HuggingFaceTokenizer for Laya pack `tokenizer.json`. */
class LayaTokenizer private constructor(
    private val tokenizer: HuggingFaceTokenizer,
    val special: LayaSequence.SpecialIds,
) : AutoCloseable {
    fun encodeNoSpecial(text: String): IntArray {
        val encoding = tokenizer.encode(text, false, false)
        return encoding.ids.map { it.toInt() }.toIntArray()
    }

    override fun close() {
        tokenizer.close()
    }

    companion object {
        fun open(tokenizerJson: File, tokenizerConfig: File?): LayaTokenizer {
            if (!tokenizerJson.isFile) {
                throw LayaOnDeviceException(404, "决策模型分词文件缺失", "laya_tokenizer_file_missing")
            }
            val tok =
                try {
                    HuggingFaceTokenizer.builder()
                        .optTokenizerPath(Paths.get(tokenizerJson.absolutePath))
                        .build()
                } catch (e: Throwable) {
                    throw LayaOnDeviceException(
                        501,
                        "决策分词没准备好",
                        "laya_tokenizer_open_failed",
                        e.message,
                    )
                }
            val maskTok = readMaskToken(tokenizerConfig) ?: "<mask>"
            val special =
                LayaSequence.SpecialIds(
                    cls = firstId(tok, listOf("<bos>", "[CLS]", "<s>")),
                    sep = firstId(tok, listOf("<eos>", "[SEP]", "</s>")),
                    mask = firstId(tok, listOf(maskTok, "<mask>", "[MASK]")),
                    pad = firstId(tok, listOf("<pad>", "[PAD]", "<unk>")),
                    maskTok = maskTok,
                )
            return LayaTokenizer(tok, special)
        }

        private fun firstId(tok: HuggingFaceTokenizer, candidates: List<String>): Int {
            for (c in candidates) {
                val ids = tok.encode(c, false, false).ids
                if (ids.isNotEmpty()) return ids[0].toInt()
            }
            throw LayaOnDeviceException(501, "决策分词特殊符号缺失", "laya_special_token_missing")
        }

        private fun readMaskToken(config: File?): String? {
            if (config == null || !config.isFile) return null
            return try {
                val text = config.readText()
                val m = Regex("\"mask_token\"\\s*:\\s*\"([^\"]+)\"").find(text)
                m?.groupValues?.getOrNull(1)
            } catch (_: Throwable) {
                null
            }
        }
    }
}
