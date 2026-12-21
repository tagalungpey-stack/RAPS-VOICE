package com.rapsstar.voicechat

import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.Query
import com.google.firebase.database.ValueEventListener

/** Room seperti yang tampil di beranda. */
data class RoomInfo(
    val id: String,
    val roomNo: String,
    val name: String,
    val ownerUid: String,
    val ownerName: String,
    val micCount: Int = 8,
    val online: Int = 0,
)

/** Satu kursi mic di dalam room. */
data class Seat(
    val index: Int,
    val uid: String,
    val name: String,
    val muted: Boolean,
)

/** Pendengar Realtime Database yang bisa dilepas. */
class Reg(private val lepas: () -> Unit) {
    fun remove() = lepas()
}

object Repo {

    private fun ref(path: String) = RapsFirebase.db().child(path)

    private fun listen(q: Query, onData: (DataSnapshot) -> Unit): Reg {
        val l = object : ValueEventListener {
            override fun onDataChange(snapshot: DataSnapshot) {
                try { onData(snapshot) } catch (t: Throwable) { }
            }
            override fun onCancelled(error: DatabaseError) { }
        }
        q.addValueEventListener(l)
        return Reg { q.removeEventListener(l) }
    }

    /** Daftar room asli dari roomsPub, sama dengan yang dipakai aplikasi RAPS STAR. */
    fun observeRooms(onChange: (List<RoomInfo>) -> Unit): Reg =
        listen(ref("roomsPub")) { snap ->
            val daftar = snap.children.mapNotNull { c ->
                val id = c.key ?: return@mapNotNull null
                val owner = c.child("ownerUid").value as? String ?: return@mapNotNull null
                RoomInfo(
                    id = id,
                    roomNo = c.child("roomNo").value as? String ?: "",
                    name = (c.child("name").value as? String).orEmpty().ifBlank { "Room" },
                    ownerUid = owner,
                    ownerName = (c.child("ownerName").value as? String).orEmpty(),
                    micCount = ((c.child("micCount").value as? Number)?.toInt() ?: 8),
                )
            }
            onChange(daftar)
        }

    /** Jumlah orang online per room, dihitung dari members/{room}/{uid}. */
    fun observeOnline(onChange: (Map<String, Int>) -> Unit): Reg =
        listen(ref("members")) { snap ->
            val peta = HashMap<String, Int>()
            snap.children.forEach { room -> peta[room.key ?: ""] = room.childrenCount.toInt() }
            onChange(peta)
        }

    fun observeSeats(roomId: String, onChange: (List<Seat>) -> Unit): Reg =
        listen(ref("seats/$roomId")) { snap ->
            val daftar = snap.children.mapNotNull { c ->
                val idx = c.key?.toIntOrNull() ?: return@mapNotNull null
                val uid = c.child("uid").value as? String ?: return@mapNotNull null
                Seat(
                    index = idx,
                    uid = uid,
                    name = (c.child("name").value as? String).orEmpty(),
                    muted = c.child("muted").value as? Boolean ?: false,
                )
            }
            onChange(daftar)
        }

    /** Masuk room: tandai hadir, dan hilang otomatis kalau aplikasi ditutup. */
    fun join(roomId: String, uid: String, name: String) {
        if (uid.isBlank()) return
        val me = ref("members/$roomId/$uid")
        me.onDisconnect().removeValue()
        me.setValue(true)
        ref("live/$uid").onDisconnect().removeValue()
        ref("live/$uid").setValue(roomId)
        // Nama dipakai kursi dan daftar anggota.
        ref("names/$uid").setValue(name)
    }

    fun leave(roomId: String, uid: String) {
        if (uid.isBlank()) return
        val me = ref("members/$roomId/$uid")
        me.onDisconnect().cancel()
        me.removeValue()
        ref("live/$uid").removeValue()
        // Turun dari kursi yang sedang dipakai.
        ref("seats/$roomId").get().addOnSuccessListener { snap ->
            snap.children.forEach { c ->
                if ((c.child("uid").value as? String) == uid) c.ref.removeValue()
            }
        }
    }

    fun takeSeat(roomId: String, index: Int, uid: String, name: String) {
        if (uid.isBlank()) return
        ref("seats/$roomId/$index").setValue(
            mapOf("uid" to uid, "name" to name, "muted" to false),
        )
    }

    fun leaveSeat(roomId: String, index: Int) {
        ref("seats/$roomId/$index").removeValue()
    }

    fun setMuted(roomId: String, index: Int, muted: Boolean) {
        ref("seats/$roomId/$index/muted").setValue(muted)
    }

    /** Nama tampilan akun: profil pub/{uid}/name, lalu email, lalu "Pengguna". */
    fun displayName(uid: String): String {
        val email = RapsFirebase.auth().currentUser?.email.orEmpty()
        return email.substringBefore("@").ifBlank { "Pengguna" }
    }
}
