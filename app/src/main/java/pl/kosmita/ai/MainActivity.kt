package pl.kosmita.ai

import android.content.Intent
import android.net.Uri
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val BASE_URL = "https://kosmitaai.mazurkazimierz17.workers.dev"
private const val API_URL = "$BASE_URL/chat"
data class ChatMessage(val role: String, val text: String)

class MainActivity : ComponentActivity() {
    var incomingSnapCode by mutableStateOf<String?>(null)
    override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState); acceptIntent(intent); setContent { KosmitaApp(incomingSnapCode) { incomingSnapCode = null } } }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); acceptIntent(intent) }
    private fun acceptIntent(intent: Intent?) {
        val uri = intent?.data
        if (uri?.scheme == "kosmitaai" && uri.host == "auth" && uri.path == "/snapchat") incomingSnapCode = uri.getQueryParameter("code")
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun KosmitaApp(snapCode: String?, clearSnapCode: () -> Unit) {
    val context = LocalContext.current
    val activity = context as ComponentActivity
    val prefs = remember { context.getSharedPreferences("kosmita_native", 0) }
    var dark by remember { mutableStateOf(prefs.getBoolean("dark", true)) }
    var language by remember { mutableStateOf(prefs.getString("language", "pl") ?: "pl") }
    var screen by remember { mutableStateOf("chat") }
    var drawerOpen by remember { mutableStateOf(false) }
    var input by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var authLoading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var accountName by remember { mutableStateOf(prefs.getString("account_name", "") ?: "") }
    var accountProvider by remember { mutableStateOf(prefs.getString("account_provider", "") ?: "") }
    var accountToken by remember { mutableStateOf(prefs.getString("account_token", "") ?: "") }
    var syncStatus by remember { mutableStateOf("Historia lokalna") }
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    LaunchedEffect(drawerOpen) { if (drawerOpen) drawerState.open() else drawerState.close() }
    val messages = remember {
        mutableStateListOf<ChatMessage>().apply {
            try {
                val saved = JSONArray(prefs.getString("messages", "[]") ?: "[]")
                for (i in 0 until saved.length()) { val item = saved.getJSONObject(i); add(ChatMessage(item.optString("role", "assistant"), item.optString("text", ""))) }
            } catch (_: Exception) {}
        }
    }
    val listState = rememberLazyListState()
    val colors = if (dark) darkColorScheme(primary = androidx.compose.ui.graphics.Color(0xFFB995FF), secondary = androidx.compose.ui.graphics.Color(0xFF9B75E8), background = androidx.compose.ui.graphics.Color(0xFF111019), surface = androidx.compose.ui.graphics.Color(0xFF1B1825))
        else lightColorScheme(primary = androidx.compose.ui.graphics.Color(0xFF7543CF), secondary = androidx.compose.ui.graphics.Color(0xFF8957E5), background = androidx.compose.ui.graphics.Color(0xFFF5F3FA), surface = androidx.compose.ui.graphics.Color.White)

    LaunchedEffect(accountToken, messages.size) {
        if (accountToken.isNotBlank()) {
            try {
                syncNativeHistory(accountToken, messages, prefs)
                val restored = JSONArray(prefs.getString("messages", "[]") ?: "[]")
                if (restored.length() > messages.size) {
                    messages.clear()
                    for (i in 0 until restored.length()) { val item = restored.getJSONObject(i); messages.add(ChatMessage(item.optString("role", "assistant"), item.optString("text", ""))) }
                }
                syncStatus = "Historia zsynchronizowana"
            } catch (e: Exception) {
                syncStatus = "Błąd synchronizacji: ${e.message ?: "spróbuj ponownie"}"
            }
        } else syncStatus = "Historia lokalna — zaloguj się, aby synchronizować"
    }

    LaunchedEffect(snapCode) {
        if (!snapCode.isNullOrBlank()) {
            authLoading = true
            try {
                val data = postJson("$BASE_URL/auth/snapchat/native-exchange", JSONObject().put("code", snapCode))
                saveAccount(data, "Snapchat", prefs) { name, provider -> accountName = name; accountProvider = provider; accountToken = prefs.getString("account_token", "") ?: "" }
                error = "Połączono z kontem Snapchat!"
            } catch (e: Exception) { error = e.message ?: "Nie udało się dokończyć logowania Snapchat." }
            finally { authLoading = false; clearSnapCode() }
        }
    }

    MaterialTheme(colorScheme = colors) {
        ModalNavigationDrawer(
            drawerState = drawerState,
            gesturesEnabled = true,
            drawerContent = {
                ModalDrawerSheet(modifier = Modifier.width(292.dp), drawerContainerColor = colors.surface) {
                    Column(Modifier.fillMaxWidth().padding(20.dp)) {
                        Text("✦", color = colors.primary, style = MaterialTheme.typography.displaySmall)
                        Text("KOSMITAAI", fontWeight = FontWeight.Black, style = MaterialTheme.typography.titleLarge)
                        Text("Twój asystent AI", color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                    }
                    HorizontalDivider()
                    NavigationDrawerItem(label = { Text("Nowa rozmowa") }, selected = screen == "chat", icon = { Icon(Icons.Default.Add, null) }, onClick = { screen = "chat"; messages.clear(); prefs.edit().putString("messages", "[]").apply(); drawerOpen = false }, modifier = Modifier.padding(horizontal = 12.dp))
                    NavigationDrawerItem(label = { Text("Asystent AI") }, selected = screen == "chat", icon = { Icon(Icons.Default.Chat, null) }, onClick = { screen = "chat"; drawerOpen = false }, modifier = Modifier.padding(horizontal = 12.dp))
                    NavigationDrawerItem(label = { Text("Historia rozmów") }, selected = screen == "history", icon = { Icon(Icons.Default.History, null) }, onClick = { screen = "history"; drawerOpen = false }, modifier = Modifier.padding(horizontal = 12.dp))
                    NavigationDrawerItem(label = { Text("Ustawienia") }, selected = screen == "settings", icon = { Icon(Icons.Default.Settings, null) }, onClick = { screen = "settings"; drawerOpen = false }, modifier = Modifier.padding(horizontal = 12.dp))
                    Spacer(Modifier.weight(1f))
                    HorizontalDivider()
                    Column(Modifier.fillMaxWidth().padding(16.dp)) {
                        Text("KONTO SNAPCHAT", color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        if (accountProvider == "Snapchat") {
                            Text(accountName.ifBlank { "Połączono ze Snapchatem" }, fontWeight = FontWeight.SemiBold)
                            TextButton(onClick = { logout(prefs) { accountName = ""; accountProvider = ""; accountToken = "" } }) { Text("Wyloguj") }
                        } else {
                            FilledTonalButton(onClick = { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("$BASE_URL/auth/snapchat/start"))) }, modifier = Modifier.fillMaxWidth(), enabled = !authLoading) {
                                Icon(Icons.Default.CameraAlt, null); Spacer(Modifier.width(8.dp)); Text("Zaloguj przez Snapchat")
                            }
                            Text("Połącz konto i synchronizuj rozmowy", color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        ) {
            Column(Modifier.fillMaxSize().background(colors.background).navigationBarsPadding().imePadding()) {
                Row(Modifier.fillMaxWidth().background(colors.surface).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { drawerOpen = true }) { Icon(Icons.Default.Menu, "Menu") }
                    Text("✦", color = colors.primary, style = MaterialTheme.typography.headlineSmall)
                    Spacer(Modifier.width(8.dp))
                    Column(Modifier.weight(1f)) {
                        Text("KOSMITAAI", fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                        Text(if (accountName.isBlank()) "Asystent AI" else "Zalogowano: $accountName", color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                    }
                    IconButton(onClick = { screen = if (screen == "settings") "chat" else "settings" }) { Icon(Icons.Default.Settings, "Ustawienia") }
                }
                when (screen) {
                    "settings" -> {
                        Column(Modifier.fillMaxSize().padding(20.dp)) {
                            Text("Ustawienia", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(20.dp))
                            Text("Wygląd", style = MaterialTheme.typography.titleMedium)
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                FilterChip(selected = dark, onClick = { dark = true; prefs.edit().putBoolean("dark", true).apply() }, label = { Text("🌙 Ciemny") })
                                FilterChip(selected = !dark, onClick = { dark = false; prefs.edit().putBoolean("dark", false).apply() }, label = { Text("☀ Jasny") })
                            }
                            Spacer(Modifier.height(20.dp))
                            Text("Język odpowiedzi", style = MaterialTheme.typography.titleMedium)
                            listOf("pl" to "Polski", "en" to "English", "es" to "Español", "ru" to "Русский").forEach { (code, label) ->
                                Row(verticalAlignment = Alignment.CenterVertically) { RadioButton(selected = language == code, onClick = { language = code; prefs.edit().putString("language", code).apply() }); Text(label) }
                            }
                            HorizontalDivider(Modifier.padding(vertical = 18.dp))
                            Text("Konto", style = MaterialTheme.typography.titleMedium)
                            Text(if (accountName.isBlank()) "Korzystasz jako gość. Logowanie jest opcjonalne." else "Połączono: $accountName ($accountProvider)", color = colors.onSurfaceVariant)
                            Spacer(Modifier.height(12.dp))
                            OutlinedButton(onClick = {
                                authLoading = true; error = ""
                                scope.launch {
                                    try {
                                        val config = getJson("$BASE_URL/auth/google/config")
                                        val option = GetGoogleIdOption.Builder().setServerClientId(config.getString("clientId")).setFilterByAuthorizedAccounts(false).setAutoSelectEnabled(false).build()
                                        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                                        val result = CredentialManager.create(context).getCredential(activity, request)
                                        val credential = result.credential
                                        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) throw Exception("Nie otrzymałem poprawnego tokenu Google.")
                                        val google = GoogleIdTokenCredential.createFrom(credential.data)
                                        val response = postJson("$BASE_URL/auth/google/complete", JSONObject().put("credential", google.idToken))
                                        saveAccount(response, "Google", prefs) { name, provider -> accountName = name; accountProvider = provider; accountToken = prefs.getString("account_token", "") ?: "" }
                                        error = "Zalogowano przez Google!"
                                    } catch (e: Exception) { error = e.message ?: "Logowanie Google nie powiodło się." }
                                    finally { authLoading = false }
                                }
                            }, modifier = Modifier.fillMaxWidth(), enabled = !authLoading) {
                                Icon(Icons.Default.AccountCircle, null); Spacer(Modifier.width(8.dp)); Text(if (accountProvider == "Google") "Zalogowano przez Google" else "Zaloguj się przez Google")
                            }
                            if (accountProvider.isNotBlank()) TextButton(onClick = { logout(prefs) { accountName = ""; accountProvider = ""; accountToken = "" } }) { Text("Wyloguj") }
                            if (error.isNotBlank()) Text(error, color = colors.primary, modifier = Modifier.padding(top = 12.dp))
                            Spacer(Modifier.height(12.dp))
                            Text("Możesz korzystać z KosmitaAI bez konta. Snapchat jest dostępny również w panelu bocznym.", color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    "history" -> {
                        Column(Modifier.fillMaxSize().padding(20.dp)) {
                            Text("Historia rozmów", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                            Text(syncStatus, color = colors.onSurfaceVariant)
                            Spacer(Modifier.height(12.dp))
                            messages.forEach { Text((if (it.role == "user") "Ty: " else "KosmitaAI: ") + it.text.take(120), modifier = Modifier.padding(vertical = 6.dp)) }
                        }
                    }
                    else -> {
                        if (messages.isEmpty()) {
                            Column(Modifier.weight(1f).fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                                Text("✦", color = colors.primary, style = MaterialTheme.typography.displayLarge)
                                Text("Cześć! Jestem KosmitaAI", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                                Text("Napisz, w czym mogę Ci pomóc.", color = colors.onSurfaceVariant)
                            }
                        } else {
                            LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = listState, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                itemsIndexed(messages) { _, message ->
                                    val mine = message.role == "user"
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                                        Surface(color = if (mine) colors.primary.copy(alpha = .18f) else colors.surface, shape = RoundedCornerShape(18.dp), tonalElevation = 1.dp, modifier = Modifier.widthIn(max = 340.dp)) {
                                            Column(Modifier.padding(14.dp)) {
                                                Text(if (mine) "TY" else "KOSMITAAI", color = colors.primary, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                                                Spacer(Modifier.height(5.dp)); Text(message.text, color = colors.onSurface)
                                            }
                                        }
                                    }
                                }
                                if (loading) item { Text("KosmitaAI pisze…", color = colors.primary) }
                            }
                            LaunchedEffect(messages.size, loading) { if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1) }
                        }
                        if (error.isNotBlank()) Text(error, color = colors.error, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                        Row(Modifier.fillMaxWidth().background(colors.surface).padding(10.dp), verticalAlignment = Alignment.Bottom) {
                            OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f), placeholder = { Text("Napisz wiadomość…") }, maxLines = 5, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { if (input.isNotBlank() && !loading) { val p = input.trim(); input = ""; sendMessage(p, messages, language, prefs, scope, { loading = it }, { error = it }) } }))
                            Spacer(Modifier.width(8.dp))
                            Button(enabled = input.isNotBlank() && !loading, onClick = { val p = input.trim(); input = ""; sendMessage(p, messages, language, prefs, scope, { loading = it }, { error = it }) }, modifier = Modifier.height(56.dp)) { Text("➤") }
                        }
                        Row(Modifier.fillMaxWidth().background(colors.surface).padding(start = 16.dp, end = 16.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("KosmitaAI • konto opcjonalne", color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                            Spacer(Modifier.weight(1f))
                            TextButton(onClick = { messages.clear(); prefs.edit().putString("messages", "[]").apply(); error = "" }) { Text("Nowy czat") }
                        }
                    }
                }
            }
        }
    }
}

private suspend fun syncNativeHistory(token: String, messages: List<ChatMessage>, prefs: android.content.SharedPreferences) = withContext(Dispatchers.IO) {
    val headersToken = token
    val current = JSONArray()
    messages.takeLast(20).forEach { current.put(JSONObject().put("role", it.role).put("content", it.text)) }
    val localUpdated = prefs.getLong("native_history_updated", 0L)
    val get = URL("$BASE_URL/conversations").openConnection() as HttpURLConnection
    val remoteConversation: JSONObject?
    try {
        get.requestMethod = "GET"; get.connectTimeout = 15000; get.readTimeout = 20000
        get.setRequestProperty("Authorization", "Bearer $headersToken")
        val status = get.responseCode
        val stream = if (status in 200..299) get.inputStream else get.errorStream
        val data = JSONObject(stream.bufferedReader().use { it.readText() })
        if (status !in 200..299) throw Exception(data.optString("error", "Pobieranie historii nie powiodło się"))
        val rows = data.optJSONArray("conversations") ?: JSONArray()
        var found: JSONObject? = null
        for (i in 0 until rows.length()) {
            val row = rows.optJSONObject(i)
            if (row?.optString("id") == "native-main") { found = row; break }
        }
        remoteConversation = found
    } finally { get.disconnect() }

    val remoteUpdated = remoteConversation?.optLong("updated", 0L) ?: 0L
    val useRemote = remoteConversation != null && remoteUpdated > localUpdated
    val contents = if (useRemote) remoteConversation!!.optJSONArray("contents") ?: JSONArray() else current
    if (useRemote) {
        val restored = JSONArray()
        for (i in 0 until contents.length()) {
            val item = contents.optJSONObject(i) ?: continue
            restored.put(JSONObject().put("role", item.optString("role", "assistant")).put("text", item.optString("content", "")))
        }
        prefs.edit().putString("messages", restored.toString()).putLong("native_history_updated", remoteUpdated).apply()
    } else {
        val updated = maxOf(System.currentTimeMillis(), localUpdated + 1)
        val conversation = JSONObject().put("id", "native-main").put("title", messages.firstOrNull { it.role == "user" }?.text?.take(34) ?: "Rozmowa z aplikacji").put("contents", current).put("updated", updated)
        val list = JSONArray().put(conversation)
        val put = URL("$BASE_URL/conversations").openConnection() as HttpURLConnection
        try {
            put.requestMethod = "PUT"; put.connectTimeout = 15000; put.readTimeout = 20000; put.doOutput = true
            put.setRequestProperty("Authorization", "Bearer $headersToken")
            put.setRequestProperty("Content-Type", "application/json")
            put.outputStream.use { it.write(JSONObject().put("conversations", list).toString().toByteArray(Charsets.UTF_8)) }
            val status = put.responseCode
            val stream = if (status in 200..299) put.inputStream else put.errorStream
            val data = JSONObject(stream.bufferedReader().use { it.readText() })
            if (status !in 200..299) throw Exception(data.optString("error", "Zapisywanie historii nie powiodło się"))
            prefs.edit().putLong("native_history_updated", updated).apply()
        } finally { put.disconnect() }
    }
}

private suspend fun getJson(url: String): JSONObject = withContext(Dispatchers.IO) {
    val c = URL(url).openConnection() as HttpURLConnection
    try { c.connectTimeout = 15000; c.readTimeout = 20000; val status = c.responseCode; val stream = if (status in 200..299) c.inputStream else c.errorStream; val data = JSONObject(stream.bufferedReader().use { it.readText() }); if (status !in 200..299) throw Exception(data.optString("error", "Błąd serwera ($status)")); data } finally { c.disconnect() }
}
private suspend fun postJson(url: String, body: JSONObject): JSONObject = withContext(Dispatchers.IO) {
    val c = URL(url).openConnection() as HttpURLConnection
    try { c.requestMethod = "POST"; c.connectTimeout = 15000; c.readTimeout = 30000; c.doOutput = true; c.setRequestProperty("Content-Type", "application/json"); c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }; val status = c.responseCode; val stream = if (status in 200..299) c.inputStream else c.errorStream; val data = JSONObject(stream.bufferedReader().use { it.readText() }); if (status !in 200..299) throw Exception(data.optString("error", "Błąd serwera ($status)")); data } finally { c.disconnect() }
}
private fun saveAccount(data: JSONObject, provider: String, prefs: android.content.SharedPreferences, onSaved: (String, String) -> Unit) {
    val token = data.optString("token"); val user = data.optJSONObject("user") ?: JSONObject()
    val name = user.optString("displayName", user.optString("name", provider))
    prefs.edit().putString("account_token", token).putString("account_name", name).putString("account_provider", provider).apply()
    onSaved(name, provider)
}
private fun logout(prefs: android.content.SharedPreferences, done: () -> Unit) {
    prefs.edit().remove("account_token").remove("account_name").remove("account_provider").apply(); done()
}
private fun sendMessage(prompt: String, messages: MutableList<ChatMessage>, language: String, prefs: android.content.SharedPreferences, scope: kotlinx.coroutines.CoroutineScope, setLoading: (Boolean) -> Unit, setError: (String) -> Unit) {
    messages.add(ChatMessage("user", prompt)); saveMessages(messages, prefs); val requestMessages = messages.takeLast(20).toList(); setLoading(true); setError("")
    scope.launch {
        try {
            val answer = withContext(Dispatchers.IO) {
                val contents = JSONArray()
                requestMessages.forEach { contents.put(JSONObject().put("role", it.role).put("content", it.text)) }
                val body = JSONObject().put("contents", contents).put("language", language).put("personality", "friendly")
                val c = URL(API_URL).openConnection() as HttpURLConnection
                try { c.requestMethod = "POST"; c.connectTimeout = 20000; c.readTimeout = 60000; c.doOutput = true; c.setRequestProperty("Content-Type", "application/json; charset=utf-8"); c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }; val status = c.responseCode; val stream = if (status in 200..299) c.inputStream else c.errorStream; val response = JSONObject(stream.bufferedReader().use { it.readText() }); if (status !in 200..299) throw Exception(response.optString("error", "Błąd serwera ($status)")); response.optString("text").takeIf { it.isNotBlank() } ?: throw Exception("AI zwróciło pustą odpowiedź.") } finally { c.disconnect() }
            }
            messages.add(ChatMessage("assistant", answer)); saveMessages(messages, prefs)
        } catch (e: Exception) { setError(e.message ?: "Nie udało się połączyć z KosmitaAI.") } finally { setLoading(false) }
    }
}
private fun saveMessages(messages: List<ChatMessage>, prefs: android.content.SharedPreferences) {
    val a = JSONArray(); messages.takeLast(100).forEach { a.put(JSONObject().put("role", it.role).put("text", it.text)) }; prefs.edit().putString("messages", a.toString()).apply()
}
