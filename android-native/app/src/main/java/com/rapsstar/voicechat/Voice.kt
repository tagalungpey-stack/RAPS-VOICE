package com.rapsstar.voicechat

import android.content.Context
import android.util.Log
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.DataChannel
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.MediaStreamTrack
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.audio.JavaAudioDeviceModule
import java.util.concurrent.ConcurrentHashMap

/** SdpObserver kosong: dipakai saat hasil SDP tidak perlu ditangani. */
private open class SdpKosong : SdpObserver {
    override fun onCreateSuccess(p0: SessionDescription) { }
    override fun onCreateFailure(p0: String) { }
    override fun onSetSuccess() { }
    override fun onSetFailure(p0: String) { }
}

/**
 * Suara room real time antar HP (WebRTC), tanpa server sendiri.
 *
 * Tawaran/jawaban SDP dan alamat koneksi dipertukarkan lewat Firebase di
 * roomMusic/{room}/rtc, karena aturan database mengizinkan semua pengguna
 * login menulis di sana. Kalau sambungan langsung gagal (jaringan operator
 * sering memakai NAT ketat), suara dialihkan lewat relay TURN di bawah.
 */
object Voice {
    private const val TAG = "Voice"
    private const val TURN_USER = "openrelayproject"
    private const val TURN_PASS = "openrelayproject"

    @Volatile var status: String = ""
        private set
    @Volatile var tersambung: Int = 0
        private set
    @Volatile var onUpdate: (() -> Unit)? = null

    private fun lapor(msg: String) {
        status = msg
        try { onUpdate?.invoke() } catch (t: Throwable) { }
    }

    private fun iceServers(): List<PeerConnection.IceServer> = try {
        listOf(
            PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
            PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer(),
            PeerConnection.IceServer.builder("turn:openrelay.metered.ca:80")
                .setUsername(TURN_USER).setPassword(TURN_PASS).createIceServer(),
            PeerConnection.IceServer.builder("turn:openrelay.metered.ca:443")
                .setUsername(TURN_USER).setPassword(TURN_PASS).createIceServer(),
            PeerConnection.IceServer.builder("turns:openrelay.metered.ca:443?transport=tcp")
                .setUsername(TURN_USER).setPassword(TURN_PASS).createIceServer(),
        )
    } catch (t: Throwable) {
        listOf(PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer())
    }

    private var factory: PeerConnectionFactory? = null
    private var source: AudioSource? = null
    private var track: AudioTrack? = null
    private var appCtx: Context? = null

    private var room: String = ""
    private var saya: String = ""
    @Volatile private var aktif = false
    @Volatile private var micOn = false
    @Volatile private var tuli = false

    private val peer = ConcurrentHashMap<String, PeerConnection>()
    private val peerSiap = ConcurrentHashMap<String, Boolean>()
    private val iceTertunda = ConcurrentHashMap<String, MutableList<IceCandidate>>()
    private val tawaranTerakhir = ConcurrentHashMap<String, String>()
    private val jawabanTerakhir = ConcurrentHashMap<String, String>()
    private val reg = mutableListOf<Reg>()

    private val kendalaAudio = MediaConstraints().apply {
        mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
        mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
    }

    private fun pasangan(a: String, b: String): String = if (a < b) a + "__" + b else b + "__" + a
    private fun jalur(anak: String): String = "roomMusic/$room/rtc/$anak"
    private fun ref(p: String) = RapsFirebase.db().child(p)

    private fun siapkan(ctx: Context) {
        appCtx = ctx.applicationContext
        if (factory != null) return
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(ctx.applicationContext)
                .setEnableInternalTracer(false)
                .createInitializationOptions(),
        )
        val adm = JavaAudioDeviceModule.builder(ctx.applicationContext)
            .setUseHardwareAcousticEchoCanceler(true)
            .setUseHardwareNoiseSuppressor(false)
            .createAudioDeviceModule()
        val f = PeerConnectionFactory.builder().setAudioDeviceModule(adm).createPeerConnectionFactory()
        factory = f
        source = f.createAudioSource(MediaConstraints())
        track = f.createAudioTrack("raps_mic", source).also { it.setEnabled(false) }
    }

    /** Mikrofon baru disiapkan setelah izin diberikan, supaya tangkapan suara hidup. */
    private fun pastikanMic() {
        val ctx = appCtx ?: return
        siapkan(ctx)
        if (track != null) return
        val f = factory ?: return
        try {
            val s = f.createAudioSource(MediaConstraints())
            val t = f.createAudioTrack("raps_mic", s).also { it.setEnabled(micOn) }
            source = s
            track = t
            peer.values.forEach { pc ->
                try {
                    pc.senders.forEach { sd ->
                        if (sd.track()?.kind() == MediaStreamTrack.AUDIO_TRACK_KIND) sd.setTrack(t, false)
                    }
                } catch (e: Throwable) { }
            }
        } catch (t: Throwable) {
            lapor("Mikrofon tidak bisa disiapkan")
        }
    }

    fun join(ctx: Context, roomId: String) {
        val uid = RapsFirebase.uid()
        if (uid.isBlank()) { lapor("Masuk dulu untuk memakai suara"); return }
        if (aktif && room == roomId && saya == uid) return
        leave()
        appCtx = ctx.applicationContext
        room = roomId
        saya = uid
        aktif = true
        lapor("Menyambungkan suara…")
        try {
            siapkan(ctx)
            ref(jalur("p/$saya")).apply {
                onDisconnect().removeValue()
                setValue(mapOf("at" to System.currentTimeMillis()))
            }
            pasangPendengar()
        } catch (t: Throwable) {
            lapor("Suara gagal disiapkan")
        }
    }

    fun leave() {
        if (!aktif) { bersihkan(); return }
        aktif = false
        micOn = false
        try { track?.setEnabled(false) } catch (t: Throwable) { }
        reg.forEach { try { it.remove() } catch (t: Throwable) { } }
        reg.clear()
        val teman = peer.keys.toList()
        teman.forEach { tutupPeer(it) }
        peer.clear(); peerSiap.clear(); iceTertunda.clear()
        tawaranTerakhir.clear(); jawabanTerakhir.clear()
        tersambung = 0
        if (room.isNotBlank() && saya.isNotBlank()) {
            try { ref(jalur("p/$saya")).removeValue() } catch (t: Throwable) { }
            teman.forEach { lain ->
                val k = pasangan(saya, lain)
                listOf("o/$k", "a/$k", "c/$k").forEach { p ->
                    try { ref(jalur(p)).removeValue() } catch (t: Throwable) { }
                }
            }
        }
        room = ""
        saya = ""
        lapor("")
    }

    private fun bersihkan() {
        peer.values.forEach { try { it.close() } catch (t: Throwable) { } }
        peer.clear(); peerSiap.clear(); iceTertunda.clear()
        try { track?.setEnabled(false) } catch (t: Throwable) { }
    }

    private fun listen(path: String, onData: (com.google.firebase.database.DataSnapshot) -> Unit): Reg {
        val q = ref(path)
        val l = object : com.google.firebase.database.ValueEventListener {
            override fun onDataChange(snapshot: com.google.firebase.database.DataSnapshot) {
                if (!aktif) return
                try { onData(snapshot) } catch (t: Throwable) { }
            }
            override fun onCancelled(error: com.google.firebase.database.DatabaseError) { }
        }
        q.addValueEventListener(l)
        return Reg { q.removeEventListener(l) }
    }

    private fun pasangPendengar() {
        reg += listen(jalur("p")) { snap ->
            val hadir = snap.children.mapNotNull { it.key }.filter { it != saya }.toSet()
            peer.keys.filter { it !in hadir }.forEach { tutupPeer(it) }
            hadir.forEach { lain ->
                if (saya < lain && peer[lain] == null) {
                    val pc = buatPeer(lain)
                    if (pc != null) kirimTawaran(lain, pc, false)
                }
            }
            segarkan(hadir.size)
        }

        reg += listen(jalur("o")) { snap ->
            snap.children.forEach { anak ->
                val lawan = lawanDariKunci(anak.key ?: return@forEach)
                if (lawan.isBlank() || lawan == saya) return@forEach
                val sdp = anak.getValue(String::class.java) ?: return@forEach
                if (tawaranTerakhir[lawan] == sdp) return@forEach
                tawaranTerakhir[lawan] = sdp
                val pc = peer[lawan] ?: buatPeer(lawan) ?: return@forEach
                peerSiap[lawan] = false
                pc.setRemoteDescription(object : SdpKosong() {
                    override fun onSetSuccess() {
                        pc.createAnswer(object : SdpKosong() {
                            override fun onCreateSuccess(answer: SessionDescription) {
                                pc.setLocalDescription(SdpKosong(), answer)
                                peerSiap[lawan] = true
                                try {
                                    ref(jalur("a/" + pasangan(saya, lawan))).setValue(answer.description)
                                } catch (t: Throwable) { }
                                segarkan(peer.size)
                            }
                        }, kendalaAudio)
                    }
                }, SessionDescription(SessionDescription.Type.OFFER, sdp))
            }
        }

        reg += listen(jalur("a")) { snap ->
            snap.children.forEach { anak ->
                val lawan = lawanDariKunci(anak.key ?: return@forEach)
                if (lawan.isBlank() || lawan == saya) return@forEach
                val sdp = anak.getValue(String::class.java) ?: return@forEach
                if (jawabanTerakhir[lawan] == sdp) return@forEach
                jawabanTerakhir[lawan] = sdp
                val pc = peer[lawan] ?: return@forEach
                pc.setRemoteDescription(SdpKosong(), SessionDescription(SessionDescription.Type.ANSWER, sdp))
                peerSiap[lawan] = true
                iceTertunda.remove(lawan)?.forEach { c -> try { pc.addIceCandidate(c) } catch (t: Throwable) { } }
                segarkan(peer.size)
            }
        }

        reg += listen(jalur("c")) { snap ->
            snap.children.forEach { anak ->
                val lawan = lawanDariKunci(anak.key ?: return@forEach)
                if (lawan.isBlank() || lawan == saya) return@forEach
                val pc = peer[lawan] ?: return@forEach
                anak.children.forEach { c ->
                    if ((c.child("from").value as? String) == saya) return@forEach
                    val sdp = c.child("sdp").value as? String ?: return@forEach
                    val mid = (c.child("mid").value as? String).orEmpty()
                    val mline = ((c.child("mline").value as? Number)?.toInt() ?: 0)
                    val calon = IceCandidate(mid, mline, sdp)
                    if (peerSiap[lawan] == true) {
                        try { pc.addIceCandidate(calon) } catch (t: Throwable) { }
                    } else {
                        iceTertunda.getOrPut(lawan) { mutableListOf() }.add(calon)
                    }
                }
            }
        }
    }

    private fun lawanDariKunci(kunci: String): String {
        val bagi = kunci.split("__")
        if (bagi.size != 2) return ""
        return if (bagi[0] == saya) bagi[1] else if (bagi[1] == saya) bagi[0] else ""
    }

    private fun segarkan(jumlahOrang: Int) {
        tersambung = peerSiap.count { it.value }
        lapor(
            when {
                jumlahOrang <= 0 -> "Suara siap · belum ada orang lain"
                tersambung > 0 -> "Suara tersambung · $tersambung orang"
                else -> "Menyambungkan suara · $jumlahOrang orang di room"
            },
        )
        try { onUpdate?.invoke() } catch (t: Throwable) { }
    }

    private fun buatPeer(lawan: String): PeerConnection? {
        val f = factory ?: return null
        peer[lawan]?.let { return it }
        val konfig = PeerConnection.RTCConfiguration(iceServers()).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE
            rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
        }
        val pc: PeerConnection = try {
            f.createPeerConnection(konfig, object : PeerConnection.Observer {
                override fun onSignalingChange(state: PeerConnection.SignalingState) { }
                override fun onIceConnectionChange(state: PeerConnection.IceConnectionState) {
                    when (state) {
                        PeerConnection.IceConnectionState.CONNECTED,
                        PeerConnection.IceConnectionState.COMPLETED -> {
                            peerSiap[lawan] = true
                            segarkan(peer.size)
                        }
                        PeerConnection.IceConnectionState.FAILED -> {
                            peerSiap[lawan] = false
                            val ulang = peer[lawan]
                            if (ulang != null && saya < lawan) kirimTawaran(lawan, ulang, true)
                            segarkan(peer.size)
                        }
                        PeerConnection.IceConnectionState.DISCONNECTED -> peerSiap[lawan] = false
                        else -> { }
                    }
                }
                override fun onIceConnectionReceivingChange(receiving: Boolean) { }
                override fun onIceGatheringChange(state: PeerConnection.IceGatheringState) { }
                override fun onIceCandidate(candidate: IceCandidate) {
                    try {
                        ref(jalur("c/" + pasangan(saya, lawan))).push().setValue(
                            mapOf(
                                "from" to saya,
                                "sdp" to candidate.sdp,
                                "mid" to candidate.sdpMid,
                                "mline" to candidate.sdpMLineIndex,
                            ),
                        )
                    } catch (t: Throwable) { }
                }
                override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>) { }
                override fun onAddStream(stream: MediaStream) { }
                override fun onRemoveStream(stream: MediaStream) { }
                override fun onDataChannel(channel: DataChannel) { }
                override fun onRenegotiationNeeded() { }
                override fun onAddTrack(receiver: RtpReceiver, mediaStreams: Array<out MediaStream>) {
                    (receiver.track() as? AudioTrack)?.setEnabled(!tuli)
                }
                override fun onTrack(transceiver: RtpTransceiver) {
                    (transceiver.receiver?.track() as? AudioTrack)?.setEnabled(!tuli)
                }
            }) ?: return null
        } catch (t: Throwable) {
            Log.w(TAG, "peer gagal: ${t.message}")
            return null
        }
        track?.let { try { pc.addTrack(it, listOf("raps_$saya")) } catch (t: Throwable) { } }
        peer[lawan] = pc
        return pc
    }

    private fun kirimTawaran(lawan: String, pc: PeerConnection, iceRestart: Boolean) {
        val kendala = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
            if (iceRestart) mandatory.add(MediaConstraints.KeyValuePair("IceRestart", "true"))
        }
        pc.createOffer(object : SdpKosong() {
            override fun onCreateSuccess(offer: SessionDescription) {
                pc.setLocalDescription(SdpKosong(), offer)
                try {
                    ref(jalur("o/" + pasangan(saya, lawan))).setValue(offer.description)
                } catch (t: Throwable) { }
            }
        }, kendala)
    }

    private fun tutupPeer(lawan: String) {
        peer.remove(lawan)?.let { try { it.close() } catch (t: Throwable) { } }
        peerSiap.remove(lawan)
        iceTertunda.remove(lawan)
        tawaranTerakhir.remove(lawan)
        jawabanTerakhir.remove(lawan)
        tersambung = peerSiap.count { it.value }
    }

    fun setMic(on: Boolean) {
        micOn = on
        if (on) pastikanMic()
        try { track?.setEnabled(on) } catch (t: Throwable) { }
    }

    fun setDeafen(on: Boolean) {
        tuli = on
        peer.values.forEach { pc ->
            try { pc.receivers.forEach { r -> (r.track() as? AudioTrack)?.setEnabled(!on) } } catch (t: Throwable) { }
        }
    }
}
