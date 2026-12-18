package pl.kosmita.ai

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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
import androidx.compose.ui.unit.sp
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
data class HistoryItem(val id: String, val title: String, val updated: Long, val contents: JSONArray)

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
    var accent by remember { mutableStateOf(prefs.getString("accent", "violet") ?: "violet") }
    var enterSend by remember { mutableStateOf(prefs.getBoolean("enter_send", true)) }
    var autoScroll by remember { mutableStateOf(prefs.getBoolean("auto_scroll", true)) }
    var language by remember { mutableStateOf(prefs.getString("app_language", "pl") ?: "pl") }
    var screen by remember { mutableStateOf("chat") }
    var input by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var authLoading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var accountName by remember { mutableStateOf(prefs.getString("account_name", "") ?: "") }
    var accountProvider by remember { mutableStateOf(prefs.getString("account_provider", "") ?: "") }
    var accountToken by remember { mutableStateOf(prefs.getString("account_token", "") ?: "") }
    var syncStatus by remember { mutableStateOf(appText(language, "Historia lokalna", "Local history", "Historial local", "Локальная история")) }
    var conversationId by remember { mutableStateOf(prefs.getString("active_conversation_id", "native-main") ?: "native-main") }
    var conversationTitle by remember { mutableStateOf(prefs.getString("active_conversation_title", appText(language, "Rozmowa z aplikacji", "Chat from the app", "Conversación desde la aplicación", "Чат из приложения")) ?: appText(language, "Rozmowa z aplikacji", "Chat from the app", "Conversación desde la aplicación", "Чат из приложения")) }
    val historyItems = remember { mutableStateListOf<HistoryItem>() }
    var historyLoading by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val messages = remember {
        mutableStateListOf<ChatMessage>().apply {
            try {
                val saved = JSONArray(prefs.getString("messages", "[]") ?: "[]")
                for (i in 0 until saved.length()) { val item = saved.getJSONObject(i); add(ChatMessage(item.optString("role", "assistant"), item.optString("text", ""))) }
            } catch (_: Exception) {}
        }
    }
    val listState = rememberLazyListState()
    val accentColor = when (accent) { "blue" -> Color(0xFF65B7FF); "pink" -> Color(0xFFFF79B8); "green" -> Color(0xFF63D6A0); else -> Color(0xFFB995FF) }
    val colors = if (dark) darkColorScheme(
        primary = accentColor,
        secondary = accentColor.copy(alpha = 0.8f),
        background = Color(0xFF0D0A16),
        surface = Color(0xFF191326),
        onSurface = androidx.compose.ui.graphics.Color(0xFFF8F5FF),
        onSurfaceVariant = androidx.compose.ui.graphics.Color(0xFFD2CADF)
    ) else lightColorScheme(
        primary = accentColor,
        secondary = accentColor.copy(alpha = 0.8f),
        background = Color(0xFFF6F2FC),
        surface = Color(0xFFFFFFFF),
        onSurface = androidx.compose.ui.graphics.Color(0xFF211B2B),
        onSurfaceVariant = androidx.compose.ui.graphics.Color(0xFF51485F)
    )
    val readableTypography = remember {
        val base = Typography()
        base.copy(
            displayLarge = base.displayLarge.copy(fontSize = 48.sp),
            displaySmall = base.displaySmall.copy(fontSize = 36.sp),
            headlineMedium = base.headlineMedium.copy(fontSize = 27.sp),
            headlineSmall = base.headlineSmall.copy(fontSize = 23.sp),
            titleLarge = base.titleLarge.copy(fontSize = 22.sp),
            titleMedium = base.titleMedium.copy(fontSize = 18.sp),
            titleSmall = base.titleSmall.copy(fontSize = 16.sp),
            bodyLarge = base.bodyLarge.copy(fontSize = 18.sp),
            bodyMedium = base.bodyMedium.copy(fontSize = 16.sp),
            bodySmall = base.bodySmall.copy(fontSize = 14.sp),
            labelLarge = base.labelLarge.copy(fontSize = 15.sp),
            labelMedium = base.labelMedium.copy(fontSize = 14.sp),
            labelSmall = base.labelSmall.copy(fontSize = 13.sp)
        )
    }

    LaunchedEffect(accountToken, messages.size, conversationId) {
        if (accountToken.isNotBlank() && messages.isNotEmpty()) {
            try {
                syncNativeHistory(accountToken, messages, prefs, conversationId, conversationTitle)
                syncStatus = appText(language, "Historia zsynchronizowana", "History synced", "Historial sincronizado", "История синхронизирована")
            } catch (e: Exception) {
                syncStatus = "Błąd synchronizacji: ${e.message ?: "spróbuj ponownie"}"
            }
        } else syncStatus = appText(language, "Historia lokalna — zaloguj się, aby synchronizować", "Local history — sign in to sync", "Historial local: inicia sesión para sincronizar", "Локальная история — войдите для синхронизации")
    }

    LaunchedEffect(snapCode) {
        if (!snapCode.isNullOrBlank()) {
            authLoading = true
            try {
                val data = postJson("$BASE_URL/auth/snapchat/native-exchange", JSONObject().put("code", snapCode))
                saveAccount(data, "Snapchat", prefs) { name, provider -> accountName = name; accountProvider = provider; accountToken = prefs.getString("account_token", "") ?: "" }
                error = appText(language, "Połączono z kontem Snapchat!", "Snapchat account connected!", "¡Cuenta de Snapchat conectada!", "Аккаунт Snapchat подключён!")
            } catch (e: Exception) { error = e.message ?: appText(language, "Nie udało się dokończyć logowania Snapchat.", "Could not finish Snapchat sign-in.", "No se pudo completar el inicio de sesión de Snapchat.", "Не удалось завершить вход через Snapchat.") }
            finally { authLoading = false; clearSnapCode() }
        }
    }

    MaterialTheme(colorScheme = colors, typography = readableTypography) {
        ModalNavigationDrawer(
            drawerState = drawerState,
            gesturesEnabled = true,
            drawerContent = {
                ModalDrawerSheet(
                    modifier = Modifier.width(304.dp),
                    drawerContainerColor = colors.surface
                ) {
                    Column(
                        Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 16.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(24.dp),
                            color = Color.Transparent,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                Modifier.background(
                                    Brush.linearGradient(listOf(Color(0xFF5930A8), Color(0xFF241642)))
                                ).padding(20.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Surface(
                                        shape = RoundedCornerShape(16.dp),
                                        color = Color.White.copy(alpha = 0.16f),
                                        modifier = Modifier.size(48.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Text("✦", color = Color.White, style = MaterialTheme.typography.headlineMedium)
                                        }
                                    }
                                    Spacer(Modifier.width(12.dp))
                                    Column {
                                        Text("KOSMITAAI", color = Color.White, fontWeight = FontWeight.Black, style = MaterialTheme.typography.titleLarge)
                                        Text("GALAXY EDITION", color = Color(0xFFE0D2FF), style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                                    }
                                }
                                Spacer(Modifier.height(16.dp))
                                Text(
                                    appText(language, "Twój kosmiczny asystent AI", "Your AI from another galaxy", "Tu asistente de otra galaxia", "Твой ИИ-помощник из другой галактики"),
                                    color = Color.White.copy(alpha = 0.9f),
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                if (accountName.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    Text(accountName, color = Color(0xFFE0D2FF), style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                        Spacer(Modifier.height(20.dp))
                        Text(
                            appText(language, "PRZESTRZEŃ ROZMÓW", "CHAT SPACE", "ESPACIO DE CHAT", "ПРОСТРАНСТВО ЧАТА"),
                            color = colors.onSurfaceVariant,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(start = 12.dp, bottom = 8.dp)
                        )
                        NavigationDrawerItem(
                            label = { Text(appText(language, "Nowa rozmowa", "New chat", "Nueva conversación", "Новый чат"), fontWeight = FontWeight.SemiBold) },
                            selected = false,
                            icon = { Icon(Icons.Default.Add, null) },
                            onClick = {
                                conversationId = "chat-" + System.currentTimeMillis().toString(36)
                                conversationTitle = appText(language, "Nowa rozmowa", "New chat", "Nueva conversación", "Новый чат")
                                prefs.edit().putString("active_conversation_id", conversationId).putString("active_conversation_title", conversationTitle).apply()
                                messages.clear()
                                prefs.edit().putString("messages", "[]").apply()
                                screen = "chat"
                                scope.launch { drawerState.close() }
                            },
                            modifier = Modifier.padding(vertical = 3.dp),
                            shape = RoundedCornerShape(16.dp)
                        )
                        NavigationDrawerItem(
                            label = { Text(appText(language, "Asystent AI", "AI assistant", "Asistente de IA", "ИИ-ассистент")) },
                            selected = screen == "chat" && messages.isNotEmpty(),
                            icon = { Icon(Icons.Default.Chat, null) },
                            onClick = { screen = "chat"; scope.launch { drawerState.close() } },
                            modifier = Modifier.padding(vertical = 3.dp),
                            shape = RoundedCornerShape(16.dp)
                        )
                        NavigationDrawerItem(
                            label = { Text(appText(language, "Historia rozmów", "Chat history", "Historial de chats", "История чатов")) },
                            selected = screen == "history",
                            icon = { Icon(Icons.Default.History, null) },
                            onClick = { screen = "history"; scope.launch { drawerState.close() } },
                            modifier = Modifier.padding(vertical = 3.dp),
                            shape = RoundedCornerShape(16.dp)
                        )
                        Spacer(Modifier.height(18.dp))
                        Text(
                            appText(language, "PREFERENCJE", "PREFERENCES", "PREFERENCIAS", "НАСТРОЙКИ"),
                            color = colors.onSurfaceVariant,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(start = 12.dp, bottom = 8.dp)
                        )
                        NavigationDrawerItem(
                            label = { Text(appText(language, "Ustawienia", "Settings", "Ajustes", "Настройки")) },
                            selected = screen == "settings",
                            icon = { Icon(Icons.Default.Settings, null) },
                            onClick = { screen = "settings"; scope.launch { drawerState.close() } },
                            modifier = Modifier.padding(vertical = 3.dp),
                            shape = RoundedCornerShape(16.dp)
                        )
                        Spacer(Modifier.weight(1f))
                        HorizontalDivider(color = colors.onSurface.copy(alpha = 0.08f))
                        Spacer(Modifier.height(14.dp))
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = colors.background,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(Modifier.padding(14.dp)) {
                                Text(
                                    appText(language, "KONTO SNAPCHAT", "SNAPCHAT ACCOUNT", "CUENTA DE SNAPCHAT", "АККАУНТ SNAPCHAT"),
                                    color = colors.onSurfaceVariant,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold
                                )
                                Spacer(Modifier.height(8.dp))
                                if (accountProvider == "Snapchat") {
                                    Text(accountName.ifBlank { appText(language, "Połączono ze Snapchatem", "Connected to Snapchat", "Conectado a Snapchat", "Подключено к Snapchat") }, fontWeight = FontWeight.SemiBold)
                                    TextButton(onClick = { logout(prefs) { accountName = ""; accountProvider = ""; accountToken = "" } }) { Text(appText(language, "Wyloguj", "Log out", "Cerrar sesión", "Выйти")) }
                                } else {
                                    FilledTonalButton(
                                        onClick = { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("$BASE_URL/auth/snapchat/start"))) },
                                        modifier = Modifier.fillMaxWidth(),
                                        enabled = !authLoading
                                    ) {
                                        Icon(Icons.Default.CameraAlt, null)
                                        Spacer(Modifier.width(8.dp))
                                        Text(appText(language, "Zaloguj przez Snapchat", "Sign in with Snapchat", "Iniciar sesión con Snapchat", "Войти через Snapchat"))
                                    }
                                    Text(
                                        appText(language, "Synchronizuj swoje rozmowy po połączeniu konta.", "Sync your chats after connecting an account.", "Sincroniza tus chats al conectar una cuenta.", "Синхронизируй чаты после подключения аккаунта."),
                                        color = colors.onSurfaceVariant,
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                            }
                        }
                    }
                }
            }
        ) {
            Column(Modifier.fillMaxSize().background(colors.background).navigationBarsPadding().imePadding()) {
                Row(Modifier.fillMaxWidth().background(colors.surface).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { scope.launch { drawerState.open() } }) { Icon(Icons.Default.Menu, "Otwórz menu") }
                    Text("✦", color = colors.primary, style = MaterialTheme.typography.headlineSmall)
                    Spacer(Modifier.width(8.dp))
                    Column(Modifier.weight(1f)) {
                        Text("KOSMITAAI", fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                        Text(if (accountName.isBlank()) appText(language, "Asystent AI", "AI assistant", "Asistente de IA", "ИИ-ассистент") else appText(language, "Zalogowano: $accountName", "Signed in: $accountName", "Sesión: $accountName", "Вход выполнен: $accountName"), color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                    }
                    IconButton(onClick = { screen = if (screen == "settings") "chat" else "settings" }) { Icon(Icons.Default.Settings, appText(language, "Ustawienia", "Settings", "Ajustes", "Настройки")) }
                }
                when (screen) {
                    "settings" -> {
                        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
                            Text(appText(language, "Ustawienia", "Settings", "Ajustes", "Настройки"), color = colors.onSurface, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(20.dp))
                            Text(appText(language, "Wygląd", "Appearance", "Apariencia", "Внешний вид"), color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                FilterChip(selected = dark, onClick = { dark = true; prefs.edit().putBoolean("dark", true).apply() }, label = { Text(appText(language, "🌙 Ciemny", "🌙 Dark", "🌙 Oscuro", "🌙 Тёмная")) })
                                FilterChip(selected = !dark, onClick = { dark = false; prefs.edit().putBoolean("dark", false).apply() }, label = { Text(appText(language, "☀ Jasny", "☀ Light", "☀ Claro", "☀ Светлая")) })
                            }
                            Spacer(Modifier.height(20.dp))
                            Text("Kolor akcentu", color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("violet" to "Fiolet", "blue" to "Niebieski", "pink" to "Różowy", "green" to "Zielony").forEach { (key, label) ->
                                    FilterChip(selected = accent == key, onClick = { accent = key; prefs.edit().putString("accent", key).apply() }, label = { Text(label) })
                                }
                            }
                            HorizontalDivider(Modifier.padding(vertical = 14.dp))
                            Text("Czat", color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Enter wysyła wiadomość", Modifier.weight(1f), color = colors.onSurface)
                                Switch(checked = enterSend, onCheckedChange = { enterSend = it; prefs.edit().putBoolean("enter_send", it).apply() })
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Automatyczne przewijanie", Modifier.weight(1f), color = colors.onSurface)
                                Switch(checked = autoScroll, onCheckedChange = { autoScroll = it; prefs.edit().putBoolean("auto_scroll", it).apply() })
                            }
                            HorizontalDivider(Modifier.padding(vertical = 14.dp))
                            Text("Powiadomienia", color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("Zarządzaj zgodą i dźwiękiem powiadomień w ustawieniach Androida.", color = colors.onSurfaceVariant)
                            OutlinedButton(onClick = { activity.startActivity(Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)) }, modifier = Modifier.fillMaxWidth()) { Text("Otwórz ustawienia powiadomień") }
                            HorizontalDivider(Modifier.padding(vertical = 14.dp))
                            Text("Prywatność", color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("Historia rozmów jest zapisywana lokalnie i może być synchronizowana po zalogowaniu.", color = colors.onSurfaceVariant)
                            OutlinedButton(onClick = { messages.clear(); prefs.edit().remove("messages").apply(); error = "Lokalna historia czatu została wyczyszczona." }, modifier = Modifier.fillMaxWidth()) { Text("Wyczyść lokalną historię") }
                            HorizontalDivider(Modifier.padding(vertical = 14.dp))
                            Text("Informacje", color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("KosmitaAI • Galaxy Edition • wersja 1.0", color = colors.onSurfaceVariant)
                            OutlinedButton(onClick = { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/placuszekpl/kosmitaai/releases/latest"))) }, modifier = Modifier.fillMaxWidth()) { Text("Sprawdź aktualizacje") }
                            Spacer(Modifier.height(20.dp))
                            Text(appText(language, "Język aplikacji", "App language", "Idioma de la aplicación", "Язык приложения"), color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            listOf("pl" to appText(language, "Polski", "Polish", "Polaco", "Польский"), "en" to appText(language, "English", "English", "Inglés", "Английский"), "es" to appText(language, "Español", "Spanish", "Español", "Испанский"), "ru" to appText(language, "Русский", "Russian", "Ruso", "Русский")).forEach { (code, label) ->
                                Row(verticalAlignment = Alignment.CenterVertically) { RadioButton(selected = language == code, onClick = { language = code; prefs.edit().putString("app_language", code).apply() }); Text(label, color = colors.onSurface) }
                            }
                            HorizontalDivider(Modifier.padding(vertical = 18.dp))
                            Text(appText(language, "Konto", "Account", "Cuenta", "Аккаунт"), color = colors.onSurface, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(if (accountName.isBlank()) appText(language, "Korzystasz jako gość. Logowanie jest opcjonalne.", "You are using guest mode. Sign-in is optional.", "Estás usando el modo invitado. Iniciar sesión es opcional.", "Вы используете гостевой режим. Вход необязателен.") else appText(language, "Połączono: $accountName ($accountProvider)", "Connected: $accountName ($accountProvider)", "Conectado: $accountName ($accountProvider)", "Подключено: $accountName ($accountProvider)"), color = colors.onSurfaceVariant)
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
                                        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) throw Exception(appText(language, "Nie otrzymałem poprawnego tokenu Google.", "I did not receive a valid Google token.", "No recibí un token válido de Google.", "Не удалось получить действительный токен Google."))
                                        val google = GoogleIdTokenCredential.createFrom(credential.data)
                                        val response = postJson("$BASE_URL/auth/google/complete", JSONObject().put("credential", google.idToken))
                                        saveAccount(response, "Google", prefs) { name, provider -> accountName = name; accountProvider = provider; accountToken = prefs.getString("account_token", "") ?: "" }
                                        error = appText(language, "Zalogowano przez Google!", "Signed in with Google!", "¡Sesión iniciada con Google!", "Вход через Google выполнен!")
                                    } catch (e: Exception) { error = e.message ?: "Logowanie Google nie powiodło się." }
                                    finally { authLoading = false }
                                }
                            }, modifier = Modifier.fillMaxWidth(), enabled = !authLoading) {
                                Icon(Icons.Default.AccountCircle, null); Spacer(Modifier.width(8.dp)); Text(if (accountProvider == "Google") appText(language, "Zalogowano przez Google", "Signed in with Google", "Sesión iniciada con Google", "Вход через Google выполнен") else appText(language, "Zaloguj się przez Google", "Sign in with Google", "Iniciar sesión con Google", "Войти через Google"))
                            }
                            if (accountProvider.isNotBlank()) TextButton(onClick = { logout(prefs) { accountName = ""; accountProvider = ""; accountToken = "" } }) { Text(appText(language, "Wyloguj", "Log out", "Cerrar sesión", "Выйти")) }
                            if (error.isNotBlank()) Text(error, color = colors.primary, modifier = Modifier.padding(top = 12.dp))
                            Spacer(Modifier.height(12.dp))
                            Text(appText(language, "Możesz korzystać z KosmitaAI bez konta. Snapchat jest dostępny również w panelu bocznym.", "You can use KosmitaAI without an account. Snapchat is also available in the side menu.", "Puedes usar KosmitaAI sin una cuenta. Snapchat también está disponible en el menú lateral.", "KosmitaAI можно использовать без аккаунта. Snapchat также доступен в боковом меню."), color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    "history" -> {
                        LaunchedEffect(accountToken) {
                            if (accountToken.isNotBlank()) {
                                historyLoading = true
                                try {
                                    val loaded = fetchNativeHistory(accountToken)
                                    historyItems.clear()
                                    historyItems.addAll(loaded)
                                    syncStatus = appText(language, "Historia zsynchronizowana", "History synced", "Historial sincronizado", "История синхронизирована")
                                } catch (e: Exception) { syncStatus = e.message ?: appText(language, "Nie udało się pobrać historii", "Could not load history", "No se pudo cargar el historial", "Не удалось загрузить историю") }
                                finally { historyLoading = false }
                            } else {
                                historyItems.clear()
                                syncStatus = appText(language, "Zaloguj się, aby zobaczyć rozmowy zsynchronizowane ze stroną.", "Sign in to see chats synced with the website.", "Inicia sesión para ver los chats sincronizados con el sitio web.", "Войдите, чтобы увидеть чаты, синхронизированные с сайтом.")
                            }
                        }
                        Column(Modifier.fillMaxSize().padding(20.dp)) {
                            Text(appText(language, "Historia rozmów", "Chat history", "Historial de chats", "История чатов"), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                            Text(syncStatus, color = colors.onSurfaceVariant)
                            Spacer(Modifier.height(12.dp))
                            if (historyLoading) CircularProgressIndicator()
                            else if (accountToken.isBlank()) Text(appText(language, "Połącz konto Google lub Snapchat, aby wyświetlić historię ze strony.", "Connect Google or Snapchat to view your website history.", "Conecta Google o Snapchat para ver el historial del sitio web.", "Подключите Google или Snapchat, чтобы увидеть историю с сайта."), color = colors.onSurfaceVariant)
                            else if (historyItems.isEmpty()) Text(appText(language, "Nie masz jeszcze zapisanych rozmów.", "You have no saved chats yet.", "Todavía no tienes chats guardados.", "У вас пока нет сохранённых чатов."), color = colors.onSurfaceVariant)
                            else LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                itemsIndexed(historyItems) { _, item ->
                                    Surface(onClick = {
                                        conversationId = item.id
                                        conversationTitle = item.title
                                        prefs.edit().putString("active_conversation_id", item.id).putString("active_conversation_title", item.title).apply()
                                        messages.clear()
                                        for (i in 0 until item.contents.length()) {
                                            val msg = item.contents.optJSONObject(i) ?: continue
                                            val parts = msg.optJSONArray("parts")
                                            val text = if (parts != null) (0 until parts.length()).joinToString("\\n") { parts.optJSONObject(it)?.optString("text", "") ?: "" } else msg.optString("content", "")
                                            messages.add(ChatMessage(if (msg.optString("role") == "user") "user" else "assistant", text))
                                        }
                                        saveMessages(messages, prefs)
                                        screen = "chat"
                                    }, color = colors.surface, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
                                        Column(Modifier.padding(16.dp)) {
                                            Text(item.title.ifBlank { "Nowa rozmowa" }, fontWeight = FontWeight.SemiBold)
                                            Text(java.text.SimpleDateFormat("dd.MM.yyyy • HH:mm", java.util.Locale.getDefault()).format(java.util.Date(item.updated)), color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    else -> {
                        if (messages.isEmpty()) {
                            Column(
                                Modifier.weight(1f).fillMaxWidth().padding(horizontal = 20.dp, vertical = 18.dp),
                                verticalArrangement = Arrangement.Center
                            ) {
                                Surface(
                                    shape = RoundedCornerShape(28.dp),
                                    color = Color.Transparent,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        Modifier.background(
                                            Brush.linearGradient(listOf(Color(0xFF4C278F), Color(0xFF211536)))
                                        ).padding(22.dp)
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(18.dp),
                                            color = Color.White.copy(alpha = 0.14f),
                                            modifier = Modifier.size(54.dp)
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Text("✦", color = Color.White, style = MaterialTheme.typography.headlineLarge)
                                            }
                                        }
                                        Spacer(Modifier.height(22.dp))
                                        Text(
                                            appText(language, "Witaj w swojej galaktyce.", "Welcome to your galaxy.", "Bienvenido a tu galaxia.", "Добро пожаловать в свою галактику."),
                                            color = Color.White,
                                            style = MaterialTheme.typography.headlineMedium,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                        Spacer(Modifier.height(8.dp))
                                        Text(
                                            appText(language, "Jestem KosmitaAI. O czym dziś porozmawiamy?", "I'm KosmitaAI. What shall we talk about today?", "Soy KosmitaAI. ¿De qué hablamos hoy?", "Я KosmitaAI. О чём поговорим сегодня?"),
                                            color = Color(0xFFE4D9F7),
                                            style = MaterialTheme.typography.bodyLarge
                                        )
                                    }
                                }
                                Spacer(Modifier.height(24.dp))
                                Text(
                                    appText(language, "ZACZNIJ OD TEGO", "GET STARTED", "EMPIEZA AQUÍ", "НАЧНИ ОТСЮДА"),
                                    color = colors.onSurfaceVariant,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(start = 4.dp, bottom = 10.dp)
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                    FilledTonalButton(
                                        onClick = { input = appText(language, "Pomóż mi coś zaplanować", "Help me plan something", "Ayúdame a planear algo", "Помоги мне что-нибудь спланировать") },
                                        modifier = Modifier.weight(1f)
                                    ) { Text(appText(language, "✧ Zaplanuj", "✧ Plan", "✧ Planear", "✧ План"), maxLines = 1) }
                                    FilledTonalButton(
                                        onClick = { input = appText(language, "Wyjaśnij mi ciekawy temat", "Explain an interesting topic", "Explícame un tema interesante", "Объясни интересную тему") },
                                        modifier = Modifier.weight(1f)
                                    ) { Text(appText(language, "☄ Odkrywaj", "☄ Explore", "☄ Explorar", "☄ Узнать"), maxLines = 1) }
                                }
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                    OutlinedButton(
                                        onClick = { screen = "history" },
                                        modifier = Modifier.weight(1f)
                                    ) { Text(appText(language, "Historia rozmów", "Chat history", "Historial", "История чатов"), maxLines = 1) }
                                    OutlinedButton(
                                        onClick = { screen = "settings" },
                                        modifier = Modifier.weight(1f)
                                    ) { Text(appText(language, "Ustawienia", "Settings", "Ajustes", "Настройки"), maxLines = 1) }
                                }
                                Spacer(Modifier.height(18.dp))
                                Text(
                                    appText(language, "Twoja przestrzeń do pytań, pomysłów i odkrywania.", "Your space for questions, ideas and discovery.", "Tu espacio para preguntas, ideas y descubrimientos.", "Твоё пространство для вопросов, идей и открытий."),
                                    color = colors.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        } else {
                            LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = listState, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                itemsIndexed(messages) { _, message ->
                                    val mine = message.role == "user"
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                                        Surface(color = if (mine) colors.primary.copy(alpha = .18f) else colors.surface, shape = RoundedCornerShape(18.dp), tonalElevation = 1.dp, modifier = Modifier.widthIn(max = 340.dp)) {
                                            Column(Modifier.padding(14.dp)) {
                                                Text(if (mine) appText(language, "TY", "YOU", "TÚ", "ВЫ") else "KOSMITAAI", color = colors.primary, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                                                Spacer(Modifier.height(5.dp)); Text(message.text, color = colors.onSurface)
                                            }
                                        }
                                    }
                                }
                                if (loading) item { Text(appText(language, "KosmitaAI pisze…", "KosmitaAI is typing…", "KosmitaAI está escribiendo…", "KosmitaAI печатает…"), color = colors.primary) }
                            }
                            LaunchedEffect(messages.size, loading, autoScroll) { if (autoScroll && messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1) }
                        }
                        if (error.isNotBlank()) Text(error, color = colors.error, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                        Row(Modifier.fillMaxWidth().background(colors.surface).padding(10.dp), verticalAlignment = Alignment.Bottom) {
                            OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f), placeholder = { Text(appText(language, "Napisz wiadomość…", "Write a message…", "Escribe un mensaje…", "Напишите сообщение…")) }, maxLines = 5, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { if (enterSend && input.isNotBlank() && !loading) { val p = input.trim(); input = ""; sendMessage(p, messages, language, prefs, scope, { loading = it }, { error = it }) } }))
                            Spacer(Modifier.width(8.dp))
                            Button(enabled = input.isNotBlank() && !loading, onClick = { val p = input.trim(); input = ""; sendMessage(p, messages, "auto", prefs, scope, { loading = it }, { error = it }) }, modifier = Modifier.height(56.dp)) { Text("➤") }
                        }
                        Row(Modifier.fillMaxWidth().background(colors.surface).padding(start = 16.dp, end = 16.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(appText(language, "KosmitaAI • konto opcjonalne", "KosmitaAI • account optional", "KosmitaAI • cuenta opcional", "KosmitaAI • аккаунт необязателен"), color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                            Spacer(Modifier.weight(1f))
                            TextButton(onClick = { conversationId = "chat-" + System.currentTimeMillis().toString(36); conversationTitle = appText(language, "Nowa rozmowa", "New chat", "Nueva conversación", "Новый чат"); prefs.edit().putString("active_conversation_id", conversationId).putString("active_conversation_title", conversationTitle).apply(); messages.clear(); prefs.edit().putString("messages", "[]").apply(); error = "" }) { Text(appText(language, "Nowy czat", "New chat", "Nuevo chat", "Новый чат")) }
                        }
                    }
                }
            }
        }
    }
}

private suspend fun fetchNativeHistory(token: String): List<HistoryItem> = withContext(Dispatchers.IO) {
    val c = URL("$BASE_URL/conversations").openConnection() as HttpURLConnection
    try {
        c.requestMethod = "GET"; c.connectTimeout = 15000; c.readTimeout = 20000
        c.setRequestProperty("Authorization", "Bearer $token")
        val status = c.responseCode
        val stream = if (status in 200..299) c.inputStream else c.errorStream
        val data = JSONObject(stream.bufferedReader().use { it.readText() })
        if (status !in 200..299) throw Exception(data.optString("error", "Pobieranie historii nie powiodło się"))
        val deleted = (data.optJSONArray("deletedIds") ?: JSONArray()).let { ids -> (0 until ids.length()).map { ids.optString(it) }.toSet() }
        val rows = data.optJSONArray("conversations") ?: JSONArray()
        (0 until rows.length()).mapNotNull { i ->
            val row = rows.optJSONObject(i) ?: return@mapNotNull null
            val id = row.optString("id")
            if (id.isBlank() || id in deleted) return@mapNotNull null
            HistoryItem(id, row.optString("title", "Nowa rozmowa"), row.optLong("updated", 0L), row.optJSONArray("contents") ?: JSONArray())
        }.sortedByDescending { it.updated }
    } finally { c.disconnect() }
}

private suspend fun syncNativeHistory(token: String, messages: List<ChatMessage>, prefs: android.content.SharedPreferences, conversationId: String, conversationTitle: String) = withContext(Dispatchers.IO) {
    val contents = JSONArray()
    messages.takeLast(20).forEach { msg ->
        contents.put(JSONObject().put("role", if (msg.role == "user") "user" else "model").put("parts", JSONArray().put(JSONObject().put("text", msg.text))))
    }
    val title = if ((conversationTitle == "Nowa rozmowa" || conversationTitle == "Rozmowa z aplikacji") && messages.any { it.role == "user" }) messages.first { it.role == "user" }.text.trim().replace("\\s+".toRegex(), " ").take(34) else conversationTitle
    val updated = System.currentTimeMillis()
    val conversation = JSONObject().put("id", conversationId).put("title", title.ifBlank { "Nowa rozmowa" }).put("contents", contents).put("updated", updated)
    val payload = JSONObject().put("conversations", JSONArray().put(conversation))
    val put = URL("$BASE_URL/conversations").openConnection() as HttpURLConnection
    try {
        put.requestMethod = "PUT"; put.connectTimeout = 15000; put.readTimeout = 20000; put.doOutput = true
        put.setRequestProperty("Authorization", "Bearer $token")
        put.setRequestProperty("Content-Type", "application/json")
        put.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val status = put.responseCode
        val stream = if (status in 200..299) put.inputStream else put.errorStream
        val data = JSONObject(stream.bufferedReader().use { it.readText() })
        if (status !in 200..299) throw Exception(data.optString("error", "Zapisywanie historii nie powiodło się"))
        prefs.edit().putLong("native_history_updated", updated).putString("active_conversation_title", title).apply()
    } finally { put.disconnect() }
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
    if (prompt.isBlank()) return
    // Snapshot the conversation before starting network work so every send is independent.
    messages.add(ChatMessage("user", prompt.trim()))
    saveMessages(messages, prefs)
    val requestMessages = messages.takeLast(20).toList()
    setLoading(true)
    setError("")
    scope.launch {
        try {
            val answer = withContext(Dispatchers.IO) {
                val contents = JSONArray()
                requestMessages.forEach { message ->
                    contents.put(JSONObject()
                        .put("role", if (message.role == "assistant") "assistant" else "user")
                        .put("content", message.text))
                }
                val body = JSONObject()
                    .put("contents", contents)
                    .put("language", if (language in listOf("pl", "en", "es", "ru")) language else "auto")
                    .put("personality", "friendly")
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
                    val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                    val response = runCatching { JSONObject(raw) }.getOrElse {
                        throw Exception("Serwer zwrócił nieprawidłową odpowiedź (HTTP $status).")
                    }
                    if (status !in 200..299) {
                        throw Exception(response.optString("error").ifBlank { "Błąd serwera (HTTP $status)." })
                    }
                    response.optString("text").takeIf { it.isNotBlank() }
                        ?: throw Exception("AI nie zwróciło odpowiedzi. Spróbuj ponownie.")
                } finally {
                    connection.disconnect()
                }
            }
            messages.add(ChatMessage("assistant", answer))
            saveMessages(messages, prefs)
        } catch (e: Exception) {
            setError(e.message ?: "Nie udało się połączyć z KosmitaAI. Spróbuj ponownie.")
        } finally {
            setLoading(false)
        }
    }
}
private fun saveMessages(messages: List<ChatMessage>, prefs: android.content.SharedPreferences) {
    val a = JSONArray(); messages.takeLast(100).forEach { a.put(JSONObject().put("role", it.role).put("text", it.text)) }; prefs.edit().putString("messages", a.toString()).apply()
}


private fun appText(language: String, pl: String, en: String, es: String, ru: String): String =
    when (language) { "en" -> en; "es" -> es; "ru" -> ru; else -> pl }
