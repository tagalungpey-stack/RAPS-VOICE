'use strict';
(function(){
const $=id=>document.getElementById(id);
const PIN_HASH='0e2983f3989fd56ae930bd11805ada0c4c2d845bdf8066910844a3bee2012359';
const KEY='rvdev_cfg', SEEN='rvdev_seen', SESS='rvdev_sess';

const DEFAULT={
  app:{nama:'RAPS VOICE',versi:'1.0.0',maintenance:false,pesanMaintenance:'Sedang perawatan, coba lagi nanti.',maxPeserta:8,fiturChat:true,fiturRiwayat:true},
  banners:[],vip:[],frames:[],admins:[],users:[],updated:0
};
let cfg=load();

function load(){
  try{ const x=JSON.parse(localStorage.getItem(KEY)||'null'); if(x) return merge(DEFAULT,x); }catch(e){}
  return JSON.parse(JSON.stringify(DEFAULT));
}
function merge(b,o){
  const r=JSON.parse(JSON.stringify(b));
  Object.keys(o||{}).forEach(k=>{
    if(r[k]&&typeof r[k]==='object'&&!Array.isArray(r[k])&&o[k]&&typeof o[k]==='object') r[k]=Object.assign(r[k],o[k]); else r[k]=o[k];
  });
  return r;
}
function save(){
  cfg.updated=Date.now();
  localStorage.setItem(KEY,JSON.stringify(cfg));
  const s=$('saved'); s.classList.add('on'); clearTimeout(save._t); save._t=setTimeout(()=>s.classList.remove('on'),1400);
  refresh();
}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove('show'),1800);}
const ini=n=>((n||'?').trim()[0]||'?').toUpperCase();
const rid=()=>String(30000000+((Math.random()*9999999)|0));

/* ---------- login ---------- */
async function sha(t){
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
let fails=+localStorage.getItem('rvdev_fail')||0, lockUntil=+localStorage.getItem('rvdev_lock')||0;
async function tryLogin(){
  const now=Date.now();
  if(now<lockUntil){ $('lmsg').textContent='Terkunci '+Math.ceil((lockUntil-now)/1000)+' dtk'; return; }
  const pin=($('pin').value||'').trim();
  if(!pin) return;
  const h=await sha('rvdev::'+pin);
  if(h===PIN_HASH){
    fails=0; localStorage.setItem('rvdev_fail','0');
    sessionStorage.setItem(SESS,'1'); enter();
  }else{
    fails++; localStorage.setItem('rvdev_fail',String(fails));
    $('lmsg').textContent='PIN salah ('+fails+')';
    if(fails>=5){ lockUntil=Date.now()+60000*Math.min(30,fails-4); localStorage.setItem('rvdev_lock',String(lockUntil)); $('lmsg').textContent='Terlalu banyak percobaan. Terkunci sementara.'; }
    $('pin').value='';
  }
}
function enter(){ $('login').classList.add('hidden'); $('shell').classList.remove('hidden'); refresh(); }
$('btnLogin').onclick=tryLogin;
$('pin').addEventListener('keydown',e=>{ if(e.key==='Enter') tryLogin(); });
$('btnLogout').onclick=()=>{ sessionStorage.removeItem(SESS); location.reload(); };
if(sessionStorage.getItem(SESS)==='1') enter();

/* ---------- navigasi ---------- */
const titles={dash:'Dashboard',users:'Pengguna',vip:'VIP',frames:'Bingkai',staff:'Admin & Manager',banner:'Banner',app:'Aplikasi',publish:'Publikasi'};
document.querySelectorAll('.nv[data-p]').forEach(b=>b.onclick=()=>{
  const p=b.dataset.p;
  document.querySelectorAll('.nv[data-p]').forEach(x=>x.classList.toggle('active',x===b));
  document.querySelectorAll('.pg').forEach(x=>x.classList.toggle('show',x.id==='pg-'+p));
  $('ptitle').textContent=titles[p]||p;
  $('side').classList.remove('open');
  refresh();
});
$('btnMenu').onclick=()=>$('side').classList.toggle('open');

/* ---------- render ---------- */
function userById(id){ return cfg.users.find(u=>u.id===id); }
function refresh(){
  // dashboard
  $('dUsers').textContent=cfg.users.length;
  $('dVip').textContent=cfg.users.filter(u=>u.vip).length;
  $('dStaff').textContent=cfg.admins.length;
  $('dBanner').textContent=cfg.banners.filter(b=>b.aktif!==false).length;
  $('dVer').textContent=cfg.app.versi;
  $('dMaint').textContent=cfg.app.maintenance?'AKTIF':'mati';
  $('dMax').textContent=cfg.app.maxPeserta;
  $('dLast').textContent=cfg.updated?new Date(cfg.updated).toLocaleString('id-ID'):'belum pernah';

  // opsi bingkai
  const sel=$('uFrame'); const cur=sel.value;
  sel.innerHTML='<option value="">Tanpa bingkai</option>'+cfg.frames.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.nama)+'</option>').join('');
  sel.value=cur;

  // pengguna
  $('uCount').textContent='('+cfg.users.length+')';
  $('uList').innerHTML=cfg.users.length?cfg.users.map(u=>
    '<div class="item"><div class="av">'+esc(ini(u.nama))+'</div><div class="tx"><b>'+esc(u.nama||'-')+'</b><span>ID '+esc(u.id)+' · '+esc(u.coin||0)+' coin'+(u.frame?' · bingkai':'')+'</span></div>'+
    (u.vip?'<span class="chip">'+esc(u.vip===true?'VIP':u.vip)+'</span>':'')+
    (u.role&&u.role!=='user'?'<span class="chip pink">'+esc(u.role)+'</span>':'')+
    '<button class="x" data-del-u="'+esc(u.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada pengguna.</div>';

  // VIP
  const vips=cfg.users.filter(u=>u.vip);
  $('vList').innerHTML=vips.length?vips.map(u=>{
    const sisa=u.vipUntil?Math.max(0,Math.ceil((u.vipUntil-Date.now())/86400000)):null;
    return '<div class="item"><div class="av">'+esc(ini(u.nama))+'</div><div class="tx"><b>'+esc(u.nama)+'</b><span>ID '+esc(u.id)+(sisa!=null?' · sisa '+sisa+' hari':'')+'</span></div><span class="chip">'+esc(u.vip===true?'VIP':u.vip)+'</span><button class="x" data-del-v="'+esc(u.id)+'">&#10005;</button></div>';
  }).join(''):'<div class="empty">Belum ada VIP aktif.</div>';

  // bingkai
  $('fList').innerHTML=cfg.frames.length?cfg.frames.map(f=>
    '<div class="item"><span class="sw" style="background:'+esc(f.warna)+'"></span><div class="tx"><b>'+esc(f.nama)+'</b><span>'+esc(f.harga||0)+' coin</span></div><button class="x" data-del-f="'+esc(f.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada bingkai.</div>';

  // staf
  $('aList').innerHTML=cfg.admins.length?cfg.admins.map(a=>
    '<div class="item"><div class="av">'+esc(ini(a.nama))+'</div><div class="tx"><b>'+esc(a.nama)+'</b><span>ID '+esc(a.id||'-')+'</span></div><span class="chip pink">'+esc(a.role)+'</span><button class="x" data-del-a="'+esc(a.uid)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada staf.</div>';

  // banner
  $('bList').innerHTML=cfg.banners.length?cfg.banners.map(b=>
    '<div class="item"><img class="bthumb" src="'+esc(b.img)+'" alt=""><div class="tx"><b>'+esc(b.judul||'Banner')+'</b><span>'+(b.aktif!==false?'aktif':'nonaktif')+'</span></div>'+
    '<button class="x" style="background:rgba(245,192,90,.2);color:#ffe9a8" data-tg-b="'+esc(b.uid)+'">&#8645;</button><button class="x" data-del-b="'+esc(b.uid)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada banner.</div>';

  // app
  if(document.activeElement.id!=='sVer'){
    $('sVer').value=cfg.app.versi; $('sMax').value=cfg.app.maxPeserta;
    $('sChat').checked=!!cfg.app.fiturChat; $('sRiw').checked=!!cfg.app.fiturRiwayat;
    $('sMaint').checked=!!cfg.app.maintenance; $('sMsg').value=cfg.app.pesanMaintenance||'';
  }
  // publikasi
  $('jsonOut').value=exportJSON();
}
function exportJSON(){
  const o=JSON.parse(JSON.stringify(cfg)); delete o.updated;
  return JSON.stringify(o,null,2);
}

/* ---------- delegasi hapus ---------- */
document.addEventListener('click',e=>{
  const t=e.target.closest('button'); if(!t) return;
  const d=t.dataset;
  if(d.delU){ cfg.users=cfg.users.filter(u=>u.id!==d.delU); save(); toast('Pengguna dihapus'); }
  if(d.delV){ const u=userById(d.delV); if(u){ u.vip=false; delete u.vipUntil; } save(); toast('VIP dicabut'); }
  if(d.delF){ cfg.frames=cfg.frames.filter(f=>f.id!==d.delF); cfg.users.forEach(u=>{ if(u.frame===d.delF) u.frame=''; }); save(); toast('Bingkai dihapus'); }
  if(d.delA){ cfg.admins=cfg.admins.filter(a=>a.uid!==d.delA); save(); toast('Staf dihapus'); }
  if(d.delB){ cfg.banners=cfg.banners.filter(b=>b.uid!==d.delB); save(); toast('Banner dihapus'); }
  if(d.tgB){ const b=cfg.banners.find(x=>x.uid===d.tgB); if(b) b.aktif=(b.aktif===false); save(); }
});

/* ---------- pengguna ---------- */
$('btnUserSave').onclick=()=>{
  const id=($('uId').value||'').trim()||rid();
  const nama=($('uNama').value||'').trim()||'Tamu';
  let u=userById(id);
  if(!u){ u={id}; cfg.users.push(u); }
  u.nama=nama; u.coin=Math.max(0,+$('uCoin').value||0); u.role=$('uRole').value; u.frame=$('uFrame').value;
  u.vip=$('uVip').checked?(u.vip||'VIP'):false;
  save(); toast('Pengguna disimpan');
  ['uId','uNama','uCoin'].forEach(k=>$(k).value=''); $('uVip').checked=false;
};
$('btnImportSeen').onclick=()=>{
  let seen=[]; try{ seen=JSON.parse(localStorage.getItem(SEEN)||'[]'); }catch(e){}
  let n=0;
  seen.forEach(s=>{ if(!userById(s.id)){ cfg.users.push({id:s.id,nama:s.nama,coin:0,role:'user',vip:false,frame:''}); n++; } });
  save(); toast(n?(n+' pengguna diimpor'):'Tidak ada pengguna baru');
};

/* ---------- VIP ---------- */
$('btnVipSave').onclick=()=>{
  const id=($('vId').value||'').trim();
  const u=userById(id);
  if(!u){ toast('ID tidak ada di daftar pengguna'); return; }
  u.vip=$('vLevel').value;
  const hari=+$('vHari').value||30; u.vipUntil=Date.now()+hari*86400000;
  save(); toast(u.vip+' aktif '+hari+' hari'); $('vId').value='';
};

/* ---------- bingkai ---------- */
$('btnFrameSave').onclick=()=>{
  const nama=($('fNama').value||'').trim(); if(!nama){ toast('Isi nama bingkai'); return; }
  cfg.frames.push({id:'f'+Date.now().toString(36),nama,harga:Math.max(0,+$('fHarga').value||0),warna:$('fWarna').value});
  save(); toast('Bingkai ditambahkan'); $('fNama').value=''; $('fHarga').value='';
};

/* ---------- staf ---------- */
$('btnStaffSave').onclick=()=>{
  const nama=($('aNama').value||'').trim(); if(!nama){ toast('Isi nama'); return; }
  cfg.admins.push({uid:'a'+Date.now().toString(36),nama,id:($('aId').value||'').trim(),role:$('aRole').value});
  const id=($('aId').value||'').trim(); const u=id&&userById(id); if(u) u.role=$('aRole').value;
  save(); toast('Staf ditambahkan'); $('aNama').value=''; $('aId').value='';
};

/* ---------- banner 1:3 ---------- */
let bData='';
$('bFile').onchange=e=>{
  const f=e.target.files&&e.target.files[0]; if(!f) return;
  const fr=new FileReader();
  fr.onload=()=>{
    const im=new Image();
    im.onload=()=>{
      const W=1200,H=400, ratio=W/H;
      let sw=im.width, sh=im.width/ratio;
      if(sh>im.height){ sh=im.height; sw=im.height*ratio; }
      const sx=(im.width-sw)/2, sy=(im.height-sh)/2;
      const c=document.createElement('canvas'); c.width=W; c.height=H;
      c.getContext('2d').drawImage(im,sx,sy,sw,sh,0,0,W,H);
      bData=c.toDataURL('image/jpeg',.82);
      $('bPrev').innerHTML='<img src="'+bData+'">'; $('bPrev').classList.remove('hidden');
      $('bDropTxt').textContent='Dipotong otomatis 1:3 (1200x400)';
    };
    im.src=fr.result;
  };
  fr.readAsDataURL(f);
};
$('btnBannerSave').onclick=()=>{
  if(!bData){ toast('Pilih gambar dulu'); return; }
  cfg.banners.push({uid:'b'+Date.now().toString(36),judul:($('bJudul').value||'').trim(),link:($('bLink').value||'').trim(),img:bData,aktif:true});
  try{ save(); }catch(e){ cfg.banners.pop(); toast('Gambar terlalu besar untuk penyimpanan lokal'); return; }
  toast('Banner disimpan'); bData=''; $('bPrev').classList.add('hidden'); $('bJudul').value=''; $('bLink').value=''; $('bFile').value='';
  $('bDropTxt').textContent='Pilih gambar (otomatis dipotong rasio 1:3)';
};

/* ---------- aplikasi ---------- */
$('btnAppSave').onclick=()=>{
  cfg.app.versi=($('sVer').value||'1.0.0').trim();
  cfg.app.maxPeserta=Math.min(12,Math.max(2,+$('sMax').value||8));
  cfg.app.fiturChat=$('sChat').checked; cfg.app.fiturRiwayat=$('sRiw').checked;
  cfg.app.maintenance=$('sMaint').checked; cfg.app.pesanMaintenance=($('sMsg').value||'').trim();
  save(); toast('Pengaturan disimpan');
};
$('btnReset').onclick=()=>{
  if(!confirm('Hapus semua data panel di perangkat ini?')) return;
  localStorage.removeItem(KEY); cfg=load(); save(); toast('Data direset');
};

/* ---------- publikasi ---------- */
$('btnDownload').onclick=()=>{
  const blob=new Blob([exportJSON()],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='config.json'; document.body.appendChild(a); a.click(); a.remove();
  toast('config.json diunduh');
};
$('btnCopy').onclick=()=>{
  const t=exportJSON();
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>toast('JSON disalin')).catch(()=>toast('Gagal menyalin'));
  else{ $('jsonOut').select(); document.execCommand('copy'); toast('JSON disalin'); }
};
$('btnImport').onclick=()=>{
  try{
    const o=JSON.parse($('jsonIn').value);
    cfg=merge(DEFAULT,o); save(); toast('Konfigurasi diimpor'); $('jsonIn').value='';
  }catch(e){ toast('JSON tidak valid'); }
};
})();
