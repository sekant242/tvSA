package ai.arena.phone

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.widget.*
import rikka.shizuku.Shizuku
import java.security.SecureRandom

class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("agent", MODE_PRIVATE) }
    private lateinit var device: EditText
    private lateinit var broker: EditText
    private lateinit var username: EditText
    private lateinit var password: EditText
    private lateinit var key: EditText
    private lateinit var dangerous: CheckBox
    private lateinit var status: TextView
    private val permissionListener = Shizuku.OnRequestPermissionResultListener { _, result ->
        status.text = if (result == PackageManager.PERMISSION_GRANTED) "Shizuku: доступ предоставлен" else "Shizuku: доступ отклонён"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Shizuku.addRequestPermissionResultListener(permissionListener)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(28, 28, 28, 28) }
        val scroll = ScrollView(this).apply { addView(layout) }
        setContentView(scroll)
        fun text(s: String) { layout.addView(TextView(this).apply { text = s; textSize = 16f }) }
        fun field(label: String, value: String): EditText {
            text(label)
            return EditText(this).apply { setSingleLine(); setText(value); layout.addView(this) }
        }
        fun button(label: String, action: () -> Unit) {
            layout.addView(Button(this).apply { text = label; setOnClickListener { action() } },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        text("Arena Phone Agent")
        text("DEVICE_ID — случайное имя канала. Ключ предоставляет полный доступ: не передавайте его посторонним.")
        device = field("DEVICE_ID (латиница, цифры, _ и -)", prefs.getString("device", "") ?: "")
        broker = field("MQTT broker (только ssl://)", prefs.getString("broker", "ssl://broker.hivemq.com:8883") ?: "")
        username = field("Имя пользователя MQTT (необязательно)", prefs.getString("username", "") ?: "")
        password = field("Пароль MQTT (необязательно)", prefs.getString("password", "") ?: "")
        password.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        key = field("Ключ AES-256 (64 шестнадцатеричных символа)", prefs.getString("key", "") ?: "")
        key.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
        button("Сгенерировать ключ") {
            val bytes = ByteArray(32); SecureRandom().nextBytes(bytes)
            key.setText(bytes.joinToString("") { "%02x".format(it.toInt() and 255) })
        }
        dangerous = CheckBox(this).apply {
            text = "Разрешить shell, установку, удаление и очистку (опасно)"
            isChecked = prefs.getBoolean("dangerous", false)
            layout.addView(this)
        }
        status = TextView(this).apply { text = "Агент: ${AgentService.state}"; textSize = 16f; layout.addView(this) }
        button("Проверить Shizuku и статус агента") { status.text = "Shizuku: ${Commands.shizukuStatus()}\nАгент: ${AgentService.state}" }
        button("Запросить доступ") {
            try {
                when {
                    !Shizuku.pingBinder() -> status.text = "Сначала запустите Shizuku"
                    Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED -> status.text = "Доступ уже предоставлен"
                    Shizuku.shouldShowRequestPermissionRationale() -> status.text = "Разрешите доступ в приложении Shizuku"
                    else -> Shizuku.requestPermission(100)
                }
            } catch (e: Exception) { status.text = "Shizuku: ${e.message}" }
        }
        button("Запустить агента") {
            val d = device.text.toString().trim()
            val b = broker.text.toString().trim()
            val k = key.text.toString().trim().lowercase()
            if (!d.matches(Regex("[A-Za-z0-9_-]{1,64}")) || !b.startsWith("ssl://") || !k.matches(Regex("[0-9a-f]{64}"))) {
                status.text = "Проверьте DEVICE_ID, ssl:// broker и ключ (64 hex)"
            } else if (AgentService.running) {
                status.text = "Сначала остановите агент, затем измените настройки"
            } else {
                prefs.edit().putString("device", d).putString("broker", b).putString("key", k)
                    .putString("username", username.text.toString()).putString("password", password.text.toString())
                    .putBoolean("dangerous", dangerous.isChecked).putBoolean("enabled", true).apply()
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 101)
                val intent = Intent(this, AgentService::class.java)
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
                status.text = "Запуск агента. Нажмите «Проверить» для обновления статуса."
            }
        }
        button("Остановить") {
            prefs.edit().putBoolean("enabled", false).apply()
            stopService(Intent(this, AgentService::class.java))
            status.text = "Агент остановлен"
        }
    }
    override fun onDestroy() { Shizuku.removeRequestPermissionResultListener(permissionListener); super.onDestroy() }
}
