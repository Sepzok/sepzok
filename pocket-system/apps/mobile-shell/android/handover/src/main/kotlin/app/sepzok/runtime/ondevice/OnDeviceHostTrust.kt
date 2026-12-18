package app.sepzok.runtime.ondevice

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import app.sepzok.plugin.OnDeviceHostFlags
import java.security.MessageDigest

/**
 * The open experimental host is the on-device weight library.
 * `com.sepzok.app.oss.x` is a project id for the share authority, not a publisher of packed apps.
 * Play packages are never a library — they can only read after this check passes.
 */
object OnDeviceHostTrust {
    val HOST_SHIPPING_FULL = listOf("com.sepzok.app.oss.x")
    /** Experimental preview — same weight library role as the stable experimental host. */
    val HOST_SHIPPING_DEV = listOf("com.sepzok.app.oss.x.dev")

    data class TrustedHost(
        val packageName: String,
        val authority: String,
    )

    fun isOfficialHostPackage(packageName: String?): Boolean {
        val pkg = packageName?.trim().orEmpty()
        return HOST_SHIPPING_FULL.contains(pkg) || HOST_SHIPPING_DEV.contains(pkg)
    }

    fun isPlayPackage(packageName: String?): Boolean {
        return OnDeviceShareContract.isAllowedCallerPackage(packageName)
    }

    fun certMatches(actualHex: Collection<String>, pinnedHex: Collection<String>): Boolean {
        if (actualHex.isEmpty() || pinnedHex.isEmpty()) return false
        val pins = pinnedHex.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        return actualHex.any { pins.contains(it.trim().lowercase()) }
    }

    fun pinnedHostCerts(): Set<String> {
        return OnDeviceHostFlags.hostCertSha256
            .split(',', ';', ' ')
            .map { it.trim().lowercase() }
            .filter { it.matches(Regex("[0-9a-f]{64}")) }
            .toSet()
    }

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { b -> "%02x".format(b) }
    }

    @SuppressLint("PackageManagerGetSignatures")
    fun signingCertSha256(context: Context, packageName: String): Set<String> {
        val pm = context.packageManager
        val flags =
            if (Build.VERSION.SDK_INT >= 28) {
                PackageManager.GET_SIGNING_CERTIFICATES
            } else {
                @Suppress("DEPRECATION")
                PackageManager.GET_SIGNATURES
            }
        val info =
            try {
                pm.getPackageInfo(packageName, flags)
            } catch (_: PackageManager.NameNotFoundException) {
                return emptySet()
            }
        val sigs =
            if (Build.VERSION.SDK_INT >= 28) {
                val signing = info.signingInfo ?: return emptySet()
                if (signing.hasMultipleSigners()) {
                    signing.apkContentsSigners
                } else {
                    signing.signingCertificateHistory
                }
            } else {
                @Suppress("DEPRECATION")
                info.signatures
            }
        return sigs.orEmpty().map { sha256Hex(it.toByteArray()) }.toSet()
    }

    fun resolveTrustedHost(context: Context): TrustedHost? {
        for (authority in OnDeviceShareContract.shareAuthoritiesToProbe()) {
            val info =
                context.packageManager.resolveContentProvider(authority, 0) ?: continue
            val pkg = info.packageName?.trim().orEmpty()
            if (!isOfficialHostPackage(pkg)) continue
            if (isPlayPackage(pkg)) continue
            if (OnDeviceShareContract.shareAuthorityFor(pkg) != authority) continue
            val hostCerts = signingCertSha256(context, pkg)
            val pinned = pinnedHostCerts()
            if (certMatches(hostCerts, pinned)) {
                return TrustedHost(pkg, authority)
            }
            if (OnDeviceHostFlags.debug) {
                val selfCerts = signingCertSha256(context, context.packageName)
                if (certMatches(hostCerts, selfCerts)) {
                    return TrustedHost(pkg, authority)
                }
            }
        }
        return null
    }

    fun resolveTrustedHostPackage(context: Context): String? {
        return resolveTrustedHost(context)?.packageName
    }
}
