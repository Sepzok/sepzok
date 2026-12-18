package app.sepzok.plugin

import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PayPageOriginTest {
    @After
    fun tearDown() {
        PageOriginGate.reset()
    }

    @Test
    fun pricingOriginMatchesIgnoringDefaultPort() {
        val pricing = "https://pay.example/pricing"
        assertTrue(PayPageOrigin.matches("https://pay.example/pricing?tier=pro", pricing))
        assertTrue(PayPageOrigin.matches("https://pay.example:443/checkout", pricing))
        assertFalse(PayPageOrigin.matches("http://pay.example/pricing", pricing))
        assertFalse(PayPageOrigin.matches("https://evil.example/pricing", pricing))
        assertFalse(PayPageOrigin.matches("https://appassets.androidplatform.net/index.html", pricing))
    }

    @Test
    fun nestedFrameCannotCallPay() {
        val pricing = "https://pay.example/pricing"
        assertTrue(PayFrameGate.allow("https://pay.example/pricing", true, pricing))
        assertFalse(PayFrameGate.allow("https://pay.example/pricing", false, pricing))
        assertFalse(PayFrameGate.allow("https://evil.example/pricing", true, pricing))
        assertFalse(PayFrameGate.allow("https://pay.example/pricing", true, null))
    }

    @Test
    fun unregisteredPluginDoesNotAcceptAPageCall() {
        assertFalse(PageOriginGate.allow("sample-pay", "payAlipay", "https://pay.example/pricing"))
        PageOriginGate.register("sample-pay") { method, top ->
            method == "payAlipay" && PayPageOrigin.matches(top, "https://pay.example/pricing")
        }
        assertTrue(PageOriginGate.allow("sample-pay", "payAlipay", "https://pay.example/pricing"))
        assertFalse(PageOriginGate.allow("sample-pay", "openPricing", "https://pay.example/pricing"))
        assertFalse(PageOriginGate.allow("sample-other", "check", "https://pay.example/pricing"))
    }
}