package app.sepzok.plugin.pack

import java.io.ByteArrayInputStream
import java.math.BigInteger
import java.security.KeyPair
import java.security.Signature
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.util.Calendar
import java.util.TimeZone

/** Self-signed SHA256withRSA cert for sideload player APKs. No BouncyCastle. */
object PlayerPackCert {
    fun selfSigned(pair: KeyPair, commonName: String, years: Int = 20): X509Certificate {
        val now = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
        val notBefore = utcTime(now)
        val notAfter = utcTime(now.apply { add(Calendar.YEAR, years) })
        val serial = BigInteger.valueOf(System.currentTimeMillis())
        val name = derName(commonName)
        val spki = pair.public.encoded
        val algo = sha256WithRsaAlgorithm
        val tbs = derSequence(
            derExplicit(0, derInteger(BigInteger.valueOf(2))),
            derInteger(serial),
            algo,
            name,
            derSequence(derUtcTime(notBefore), derUtcTime(notAfter)),
            name,
            spki,
        )
        val signature = Signature.getInstance("SHA256withRSA").run {
            initSign(pair.private)
            update(tbs)
            sign()
        }
        val der = derSequence(tbs, algo, derBitString(signature))
        return CertificateFactory.getInstance("X.509")
            .generateCertificate(ByteArrayInputStream(der)) as X509Certificate
    }

    private val sha256WithRsaAlgorithm: ByteArray =
        derSequence(derOid("1.2.840.113549.1.1.11"), byteArrayOf(0x05, 0x00))

    private fun utcTime(cal: Calendar): String {
        fun p(n: Int) = n.toString().padStart(2, '0')
        val yy = p(cal.get(Calendar.YEAR) % 100)
        return yy +
            p(cal.get(Calendar.MONTH) + 1) +
            p(cal.get(Calendar.DAY_OF_MONTH)) +
            p(cal.get(Calendar.HOUR_OF_DAY)) +
            p(cal.get(Calendar.MINUTE)) +
            p(cal.get(Calendar.SECOND)) +
            "Z"
    }

    private fun derName(cn: String): ByteArray {
        val oid = derOid("2.5.4.3")
        val value = derUtf8(cn)
        return derSequence(derSet(derSequence(oid, value)))
    }

    private fun derUtf8(text: String): ByteArray {
        val raw = text.toByteArray(Charsets.UTF_8)
        return derTlv(0x0c, raw)
    }

    private fun derUtcTime(value: String): ByteArray =
        derTlv(0x17, value.toByteArray(Charsets.US_ASCII))

    private fun derInteger(value: BigInteger): ByteArray = derTlv(0x02, value.toByteArray())

    private fun derBitString(payload: ByteArray): ByteArray =
        derTlv(0x03, byteArrayOf(0x00) + payload)

    private fun derOid(dotted: String): ByteArray {
        val parts = dotted.split('.').map { it.toInt() }
        require(parts.size >= 2)
        val body = ArrayList<Int>()
        body.add(parts[0] * 40 + parts[1])
        for (i in 2 until parts.size) {
            var n = parts[i]
            val stack = ArrayList<Int>()
            stack.add(n and 0x7f)
            n = n ushr 7
            while (n > 0) {
                stack.add((n and 0x7f) or 0x80)
                n = n ushr 7
            }
            for (j in stack.indices.reversed()) body.add(stack[j])
        }
        return derTlv(0x06, body.map { it.toByte() }.toByteArray())
    }

    private fun derExplicit(tag: Int, inner: ByteArray): ByteArray =
        derTlv(0xa0 or tag, inner)

    private fun derSet(inner: ByteArray): ByteArray = derTlv(0x31, inner)

    private fun derSequence(vararg parts: ByteArray): ByteArray {
        val n = parts.sumOf { it.size }
        val body = ByteArray(n)
        var off = 0
        for (part in parts) {
            System.arraycopy(part, 0, body, off, part.size)
            off += part.size
        }
        return derTlv(0x30, body)
    }

    private fun derTlv(tag: Int, body: ByteArray): ByteArray {
        val len = derLength(body.size)
        val out = ByteArray(1 + len.size + body.size)
        out[0] = tag.toByte()
        System.arraycopy(len, 0, out, 1, len.size)
        System.arraycopy(body, 0, out, 1 + len.size, body.size)
        return out
    }

    private fun derLength(n: Int): ByteArray {
        if (n < 0x80) return byteArrayOf(n.toByte())
        val bytes = ArrayList<Byte>()
        var v = n
        while (v > 0) {
            bytes.add(0, (v and 0xff).toByte())
            v = v ushr 8
        }
        return byteArrayOf((0x80 or bytes.size).toByte()) + bytes.toByteArray()
    }
}
