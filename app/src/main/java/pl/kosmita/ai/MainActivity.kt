package pl.kosmita.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val API_URL = "https://kosmitaai.mazurkazimierz17.workers.dev/chat"

data class ChatMessage(val role: String, val text: String)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { KosmitaApp() }
    }
}

@Composable
private fun KosmitaApp() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("kosmita_native", 0) }
    var darkMode by remember { mutableStateOf(prefs.getBoolean("dark", true)) }
    var language by remember { mutableStateOf(prefs.getString("language", "pl") ?: "pl") }
    var screen by remember { mutableStateOf("chat") }
    var input by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    val messages = remember {
        mutableStateListOf<ChatMessage>().apply {
            try {
                val saved = JSONArray(prefs.getString("messages", "[]") ?: "[]")
                for (i in 0 until saved.length()) {
                    val item = saved.getJSONObject(i)
                    add(ChatMessage(item.optString("role", "assistant"), item.optString("text", "")))
                }
            } catch (_: Exception) { }
        }
    }
    val listState = rememberLazyListState()

    MaterialTheme(colorScheme = if (darkMode) darkColorScheme(
        primary = androidx.compose.ui.graphics.Color(0xFFB995FF),
        secondary = androidx.compose.ui.graphics.Color(0xFF9B75E8),
        background = androidx.compose.ui.graphics.Color(0xFF111019),
        surface = androidx.compose.ui.graphics.Color(0xFF1B1825)
    ) else lightColorScheme(
        primary = androidx.compose.ui.graphics.Color(0xFF7543CF),
        secondary = androidx.compose.ui.graphics.Color(0xFF8957E5),
        background = androidx.compose.ui.graphics.Color(0xFFF5F3FA),
        surface = androidx.compose.ui.graphics.Color(0xFFFFFFFF)
    )) {
        val colors = MaterialTheme.colorScheme
        Column(
            modifier = Modifier.fillMaxSize()
                .background(colors.background)
                .imePadding()
                .navigationBarsPadding()
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().background(colors.surface).padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("✦", color = colors.primary, style = MaterialTheme.typography.headlineSmall)
                Spacer(Modifier.width(9.dp))
                Text("KOSMITAAI", fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.weight(1f))
                TextButton(onClick = { screen = if (screen == "settings") "chat" else "settings" }) {
                    Text(if (screen == "settings") "Czat" else "⚙ Ustawienia")
                }
            }

            if (screen == "settings") {
                Column(Modifier.fillMaxSize().padding(20.dp)) {
                    Text("Ustawienia", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Text("Wygląd aplikacji", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        FilterChip(selected = darkMode, onClick = {
                            darkMode = true
                            prefs.edit().putBoolean("dark", true).apply()
                        }, label = { Text("🌙 Ciemny") })
                        FilterChip(selected = !darkMode, onClick = {
                            darkMode = false
                            prefs.edit().putBoolean("dark", false).apply()
                        }, label = { Text("☀ Jasny") })
                    }
                    Spacer(Modifier.height(24.dp))
                    Text("Język odpowiedzi", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(10.dp))
                    listOf("pl" to "Polski", "en" to "English", "es" to "Español", "ru" to "Русский").forEach { (code, label) ->
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = language == code, onClick = {
                                language = code
                                prefs.edit().putString("language", code).apply()
                            })
                            Text(label)
                        }
                    }
                    Spacer(Modifier.height(20.dp))
                    Text("Konto Google jest opcjonalne. Czat działa również bez logowania.", color = colors.onSurfaceVariant)
                }
            } else {
                if (messages.isEmpty()) {
                    Column(
                        modifier = Modifier.weight(1f).fillMaxWidth().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Text("✦", color = colors.primary, style = MaterialTheme.typography.displayLarge)
                        Text("Cześć! Jestem KosmitaAI", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        Text("Napisz, w czym mogę Ci pomóc.", color = colors.onSurfaceVariant)
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        state = listState,
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        itemsIndexed(messages) { _, message ->
                            val isUser = message.role == "user"
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start) {
                                Surface(
                                    color = if (isUser) colors.primary.copy(alpha = 0.18f) else colors.surface,
                                    shape = RoundedCornerShape(16.dp),
                                    tonalElevation = 1.dp,
                                    modifier = Modifier.widthIn(max = 340.dp)
                                ) {
                                    Column(Modifier.padding(14.dp)) {
                                        Text(if (isUser) "TY" else "KOSMITAAI", color = colors.primary, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                                        Spacer(Modifier.height(5.dp))
                                        Text(message.text, color = colors.onSurface)
                                    }
                                }
                            }
                        }
                        if (loading) item {
                            Text("KosmitaAI pisze…", color = colors.primary, modifier = Modifier.padding(8.dp))
                        }
                    }
                    LaunchedEffect(messages.size, loading) {
                        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1)
                    }
                }

                if (error.isNotBlank()) {
                    Text(error, color = colors.error, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                }
                Row(
                    modifier = Modifier.fillMaxWidth().background(colors.surface).padding(10.dp),
                    verticalAlignment = Alignment.Bottom
                ) {
                    OutlinedTextField(
                        value = input,
                        onValueChange = { input = it },
                        modifier = Modifier.weight(1f),
                        placeholder = { Text("Napisz wiadomość…") },
                        maxLines = 5,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                        keyboardActions = KeyboardActions(onSend = {
                            if (input.isNotBlank() && !loading) {
                                val prompt = input.trim()
                                input = ""
                                sendMessage(prompt, messages, language, prefs, scope, { loading = it }, { error = it })
                            }
                        })
                    )
                    Spacer(Modifier.width(8.dp))
                    Button(
                        enabled = input.isNotBlank() && !loading,
                        onClick = {
                            val prompt = input.trim()
                            input = ""
                            sendMessage(prompt, messages, language, prefs, scope, { loading = it }, { error = it })
                        },
                        modifier = Modifier.height(56.dp),
                        contentPadding = PaddingValues(horizontal = 16.dp)
                    ) { Text("➤") }
                }
                Row(Modifier.fillMaxWidth().background(colors.surface).padding(start = 16.dp, end = 16.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("KosmitaAI • rozmowy zapisywane na tym urządzeniu", color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = {
                        messages.clear()
                        prefs.edit().putString("messages", "[]").apply()
                        error = ""
                    }) { Text("Nowy czat") }
                }
            }
        }
    }
}

private fun sendMessage(
    prompt: String,
    messages: MutableList<ChatMessage>,
    language: String,
    prefs: android.content.SharedPreferences,
    scope: kotlinx.coroutines.CoroutineScope,
    setLoading: (Boolean) -> Unit,
    setError: (String) -> Unit
) {
    messages.add(ChatMessage("user", prompt))
    saveMessages(messages, prefs)
    setLoading(true)
    setError("")
    scope.launch {
        try {
            val answer = withContext(Dispatchers.IO) {
                val payloadMessages = messages.takeLast(20)
                val contents = JSONArray()
                payloadMessages.forEach { item ->
                    contents.put(JSONObject().put("role", item.role).put("content", item.text))
                }
                val body = JSONObject().put("contents", contents).put("language", language).put("personality", "friendly")
                val connection = (URL(API_URL).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 20000
                    readTimeout = 60000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
                try {
                    connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                    val status = connection.responseCode
                    val stream = if (status in 200..299) connection.inputStream else connection.errorStream
                    val response = stream.bufferedReader().use { it.readText() }
                    val json = JSONObject(response)
                    if (status !in 200..299) throw Exception(json.optString("error", "Błąd serwera (" + status + ")"))
                    json.optString("text").takeIf { it.isNotBlank() } ?: throw Exception("AI zwróciło pustą odpowiedź.")
                } finally {
                    connection.disconnect()
                }
            }
            messages.add(ChatMessage("assistant", answer))
            saveMessages(messages, prefs)
        } catch (e: Exception) {
            setError(e.message ?: "Nie udało się połączyć z KosmitaAI.")
        } finally {
            setLoading(false)
        }
    }
}

private fun saveMessages(messages: List<ChatMessage>, prefs: android.content.SharedPreferences) {
    val array = JSONArray()
    messages.takeLast(100).forEach { item ->
        array.put(JSONObject().put("role", item.role).put("text", item.text))
    }
    prefs.edit().putString("messages", array.toString()).apply()
}
