package app.sepzok.runtime.ocr

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OcrOrtJavaInitTest {
    @Test
    fun prepareDoesNotDeclareOrtEnvironmentTypes() {
        val methods = OcrOrtJavaInit::class.java.declaredMethods
        assertTrue(methods.any { it.name == "prepareAfterNativeLoad" })
        assertTrue(methods.any { it.name == "finishInitAfterSystemLoad" })
        assertFalse(
            methods.any { method ->
                method.parameterTypes.any { it.name.contains("OrtEnvironment") } ||
                    method.returnType.name.contains("OrtEnvironment")
            },
        )
    }
}
