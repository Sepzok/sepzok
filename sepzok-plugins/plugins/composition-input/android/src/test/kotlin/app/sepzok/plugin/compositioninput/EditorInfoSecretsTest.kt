package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EditorInfoSecretsTest {
    @Test
    fun treatsPasswordAndPinAsSecret() {
        assertTrue(EditorInfoSecrets.isSecretField(0x00000081))
        assertTrue(EditorInfoSecrets.isSecretField(0x000000e1))
        assertTrue(EditorInfoSecrets.isSecretField(0x00000091))
        assertTrue(EditorInfoSecrets.isSecretField(0x00000012))
        assertTrue(EditorInfoSecrets.isSecretField(0x00000001, arrayOf("password")))
        assertTrue(EditorInfoSecrets.isSecretField(0x00000001, arrayOf("newPassword")))
        assertTrue(EditorInfoSecrets.isSecretField(0x00000001, arrayOf("current-password")))
        assertTrue(EditorInfoSecrets.isPinField(0x00000012))
        assertFalse(EditorInfoSecrets.isPinField(0x00000081))
        assertFalse(EditorInfoSecrets.isPinField(0x00000001, arrayOf("password")))
        assertTrue(EditorInfoSecrets.isPinField(0x00000002, arrayOf("password")))
    }

    @Test
    fun leavesOrdinaryFieldsAlone() {
        assertFalse(EditorInfoSecrets.isSecretField(0x00000001))
        assertFalse(EditorInfoSecrets.isSecretField(0x00000021))
        assertFalse(EditorInfoSecrets.isSecretField(0x00000002))
        assertFalse(EditorInfoSecrets.isSecretField(0x00000001, arrayOf("emailAddress")))
        assertFalse(EditorInfoSecrets.isSecretField(0))
    }
}
