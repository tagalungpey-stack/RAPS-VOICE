package com.rapsstar.voicechat

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val Bg = Color(0xFF100D19)
val Purple = Color(0xFF873CFF)
val Pink = Color(0xFFFF3D9A)
val CardBg = Color(0xFF211A30)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            HomeScreen()
        }
    }
}

@Composable
fun HomeScreen() {
    var selected by remember { mutableStateOf("Beranda") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {

        // HEADER
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(
                    "RAPS STAR",
                    color = Pink,
                    fontSize = 25.sp,
                    fontWeight = FontWeight.ExtraBold,
                )
                Text(
                    "VOICE CHAT COMMUNITY",
                    color = Color.LightGray,
                    fontSize = 10.sp,
                )
            }

            Text("\uD83D\uDD14   \u2709\uFE0F", fontSize = 23.sp)
        }

        // PROFILE
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .background(CardBg, RoundedCornerShape(18.dp))
                .padding(15.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("\uD83D\uDC64", fontSize = 38.sp)

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(start = 12.dp),
            ) {
                Text(
                    "RAPS MIKAZY",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "ID: 1000001",
                    color = Color.LightGray,
                    fontSize = 12.sp,
                )
            }

            Text(
                "VIP 7",
                color = Color.Yellow,
                fontWeight = FontWeight.Bold,
            )
        }

        // WALLET
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            WalletCard("\uD83E\uDE99 COIN", "12.500", Modifier.weight(1f))
            WalletCard("\uD83D\uDC8E DIAMOND", "500", Modifier.weight(1f))
        }

        // BANNER
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .height(115.dp)
                .background(
                    brush = Brush.horizontalGradient(listOf(Purple, Pink)),
                    shape = RoundedCornerShape(18.dp),
                ),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    "WELCOME TO RAPS STAR",
                    color = Color.White,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 19.sp,
                )
                Text(
                    "Find Friends \u2022 Make Friends \u2022 Voice Together",
                    color = Color.White,
                    fontSize = 10.sp,
                )
            }
        }

        // ROOM TITLE
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                "\uD83D\uDD25 HOT VOICE ROOM",
                color = Color.White,
                fontWeight = FontWeight.Bold,
            )
            Text("Lihat Semua", color = Pink, fontSize = 12.sp)
        }

        // ROOM LIST
        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
        ) {
            RoomCard("1000102", "RAPS STAR OFFICIAL", "12 Orang", "\uD83C\uDFA4")
            RoomCard("1000202", "INDONESIA FRIENDS", "8 Orang", "\uD83C\uDFA7")
            RoomCard("1000303", "NONGKRONG BARENG", "15 Orang", "\uD83C\uDFB5")
            RoomCard("1000404", "ROOM MUSIC", "6 Orang", "\uD83C\uDFB6")
        }

        // BOTTOM NAVIGATION
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(CardBg)
                .padding(vertical = 13.dp),
            horizontalArrangement = Arrangement.SpaceAround,
        ) {
            listOf(
                "\uD83C\uDFE0" to "Beranda",
                "\uD83D\uDC65" to "Teman",
                "\uD83D\uDCAC" to "Pesan",
                "\uD83C\uDF92" to "Tas",
                "\uD83D\uDC64" to "Profil",
            ).forEach { item ->
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.clickable {
                        selected = item.second
                    },
                ) {
                    Text(item.first, fontSize = 21.sp)
                    Text(
                        item.second,
                        color = if (selected == item.second) Pink else Color.LightGray,
                        fontSize = 10.sp,
                    )
                }
            }
        }
    }
}

@Composable
fun WalletCard(
    title: String,
    amount: String,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .background(CardBg, RoundedCornerShape(14.dp))
            .padding(13.dp),
    ) {
        Text(title, color = Color.LightGray, fontSize = 11.sp)
        Text(
            amount,
            color = Color.White,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
        )
    }
}

@Composable
fun RoomCard(
    id: String,
    name: String,
    people: String,
    icon: String,
) {
    var entered by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 12.dp)
            .background(CardBg, RoundedCornerShape(15.dp))
            .padding(13.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(icon, fontSize = 32.sp)

        Column(
            modifier = Modifier
                .weight(1f)
                .padding(start = 12.dp),
        ) {
            Text(name, color = Color.White, fontWeight = FontWeight.Bold)
            Text("ID: $id", color = Color.LightGray, fontSize = 11.sp)
            Text("\uD83D\uDFE2 $people online", color = Color.Green, fontSize = 11.sp)
        }

        Button(
            onClick = { entered = !entered },
            colors = ButtonDefaults.buttonColors(containerColor = Purple),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 5.dp),
        ) {
            Text(
                if (entered) "Masuk \u2713" else "MASUK",
                fontSize = 11.sp,
            )
        }
    }
}
