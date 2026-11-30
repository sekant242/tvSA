package ai.arena.phone

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import rikka.shizuku.Shizuku
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock

object Commands {
    private const val MAX_OUTPUT = 32768
    private val executionLock = ReentrantLock()
    @Volatile private var enabled = false
    @Volatile private var current: Process? = null
    fun startSession() { enabled = true }
    fun stopCurrent() { enabled = false; try { current?.destroy() } catch (_: Exception) {} }
    fun shizukuStatus(): String = try {
        when {
            !Shizuku.pingBinder() -> "не запущен"
            Shizuku.checkSelfPermission() != PackageManager.PERMISSION_GRANTED -> "нет разрешения"
            Shizuku.getUid() != 2000 -> "отказ: требуется shell UID (2000), не root"
            else -> "доступен (shell UID)"
        }
    } catch (_: Exception) { "недоступен" }

    fun info(context: Context): JSONObject {
        val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        return JSONObject().put("model", Build.MODEL).put("android", Build.VERSION.RELEASE)
            .put("battery_percent", if (level >= 0 && scale > 0) level * 100 / scale else JSONObject.NULL)
            .put("shizuku", shizukuStatus())
    }
    private fun quote(s: String) = "'" + s.replace("'", "'\\''") + "'"

    // newProcess is private in API 13 and slated for removal; access is limited to the app's own dependency.
    private fun runShell(command: String): String {
        check(shizukuStatus() == "доступен (shell UID)") { "Shizuku недоступен, не разрешён или запущен с root UID" }
        require(command.length <= 4096 && !command.contains('\u0000')) { "Слишком длинная или некорректная команда" }
        val method = Shizuku::class.java.getDeclaredMethod("newProcess", Array<String>::class.java, Array<String>::class.java, String::class.java)
        method.isAccessible = true
        val process = method.invoke(null, arrayOf("sh", "-c", "exec 2>&1; $command"), null, null) as Process
        current = process
        try {
        check(enabled) { "Агент остановлен" }
        process.outputStream.close()
        val out = ByteArrayOutputStream()
        val reader = Thread {
            try {
                process.inputStream.use { stream ->
                    val buf = ByteArray(4096)
                    while (true) {
                        val n = stream.read(buf)
                        if (n < 0) break
                        val take = minOf(n, MAX_OUTPUT - out.size())
                        if (take > 0) out.write(buf, 0, take)
                    }
                }
            } catch (_: Exception) { }
        }.apply { isDaemon = true; start() }
        val completed = try {
            val wait = process.javaClass.getMethod("waitForTimeout", Long::class.javaPrimitiveType, TimeUnit::class.java)
            wait.invoke(process, 10L, TimeUnit.SECONDS) as Boolean
        } finally { /* process is destroyed below if it times out */ }
        if (!completed) process.destroy()
        reader.join(1000)
        // A child can keep the pipe open; close it before reading the shared buffer.
        if (reader.isAlive) { try { process.inputStream.close() } catch (_: Exception) {}; reader.join(500) }
        val result = synchronized(out) { out.toString("UTF-8") }
        return result + (if (out.size() >= MAX_OUTPUT) "\n[вывод обрезан]" else "") +
            if (!completed) "\n[тайм-аут 10 с]" else "\n[exit ${process.exitValue()}]"
        } finally { try { process.destroy() } catch (_: Exception) {}; current = null }
    }
    fun execute(context: Context, command: String, dangerous: Boolean): String {
        if (!executionLock.tryLock()) return "Ошибка: агент занят"
        return try {
            check(enabled) { "Агент остановлен" }
            when {
                command == "ping" -> "pong"
                command == "device_info" -> info(context).toString()
                command == "battery" -> runShell("dumpsys battery")
                command == "packages" -> runShell("pm list packages")
                command.startsWith("files:") -> {
                    val path = command.substringAfter(':'); require(path.isNotEmpty() && !path.contains('\n')) { "Некорректный путь" }
                    runShell("ls -1A -- ${quote(path)}")
                }
                command.startsWith("shell:") -> { check(dangerous) { "Опасные операции отключены" }; runShell(command.substringAfter(':')) }
                command.startsWith("install:") -> { check(dangerous) { "Опасные операции отключены" }; val path = command.substringAfter(':'); require(path.startsWith("/") && !path.contains('\n')) { "Нужен абсолютный путь" }; runShell("pm install -r ${quote(path)}") }
                command == "clean" -> { check(dangerous) { "Опасные операции отключены" }; runShell("pm trim-caches 4G") }
                command.startsWith("uninstall:") -> {
                    check(dangerous) { "Опасные операции отключены" }
                    val pkg = command.substringAfter(':'); require(pkg.matches(Regex("[A-Za-z0-9_]+(\\.[A-Za-z0-9_]+)+"))) { "Некорректное имя пакета" }
                    runShell("pm uninstall ${quote(pkg)}")
                }
                else -> "Ошибка: неизвестная команда"
            }
        } catch (e: Exception) { "Ошибка: ${e.cause?.message ?: e.message ?: e.javaClass.simpleName}" }
        finally { executionLock.unlock() }
    }
    fun filesJson(context: Context, path: String, dangerous: Boolean): JSONObject {
        val output = execute(context, "files:$path", dangerous)
        val success = output.endsWith("\n[exit 0]")
        val lines = output.removeSuffix("\n[exit 0]")
        return if (success) JSONObject().put("files", JSONArray(if (lines.isBlank()) emptyList<String>() else lines.trimEnd('\n').split('\n')))
            else JSONObject().put("error", output)
    }
}
