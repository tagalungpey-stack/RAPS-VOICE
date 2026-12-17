/* ============ RAPS VOICE: toko & ransel terhubung panel developer ============ */
const RV_API = 'https://superagent-74f44334.base44.app/functions/rapsVoiceApi';
let RV_ACC = null;
let RV_KATALOG = [];

function rvToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(rvToast._t);
  rvToast._t = setTimeout(() => el.classList.remove('show'), 1900);
}

async function rvApi(body) {
  const r = await fetch(RV_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return await r.json();
}

function rvUid() {
  let u = localStorage.getItem('rv_uid');
  if (!u) {
    u = 'rv' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    localStorage.setItem('rv_uid', u);
  }
  return u;
}

function rvCoin(n) {
  return (Number(n) || 0).toLocaleString('id-ID');
}

async function rvLoadAccount() {
  try {
    const nama = localStorage.getItem('rv_name') || '';
    const j = await rvApi({ action: 'account', uid: rvUid(), nama });
    if (j.ok) {
      RV_ACC = j.account;
      localStorage.setItem('rv_acc', JSON.stringify(RV_ACC));
      rvApplyAccount();
      try { if (window.RV && RV.renderRoster) RV.renderRoster(); } catch (e) {}
    }
  } catch (e) {}
  return RV_ACC;
}

function rvPakai(jenis) {
  if (!RV_ACC || !RV_ACC.pakai) return null;
  const id = RV_ACC.pakai[jenis];
  if (!id) return null;
  const it = (RV_ACC.ransel || []).find(r => r.itemId === id);
  if (!it) return null;
  if (it.exp && it.exp < Date.now()) return null;
  return it;
}

function rvApplyAccount() {
  const coin = document.getElementById('meCoin');
  if (coin) coin.textContent = rvCoin(RV_ACC ? RV_ACC.coin : 0);
  const bagCount = document.getElementById('meBagCount');
  if (bagCount) bagCount.textContent = (RV_ACC && RV_ACC.ransel ? RV_ACC.ransel.length : 0);

  // tag resmi
  const nm = document.getElementById('meName');
  if (nm) {
    let tag = nm.querySelector('.me-tag');
    const t = rvPakai('tag');
    if (t) {
      if (!tag) { tag = document.createElement('span'); tag.className = 'me-tag'; nm.appendChild(tag); }
      tag.textContent = t.nama;
      if (t.warna) tag.style.background = t.warna;
    } else if (tag) tag.remove();
  }
  // vip
  const nm2 = document.getElementById('meName');
  if (nm2) {
    let v = nm2.querySelector('.me-vip');
    const vip = rvPakai('vip');
    if (vip) {
      if (!v) { v = document.createElement('span'); v.className = 'me-vip'; nm2.appendChild(v); }
      v.textContent = 'VIP';
    } else if (v) v.remove();
  }
  // frame
  const wrap = document.querySelector('.pfp-wrap');
  if (wrap) {
    const f = rvPakai('frame');
    wrap.classList.toggle('rv-frame', !!f);
    wrap.style.boxShadow = f ? ('0 0 0 3px ' + (f.warna || '#f2c75a') + ',0 0 22px ' + (f.warna || '#f2c75a')) : '';
    let img = wrap.querySelector('.rv-frame-img');
    if (f && f.url) {
      if (!img) { img = document.createElement('img'); img.className = 'rv-frame-img'; wrap.appendChild(img); }
      img.src = f.url;
    } else if (img) img.remove();
  }
  // id cantik
  const idEl = document.getElementById('meId');
  if (idEl) {
    const ic = rvPakai('idcantik');
    idEl.classList.toggle('rv-idc', !!ic);
    if (ic && ic.nama) {
      const nomor = (ic.nama.match(/\d{3,}/) || [])[0];
      if (nomor) idEl.textContent = nomor;
    }
  }
  rvApplyRoom();
}

function rvApplyRoom() {
  const seat = document.querySelector('.seat.me .seat-av');
  if (seat) {
    const f = rvPakai('frame');
    seat.style.boxShadow = f ? ('0 0 0 3px ' + (f.warna || '#f2c75a') + ',0 0 18px ' + (f.warna || '#f2c75a')) : '';
  }
}

/* ---------- toko ---------- */
async function rvOpenStore() {
  const sheet = document.getElementById('storeSheet');
  if (!sheet) return;
  sheet.classList.remove('hidden');
  const list = document.getElementById('storeList');
  list.innerHTML = '<div class="rv-load">memuat katalog...</div>';
  try {
    const j = await rvApi({ action: 'catalog' });
    RV_KATALOG = j.items || [];
  } catch (e) { RV_KATALOG = []; }
  if (!RV_ACC) await rvLoadAccount();
  if (!RV_KATALOG.length) {
    list.innerHTML = '<div class="rv-load">Toko masih kosong. Panel developer belum mengirim katalog.</div>';
    return;
  }
  const coin = RV_ACC ? RV_ACC.coin : 0;
  document.getElementById('storeCoin').textContent = rvCoin(coin);
  list.innerHTML = RV_KATALOG.map(it => {
    const punya = RV_ACC && (RV_ACC.ransel || []).some(r => r.itemId === it.itemId);
    const cukup = coin >= it.harga;
    return '<div class="sitem">' +
      '<div class="sitem-ic ' + it.jenis + '">' + (it.url ? '<img src="' + it.url + '" alt="">' : (it.jenis === 'vip' ? 'VIP' : it.jenis === 'tag' ? 'TAG' : it.jenis === 'idcantik' ? 'ID' : 'FX')) + '</div>' +
      '<div class="sitem-tx"><b>' + it.nama + '</b><span>' + (it.keterangan || (it.durasi ? it.durasi + ' hari' : 'permanen')) + '</span>' +
      '<em class="sitem-pr">' + rvCoin(it.harga) + ' koin</em></div>' +
      '<button class="sitem-buy' + (cukup ? '' : ' off') + '" data-buy="' + it.itemId + '">' + (punya ? 'Miliki' : 'Beli') + '</button>' +
      '</div>';
  }).join('');
  list.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => rvBeli(b.dataset.buy));
}

async function rvBeli(itemId) {
  if (!RV_ACC) await rvLoadAccount();
  const it = RV_KATALOG.find(x => x.itemId === itemId);
  if (it && RV_ACC && RV_ACC.coin < it.harga) { rvToast('Koin belum cukup'); return; }
  rvToast('Memproses pembelian...');
  const j = await rvApi({ action: 'buy', uid: rvUid(), itemId, nama: localStorage.getItem('rv_name') || '' });
  if (!j.ok) { rvToast(j.error === 'koin kurang' ? 'Koin belum cukup' : ('Gagal: ' + (j.error || 'coba lagi'))); return; }
  RV_ACC = j.account;
  localStorage.setItem('rv_acc', JSON.stringify(RV_ACC));
  rvApplyAccount();
  rvToast('Berhasil, masuk ransel');
  rvOpenStore();
}

/* ---------- ransel ---------- */
function rvOpenBag() {
  const sheet = document.getElementById('bagSheet');
  if (!sheet) return;
  sheet.classList.remove('hidden');
  const list = document.getElementById('bagList');
  const ransel = (RV_ACC && RV_ACC.ransel) || [];
  if (!ransel.length) {
    list.innerHTML = '<div class="rv-load">Ransel masih kosong. Beli item di Toko dulu.</div>';
    return;
  }
  const jenisLabel = { vip: 'VIP', frame: 'Bingkai', tag: 'Tag', idcantik: 'ID Cantik', coin: 'Koin', give: 'Give' };
  list.innerHTML = ransel.map(r => {
    const aktif = RV_ACC.pakai && RV_ACC.pakai[r.jenis] === r.itemId;
    const exp = r.exp ? new Date(r.exp).toLocaleDateString('id-ID') : 'permanen';
    const bisaPakai = ['vip', 'frame', 'tag', 'idcantik'].includes(r.jenis);
    return '<div class="sitem">' +
      '<div class="sitem-ic ' + r.jenis + '">' + (r.url ? '<img src="' + r.url + '" alt="">' : (jenisLabel[r.jenis] || 'FX')) + '</div>' +
      '<div class="sitem-tx"><b>' + r.nama + '</b><span>' + (jenisLabel[r.jenis] || r.jenis) + ' · s.d. ' + exp + '</span></div>' +
      (bisaPakai ? '<button class="sitem-buy' + (aktif ? ' on' : '') + '" data-eq="' + r.jenis + '" data-id="' + r.itemId + '">' + (aktif ? 'Dipakai' : 'Pakai') + '</button>' : '') +
      '</div>';
  }).join('');
  list.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => rvEquip(b.dataset.eq, b.dataset.id));
}

async function rvEquip(jenis, itemId) {
  const aktif = RV_ACC && RV_ACC.pakai && RV_ACC.pakai[jenis] === itemId;
  const j = await rvApi({ action: 'equip', uid: rvUid(), jenis, itemId: aktif ? '' : itemId });
  if (!j.ok) { rvToast('Gagal: ' + (j.error || 'coba lagi')); return; }
  RV_ACC = j.account;
  localStorage.setItem('rv_acc', JSON.stringify(RV_ACC));
  rvApplyAccount();
  rvOpenBag();
  rvToast(aktif ? 'Dilepas' : 'Dipakai');
}

/* ---------- wallet ---------- */
function rvOpenWallet() {
  const sheet = document.getElementById('walletSheet');
  if (!sheet) return;
  sheet.classList.remove('hidden');
  document.getElementById('walletCoin').textContent = rvCoin(RV_ACC ? RV_ACC.coin : 0);
  document.getElementById('walletUid').textContent = rvUid();
  const list = document.getElementById('walletList');
  const riw = (RV_ACC && RV_ACC.riwayat) || [];
  list.innerHTML = riw.length
    ? riw.map(r => '<div class="wrow"><b>' + r.nama + '</b><span>' + (r.harga ? '-' + rvCoin(r.harga) + ' koin' : 'hadiah') + '</span><em>' + new Date(r.ts).toLocaleDateString('id-ID') + '</em></div>').join('')
    : '<div class="rv-load">Belum ada transaksi.</div>';
}

/* ---------- sambungkan tombol ---------- */
(function () {
  const bind = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  bind('storeClose', () => document.getElementById('storeSheet').classList.add('hidden'));
  bind('bagClose', () => document.getElementById('bagSheet').classList.add('hidden'));
  bind('walletClose', () => document.getElementById('walletSheet').classList.add('hidden'));
  document.querySelectorAll('.rv-sheetbg2').forEach(bg => bg.onclick = () => {
    const s = bg.closest('.rv-sheetwrap2'); if (s) s.classList.add('hidden');
  });
  document.querySelectorAll('[data-tool]').forEach(b => {
    const t = b.dataset.tool;
    if (t === 'Store') b.onclick = (e) => { e.stopImmediatePropagation(); rvOpenStore(); };
    if (t === 'Backpack') b.onclick = (e) => { e.stopImmediatePropagation(); rvOpenBag(); };
    if (t === 'Wallet') b.onclick = (e) => { e.stopImmediatePropagation(); rvOpenWallet(); };
  }, true);
  setTimeout(rvLoadAccount, 400);
  setInterval(rvLoadAccount, 60000);
})();
