package ai.arena.phone

import android.app.*
import android.content.Intent
import android.os.Build
import android.os.IBinder
import fi.iki.elonen.NanoHTTPD
import org.eclipse.paho.client.mqttv3.*
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.concurrent.SynchronousQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

class AgentService : Service() {
    companion object {
        @Volatile var state = "остановлен"
        @Volatile var running = false
    }
    @Volatile private var active = false
    @Volatile private var mqtt: MqttClient? = null
    private var http: LocalServer? = null
    private val executor = ThreadPoolExecutor(1, 1, 0L, TimeUnit.SECONDS, SynchronousQueue())
    private val prefs by lazy { getSharedPreferences("agent", MODE_PRIVATE) }
    private lateinit var device: String
    private lateinit var secret: String
    private lateinit var crypto: Crypto
    private var dangerous = false

    override fun onBind(intent: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel("agent", "Arena Phone Agent", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, "agent") else Notification.Builder(this)
        startForeground(1, builder.setContentTitle("Arena Phone Agent").setContentText("Агент запущен. Остановите его в приложении.")
            .setSmallIcon(android.R.drawable.ic_dialog_info).setContentIntent(open).setOngoing(true).build())
    }
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (active) return START_STICKY
        device = prefs.getString("device", "") ?: ""
        secret = prefs.getString("key", "") ?: ""
        val broker = prefs.getString("broker", "") ?: ""
        dangerous = prefs.getBoolean("dangerous", false)
        if (!prefs.getBoolean("enabled", false) || !device.matches(Regex("[A-Za-z0-9_-]{1,64}")) ||
            !secret.matches(Regex("[0-9a-f]{64}")) || !broker.startsWith("ssl://")) {
            stopSelf(); return START_NOT_STICKY
        }
        crypto = Crypto(secret, device)
        try { http = LocalServer().also { it.start(5000, false) } }
        catch (e: Exception) { state = "ошибка HTTP: ${e.message}"; stopSelf(); return START_NOT_STICKY }
        Commands.startSession()
        active = true; running = true; state = "подключение MQTT"
        Thread({ connect(broker) }, "mqtt-connect").start()
        return START_STICKY
    }
    private fun connect(broker: String) {
        while (active) {
            var client: MqttClient? = null
            try {
                client = MqttClient(broker, "arena-${java.util.UUID.randomUUID()}", MemoryPersistence())
                mqtt = client
                val c = client
                c.setCallback(object : MqttCallbackExtended {
                    override fun connectComplete(reconnect: Boolean, serverURI: String?) {
                        if (reconnect && active) Thread({ try { c.subscribe("arena/phone/$device/cmd", 1); state = "MQTT подключён; HTTP 127.0.0.1:8080" } catch (e: Exception) { state = "ошибка подписки: ${e.message}" } }).start()
                    }
                    override fun connectionLost(cause: Throwable?) { if (active) state = "MQTT отключён, повторное подключение" }
                    override fun deliveryComplete(token: IMqttDeliveryToken?) {}
                    override fun messageArrived(topic: String?, message: MqttMessage) {
                        if (!active || message.isRetained || message.payload.size > 65536) return
                        try {
                            val req = JSONObject(crypto.decrypt(String(message.payload, StandardCharsets.UTF_8), "cmd"))
                            val id = req.getString("id")
                            val timestamp = req.getLong("ts")
                            val command = req.getString("cmd")
                            if (!id.matches(Regex("[0-9a-f]{32}")) || command.length > 4096 || !acceptOnce(id, timestamp)) return
                            try {
                                executor.execute {
                                    if (!active) return@execute
                                    val result = Commands.execute(this@AgentService, command, dangerous)
                                    respond(c, id, result)
                                }
                            } catch (_: java.util.concurrent.RejectedExecutionException) { respond(c, id, "Ошибка: агент занят") }
                        } catch (_: Exception) { /* Ignore invalid/authentication-failed messages. */ }
                    }
                })
                val options = MqttConnectOptions().apply {
                    isCleanSession = true; isAutomaticReconnect = true; connectionTimeout = 10; keepAliveInterval = 30
                    isHttpsHostnameVerificationEnabled = true
                    val user = prefs.getString("username", "") ?: ""
                    if (user.isNotEmpty()) { userName = user; password = (prefs.getString("password", "") ?: "").toCharArray() }
                }
                c.connect(options)
                if (!active) { c.disconnect(); c.close(); return }
                c.subscribe("arena/phone/$device/cmd", 1)
                state = "MQTT подключён; HTTP 127.0.0.1:8080"
                return
            } catch (e: Exception) {
                state = "MQTT: ${e.message}; повтор через 5 с"
                try { if (client?.isConnected == true) client.disconnect(); client?.close() } catch (_: Exception) {}
                try { Thread.sleep(5000) } catch (_: InterruptedException) { return }
            }
        }
    }
    @Synchronized private fun acceptOnce(id: String, timestamp: Long): Boolean {
        val now = System.currentTimeMillis() / 1000
        if (timestamp < now - 60 || timestamp > now + 60) return false
        val seen = try { JSONObject(prefs.getString("seen", "{}") ?: "{}") } catch (_: Exception) { return false }
        val expired = mutableListOf<String>()
        val keys = seen.keys()
        while (keys.hasNext()) { val k = keys.next(); if (seen.optLong(k) < now - 60) expired.add(k) }
        expired.forEach { seen.remove(it) }
        if (seen.has(id) || seen.length() >= 512) return false
        seen.put(id, timestamp)
        // Synchronously persist before execution to prevent replay after process restart.
        return prefs.edit().putString("seen", seen.toString()).commit()
    }
    private fun respond(client: MqttClient, id: String, result: String) {
        if (!active) return
        try {
            val payload = crypto.encrypt(JSONObject().put("id", id).put("result", result).toString(), "resp")
            client.publish("arena/phone/$device/resp", MqttMessage(payload.toByteArray(StandardCharsets.UTF_8)).apply { qos = 1; isRetained = false })
        } catch (_: Exception) { state = "ошибка публикации MQTT" }
    }
    override fun onDestroy() {
        active = false; running = false; state = "остановлен"; http?.stop(); executor.shutdownNow(); Commands.stopCurrent()
        val c = mqtt
        Thread({ try { if (c?.isConnected == true) c.disconnect(); c?.close() } catch (_: Exception) {} }).start()
        super.onDestroy()
    }
    inner class LocalServer : NanoHTTPD("127.0.0.1", 8080) {
        override fun serve(session: IHTTPSession): Response {
            val supplied = session.headers["authorization"] ?: ""
            if (!MessageDigest.isEqual(supplied.toByteArray(StandardCharsets.UTF_8), "Bearer $secret".toByteArray(StandardCharsets.UTF_8)))
                return newFixedLengthResponse(Response.Status.UNAUTHORIZED, "text/plain", "Unauthorized")
            try {
                fun json(obj: JSONObject) = newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", obj.toString())
                if (session.method == Method.GET) return when (session.uri) {
                    "/" -> newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", "<!doctype html><meta charset='utf-8'><title>Arena Phone Agent</title><h1>Arena Phone Agent</h1><p>Агент работает. Используйте /status с Bearer-токеном.</p>")
                    "/status" -> json(Commands.info(this@AgentService).put("agent", state))
                    "/files" -> json(Commands.filesJson(this@AgentService, session.parameters["path"]?.firstOrNull() ?: "/sdcard", dangerous))
                    else -> newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
                }
                if (session.method != Method.POST) return newFixedLengthResponse(Response.Status.METHOD_NOT_ALLOWED, "text/plain", "Method not allowed")
                val length = session.headers["content-length"]?.toIntOrNull() ?: 0
                if (length !in 0..4096) return newFixedLengthResponse(Response.Status.BAD_REQUEST, "text/plain", "Invalid body")
                val body = ByteArray(length); var pos = 0
                while (pos < length) { val n = session.inputStream.read(body, pos, length - pos); if (n < 0) break; pos += n }
                if (pos != length) return newFixedLengthResponse(Response.Status.BAD_REQUEST, "text/plain", "Incomplete body")
                val value = String(body, StandardCharsets.UTF_8)
                val command = when (session.uri) {
                    "/shell" -> "shell:$value"
                    "/install" -> "install:$value"
                    "/clean" -> "clean"
                    "/uninstall" -> "uninstall:$value"
                    else -> return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
                }
                return json(JSONObject().put("result", Commands.execute(this@AgentService, command, dangerous)))
            } catch (e: Exception) { return newFixedLengthResponse(Response.Status.INTERNAL_ERROR, "text/plain", "Request failed") }
        }
    }
}
