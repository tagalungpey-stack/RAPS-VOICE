/* ================= RAPS VOICE: fitur room ================= */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const INFO = { nama: 'ROOM', cover: '', locked: false };
  const GIFT = [
    { id: 'mawar', nama: 'Mawar', harga: 10, emo: '🌹' },
    { id: 'permen', nama: 'Permen', harga: 30, emo: '🍬' },
    { id: 'mahkota', nama: 'Mahkota', harga: 100, emo: '👑' },
    { id: 'mobil', nama: 'Mobil', harga: 500, emo: '🚗' },
    { id: 'roket', nama: 'Roket', harga: 1000, emo: '🚀' },
  ];
  const EMOT = ['😀', '😍', '😂', '😎', '😘', '🥳', '😭', '😡', '👍', '👏', '❤️', '🔥', '🎉', '🌹', '👑', '💎'];
  const MUSIK = [
    { nama: 'Ambient Malam', url: 'music/ambient.mp3' },
    { nama: 'Chill Santai', url: 'music/chill.mp3' },
    { nama: 'Sunyi Tenang', url: 'music/sunyi.mp3' },
  ];

  let musicAudio = null;
  let appliedFor = '';
  let localMute = {};

  function myCoin() { try { return (typeof RV_ACC !== 'undefined' && RV_ACC) ? (RV_ACC.coin || 0) : 0; } catch (e) { return 0; } }
  function setCoin(n) { try { if (typeof RV_ACC !== 'undefined' && RV_ACC) { RV_ACC.coin = n; rvApplyAccount(); } } catch (e) {} }

  const uid = () => (window.RV && RV.uid) || localStorage.getItem('rv_uid') || '';
  const myName = () => (window.RV && RV.myName) || 'Tamu';
  const isHost = () => !!(window.RV && RV.isHost);

  function toastRoom(t) {
    const el = $('toast');
    if (!el) return;
    el.textContent = t;
    el.classList.add('show');
    clearTimeout(toastRoom._t);
    toastRoom._t = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function sendAll(msg) {
    const dc = (window.RV && RV.dataConns) || {};
    Object.keys(dc).forEach((id) => {
      const c = dc[id];
      if (c && c.open) { try { c.send(msg); } catch (e) {} }
    });
  }

  /* ---------- tampilan room ---------- */
  function applyInfo() {
    const t = $('roomTitle');
    if (t && INFO.nama) t.textContent = INFO.nama;
    const cv = $('rtCover');
    if (cv) {
      if (INFO.cover) {
        cv.style.backgroundImage = 'url("' + INFO.cover + '")';
        cv.style.backgroundSize = 'cover';
        cv.style.backgroundPosition = 'center';
        cv.textContent = '';
      } else {
        cv.style.backgroundImage = '';
        if (!cv.textContent.trim()) cv.textContent = (INFO.nama || 'R').trim()[0].toUpperCase();
      }
    }
    const lock = $('rtLockChip');
    if (lock) lock.classList.toggle('hidden', !INFO.locked);
  }

  function saveInfo() {
    const code = (window.RV && RV.roomCode) || '';
    if (!code) return;
    try { localStorage.setItem('rv_room_' + code, JSON.stringify(INFO)); } catch (e) {}
  }

  function loadInfo() {
    const code = (window.RV && RV.roomCode) || '';
    if (!code) return;
    try {
      const raw = JSON.parse(localStorage.getItem('rv_room_' + code) || 'null');
      if (raw) { INFO.nama = raw.nama || INFO.nama; INFO.cover = raw.cover || ''; INFO.locked = !!raw.locked; }
    } catch (e) {}
    if (!INFO.nama || INFO.nama === 'ROOM') INFO.nama = 'Room ' + code;
  }

  /* ---------- panel alat ---------- */
  function openSheet(title, html) {
    const wrap = $('toolWrap');
    if (!wrap) return;
    $('toolTitle').textContent = title;
    $('toolBody').innerHTML = html;
    wrap.classList.remove('hidden');
  }
  function closeSheet() { const w = $('toolWrap'); if (w) w.classList.add('hidden'); }

  function menuHTML() {
    const host = isHost();
    const items = [
      ['game', '🎮', 'Game', true],
      ['nama', '✏️', 'Nama Room', host],
      ['foto', '🖼️', 'Foto Room', host],
      ['kunci', INFO.locked ? '🔓' : '🔒', INFO.locked ? 'Buka Kunci' : 'Kunci Room', host],
      ['give', '🎁', 'Give', true],
      ['mute', '🔇', 'Bisukan', true],
      ['emot', '😀', 'Emot', true],
      ['musik', '🎵', 'Musik', true],
    ];
    return '<div class="tg">' + items.map((i) =>
      '<button class="tg-b' + (i[3] ? '' : ' off') + '" data-act="' + i[0] + '"><span>' + i[1] + '</span><i>' + i[2] + '</i></button>'
    ).join('') + '</div>' + (host ? '' : '<p class="tg-note">Nama, foto, dan kunci room hanya bisa diubah host.</p>');
  }

  function openMenu() { openSheet('Menu Room', menuHTML()); bindMenu(); }

  function bindMenu() {
    document.querySelectorAll('#toolBody [data-act]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'game') openGame();
        else if (a === 'nama') openNama();
        else if (a === 'foto') openFoto();
        else if (a === 'kunci') toggleLock();
        else if (a === 'give') openGive();
        else if (a === 'mute') openMute();
        else if (a === 'emot') openEmot();
        else if (a === 'musik') openMusik();
      };
    });
  }

  /* ---------- nama room ---------- */
  function openNama() {
    if (!isHost()) { toastRoom('Hanya host yang bisa ubah nama room'); return; }
    openSheet('Ubah Nama Room',
      '<div class="tf"><label>Nama room</label><input id="tnNama" class="tin" maxlength="24" value="' + esc(INFO.nama) + '"></div>' +
      '<button id="tnSave" class="tbtn">Simpan nama</button>');
    $('tnSave').onclick = () => {
      const v = ($('tnNama').value || '').trim().slice(0, 24);
      if (!v) { toastRoom('Nama tidak boleh kosong'); return; }
      INFO.nama = v;
      applyInfo(); saveInfo();
      sendAll({ t: 'roominfo', nama: INFO.nama, cover: INFO.cover, locked: INFO.locked });
      if (window.RV) RV.pushChat({ who: 'sistem', text: 'Nama room diubah jadi ' + v, ts: Date.now(), sys: true });
      closeSheet();
      toastRoom('Nama room tersimpan');
    };
  }

  /* ---------- foto room ---------- */
  function openFoto() {
    if (!isHost()) { toastRoom('Hanya host yang bisa ubah foto room'); return; }
    openSheet('Ubah Foto Room',
      '<div class="tf"><label>Pilih gambar</label><input id="tfFile" class="tin" type="file" accept="image/*"></div>' +
      '<div class="tf"><label>atau tempel tautan gambar</label><input id="tfUrl" class="tin" placeholder="https://..."></div>' +
      '<button id="tfSave" class="tbtn">Pakai tautan</button>' +
      '<button id="tfReset" class="tbtn ghost">Hapus foto</button>' +
      '<p class="tg-note">Gambar kecil otomatis dikecilkan supaya tetap ringan di room.</p>');
    $('tfFile').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const img = new Image();
      const fr = new FileReader();
      fr.onload = () => { img.src = fr.result; };
      img.onload = () => {
        const cv = document.createElement('canvas');
        const s = 180;
        cv.width = s; cv.height = s;
        const ctx = cv.getContext('2d');
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, s, s);
        setCover(cv.toDataURL('image/jpeg', 0.72));
      };
      fr.readAsDataURL(f);
    };
    $('tfSave').onclick = () => {
      const u = ($('tfUrl').value || '').trim();
      if (!/^https?:\/\//i.test(u)) { toastRoom('Tautan gambar tidak valid'); return; }
      setCover(u);
    };
    $('tfReset').onclick = () => setCover('');
  }

  function setCover(url) {
    INFO.cover = url;
    applyInfo(); saveInfo();
    sendAll({ t: 'roominfo', nama: INFO.nama, cover: INFO.cover, locked: INFO.locked });
    if (window.RV) RV.pushChat({ who: 'sistem', text: 'Foto room diperbarui', ts: Date.now(), sys: true });
    closeSheet();
    toastRoom('Foto room diperbarui');
  }

  /* ---------- kunci room ---------- */
  function toggleLock() {
    if (!isHost()) { toastRoom('Hanya host yang bisa mengunci room'); return; }
    INFO.locked = !INFO.locked;
    applyInfo(); saveInfo();
    sendAll({ t: 'roominfo', nama: INFO.nama, cover: INFO.cover, locked: INFO.locked });
    if (window.RV) RV.pushChat({ who: 'sistem', text: INFO.locked ? 'Room dikunci, peserta baru tidak bisa masuk' : 'Room dibuka lagi', ts: Date.now(), sys: true });
    toastRoom(INFO.locked ? 'Room dikunci' : 'Room dibuka');
    if (!$('toolWrap').classList.contains('hidden')) openMenu();
  }

  /* ---------- give ---------- */
  function seatsTaken() {
    const r = (window.RV && RV.roster) || {};
    const sm = (window.RV && RV.seatMap) || {};
    return Object.keys(r).map((id) => ({ id, name: r[id].name || 'Tamu', seat: sm[id], uid: r[id].uid || '' }))
      .sort((a, b) => (a.seat == null ? 99 : a.seat) - (b.seat == null ? 99 : b.seat));
  }

  function openGive() {
    const coin = myCoin();
    const list = seatsTaken();
    openSheet('Give Hadiah',
      '<p class="tg-note">Koin kamu: <b>' + Number(coin).toLocaleString('id-ID') + '</b></p>' +
      '<div class="tf"><label>Penerima</label><select id="gvTo" class="tin">' +
      list.map((p) => '<option value="' + esc(p.id) + '" data-uid="' + esc(p.uid) + '">' + esc(p.name) + '</option>').join('') +
      '</select></div>' +
      '<div class="gv-grid">' + GIFT.map((g) =>
        '<button class="gv-b" data-gift="' + g.id + '"><span>' + g.emo + '</span><b>' + g.nama + '</b><em>' + g.harga + '</em></button>'
      ).join('') + '</div>');
    document.querySelectorAll('#toolBody [data-gift]').forEach((b) => {
      b.onclick = () => kirimHadiah(b.dataset.gift);
    });
  }

  async function kirimHadiah(giftId) {
    const g = GIFT.find((x) => x.id === giftId);
    if (!g) return;
    const sel = $('gvTo');
    const toPeer = sel ? sel.value : '';
    const toUid = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].dataset.uid : '';
    if (!uid()) { toastRoom('Akun belum siap'); return; }
    toastRoom('Mengirim hadiah...');
    try {
      const r = await fetch('https://superagent-74f44334.base44.app/functions/rapsVoiceApi', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'give', uid: uid(), namaUser: myName(), targetUid: toUid || '', jumlah: g.harga, nama: g.nama }),
      });
      const j = await r.json();
      if (!j.ok) { toastRoom(j.error === 'koin kurang' ? 'Koin belum cukup' : ('Gagal: ' + (j.error || ''))); return; }
      setCoin(j.coin);
      sendAll({ t: 'gift', from: myName(), fromId: (window.RV && RV.myId) || '', to: toPeer, gift: g.nama, emo: g.emo, ts: Date.now() });
      showGift(myName(), g.emo + ' ' + g.nama);
      if (window.RV) RV.pushChat({ who: 'sistem', text: myName() + ' memberi ' + g.nama + ' (' + g.harga + ' koin)', ts: Date.now(), sys: true });
      closeSheet();
      toastRoom('Hadiah terkirim');
    } catch (e) { toastRoom('Gagal mengirim hadiah'); }
  }

  function showGift(from, gift) {
    const layer = $('giftFx');
    if (!layer) return;
    const d = document.createElement('div');
    d.className = 'gift-fly';
    d.innerHTML = '<b>' + esc(from) + '</b><span>' + esc(gift) + '</span>';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 3400);
  }

  /* ---------- mute ---------- */
  function openMute() {
    const list = seatsTaken();
    openSheet('Bisukan',
      '<div class="tf"><label>Mikrofon kamu</label>' +
      '<button id="mMuteSelf" class="tbtn">' + (isMicOn() ? 'Matikan mic saya' : 'Nyalakan mic saya') + '</button></div>' +
      (isHost() ? '<button id="mMuteAll" class="tbtn ghost">Bisukan semua peserta</button>' : '') +
      '<div class="ml">' + list.map((p) =>
        '<div class="ml-row"><b>' + esc(p.name) + '</b>' +
        '<button class="ml-b" data-local="' + esc(p.id) + '">' + (localMute[p.id] ? 'Suarakan' : 'Bisukan di HP saya') + '</button>' +
        (isHost() && p.id !== ((window.RV && RV.myId) || '') ? '<button class="ml-b danger" data-force="' + esc(p.id) + '">Paksa mute</button>' : '') +
        '</div>').join('') + '</div>');
    if ($('mMuteSelf')) $('mMuteSelf').onclick = () => { toggleMic(); openMute(); };
    if ($('mMuteAll')) $('mMuteAll').onclick = () => {
      const ids = Object.keys((window.RV && RV.roster) || {}).filter((id) => id !== RV.myId);
      ids.forEach((id) => sendAll({ t: 'muted', target: id, on: true }));
      toastRoom('Semua peserta dibisukan');
    };
    document.querySelectorAll('#toolBody [data-local]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.local;
        localMute[id] = !localMute[id];
        const a = document.getElementById('audio-' + id);
        if (a) a.muted = !!localMute[id];
        openMute();
      };
    });
    document.querySelectorAll('#toolBody [data-force]').forEach((b) => {
      b.onclick = () => { sendAll({ t: 'muted', target: b.dataset.force, on: true }); toastRoom('Peserta dibisukan'); };
    });
  }

  function isMicOn() {
    const b = $('btnMic');
    return !!(b && b.classList.contains('on'));
  }
  function toggleMic() {
    if (window.RV) RV.setMic(!isMicOn());
  }

  /* ---------- emot ---------- */
  function openEmot() {
    openSheet('Emot', '<div class="em-grid">' + EMOT.map((e) =>
      '<button class="em-b" data-em="' + e + '">' + e + '</button>').join('') + '</div>');
    document.querySelectorAll('#toolBody [data-em]').forEach((b) => {
      b.onclick = () => {
        const e = b.dataset.em;
        sendAll({ t: 'emot', from: (window.RV && RV.myId) || '', emo: e });
        floatEmot((window.RV && RV.myId) || '', e);
        closeSheet();
      };
    });
  }

  function floatEmot(peerId, emo) {
    const grid = $('grid');
    if (!grid) return;
    const seat = peerId ? grid.querySelector('.seat[data-id="' + peerId + '"]') : grid.querySelector('.seat.me');
    const layer = $('emotLayer');
    if (!layer) return;
    const r = (seat || grid).getBoundingClientRect();
    const d = document.createElement('span');
    d.className = 'em-float';
    d.textContent = emo;
    d.style.left = (r.left + r.width / 2 - 12) + 'px';
    d.style.top = (r.top + 6) + 'px';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 2200);
  }

  /* ---------- musik ---------- */
  function openMusik() {
    const cur = musicAudio && !musicAudio.paused ? musicAudio.src : '';
    openSheet('Musik Room',
      '<div class="tf"><label>Pilih lagu</label></div>' +
      '<div class="mu-list">' + MUSIK.map((m, i) =>
        '<button class="mu-row" data-mu="' + i + '"><b>' + esc(m.nama) + '</b><span>' + (cur.indexOf(m.url) >= 0 ? 'sedang diputar' : 'putar') + '</span></button>'
      ).join('') + '</div>' +
      '<div class="tf"><label>atau tautan musik (mp3)</label><input id="muUrl" class="tin" placeholder="https://...mp3"></div>' +
      '<button id="muCustom" class="tbtn">Putar tautan</button>' +
      '<button id="muStop" class="tbtn ghost">Hentikan musik</button>' +
      '<p class="tg-note">Musik ikut terdengar ke semua peserta room.</p>');
    document.querySelectorAll('#toolBody [data-mu]').forEach((b) => {
      b.onclick = () => {
        const m = MUSIK[+b.dataset.mu];
        putarMusik(m.url, m.nama);
        closeSheet();
      };
    });
    $('muCustom').onclick = () => {
      const u = ($('muUrl').value || '').trim();
      if (!/^https?:\/\//i.test(u)) { toastRoom('Tautan musik tidak valid'); return; }
      putarMusik(u, 'Musik tamu');
      closeSheet();
    };
    $('muStop').onclick = () => { stopMusik(true); closeSheet(); };
  }

  function putarMusik(url, nama) {
    if (!musicAudio) {
      musicAudio = new Audio();
      musicAudio.loop = true;
      musicAudio.volume = 0.55;
    }
    musicAudio.src = url;
    musicAudio.currentTime = 0;
    musicAudio.play().catch(() => toastRoom('Ketuk sekali layar agar musik bisa berbunyi'));
    sendAll({ t: 'music', url, playing: true, at: Date.now(), nama: nama || 'Musik' });
    if (window.RV) RV.pushChat({ who: 'sistem', text: myName() + ' memutar musik: ' + (nama || 'Musik'), ts: Date.now(), sys: true });
    toastRoom('Musik diputar');
  }

  function stopMusik(broadcast) {
    if (musicAudio) { try { musicAudio.pause(); musicAudio.currentTime = 0; } catch (e) {} }
    if (broadcast) {
      sendAll({ t: 'music', url: '', playing: false, at: Date.now() });
      if (window.RV) RV.pushChat({ who: 'sistem', text: myName() + ' menghentikan musik', ts: Date.now(), sys: true });
    }
  }

  function terimaMusik(d) {
    if (!d.playing) { stopMusik(false); return; }
    if (!musicAudio) {
      musicAudio = new Audio();
      musicAudio.loop = true;
      musicAudio.volume = 0.55;
    }
    if (musicAudio.src.indexOf(d.url) < 0) musicAudio.src = d.url;
    const pos = Math.max(0, (Date.now() - (d.at || Date.now())) / 1000);
    try { musicAudio.currentTime = pos % 40; } catch (e) {}
    musicAudio.play().catch(() => {});
  }

  /* ---------- game ---------- */
  function openGame() {
    openSheet('Game Room',
      '<div class="gm-list">' +
      '<button class="gm-row" data-gm="dadu"><span>🎲</span><b>Dadu</b><em>lempar dua dadu</em></button>' +
      '<button class="gm-row" data-gm="roda"><span>🎡</span><b>Roda Hadiah</b><em>putar roda koin</em></button>' +
      '<button class="gm-row" data-gm="koin"><span>🪙</span><b>Koin</b><em>angka atau gambar</em></button>' +
      '<button class="gm-row" data-gm="tebak"><span>🔢</span><b>Tebak Angka</b><em>1 sampai 6</em></button>' +
      '</div>');
    document.querySelectorAll('#toolBody [data-gm]').forEach((b) => {
      b.onclick = () => mainGame(b.dataset.gm);
    });
  }

  function mainGame(kind) {
    let hasil = '';
    let emo = '🎮';
    if (kind === 'dadu') {
      const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
      hasil = 'dadu ' + a + ' dan ' + b + ' (total ' + (a + b) + ')';
      emo = '🎲';
    } else if (kind === 'roda') {
      const hadiah = ['10 koin', '50 koin', '100 koin', 'Zonk', 'Mawar', 'Permen', '200 koin', 'Zonk'];
      hasil = 'roda berhenti di ' + hadiah[Math.floor(Math.random() * hadiah.length)];
      emo = '🎡';
    } else if (kind === 'koin') {
      hasil = 'koin jatuh ' + (Math.random() < 0.5 ? 'angka' : 'gambar');
      emo = '🪙';
    } else {
      const n = 1 + Math.floor(Math.random() * 6);
      hasil = 'angka keluar ' + n;
      emo = '🔢';
    }
    sendAll({ t: 'game', game: kind, by: myName(), hasil, emo, ts: Date.now() });
    showGame(myName(), hasil, emo);
    if (window.RV) RV.pushChat({ who: 'sistem', text: myName() + ' main ' + hasil, ts: Date.now(), sys: true });
    closeSheet();
  }

  function showGame(by, hasil, emo) {
    const layer = $('gameFx');
    if (!layer) return;
    const d = document.createElement('div');
    d.className = 'gm-fly';
    d.innerHTML = '<span>' + (emo || '🎮') + '</span><b>' + esc(by) + '</b><em>' + esc(hasil) + '</em>';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 3200);
  }

  /* ---------- menu kursi (admin/owner) ---------- */
  function seatMenu(peerId) {
    if (!(window.RV && RV.canManageSeats && RV.canManageSeats())) {
      toastRoom('Hanya admin dan owner yang bisa mengatur kursi');
      return;
    }
    const r = (window.RV && RV.roster) || {};
    const sm = (window.RV && RV.seatMap) || {};
    const p = r[peerId] || {};
    const seat = sm[peerId];
    if (seat == null) { toastRoom('Peserta belum duduk'); return; }
    const locks = (window.RV && RV.lockedSeats) || [];
    const locked = locks.indexOf(seat) >= 0;
    openSheet('Atur Kursi',
      '<div class="tf"><label>Peserta</label><div class="seat-who"><b>' + esc(p.name || 'Tamu') + '</b><span>Kursi ' + esc(RV.seatLabel(seat)) + '</span></div></div>' +
      '<div class="tg2">' +
      '<button class="tbtn" data-sa="up">Naikkan kursi</button>' +
      '<button class="tbtn" data-sa="down">Turunkan kursi</button>' +
      '<button class="tbtn ghost" data-sa="lock">' + (locked ? 'Buka kunci kursi' : 'Kunci kursi ini') + '</button>' +
      '<button class="tbtn ghost" data-sa="lockall">Kunci semua kursi kosong</button>' +
      '</div>' +
      '<p class="tg-note">Geser kursi menukar posisi dengan peserta di kursi tujuan.</p>');
    document.querySelectorAll('#toolBody [data-sa]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.sa;
        if (a === 'up') RV.moveUserBy(peerId, -1);
        else if (a === 'down') RV.moveUserBy(peerId, 1);
        else if (a === 'lock') RV.setSeatLock(seat, !locked);
        else if (a === 'lockall') {
          const used = Object.values(sm);
          for (let i = 0; i < 8; i++) if (used.indexOf(i) < 0) RV.setSeatLock(i, true);
          toastRoom('Semua kursi kosong dikunci');
        }
        closeSheet();
      };
    });
  }

  /* ---------- data masuk ---------- */
  function onData(from, d) {
    if (d.t === 'roominfo') {
      INFO.nama = d.nama || INFO.nama;
      INFO.cover = d.cover || '';
      INFO.locked = !!d.locked;
      applyInfo(); saveInfo();
      return true;
    }
    if (d.t === 'locked') {
      toastRoom('Room dikunci host');
      setMsg('Room dikunci. Minta host membuka kuncinya.');
      return true;
    }
    if (d.t === 'emot') { floatEmot(from, d.emo || '😀'); return true; }
    if (d.t === 'gift') {
      showGift(d.from || 'Tamu', (d.emo || '🎁') + ' ' + (d.gift || 'Hadiah'));
      if (window.RV) RV.pushChat({ who: 'sistem', text: (d.from || 'Tamu') + ' memberi ' + (d.gift || 'hadiah'), ts: Date.now(), sys: true });
      return true;
    }
    if (d.t === 'music') { terimaMusik(d); return true; }
    if (d.t === 'game') { showGame(d.by || 'Tamu', d.hasil || '', d.emo); return true; }
    if (d.t === 'muted') {
      if (d.target === ((window.RV && RV.myId) || '')) {
        if (isMicOn()) RV.setMic(false);
        toastRoom('Host membisukan mic kamu');
      }
      return true;
    }
    return false;
  }

  function sendInfo(peerId) {
    const dc = (window.RV && RV.dataConns) || {};
    const c = dc[peerId];
    if (c && c.open) { try { c.send({ t: 'roominfo', nama: INFO.nama, cover: INFO.cover, locked: INFO.locked }); } catch (e) {} }
  }

  /* ---------- pasang tombol ---------- */
  function bindButtons() {
    const menu = $('rtMenu'); if (menu) menu.onclick = openMenu;
    const game = $('rtGame'); if (game) game.onclick = openGame;
    const gift = $('rtGiftBox'); if (gift) gift.onclick = openGive;
    const giftBar = $('rtGiftBar'); if (giftBar) giftBar.onclick = openGive;
    const rocket = $('rtRocket'); if (rocket) rocket.onclick = () => { openGame(); };
    const close = $('toolClose'); if (close) close.onclick = closeSheet;
    const bg = $('toolBg'); if (bg) bg.onclick = closeSheet;
    const lockChip = $('rtLockChip');
    if (lockChip) lockChip.onclick = () => { if (isHost()) toggleLock(); else toastRoom('Room ini dikunci host'); };
  }

  function watchRoom() {
    setInterval(() => {
      const room = $('room');
      const code = (window.RV && RV.roomCode) || '';
      if (room && room.classList.contains('show') && code && appliedFor !== code) {
        appliedFor = code;
        if (isHost()) loadInfo(); else { INFO.nama = 'Room ' + code; INFO.cover = ''; INFO.locked = false; }
        applyInfo();
      }
      if (room && !room.classList.contains('show')) appliedFor = '';
    }, 700);
  }

  window.RVTools = { onData, sendInfo, isLocked: () => !!INFO.locked, openMenu, applyInfo, INFO, seatMenu, openGive, openGame };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { bindButtons(); watchRoom(); });
  else { bindButtons(); watchRoom(); }
})();
