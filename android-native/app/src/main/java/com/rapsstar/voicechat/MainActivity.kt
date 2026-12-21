package com.rapsstar.voicechat

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

val Bg = Color(0xFF100D19)
val Purple = Color(0xFF873CFF)
val Pink = Color(0xFFFF3D9A)
val CardBg = Color(0xFF211A30)
val Gold = Color(0xFFFFC107)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        RapsFirebase.init(this)
        setContent { RapsVoiceApp() }
    }
}

@Composable
fun RapsVoiceApp() {
    var uid by remember { mutableStateOf(RapsFirebase.uid()) }
    var room by remember { mutableStateOf<RoomInfo?>(null) }

    Box(Modifier.fillMaxSize().background(Bg)) {
        when {
            uid.isBlank() -> LoginScreen { uid = RapsFirebase.uid() }
            room == null -> HomeScreen(
                uid = uid,
                onOpenRoom = { room = it },
                onKeluarAkun = {
                    FirebaseAuth.getInstance().signOut()
                    uid = ""
                },
            )
            else -> RoomScreen(
                room = room!!,
                uid = uid,
                onExit = { room = null },
            )
        }
    }
}

/* ---------------- Login ---------------- */

@Composable
fun LoginScreen(onMasuk: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var sandi by remember { mutableStateOf("") }
    var galat by remember { mutableStateOf("") }
    var sibuk by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val auth = FirebaseAuth.getInstance()

    fun jalankan(daftar: Boolean) {
        if (email.isBlank() || sandi.length < 6) {
            galat = "Isi email dan kata sandi minimal 6 huruf"
            return
        }
        sibuk = true
        galat = ""
        val tugas = if (daftar) auth.createUserWithEmailAndPassword(email.trim(), sandi)
        else auth.signInWithEmailAndPassword(email.trim(), sandi)
        tugas.addOnCompleteListener { hasil ->
            sibuk = false
            if (hasil.isSuccessful) onMasuk()
            else galat = pesanGalat(hasil.exception?.message)
        }
    }

    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()
            .verticalScroll(rememberScrollState()).padding(22.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("RAPS STAR", color = Pink, fontSize = 30.sp, fontWeight = FontWeight.ExtraBold)
        Text("VOICE CHAT COMMUNITY", color = Color.LightGray, fontSize = 11.sp)
        Spacer(Modifier.height(26.dp))

        Column(Modifier.fillMaxWidth().background(CardBg, RoundedCornerShape(18.dp)).padding(16.dp)) {
            Text("Masuk dengan akun RAPS STAR", color = Color.White, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(12.dp))
            KolomIsian("Email", email, false) { email = it }
            Spacer(Modifier.height(10.dp))
            KolomIsian("Kata sandi", sandi, true) { sandi = it }
            if (galat.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Text(galat, color = Color(0xFFFF8A80), fontSize = 12.sp)
            }
            Spacer(Modifier.height(14.dp))
            TombolUtama(if (sibuk) "Memproses…" else "Masuk", aktif = !sibuk) { jalankan(false) }
            Spacer(Modifier.height(8.dp))
            TombolGaris(if (sibuk) "Memproses…" else "Daftar akun baru", aktif = !sibuk) { jalankan(true) }
        }
        Spacer(Modifier.height(12.dp))
        Text(
            "Pakai akun yang sama dengan aplikasi RAPS STAR. Kalau akunmu dibuat lewat Google, atur kata sandi lewat menu lupa sandi di RAPS STAR.",
            color = Color(0xFF9A9A9A),
            fontSize = 11.sp,
        )
    }
}

private fun pesanGalat(pesan: String?): String {
    val p = pesan.orEmpty()
    return when {
        p.contains("password is invalid", true) || p.contains("INVALID_LOGIN", true) -> "Email atau kata sandi salah"
        p.contains("no user record", true) -> "Akun belum terdaftar, tekan Daftar akun baru"
        p.contains("email address is already in use", true) -> "Email sudah terdaftar, coba Masuk"
        p.contains("network", true) -> "Jaringan bermasalah, coba lagi"
        p.contains("badly formatted", true) -> "Format email tidak benar"
        p.isBlank() -> "Gagal masuk, coba lagi"
        else -> p
    }
}

/* ---------------- Beranda ---------------- */

@Composable
fun HomeScreen(uid: String, onOpenRoom: (RoomInfo) -> Unit, onKeluarAkun: () -> Unit) {
    val context = LocalContext.current
    var rooms by remember { mutableStateOf(emptyList<RoomInfo>()) }
    var online by remember { mutableStateOf<Map<String, Int>>(emptyMap()) }
    var nama by remember { mutableStateOf(Repo.displayName(uid)) }
    var koin by remember { mutableStateOf<Long?>(null) }
    var berlian by remember { mutableStateOf<Long?>(null) }
    var tab by remember { mutableStateOf("Beranda") }
    var muat by remember { mutableStateOf(true) }

    DisposableEffect(Unit) {
        val a = Repo.observeRooms { rooms = it; muat = false }
        val b = Repo.observeOnline { online = it }
        onDispose { a.remove(); b.remove() }
    }

    // Nama profil dan saldo dompet dibaca dari data asli.
    DisposableEffect(uid) {
        val ref = RapsFirebase.db().child("pub/$uid/name")
        val l = object : com.google.firebase.database.ValueEventListener {
            override fun onDataChange(s: com.google.firebase.database.DataSnapshot) {
                val n = s.getValue(String::class.java).orEmpty()
                if (n.isNotBlank()) nama = n
            }
            override fun onCancelled(e: com.google.firebase.database.DatabaseError) { }
        }
        ref.addValueEventListener(l)
        onDispose { ref.removeEventListener(l) }
    }

    LaunchedEffect(uid) {
        try {
            val doc = FirebaseFirestore.getInstance().collection("wallets").document(uid).get().await()
            if (doc.exists()) {
                koin = doc.getLong("coins") ?: 0L
                berlian = doc.getLong("diamonds") ?: 0L
            }
        } catch (e: Exception) { }
    }

    val urut = rooms.sortedWith(
        compareByDescending<RoomInfo> { (online[it.id] ?: 0) > 0 }.thenByDescending { online[it.id] ?: 0 },
    )

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        // HEADER
        Row(
            Modifier.fillMaxWidth().padding(18.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text("RAPS STAR", color = Pink, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold)
                Text("VOICE CHAT COMMUNITY", color = Color.LightGray, fontSize = 10.sp)
            }
            Text("\uD83D\uDD14", fontSize = 22.sp, modifier = Modifier.clickable { onKeluarAkun() })
        }

        // PROFIL
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp)
                .background(CardBg, RoundedCornerShape(18.dp)).padding(15.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier.size(46.dp).background(Purple, CircleShape),
                contentAlignment = Alignment.Center,
            ) { Text(nama.take(1).uppercase(), color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold) }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(nama, color = Color.White, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("ID: ${uid.takeLast(6)}", color = Color.LightGray, fontSize = 12.sp)
            }
            Text("AKTIF", color = Color(0xFF69F0AE), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        }

        // DOMPET
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            WalletCard("\uD83E\uDE99 COIN", koin?.let { rupiah(it) } ?: "…", Modifier.weight(1f))
            WalletCard("\uD83D\uDC8E DIAMOND", berlian?.toString() ?: "…", Modifier.weight(1f))
        }

        // BANNER
        Box(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp).height(105.dp)
                .background(Brush.horizontalGradient(listOf(Purple, Pink)), RoundedCornerShape(18.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("WELCOME TO RAPS STAR", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                Text("Find Friends • Make Friends • Voice Together", color = Color.White, fontSize = 10.sp)
            }
        }

        Row(
            Modifier.fillMaxWidth().padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text("\uD83D\uDD25 HOT VOICE ROOM", color = Color.White, fontWeight = FontWeight.Bold)
            Text("${rooms.size} room", color = Pink, fontSize = 12.sp)
        }

        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp)) {
            when {
                muat -> Text("Memuat room…", color = Color.LightGray, fontSize = 13.sp)
                urut.isEmpty() -> Text(
                    "Belum ada room. Buat room dari aplikasi RAPS STAR, lalu room-nya muncul di sini.",
                    color = Color.LightGray,
                    fontSize = 13.sp,
                )
                else -> urut.forEach { r ->
                    RoomCard(
                        room = r,
                        online = online[r.id] ?: 0,
                        onMasuk = { onOpenRoom(r) },
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        // NAVIGASI
        Row(
            Modifier.fillMaxWidth().background(CardBg).padding(vertical = 13.dp),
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
                    modifier = Modifier.clickable { tab = item.second },
                ) {
                    Text(item.first, fontSize = 20.sp)
                    Text(
                        item.second,
                        color = if (tab == item.second) Pink else Color.LightGray,
                        fontSize = 10.sp,
                    )
                }
            }
        }
    }
}

private fun rupiah(n: Long): String {
    val s = n.toString()
    val b = StringBuilder()
    for ((i, c) in s.withIndex()) {
        if (i > 0 && (s.length - i) % 3 == 0) b.append('.')
        b.append(c)
    }
    return b.toString()
}

/* ---------------- Room ---------------- */

@Composable
fun RoomScreen(room: RoomInfo, uid: String, onExit: () -> Unit) {
    val context = LocalContext.current
    var seats by remember { mutableStateOf(emptyList<Seat>()) }
    var online by remember { mutableStateOf(0) }
    var status by remember { mutableStateOf("") }
    var izinMic by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
    }
    val minta = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { izinMic = it }
    val kursiSaya = seats.firstOrNull { it.uid == uid }

    DisposableEffect(room.id) {
        Repo.join(room.id, uid, Repo.displayName(uid))
        Voice.join(context, room.id)
        Voice.onUpdate = { status = Voice.status }
        val a = Repo.observeSeats(room.id) { seats = it }
        val b = Repo.observeOnline { peta -> online = peta[room.id] ?: 0 }
        onDispose {
            a.remove()
            b.remove()
            Voice.onUpdate = null
            Voice.leave()
            Repo.leave(room.id, uid)
        }
    }

    // Mic mengikuti kursi: duduk dan tidak dibisukan berarti suara terkirim.
    LaunchedEffect(kursiSaya?.muted, izinMic) {
        val nyala = kursiSaya != null && kursiSaya.muted.not() && izinMic
        Voice.setMic(nyala)
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        Row(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(Modifier.weight(1f)) {
                Text(room.name, color = Color.White, fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("ID room: ${room.roomNo.ifBlank { room.id.takeLast(8) }}", color = Color.LightGray, fontSize = 11.sp)
            }
            Text("\uD83D\uDFE2 $online", color = Color(0xFF69F0AE), fontSize = 13.sp)
        }

        if (status.isNotBlank()) {
            Text(
                status,
                color = if (Voice.tersambung > 0) Color(0xFF69F0AE) else Gold,
                fontSize = 12.sp,
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }

        Spacer(Modifier.height(10.dp))

        // KURSI MIC: 8 kursi, ketuk untuk duduk atau turun.
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            seats.sortedBy { it.index }.chunked(4).forEach { baris ->
                Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    baris.forEach { s ->
                        val aku = s.uid == uid
                        Box(
                            Modifier.weight(1f).aspectRatio(1f)
                                .background(if (aku) Purple else CardBg, RoundedCornerShape(14.dp))
                                .clickable {
                                    if (aku) {
                                        Repo.leaveSeat(room.id, s.index)
                                    } else if (kursiSaya == null) {
                                        if (!izinMic) minta.launch(Manifest.permission.RECORD_AUDIO)
                                        Repo.takeSeat(room.id, s.index, uid, Repo.displayName(uid))
                                    }
                                },
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(if (s.muted) "\uD83D\uDD07" else "\uD83C\uDFA4", fontSize = 18.sp)
                                Text(
                                    s.name.ifBlank { "Kursi ${s.index + 1}" }.take(7),
                                    color = Color.White,
                                    fontSize = 10.sp,
                                    maxLines = 1,
                                )
                            }
                        }
                    }
                    repeat(4 - baris.size) { Spacer(Modifier.weight(1f)) }
                }
            }

            // Kursi kosong yang belum terpakai tetap ditampilkan.
            val terpakai = seats.map { it.index }.toSet()
            val kosong = (0 until room.micCount.coerceIn(1, 8)).filter { it !in terpakai }
            if (kosong.isNotEmpty()) {
                Text("Kursi kosong: ketuk untuk duduk", color = Color(0xFF9A9A9A), fontSize = 11.sp)
                Spacer(Modifier.height(8.dp))
                kosong.chunked(4).forEach { baris ->
                    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        baris.forEach { idx ->
                            Box(
                                Modifier.weight(1f).aspectRatio(1f)
                                    .background(CardBg, RoundedCornerShape(14.dp))
                                    .clickable {
                                        if (kursiSaya == null) {
                                            if (!izinMic) minta.launch(Manifest.permission.RECORD_AUDIO)
                                            Repo.takeSeat(room.id, idx, uid, Repo.displayName(uid))
                                        }
                                    },
                                contentAlignment = Alignment.Center,
                            ) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("＋", color = Gold, fontSize = 18.sp)
                                    Text("Kursi ${idx + 1}", color = Color.LightGray, fontSize = 10.sp)
                                }
                            }
                        }
                        repeat(4 - baris.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }

        Spacer(Modifier.weight(1f))

        // KENDALI
        Row(
            Modifier.fillMaxWidth().padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Button(
                onClick = {
                    if (kursiSaya == null) {
                        val idx = (0 until room.micCount).firstOrNull { i -> seats.none { it.index == i } } ?: 0
                        if (!izinMic) minta.launch(Manifest.permission.RECORD_AUDIO)
                        Repo.takeSeat(room.id, idx, uid, Repo.displayName(uid))
                    } else {
                        Repo.setMuted(room.id, kursiSaya.index, !kursiSaya.muted)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = if (kursiSaya?.muted == true) Color(0xFFB71C1C) else Purple),
                modifier = Modifier.weight(1f),
            ) {
                Text(
                    when {
                        kursiSaya == null -> "Duduk di kursi"
                        kursiSaya.muted -> "Buka bisu"
                        else -> "Bisukan mic"
                    },
                )
            }
            Button(
                onClick = onExit,
                colors = ButtonDefaults.buttonColors(containerColor = CardBg),
            ) { Text("Keluar") }
        }
    }
}

/* ---------------- Bagian kecil ---------------- */

@Composable
fun KolomIsian(label: String, nilai: String, sandi: Boolean, onUbah: (String) -> Unit) {
    OutlinedTextField(
        value = nilai,
        onValueChange = onUbah,
        label = { Text(label) },
        singleLine = true,
        visualTransformation = if (sandi) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = if (sandi) KeyboardType.Password else KeyboardType.Email),
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Color.White,
            unfocusedTextColor = Color.White,
            focusedBorderColor = Gold,
            unfocusedBorderColor = Color(0xFF4A4360),
            focusedLabelColor = Gold,
            unfocusedLabelColor = Color.LightGray,
        ),
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
fun TombolUtama(teks: String, aktif: Boolean, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        enabled = aktif,
        colors = ButtonDefaults.buttonColors(containerColor = Purple),
        modifier = Modifier.fillMaxWidth(),
    ) { Text(teks) }
}

@Composable
fun TombolGaris(teks: String, aktif: Boolean, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        enabled = aktif,
        colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
        modifier = Modifier.fillMaxWidth(),
    ) { Text(teks, color = Pink) }
}

@Composable
fun WalletCard(title: String, amount: String, modifier: Modifier = Modifier) {
    Column(modifier.background(CardBg, RoundedCornerShape(14.dp)).padding(13.dp)) {
        Text(title, color = Color.LightGray, fontSize = 11.sp)
        Text(amount, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun RoomCard(room: RoomInfo, online: Int, onMasuk: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(bottom = 12.dp)
            .background(CardBg, RoundedCornerShape(15.dp)).padding(13.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(46.dp).background(Purple, CircleShape),
            contentAlignment = Alignment.Center,
        ) { Text("\uD83C\uDFA4", fontSize = 22.sp) }
        Column(Modifier.weight(1f).padding(start = 12.dp)) {
            Text(room.name, color = Color.White, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("ID: ${room.roomNo.ifBlank { room.id.takeLast(8) }}", color = Color.LightGray, fontSize = 11.sp)
            Text(
                if (online > 0) "\uD83D\uDFE2 $online orang online" else "kosong",
                color = if (online > 0) Color.Green else Color(0xFF9A9A9A),
                fontSize = 11.sp,
            )
        }
        Button(
            onClick = onMasuk,
            colors = ButtonDefaults.buttonColors(containerColor = Purple),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 5.dp),
        ) { Text("MASUK", fontSize = 11.sp) }
    }
}
