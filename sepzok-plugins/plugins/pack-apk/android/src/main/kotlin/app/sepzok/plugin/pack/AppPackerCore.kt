package app.sepzok.plugin.pack

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.util.Log
import androidx.core.content.FileProvider
import com.android.apksig.ApkSigner
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.InputStream
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate

class AppPackerCore(
    private val activity: Activity,
) {
    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> available()
                "pack" -> pack(body)
                "share" -> share(body)
                "install" -> install(body)
                else -> err("未知打包方法：$method")
            }
        } catch (e: PackException) {
            err(e.message ?: "打包失败")
        } catch (e: Throwable) {
            Log.e(TAG, "packApkRpc failed", e)
            err(e.message ?: "打包失败，请稍后再试")
        }
    }

    private fun available(): String {
        return JSONObject()
            .put("ok", true)
            .put("hasTemplate", hasTemplateAsset())
            .toString()
    }

    private fun pack(body: JSONObject): String {
        val packageJson = body.optString("packageJson").trim()
        val appId = body.optString("appId").trim()
        val name = body.optString("name").trim().ifEmpty { "应用" }
        val packageKey = body.optString("packageKey").trim()
        val userKey = body.optString("userKey").trim()
        if (packageJson.isEmpty() || appId.isEmpty()) {
            throw PackException("缺少应用内容")
        }
        val seed = packageKey.ifEmpty { appId }
        val templateKind = packTemplateKind(body)
        val stripAssetPrefixes = parseStripAssetPrefixes(body)
        val placeholderLen =
            try {
                PlayerZipRewriter.detectPlaceholderLength { openTemplateStream(templateKind) }
            } catch (e: PlayerZipRewriteException) {
                throw PackException(e.message ?: "安装包模板包名对不上，请先更新应用")
            }
        val packageName = PackageRewriter.packageNameFor(userKey, seed, placeholderLen)
        val versionCode = nextVersionCode(packageName)
        val work = File(activity.cacheDir, "export").apply { mkdirs() }
        val unsigned = File(work, "unsigned-$packageName.apk")
        val signed = File(work, fileNameFor(name, versionCode))
        val versionName = PackageRewriter.padVersionName(
            body.optString("packageVersion").trim(),
            versionCode,
        )
        rewriteZip(
            unsigned,
            packageJson,
            name,
            appId,
            packageName,
            versionCode,
            versionName,
            decodeIconPng(body.optString("iconPngBase64")),
            body.optString("iconBackground").trim(),
            body.optString("iconColor").trim(),
            templateKind,
            stripAssetPrefixes,
        )
        signApk(unsigned, signed, packageName, name)
        unsigned.delete()
        return JSONObject()
            .put("ok", true)
            .put("path", signed.absolutePath)
            .put("packageName", packageName)
            .put("versionCode", versionCode)
            .put("versionName", versionName.trim())
            .put("fileName", signed.name)
            .toString()
    }

    private fun share(body: JSONObject): String {
        val file = existingApk(body)
        val uri =
            FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                file,
            )
        val intent =
            Intent(Intent.ACTION_SEND).apply {
                type = "application/vnd.android.package-archive"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                clipData = ClipData.newUri(activity.contentResolver, file.name, uri)
            }
        activity.runOnUiThread {
            activity.startActivity(Intent.createChooser(intent, file.name))
        }
        return JSONObject().put("ok", true).toString()
    }

    private fun install(body: JSONObject): String {
        val file = existingApk(body)
        val uri =
            FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                file,
            )
        val intent =
            Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        activity.runOnUiThread { activity.startActivity(intent) }
        return JSONObject().put("ok", true).toString()
    }

    private fun existingApk(body: JSONObject): File {
        val path = body.optString("path").trim()
        val file = File(path)
        val root = File(activity.cacheDir, "export").canonicalFile
        if (!file.canonicalFile.path.startsWith(root.path) || !file.isFile) {
            throw PackException("安装包不存在")
        }
        return file
    }

    private fun templateStore() = PlayerTemplateStore(activity.applicationContext)

    private fun packTemplateKind(body: JSONObject): PlayerTemplateStore.Kind {
        return PlayerTemplateStore.resolvePackTemplateKind(
            "",
            body.optString("templateKind"),
        )
    }

    private fun parseStripAssetPrefixes(body: JSONObject): List<String> {
        if (body.isNull("stripAssetPrefixes")) return emptyList()
        val arr = body.optJSONArray("stripAssetPrefixes")
            ?: throw PackException("打包请求的资源裁剪列表不合法")
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.opt(i) as? String
                ?: throw PackException("打包请求的资源裁剪列表不合法")
            out.add(item)
        }
        try {
            PlayerZipRewriter.validateStripAssetPrefixes(out)
        } catch (e: PlayerZipRewriteException) {
            throw PackException(e.message ?: "打包请求的资源裁剪列表不合法")
        }
        return out
    }

    private fun hasTemplateAsset(): Boolean {
        return templateStore().hasUsableTemplate(PlayerTemplateStore.Kind.LOCAL)
    }

    private fun openTemplateStream(kind: PlayerTemplateStore.Kind): InputStream {
        return try {
            templateStore().openTemplate(kind)
        } catch (e: PackException) {
            throw e
        } catch (e: Throwable) {
            Log.e(TAG, "open player template failed", e)
            throw PackException("安装包模板无法读取，请稍后再试")
        }
    }

    private fun rewriteZip(
        outFile: File,
        packageJson: String,
        name: String,
        appId: String,
        packageName: String,
        versionCode: Int,
        versionName: String,
        iconPng: ByteArray?,
        iconBackground: String,
        iconColor: String,
        templateKind: PlayerTemplateStore.Kind,
        stripAssetPrefixes: List<String>,
    ) {
        try {
            PlayerZipRewriter.rewrite(
                openTemplate = { openTemplateStream(templateKind) },
                outFile = outFile,
                request =
                    PlayerZipRewriter.Request(
                        packageJson = packageJson,
                        name = name,
                        appId = appId,
                        packageName = packageName,
                        versionCode = versionCode,
                        versionName = versionName,
                        iconPng = iconPng,
                        iconBackground = iconBackground,
                        iconColor = iconColor,
                        stripAssetPrefixes = stripAssetPrefixes,
                    ),
                replaceLauncher = { _, _, size ->
                    if (iconPng != null) {
                        LauncherIconPng.scalePng(iconPng, size)
                            ?: throw PlayerZipRewriteException("应用图标无法写入安装包")
                    } else {
                        LauncherIconPng.encode(size, name, iconBackground, iconColor)
                    }
                },
            )
        } catch (e: PlayerZipRewriteException) {
            throw PackException(e.message ?: "打包失败")
        } catch (e: java.util.zip.ZipException) {
            Log.e(TAG, "player template zip failed", e)
            throw PackException("安装包模板无法读取，请稍后再试")
        }
    }

    private fun decodeIconPng(raw: String): ByteArray? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        return try {
            android.util.Base64.decode(trimmed, android.util.Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            throw PackException("应用图标无法写入安装包")
        }
    }

    private fun signApk(unsigned: File, signed: File, packageName: String, appName: String) {
        val (key, certs) = loadOrCreateKey(packageName, appName)
        val config =
            ApkSigner.SignerConfig.Builder("app", key, certs).build()
        ApkSigner.Builder(listOf(config))
            .setInputApk(unsigned)
            .setOutputApk(signed)
            .setV1SigningEnabled(true)
            .setV2SigningEnabled(true)
            .setV3SigningEnabled(true)
            .build()
            .sign()
    }

    private fun loadOrCreateKey(packageName: String, appName: String): Pair<PrivateKey, List<X509Certificate>> {
        val dir = File(activity.filesDir, "player-pack-keys").apply { mkdirs() }
        val storeFile = File(dir, "$packageName.p12")
        val password = packageName.toCharArray()
        val ks = KeyStore.getInstance("PKCS12")
        if (storeFile.isFile) {
            FileInputStream(storeFile).use { ks.load(it, password) }
            val existing = ks.getCertificate("pocket") as? X509Certificate
            if (
                existing != null &&
                !PackSignerName.claimsPublisher(existing.subjectX500Principal.name)
            ) {
                val key = ks.getKey("pocket", password) as PrivateKey
                return key to listOf(existing)
            }
            storeFile.delete()
        }
        val created = KeyStore.getInstance("PKCS12")
        created.load(null)
        val kpg = KeyPairGenerator.getInstance("RSA")
        kpg.initialize(2048)
        val pair = kpg.genKeyPair()
        val cert = PlayerPackCert.selfSigned(pair, PackSignerName.commonName(appName))
        created.setKeyEntry("pocket", pair.private, password, arrayOf(cert))
        FileOutputStream(storeFile).use { created.store(it, password) }
        return pair.private to listOf(cert)
    }

    private fun nextVersionCode(packageName: String): Int {
        val prefs = activity.getSharedPreferences(PREFS, 0)
        val next = prefs.getInt(packageName, 0) + 1
        prefs.edit().putInt(packageName, next).apply()
        return next
    }

    private fun fileNameFor(name: String, versionCode: Int): String {
        val slug =
            name
                .trim()
                .replace(Regex("[^\\p{L}\\p{N}]+"), "-")
                .trim('-')
                .ifEmpty { "app" }
        return "$slug-$versionCode.apk"
    }

    private fun err(message: String): String =
        JSONObject().put("ok", false).put("error", message).toString()

    companion object {
        private const val TAG = "AppPacker"
        private const val PREFS = "pocket-player-pack"
    }
}
