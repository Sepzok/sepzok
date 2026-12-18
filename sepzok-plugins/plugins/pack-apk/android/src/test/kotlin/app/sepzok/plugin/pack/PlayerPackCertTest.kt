package app.sepzok.plugin.pack

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.cert.X509Certificate

class PlayerPackCertTest {
    @Test
    fun selfSignedParsesAndVerifies() {
        val kpg = KeyPairGenerator.getInstance("RSA")
        kpg.initialize(2048)
        val pair = kpg.genKeyPair()
        val cert = PlayerPackCert.selfSigned(pair, "记账")
        cert.verify(pair.public)
        cert.checkValidity()
        assertEquals(pair.public, cert.publicKey)
        assertTrue(cert.subjectX500Principal.name.contains("记账"))
    }

    @Test
    fun pkcs12RoundTripKeepsCert() {
        val kpg = KeyPairGenerator.getInstance("RSA")
        kpg.initialize(2048)
        val pair = kpg.genKeyPair()
        val cert = PlayerPackCert.selfSigned(pair, "记账")
        val file = File.createTempFile("player-pack", ".p12")
        val password = "app-pack".toCharArray()
        try {
            val stored = KeyStore.getInstance("PKCS12")
            stored.load(null)
            stored.setKeyEntry("pocket", pair.private, password, arrayOf(cert))
            file.outputStream().use { stored.store(it, password) }
            val loaded = KeyStore.getInstance("PKCS12")
            file.inputStream().use { loaded.load(it, password) }
            val again = loaded.getCertificate("pocket") as X509Certificate
            again.verify(pair.public)
            assertEquals(cert.serialNumber, again.serialNumber)
        } finally {
            file.delete()
        }
    }
}
