package pl.kosmita.ai

import android.app.Activity
import android.os.Bundle
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
private const val GOOGLE_WEB_CLIENT_ID = "1080824444521-0a99v07sjpsv5n377frapba1i7h7ne5i.apps.googleusercontent.com"
private val Bg = Color(0xFF111019)
private val Panel = Color(0xFF191723)
private val Pink = Color(0xFF8957E5)
private val White = Color(0xFFF4F0FA)

private data class Message(val id: Int, val text: String, val fromUser: Boolean)
private data class ChatRecord(val id: String, val title: String, val history: List<Pair<String, String>>)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { KosmitaApp() }
    }
}

private suspend fun apiRequest(path: String, method: String = "GET", body: JSONObject? = null, token: String? = null): JSONObject = withContext(Dispatchers.IO) {
    val connection = (URL(API_URL.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
        requestMethod = method
        connectTimeout = 20_000
        readTimeout = 30_000
        setRequestProperty("Accept", "application/json")
        if (body != null) {
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
        }
        if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
    }
    try {
        if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        val result = if (text.isNotBlank()) JSONObject(text) else JSONObject()
        if (status !in 200..299) throw IllegalStateException(result.optString("error").ifBlank { "Błąd serwera HTTP $status." })
        result
    } finally { connection.disconnect() }
}

private suspend fun getGoogleIdToken(activity: Activity): String {
    val manager = CredentialManager.create(activity)

    fun extractToken(credential: androidx.credentials.Credential): String {
        if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            return GoogleIdTokenCredential.createFrom(credential.data).idToken
        }
        throw IllegalStateException("Google nie zwrócił tokenu logowania. Spróbuj ponownie.")
    }

    // If Google reports an account reauthentication failure ([16]), retry
    // with the standard account picker. A normal user cancellation is preserved.
    suspend fun tryFallback(): String {
        val fallbackOption = GetGoogleIdOption.Builder()
            .setServerClientId(GOOGLE_WEB_CLIENT_ID)
            .setFilterByAuthorizedAccounts(false)
            .setAutoSelectEnabled(false)
            .build()
        val fallbackRequest = GetCredentialRequest.Builder()
            .addCredentialOption(fallbackOption)
            .build()
        return extractToken(manager.getCredential(context = activity, request = fallbackRequest).credential)
    }

    try {
        val signInOption = com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption.Builder(
            GOOGLE_WEB_CLIENT_ID
        ).build()
        val signInRequest = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()
        return extractToken(manager.getCredential(context = activity, request = signInRequest).credential)
    } catch (e: androidx.credentials.exceptions.GetCredentialCancellationException) {
        if (e.message?.contains("Account reauth failed", ignoreCase = true) == true) {
            return tryFallback()
        }
        throw e
    } catch (_: androidx.credentials.exceptions.GetCredentialException) {
        return tryFallback()
    }
}

private suspend fun loadCloudChats(token: String): List<ChatRecord> {
    val response = apiRequest("/conversations", token = token)
    val rows = response.optJSONArray("conversations") ?: JSONArray()
    return (0 until rows.length()).mapNotNull { i ->
        val row = rows.optJSONObject(i) ?: return@mapNotNull null
        val contents = row.optJSONArray("contents") ?: JSONArray()
        val history = (0 until contents.length()).mapNotNull { j ->
            val item = contents.optJSONObject(j) ?: return@mapNotNull null
            val role = item.optString("role")
            val parts = item.optJSONArray("parts")
            val text = parts?.optJSONObject(0)?.optString("text").orEmpty()
            if ((role == "user" || role == "model") && text.isNotBlank()) role to text else null
        }
        val id = row.optString("id")
        if (id.isBlank()) null else ChatRecord(id, row.optString("title").ifBlank { "Nowa rozmowa" }, history)
    }
}

private suspend fun saveCloudChats(token: String, chats: List<ChatRecord>) {
    val items = JSONArray()
    chats.take(100).forEach { chat ->
        val contents = JSONArray()
        chat.history.takeLast(200).forEach { (role, text) ->
            contents.put(JSONObject().put("role", role).put("parts", JSONArray().put(JSONObject().put("text", text))))
        }
        items.put(JSONObject().put("id", chat.id).put("title", chat.title).put("contents", contents).put("updated", System.currentTimeMillis()))
    }
    apiRequest("/conversations", "PUT", JSONObject().put("conversations", items), token)
}

@Composable
private fun GoogleLoginScreen(activity: Activity, onSuccess: (String) -> Unit) {
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    Surface(Modifier.fillMaxSize(), color = Bg) {
        Column(
            Modifier.fillMaxSize().padding(28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Text("👽", fontSize = 54.sp)
            Spacer(Modifier.height(12.dp))
            Text("KosmitaAI", color = White, fontSize = 28.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(8.dp))
            Text("Zaloguj się, aby synchronizować rozmowy między telefonem a stroną.", color = Color(0xFFAAA3B5), fontSize = 14.sp)
            Spacer(Modifier.height(28.dp))
            Button(
                onClick = {
                    if (!busy) scope.launch {
                        busy = true
                        error = ""
                        try {
                            val idToken = getGoogleIdToken(activity)
                            val session = apiRequest("/auth/google", "POST", JSONObject().put("credential", idToken))
                            onSuccess(session.getString("token"))
                        } catch (e: Exception) {
                            error = e.message ?: "Nie udało się zalogować przez Google."
                        } finally { busy = false }
                    }
                },
                enabled = !busy,
                colors = ButtonDefaults.buttonColors(containerColor = Pink),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (busy) "Logowanie…" else "Zaloguj się przez Google", color = Color.White, fontWeight = FontWeight.Bold)
            }
            if (error.isNotBlank()) {
                Spacer(Modifier.height(14.dp))
                Text(error, color = Color(0xFFFF8888), fontSize = 12.sp)
            }
        }
    }
}

private suspend fun askKosmita(history: List<Pair<String, String>>, token: String): String = withContext(Dispatchers.IO) {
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
        setRequestProperty("Authorization", "Bearer $token")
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

private fun readChats(preferences: android.content.SharedPreferences): List<ChatRecord> {
    return runCatching {
        val saved = JSONArray(preferences.getString("chats_v1", "[]") ?: "[]")
        val parsed = (0 until saved.length()).mapNotNull { i ->
            val item = saved.optJSONObject(i) ?: return@mapNotNull null
            val entries = item.optJSONArray("history") ?: JSONArray()
            val history = (0 until entries.length()).mapNotNull { j ->
                val row = entries.optJSONObject(j) ?: return@mapNotNull null
                val role = row.optString("role")
                val text = row.optString("text")
                if ((role == "user" || role == "model") && text.isNotBlank()) role to text else null
            }
            val id = item.optString("id")
            if (id.isBlank()) null else ChatRecord(id, item.optString("title").ifBlank { "Nowa rozmowa" }, history)
        }
        if (parsed.isNotEmpty()) parsed
        else {
            val old = JSONArray(preferences.getString("conversation", "[]") ?: "[]")
            val history = (0 until old.length()).mapNotNull { i ->
                val row = old.optJSONObject(i) ?: return@mapNotNull null
                val role = row.optString("role")
                val text = row.optString("text")
                if ((role == "user" || role == "model") && text.isNotBlank()) role to text else null
            }
            if (history.isEmpty()) emptyList() else listOf(ChatRecord("migrated", history.firstOrNull { it.first == "user" }?.second?.take(36) ?: "Poprzednia rozmowa", history))
        }
    }.getOrDefault(emptyList())
}

@Composable
fun KosmitaApp() {
    val context = LocalContext.current
    val preferences = remember { context.getSharedPreferences("kosmita_ai_chat", android.content.Context.MODE_PRIVATE) }
    var authToken by remember { mutableStateOf(preferences.getString("auth_token", "") ?: "") }
    var authChecking by remember { mutableStateOf(authToken.isNotBlank()) }
    val chats = remember { mutableStateListOf<ChatRecord>().apply { addAll(readChats(preferences)) } }
    if (chats.isEmpty()) chats.add(ChatRecord("chat-" + System.currentTimeMillis(), "Nowa rozmowa", emptyList()))
    var activeId by remember { mutableStateOf(chats.first().id) }
    var showHistory by remember { mutableStateOf(false) }
    var draft by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    val activeChat = chats.firstOrNull { it.id == activeId } ?: chats.first()
    val history = remember(activeId) { mutableStateListOf<Pair<String, String>>().apply { addAll(activeChat.history) } }
    val messages = remember(activeId) {
        mutableStateListOf<Message>().apply {
            if (activeChat.history.isEmpty()) add(Message(0, "Hej! Jestem Kosmita AI 👽 Napisz, w czym mogę pomóc!", false))
            else activeChat.history.forEachIndexed { index, entry -> add(Message(index + 1, entry.second, entry.first == "user")) }
        }
    }
    var nextId by remember(activeId) { mutableIntStateOf(messages.size + 1) }
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()

    LaunchedEffect(authToken) {
        if (authToken.isBlank()) {
            authChecking = false
            return@LaunchedEffect
        }
        authChecking = true
        try {
            apiRequest("/auth/me", token = authToken)
            val cloudChats = loadCloudChats(authToken)
            if (cloudChats.isNotEmpty()) {
                chats.clear()
                chats.addAll(cloudChats)
                activeId = cloudChats.first().id
                val saved = JSONArray()
                cloudChats.forEach { chat ->
                    val rows = JSONArray()
                    chat.history.forEach { (role, text) -> rows.put(JSONObject().put("role", role).put("text", text)) }
                    saved.put(JSONObject().put("id", chat.id).put("title", chat.title).put("history", rows))
                }
                preferences.edit().putString("chats_v1", saved.toString()).apply()
            } else {
                saveCloudChats(authToken, chats.toList())
            }
        } catch (e: Exception) {
            // If the saved session cannot be verified, return to Google sign-in.
            preferences.edit().remove("auth_token").apply()
            authToken = ""
        } finally {
            authChecking = false
        }
    }

    if (authChecking) {
        Surface(Modifier.fillMaxSize(), color = Bg) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Pink)
            }
        }
        return
    }

    if (authToken.isBlank()) {
        GoogleLoginScreen(context as Activity) { token ->
            preferences.edit().putString("auth_token", token).apply()
            authToken = token
        }
        return
    }

    fun persist() {
        val current = chats.indexOfFirst { it.id == activeId }
        if (current >= 0) {
            val firstQuestion = history.firstOrNull { it.first == "user" }?.second
            val title = firstQuestion?.take(36)?.ifBlank { "Nowa rozmowa" } ?: "Nowa rozmowa"
            chats[current] = ChatRecord(activeId, title, history.toList())
        }
        val array = JSONArray()
        chats.forEach { chat ->
            val rows = JSONArray()
            chat.history.takeLast(200).forEach { (role, text) -> rows.put(JSONObject().put("role", role).put("text", text)) }
            array.put(JSONObject().put("id", chat.id).put("title", chat.title).put("history", rows))
        }
        preferences.edit().putString("chats_v1", array.toString()).apply()
    }

    fun openChat(id: String) {
        persist()
        activeId = id
        showHistory = false
        draft = ""
    }

    fun newChat() {
        persist()
        val id = "chat-" + System.currentTimeMillis()
        chats.add(0, ChatRecord(id, "Nowa rozmowa", emptyList()))
        activeId = id
        showHistory = false
        draft = ""
    }

    fun sendMessage() {
        val text = draft.trim()
        if (text.isEmpty() || loading) return
        draft = ""
        messages.add(Message(nextId++, text, true))
        history.add("user" to text)
        persist()
        loading = true
        scope.launch {
            try {
                val answer = askKosmita(history.toList(), authToken)
                history.add("model" to answer)
                messages.add(Message(nextId++, answer, false))
                persist()
                saveCloudChats(authToken, chats.toList())
            } catch (error: Exception) {
                val reason = error.message?.takeIf { it.isNotBlank() } ?: "Nie udało się połączyć z serwerem."
                messages.add(Message(nextId++, "Nie mogę teraz odpowiedzieć: $reason", false))
                if (history.isNotEmpty() && history.last().first == "user") history.removeAt(history.lastIndex)
                persist()
                runCatching { saveCloudChats(authToken, chats.toList()) }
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
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
                Box(Modifier.size(42.dp).background(Pink, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                    Text("👽", fontSize = 23.sp)
                }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text("KosmitaAI", color = White, fontSize = 21.sp, fontWeight = FontWeight.Bold)
                    Text(if (loading) "KOSMITAAI MYŚLI…" else "TWÓJ ASYSTENT AI", color = Pink, fontSize = 10.sp, letterSpacing = 1.5.sp)
                }
                TextButton(onClick = { showHistory = true }) { Text("Historia", color = White) }
                TextButton(onClick = { newChat() }) { Text("+ Nowy", color = Pink) }
                TextButton(onClick = { preferences.edit().remove("auth_token").apply(); authToken = "" }) { Text("Wyloguj", color = White) }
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
                if (loading) item { Text("Kosmita myśli…", color = Pink, fontSize = 13.sp, modifier = Modifier.padding(start = 8.dp)) }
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
            Text("Rozmowy zapisują się automatycznie na tym urządzeniu", color = Color(0xFF777184), fontSize = 10.sp, modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 10.dp))
        }
    }

    if (showHistory) {
        AlertDialog(
            onDismissRequest = { showHistory = false },
            containerColor = Panel,
            title = { Text("Zapisane rozmowy", color = White, fontWeight = FontWeight.Bold) },
            text = {
                if (chats.isEmpty()) Text("Nie masz jeszcze zapisanych rozmów.", color = White)
                else LazyColumn(modifier = Modifier.heightIn(max = 360.dp)) {
                    items(chats.toList(), key = { it.id }) { chat ->
                        Row(
                            Modifier.fillMaxWidth().clickable { openChat(chat.id) }.padding(vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(chat.title, color = White, fontWeight = FontWeight.Medium, maxLines = 1)
                                Text("${chat.history.size / 2} wiadomości", color = Color(0xFFAAA3B5), fontSize = 11.sp)
                            }
                            if (chat.id == activeId) Text("●", color = Pink)
                        }
                        HorizontalDivider(color = Color(0xFF393342))
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showHistory = false }) { Text("Zamknij", color = Pink) } }
        )
    }
}
