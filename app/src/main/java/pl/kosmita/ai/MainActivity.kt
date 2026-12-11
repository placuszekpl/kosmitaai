package pl.kosmita.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val Bg = Color(0xFF09090D)
private val Panel = Color(0xFF17171F)
private val Pink = Color(0xFFFF4FA3)
private val White = Color(0xFFF7F4F8)
private data class Message(val text: String, val fromUser: Boolean)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { KosmitaApp() }
    }
}

@Composable
fun KosmitaApp() {
    var draft by remember { mutableStateOf("") }
    val messages = remember { mutableStateListOf(
        Message("Hej! Jestem Kosmita AI 👽\nInterfejs jest gotowy. Po podłączeniu bezpiecznego serwera AI będę odpowiadać na Twoje wiadomości.", false)
    ) }
    Surface(modifier = Modifier.fillMaxSize(), color = Bg) {
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 12.dp)) {
                Box(Modifier.size(42.dp).background(Pink, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                    Text("👽", fontSize = 23.sp)
                }
                Spacer(Modifier.width(12.dp))
                Column {
                    Text("Kosmita AI", color = White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    Text("TWÓJ AI • WERSJA 1.0", color = Pink, fontSize = 10.sp, letterSpacing = 1.5.sp)
                }
            }
            HorizontalDivider(color = Color(0xFF292934))
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(vertical = 18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(messages) { msg ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (msg.fromUser) Arrangement.End else Arrangement.Start) {
                        Column(
                            Modifier.widthIn(max = 300.dp)
                                .background(if (msg.fromUser) Color(0xFF542342) else Panel, RoundedCornerShape(18.dp))
                                .padding(14.dp)
                        ) {
                            Text(msg.text, color = White, fontSize = 15.sp, lineHeight = 21.sp)
                        }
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
                    textStyle = androidx.compose.ui.text.TextStyle(color = White, fontSize = 15.sp),
                    cursorBrush = androidx.compose.ui.graphics.SolidColor(Pink),
                    decorationBox = { inner ->
                        if (draft.isEmpty()) Text("Napisz wiadomość...", color = Color(0xFF888894), fontSize = 15.sp)
                        inner()
                    }
                )
                Button(
                    onClick = {
                        val value = draft.trim()
                        if (value.isNotEmpty()) {
                            messages.add(Message(value, true))
                            messages.add(Message("Wiadomość została dodana. Po wdrożeniu serwera AI będę mogła odpowiedzieć na nią naprawdę. 💗", false))
                            draft = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Pink),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 17.dp, vertical = 12.dp)
                ) { Text("Wyślij", color = Color.White, fontWeight = FontWeight.Bold) }
            }
            Text("Kosmita AI • prywatna wersja", color = Color(0xFF777782), fontSize = 10.sp, modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 10.dp))
        }
    }
}
