package vn.gam.printbridge.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import vn.gam.printbridge.core.LogBus
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Luu ma ket noi GAMPOS (URL chua khoa cua cua hang). File duoc ma hoa AES-GCM bang khoa
 * nam trong Android Keystore, khong roi khoi thiet bi va khong nam trong ban sao luu.
 */
class ConnectionStore(context: Context) {
    private val file = File(context.filesDir, "connection.bin")

    @Volatile var url: String? = load(); private set

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build(),
            )
        }.generateKey()
    }

    private fun load(): String? {
        if (!file.exists()) return null
        return try {
            val raw = file.readBytes()
            val cipher = Cipher.getInstance(TRANSFORM).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, raw, 0, IV)) }
            String(cipher.doFinal(raw, IV, raw.size - IV), Charsets.UTF_8).ifBlank { null }
        } catch (e: Exception) {
            LogBus.error("config", "Không đọc được mã kết nối đã lưu (${e.javaClass.simpleName}); cần dán lại")
            null
        }
    }

    /** null = xoa ma ket noi. Tra ve false neu khong luu duoc. */
    @Synchronized
    fun save(next: String?): Boolean {
        return try {
            if (next == null) {
                file.delete()
            } else {
                val cipher = Cipher.getInstance(TRANSFORM).apply { init(Cipher.ENCRYPT_MODE, key()) }
                file.writeBytes(cipher.iv + cipher.doFinal(next.toByteArray(Charsets.UTF_8)))
            }
            url = next
            true
        } catch (e: Exception) {
            LogBus.error("config", "Không lưu được mã kết nối: ${e.javaClass.simpleName}")
            false
        }
    }

    private companion object {
        const val ALIAS = "gam-print-bridge-connection"
        const val TRANSFORM = "AES/GCM/NoPadding"
        const val IV = 12
    }
}
