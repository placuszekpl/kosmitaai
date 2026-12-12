package pl.kosmita.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val API_URL = "https://kosmitaai.mazurkazimierz17.workers.dev/"
private val Bg = Color(0xFF111019)
private val Panel = Color(0xFF191723)
private val Pink = Color(0xFF8957E5)
private val White = Color(0xFFF4F0FA)

private data class Message(val id: Int, val text: String, val fromUser: Boolean)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { KosmitaApp() }
    }
}

private suspend fun askKosmita(history: List<Pair<String, String>>): String = withContext(Dispatchers.IO) {
    val contents = JSONArray()
    history.takeLast(20).forEach { (role, text) ->
        contents.put(JSONObject().put("role", role).put("parts", JSONArray().put(JSONObject().put("text", text))))
    }
    val payload = JSONObject().put("contents", contents).toString()
    val connection = (URL(API_URL).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 20_000
        readTimeout = 90_000
        doOutput = true
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        setRequestProperty("Accept", "application/json")
    }
    try {
        connection.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val responseText = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        val response = if (responseText.isNotBlank()) JSONObject(responseText) else JSONObject()
        if (status !in 200..299) {
            throw IllegalStateException(response.optString("error").ifBlank { "Serwer zwrócił błąd HTTP $status." })
        }
        response.optString("text").takeIf { it.isNotBlank() }
            ?: throw IllegalStateException("Serwer AI zwrócił pustą odpowiedź. Spróbuj ponownie.")
    } finally {
        connection.disconnect()
    }
}

@Composable
fun KosmitaApp() {
    val context = LocalContext.current
    val preferences = remember { context.getSharedPreferences("kosmita_ai_chat", android.content.Context.MODE_PRIVATE) }
    val restoredHistory = remember {
        runCatching {
            val array = JSONArray(preferences.getString("conversation", "[]") ?: "[]")
            (0 until array.length()).mapNotNull { index ->
                val item = array.optJSONObject(index) ?: return@mapNotNull null
                val role = item.optString("role")
                val text = item.optString("text")
                if ((role == "user" || role == "model") && text.isNotBlank()) role to text else null
            }.takeLast(200)
        }.getOrDefault(emptyList())
    }
    var draft by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    val messages = remember {
        mutableStateListOf<Message>().apply {
            if (restoredHistory.isEmpty()) {
                add(Message(0, "Hej! Jestem Kosmita AI 👽 Napisz, w czym mogę pomóc!", false))
            } else {
                restoredHistory.forEachIndexed { index, entry ->
                    add(Message(index + 1, entry.second, entry.first == "user"))
                }
            }
        }
    }
    val history = remember { mutableStateListOf<Pair<String, String>>().apply { addAll(restoredHistory) } }
    var nextId by remember { mutableIntStateOf(messages.size) }
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()

    fun saveHistory() {
        val array = JSONArray()
        history.takeLast(200).forEach { (role, text) ->
            array.put(JSONObject().put("role", role).put("text", text))
        }
        preferences.edit().putString("conversation", array.toString()).apply()
    }

    fun sendMessage() {
        val text = draft.trim()
        if (text.isEmpty() || loading) return
        draft = ""
        messages.add(Message(nextId++, text, true))
        history.add("user" to text)
        saveHistory()
        loading = true
        scope.launch {
            try {
                val answer = askKosmita(history.toList())
                history.add("model" to answer)
                messages.add(Message(nextId++, answer, false))
                saveHistory()
            } catch (error: Exception) {
                val reason = error.message?.takeIf { it.isNotBlank() } ?: "Nie udało się połączyć z serwerem."
                messages.add(Message(nextId++, "Nie mogę teraz odpowiedzieć: $reason", false))
                // Remove the failed turn from model context so the user can retry naturally.
                if (history.isNotEmpty() && history.last().first == "user") history.removeAt(history.lastIndex)
                saveHistory()
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(messages.size, loading) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.lastIndex)
    }

    Surface(modifier = Modifier.fillMaxSize(), color = Bg) {
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 12.dp)) {
                Box(Modifier.size(42.dp).background(Pink, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                    Text("👽", fontSize = 23.sp)
                }
                Spacer(Modifier.width(12.dp))
                Column {
                    Text("KosmitaAI", color = White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    Text(if (loading) "KOSMITAAI MYŚLI…" else "TWÓJ ASYSTENT AI", color = Pink, fontSize = 10.sp, letterSpacing = 1.5.sp)
                }
            }
            HorizontalDivider(color = Color(0xFF292934))
            LazyColumn(
                state = listState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(vertical = 18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(messages, key = { it.id }) { msg ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (msg.fromUser) Arrangement.End else Arrangement.Start) {
                        Column(
                            Modifier.widthIn(max = 320.dp)
                                .background(if (msg.fromUser) Color(0xFF302644) else Panel, RoundedCornerShape(18.dp))
                                .padding(14.dp)
                        ) {
                            Text(msg.text, color = White, fontSize = 15.sp, lineHeight = 21.sp)
                        }
                    }
                }
                if (loading) {
                    item {
                        Text("Kosmita myśli…", color = Pink, fontSize = 13.sp, modifier = Modifier.padding(start = 8.dp))
                    }
                }
            }
            Row(
                Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(22.dp)).padding(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BasicTextField(
                    value = draft,
                    onValueChange = { draft = it },
                    modifier = Modifier.weight(1f).padding(horizontal = 10.dp, vertical = 12.dp),
                    textStyle = TextStyle(color = White, fontSize = 15.sp),
                    cursorBrush = SolidColor(Pink),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { sendMessage() }),
                    decorationBox = { inner ->
                        if (draft.isEmpty()) Text("Napisz wiadomość...", color = Color(0xFF888894), fontSize = 15.sp)
                        inner()
                    }
                )
                Button(
                    onClick = { sendMessage() },
                    enabled = draft.isNotBlank() && !loading,
                    colors = ButtonDefaults.buttonColors(containerColor = Pink, disabledContainerColor = Color(0xFF63334D)),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 17.dp, vertical = 12.dp)
                ) { Text(if (loading) "…" else "Wyślij", color = Color.White, fontWeight = FontWeight.Bold) }
            }
            Text("KosmitaAI • Android", color = Color(0xFF777184), fontSize = 10.sp, modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 10.dp))
        }
    }
}
