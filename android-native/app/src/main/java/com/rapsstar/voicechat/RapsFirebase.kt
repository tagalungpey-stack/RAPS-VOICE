package com.rapsstar.voicechat

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.database.FirebaseDatabase

/**
 * Menyambung aplikasi ini ke proyek Firebase raps-star yang sama dengan
 * aplikasi RAPS STAR, supaya room, kursi, dan akun yang tampil adalah data asli.
 *
 * google-services.json tidak dipakai karena paket aplikasi ini berbeda
 * (com.rapsstar.voicechat), jadi sambungan dibuat langsung dari kode.
 */
object RapsFirebase {
    const val DB_URL = "https://raps-star-default-rtdb.asia-southeast1.firebasedatabase.app"
    private const val API_KEY = "AIzaSyDPn1GeGFPzLKrybV1AoXnQOzzcvbeyeDQ"
    private const val APP_ID = "1:109949114150:android:83625d507cff44c70c53e7"
    private const val PROJECT = "raps-star"

    @Volatile private var siap = false

    fun init(ctx: Context) {
        if (siap) return
        if (FirebaseApp.getApps(ctx).isEmpty()) {
            val opsi = FirebaseOptions.Builder()
                .setApiKey(API_KEY)
                .setApplicationId(APP_ID)
                .setProjectId(PROJECT)
                .setDatabaseUrl(DB_URL)
                .build()
            FirebaseApp.initializeApp(ctx, opsi)
        }
        // Database dipakai walau tanpa google-services.json.
        FirebaseDatabase.getInstance(DB_URL).setPersistenceEnabled(false)
        siap = true
    }

    fun auth(): FirebaseAuth = FirebaseAuth.getInstance()
    fun db() = FirebaseDatabase.getInstance(DB_URL).reference
    fun uid(): String = auth().currentUser?.uid.orEmpty()
}
