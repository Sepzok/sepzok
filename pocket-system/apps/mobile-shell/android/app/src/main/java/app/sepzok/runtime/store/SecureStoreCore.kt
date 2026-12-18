package app.sepzok.runtime.store

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import org.json.JSONObject
import java.security.KeyStore
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Keystore-wrapped blobs in SharedPreferences. Not plaintext filesDir JSON.
 */
class SecureStoreCore(
    context: Context,
) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            val key = body.optString("key", "").trim()
            when (method) {
                "get" -> {
                    assertAllowed(key)
                    val value = read(key)
                    if (value == null) ok(JSONObject().put("missing", true))
                    else ok(JSONObject().put("value", value).put("missing", false))
                }
                "set" -> {
                    assertAllowed(key)
                    val value = body.optString("value", "")
                    write(key, value)
                    ok(JSONObject())
                }
                "remove" -> {
                    assertAllowed(key)
                    persist(prefs.edit().remove(key))
                    decryptedCache.remove(key)
                    ok(JSONObject())
                }
                else -> err(400, "未知安全存储方法：$method")
            }
        } catch (e: SecureStoreException) {
            err(e.status, e.message ?: "安全存储失败")
        } catch (e: Throwable) {
            Log.e(TAG, "secureStoreRpc failed", e)
            err(500, "本机安全存储异常，请稍后再试")
        }
    }

    private fun read(key: String): String? {
        val packed = prefs.getString(key, null)
        return resolveCachedPlaintext(decryptedCache, key, packed) { encoded ->
            val raw = Base64.decode(encoded, Base64.DEFAULT)
            if (raw.size < IV_LEN + 1) return@resolveCachedPlaintext null
            val iv = raw.copyOfRange(0, IV_LEN)
            val cipherBytes = raw.copyOfRange(IV_LEN, raw.size)
            val cipher = Cipher.getInstance(TRANS)
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
        }
    }

    private fun write(key: String, value: String) {
        val cipher = Cipher.getInstance(TRANS)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        val packed = ByteArray(iv.size + cipherBytes.size)
        System.arraycopy(iv, 0, packed, 0, iv.size)
        System.arraycopy(cipherBytes, 0, packed, iv.size, cipherBytes.size)
        val encoded = Base64.encodeToString(packed, Base64.NO_WRAP)
        persist(prefs.edit().putString(key, encoded))
        decryptedCache[key] = encoded to value
    }

    /** Sync to disk. apply() can lose the write if the process is killed during an update. */
    private fun persist(editor: SharedPreferences.Editor) {
        if (!editor.commit()) {
            throw SecureStoreException(500, "secure store persist failed")
        }
    }

    /**
     * The keystore handle is cached for the process. Loading the keystore and looking the
     * entry up on every read made each settings read cost a keystore round trip on the
     * WebView thread.
     */
    @Volatile
    private var cachedKey: SecretKey? = null

    private fun secretKey(): SecretKey {
        cachedKey?.let { return it }
        synchronized(this) {
            cachedKey?.let { return it }
            return loadOrCreateKey().also { cachedKey = it }
        }
    }

    private fun loadOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry
        if (existing != null) return existing.secretKey
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        gen.init(
            KeyGenParameterSpec.Builder(
                ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    companion object {
        private const val TAG = "PocketSecureStore"
        private const val PREFS = "pocket_secure_store"
        private const val ALIAS = "pocket-secure-store-v1"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val TRANS = "AES/GCM/NoPadding"
        private const val IV_LEN = 12

        /**
         * Process-wide plaintext cache keyed by storage key and validated against the exact
         * ciphertext stored in SharedPreferences. Each write uses a fresh random GCM IV, so
         * writes from another instance (e.g. CloudSessionPersist) change `packed` and miss
         * automatically, avoiding ~50ms hardware Keystore TEE round-trips on every read.
         */
        private val decryptedCache = ConcurrentHashMap<String, Pair<String, String>>()

        internal fun resolveCachedPlaintext(
            cache: MutableMap<String, Pair<String, String>>,
            key: String,
            packed: String?,
            decrypt: (String) -> String?,
        ): String? {
            if (packed == null) {
                cache.remove(key)
                return null
            }
            val hit = cache[key]
            if (hit != null && hit.first == packed) return hit.second
            val plain = decrypt(packed) ?: return null
            cache[key] = packed to plain
            return plain
        }

        val ALLOWED =
            setOf(
                "sepzok.settings.v1",
                "sepzok.connections.v1",
                "sepzok.cloud.sessionToken",
                "sepzok.cloud.refreshToken",
                "sepzok.cloud.account.v1",
                "sepzod.settings.v1",
                "sepzod.connections.v1",
                "sepzod.cloud.sessionToken",
                "sepzod.cloud.refreshToken",
                "sepzod.cloud.account.v1",
                "sepzap.settings.v1",
                "sepzap.connections.v1",
                "sepzap.cloud.sessionToken",
                "sepzap.cloud.refreshToken",
                "sepzap.cloud.account.v1",
            )
        private val PARKED_BASES =
            setOf(
                "sepzok.settings.v1",
                "sepzok.connections.v1",
                "sepzod.settings.v1",
                "sepzod.connections.v1",
                "sepzap.settings.v1",
                "sepzap.connections.v1",
            )

        fun isAllowedKey(key: String): Boolean {
            if (key in ALLOWED) return true
            val parts = key.split("::", limit = 2)
            if (parts.size != 2) return false
            val base = parts[0]
            val id = parts[1]
            if (id.isEmpty() || id.contains('/') || id.contains("..")) return false
            return base in PARKED_BASES
        }

        fun assertAllowed(key: String) {
            if (!isAllowedKey(key)) throw SecureStoreException(400, "secure kv key not allowed")
        }

        private fun ok(body: JSONObject): String =
            JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

        private fun err(status: Int, message: String): String =
            JSONObject()
                .put("ok", false)
                .put("status", status)
                .put("body", JSONObject().put("error", message))
                .toString()
    }

    class SecureStoreException(val status: Int, message: String) : Exception(message)
}
