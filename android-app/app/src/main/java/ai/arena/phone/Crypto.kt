package ai.arena.phone

import android.util.Base64
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class Crypto(keyHex: String, private val device: String) {
    private val key = SecretKeySpec(ByteArray(32) { keyHex.substring(it * 2, it * 2 + 2).toInt(16).toByte() }, "AES")
    fun encrypt(text: String, direction: String): String {
        val nonce = ByteArray(12); SecureRandom().nextBytes(nonce)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, nonce))
        cipher.updateAAD("arena-phone-v1:$device:$direction".toByteArray(StandardCharsets.UTF_8))
        val encrypted = cipher.doFinal(text.toByteArray(StandardCharsets.UTF_8))
        return Base64.encodeToString(nonce + encrypted, Base64.NO_WRAP)
    }
    fun decrypt(text: String, direction: String): String {
        require(text.length <= 65536)
        val bytes = Base64.decode(text, Base64.DEFAULT)
        require(bytes.size >= 28)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
        cipher.updateAAD("arena-phone-v1:$device:$direction".toByteArray(StandardCharsets.UTF_8))
        return String(cipher.doFinal(bytes, 12, bytes.size - 12), StandardCharsets.UTF_8)
    }
}
