package app.sepzok.runtime.gateway

import android.content.Context
import java.io.File
import java.security.SecureRandom

class GatewayStore(context: Context) {
    private val dir = File(context.filesDir, "pocket-gateway").also { it.mkdirs() }
    private val configFile = File(dir, "config.json")
    private val credentialsFile = File(dir, "credentials.json")
    private val sessionFile = File(dir, "session.json")
    private val auditFile = File(dir, "audit.jsonl")

    @Volatile
    var configCorrupt: Boolean = false
        private set

    @Volatile
    var credentialsCorrupt: Boolean = false
        private set

    @Volatile
    var config: GatewayConfig = loadConfig()
        private set

    @Volatile
    var credentials: MutableMap<String, Credential> = loadCredentials()
        private set

    @Volatile
    var hostSessionSecret: String = loadOrCreateSessionSecret()
        private set

    fun reload() {
        config = loadConfig()
        credentials = loadCredentials()
        hostSessionSecret = loadOrCreateSessionSecret()
    }

    fun saveConfig() {
        if (configCorrupt) {
            throw IllegalStateException("网关配置损坏，请先重置配置")
        }
        configFile.writeText(GatewayJson.configToStorage(config) + "\n")
    }

    fun saveCredentials() {
        if (credentialsCorrupt) {
            throw IllegalStateException("网关凭证损坏，请先重置凭证")
        }
        credentialsFile.writeText(GatewayJson.credentialsToStorage(credentials) + "\n")
    }

    fun upsertCredential(ref: String, credential: Credential) {
        credentials[ref] = credential
        saveCredentials()
    }

    /** Explicit user reset after corrupt parse — overwrites damaged files. */
    fun resetCorruptConfig() {
        val cfg = GatewayJson.defaultConfig()
        config = cfg
        configCorrupt = false
        configFile.writeText(GatewayJson.configToStorage(cfg) + "\n")
    }

    fun resetCorruptCredentials() {
        credentials = mutableMapOf()
        credentialsCorrupt = false
        credentialsFile.writeText("{}\n")
    }

    fun appendAuditLine(line: String) {
        auditFile.appendText(line + "\n")
    }

    fun readAuditRaw(): String =
        if (auditFile.exists()) auditFile.readText() else ""

    private fun loadConfig(): GatewayConfig {
        if (!configFile.exists()) {
            val cfg = GatewayJson.defaultConfig()
            configFile.writeText(GatewayJson.configToStorage(cfg) + "\n")
            configCorrupt = false
            return cfg
        }
        return try {
            val cfg = GatewayJson.parseConfig(configFile.readText())
            GatewayJson.ensureBuiltins(cfg)
            configCorrupt = false
            cfg
        } catch (_: Exception) {
            // Fail closed: keep damaged file on disk; do not overwrite.
            configCorrupt = true
            GatewayJson.defaultConfig()
        }
    }

    private fun loadCredentials(): MutableMap<String, Credential> {
        if (!credentialsFile.exists()) {
            credentialsFile.writeText("{}\n")
            credentialsCorrupt = false
            return mutableMapOf()
        }
        return try {
            credentialsCorrupt = false
            GatewayJson.parseCredentials(credentialsFile.readText())
        } catch (_: Exception) {
            credentialsCorrupt = true
            mutableMapOf()
        }
    }

    private fun loadOrCreateSessionSecret(): String {
        if (sessionFile.exists()) {
            try {
                val obj = org.json.JSONObject(sessionFile.readText())
                val secret = obj.optString("hostSessionSecret", "")
                if (secret.isNotBlank()) return secret
            } catch (_: Exception) {
                // recreate
            }
        }
        val secret = randomHex(32)
        sessionFile.writeText(
            org.json.JSONObject()
                .put("hostSessionSecret", secret)
                .put("createdAt", System.currentTimeMillis())
                .toString(2) + "\n",
        )
        return secret
    }

    companion object {
        fun randomHex(bytes: Int): String {
            val buf = ByteArray(bytes)
            SecureRandom().nextBytes(buf)
            return buf.joinToString("") { "%02x".format(it) }
        }
    }
}
