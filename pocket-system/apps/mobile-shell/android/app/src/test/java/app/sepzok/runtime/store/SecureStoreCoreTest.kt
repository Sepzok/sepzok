package app.sepzok.runtime.store

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SecureStoreCoreTest {
    @Test
    fun liveKeysAreAllowed() {
        assertTrue(SecureStoreCore.isAllowedKey("sepzok.settings.v1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzok.connections.v1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzod.settings.v1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzod.connections.v1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzap.settings.v1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzap.connections.v1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzok.cloud.sessionToken"))
        // Tip does not accept previous-gen shipping keys (jump packages only).
        assertFalse(SecureStoreCore.isAllowedKey("zaoget.settings.v1"))
        assertFalse(SecureStoreCore.isAllowedKey("pocket.settings.v1"))
        assertFalse(SecureStoreCore.isAllowedKey("pocket.connections.v1"))
    }

    @Test
    fun parkedWorkspaceKeysAreAllowed() {
        assertTrue(SecureStoreCore.isAllowedKey("sepzok.settings.v1::anonymous"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzok.connections.v1::cloud_u1"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzod.settings.v1::anonymous"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzap.settings.v1::anonymous"))
        assertTrue(SecureStoreCore.isAllowedKey("sepzap.connections.v1::cloud_u1"))
        assertFalse(SecureStoreCore.isAllowedKey("zaoget.settings.v1::anonymous"))
        assertFalse(SecureStoreCore.isAllowedKey("pocket.settings.v1::anonymous"))
        assertFalse(SecureStoreCore.isAllowedKey("pocket.connections.v1::cloud_u1"))
    }

    @Test
    fun otherKeysStayBlocked() {
        assertFalse(SecureStoreCore.isAllowedKey("pocket.settings.v1/../x"))
        assertFalse(SecureStoreCore.isAllowedKey("evil.key::anonymous"))
        assertFalse(SecureStoreCore.isAllowedKey("sepzok.settings.v1::"))
        assertFalse(SecureStoreCore.isAllowedKey("sepzok.cloud.sessionToken::anonymous"))
    }

    @Test
    fun plaintextCacheHitsForSameCiphertextAndInvalidatesOnChangeOrRemove() {
        val cache = mutableMapOf<String, Pair<String, String>>()
        var decrypts = 0
        val decrypt: (String) -> String? = { packed ->
            decrypts += 1
            "plain:$packed"
        }

        assertEquals(
            "plain:ct1",
            SecureStoreCore.resolveCachedPlaintext(cache, "sepzok.settings.v1", "ct1", decrypt),
        )
        assertEquals(
            "plain:ct1",
            SecureStoreCore.resolveCachedPlaintext(cache, "sepzok.settings.v1", "ct1", decrypt),
        )
        assertEquals(1, decrypts)

        // Fresh ciphertext (new IV from another writer) must re-decrypt.
        assertEquals(
            "plain:ct2",
            SecureStoreCore.resolveCachedPlaintext(cache, "sepzok.settings.v1", "ct2", decrypt),
        )
        assertEquals(2, decrypts)

        // Removal clears the cache entry.
        assertNull(
            SecureStoreCore.resolveCachedPlaintext(cache, "sepzok.settings.v1", null, decrypt),
        )
        assertFalse(cache.containsKey("sepzok.settings.v1"))
    }
}
