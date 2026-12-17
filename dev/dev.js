'use strict';
(function(){
const $=id=>document.getElementById(id);
const PIN_HASH='682ecbc50bddc3523bb41efe77bbbee9659e3f2cdfdd8a37c1b2428e3e44f4a8';
const KEY='rvdev_cfg', SEEN='rvdev_seen', SESS='rvdev_sess';
const DEFAULT={
  app:{nama:'RAPS VOICE',versi:'1.0.0',maintenance:false,pesanMaintenance:'Sedang perawatan, coba lagi nanti.',maxPeserta:8,fiturChat:true,fiturRiwayat:true},
  banners:[],frames:[],tags:[],idcantik:[],gives:[],games:[],
  staff:[],users:[],banned:[],coinLog:[],
  cashback:{aktif:false,persen:10,min:100,max:5000,fx:''},
  updated:0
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
  // migrasi data lama
  if(o&&o.admins&&!(o.staff&&o.staff.length)){ r.staff=o.admins.map(a=>({uid:a.uid,nama:a.nama,id:a.id,role:a.role==='seller'?'manager':a.role})); }
  return r;
}
function save(){
  cfg.updated=Date.now();
  try{ localStorage.setItem(KEY,JSON.stringify(cfg)); }catch(e){ toast('Penyimpanan penuh'); return false; }
  const s=$('saved'); s.classList.add('on'); clearTimeout(save._t); save._t=setTimeout(()=>s.classList.remove('on'),1400);
  refresh(); return true;
}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove('show'),1900);}
const ini=n=>((n||'?').trim()[0]||'?').toUpperCase();
const rid=()=>String(30000000+((Math.random()*9999999)|0));
const uid=p=>p+Date.now().toString(36)+((Math.random()*999)|0);
const num=v=>Math.max(0,+v||0);
const isHttp=u=>/^https?:\/\/.+/i.test(u||'');
const isSvga=u=>/\.svga(\?|#|$)/i.test(u||'');

/* ---------- login ---------- */
const PIN_PLAIN='1933';
async function sha(t){
  if(!(window.crypto&&window.crypto.subtle)) return 'plain:'+t;
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
let fails=0, lockUntil=0;
try{ localStorage.removeItem('rvdev_fail'); lockUntil=+localStorage.getItem('rvdev_lock')||0; }catch(e){}
const store={get(k){try{return localStorage.getItem(k);}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}},del(k){try{localStorage.removeItem(k);}catch(e){}}};
async function tryLogin(){
  const now=Date.now();
  if(now<lockUntil){ $('lmsg').textContent='Terkunci '+Math.ceil((lockUntil-now)/1000)+' dtk'; return; }
  const pin=($('pin').value||'').trim(); if(!pin) return;
  let h='';
  try{ h=await sha('rvdev::'+pin); }catch(e){ h='plain:rvdev::'+pin; }
  if(h===PIN_HASH || (h==='plain:rvdev::'+pin && pin===PIN_PLAIN)){ fails=0; store.set('rvdev_fail','0'); try{sessionStorage.setItem(SESS,'1');}catch(e){} enter(); }
  else{
    fails++; store.set('rvdev_fail',String(fails)); $('lmsg').textContent='PIN salah ('+fails+')';
    if(fails>=5){ lockUntil=Date.now()+60000*Math.min(30,fails-4); store.set('rvdev_lock',String(lockUntil)); $('lmsg').textContent='Terlalu banyak percobaan. Terkunci sementara.'; }
    $('pin').value='';
  }
}
function enter(){ $('login').classList.add('hidden'); $('shell').classList.remove('hidden'); refresh(); }
$('btnLogin').onclick=tryLogin;
$('pin').addEventListener('keydown',e=>{ if(e.key==='Enter') tryLogin(); });
$('btnLogout').onclick=()=>{ try{sessionStorage.removeItem(SESS);}catch(e){} location.reload(); };
const lv=document.getElementById('lver'); if(lv) lv.textContent='v8';
document.addEventListener('DOMContentLoaded',()=>{ if(!$('btnLogin').onclick) $('btnLogin').onclick=tryLogin; });
if(sessionStorage.getItem(SESS)==='1') enter();

/* ---------- navigasi ---------- */
const titles={dash:'Dashboard',aset:'Aset',give:'Give',mgmt:'Manajemen',coin:'Coin',banner:'Banner',game:'Game',toko:'Toko',app:'Aplikasi',publish:'Publikasi'};
document.querySelectorAll('.nv[data-p]').forEach(b=>b.onclick=()=>{
  const p=b.dataset.p;
  document.querySelectorAll('.nv[data-p]').forEach(x=>x.classList.toggle('active',x===b));
  document.querySelectorAll('.pg').forEach(x=>x.classList.toggle('show',x.id==='pg-'+p));
  $('ptitle').textContent=titles[p]||p; $('side').classList.remove('open'); refresh(); if(p==='toko') tkLoad();
});
$('btnMenu').onclick=()=>$('side').classList.toggle('open');
document.querySelectorAll('.tabs').forEach(g=>{
  g.querySelectorAll('.tb').forEach(b=>b.onclick=()=>{
    const grp=g.dataset.group;
    g.querySelectorAll('.tb').forEach(x=>x.classList.toggle('active',x===b));
    document.querySelectorAll('[id^="'+grp+'-"]').forEach(x=>{ if(x.classList.contains('sub')) x.classList.toggle('show',x.id===grp+'-'+b.dataset.t); });
  });
});


/* ---------- TOKO: sinkron panel ke aplikasi ---------- */
const TK_API='https://superagent-74f44334.base44.app/functions/rapsVoiceApi';
const TK_PIN=PIN_PLAIN;
let TK_ITEMS=[], TK_USERS=[];
async function tkApi(body){
  const r=await fetch(TK_API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({pin:TK_PIN},body))});
  return await r.json();
}
function tkKatalog(){
  const out=[];
  [30,90,365].forEach((h,i)=>out.push({itemId:'vip'+h,nama:'VIP '+h+' Hari',jenis:'vip',harga:[10000,27000,90000][i],durasi:h,keterangan:'Badge VIP di profil dan room',urutan:i+1}));
  (cfg.frames||[]).forEach((f,i)=>out.push({itemId:'frame_'+f.id,nama:f.nama,jenis:'frame',harga:num(f.harga),durasi:num(f.hari),url:f.url,keterangan:f.hari?f.hari+' hari':'permanen',urutan:10+i}));
  (cfg.tags||[]).forEach((t,i)=>out.push({itemId:'tag_'+t.id,nama:t.nama,jenis:'tag',harga:num(t.harga||0),durasi:0,url:t.url,keterangan:t.pasang?('untuk '+t.pasang):'tag resmi',urutan:50+i}));
  (cfg.idcantik||[]).forEach((x,i)=>out.push({itemId:'idc_'+x.id,nama:'ID Cantik '+x.nomor,jenis:'idcantik',harga:num(x.harga),durasi:0,warna:'#ffd36e',keterangan:x.kat||'Unique ID',urutan:90+i}));
  return out;
}
function tkRenderItems(){
  const box=$('tkList'); if(!box) return;
  box.innerHTML=TK_ITEMS.length?TK_ITEMS.map(it=>'<div class="item"><div class="av" style="font-size:10px">'+esc((it.jenis||'').slice(0,3).toUpperCase())+'</div><div class="tx"><b>'+esc(it.nama)+'</b><span>'+esc(it.jenis)+' · '+num(it.harga).toLocaleString('id-ID')+' coin'+(it.durasi?' · '+it.durasi+' hari':'')+'</span></div><span class="chip '+(it.aktif?'green':'pink')+'">'+(it.aktif?'aktif':'nonaktif')+'</span><button class="x" data-tkdel="'+esc(it.itemId)+'">&#10005;</button></div>').join(''):'<div class="empty">Toko masih kosong. Klik kirim katalog.</div>';
  box.querySelectorAll('[data-tkdel]').forEach(b=>b.onclick=async()=>{
    const sisa=TK_ITEMS.filter(x=>x.itemId!==b.dataset.tkdel);
    const j=await tkApi({action:'panelPublish',items:sisa});
    if(j.ok){ TK_ITEMS=j.items||[]; tkRenderItems(); tkFillSelect(); toast('Item dihapus dari toko'); } else toast('Gagal: '+(j.error||''));
  });
  tkFillSelect();
}
function tkFillSelect(){
  const sel=$('tkItem'); if(!sel) return;
  sel.innerHTML='<option value="">- pilih item untuk dikirim -</option>'+TK_ITEMS.map(i=>'<option value="'+esc(i.itemId)+'">'+esc(i.nama)+'</option>').join('');
}
function tkRenderUsers(){
  const box=$('tkUsers'); if(!box) return;
  const q=(($('tkCari')&&$('tkCari').value)||'').toLowerCase();
  const list=TK_USERS.filter(u=>!q||(u.nama||'').toLowerCase().includes(q)||String(u.uid).toLowerCase().includes(q));
  const ROLES=[['user','User'],['admin','Admin'],['owner','Owner']];
  box.innerHTML=list.length?list.map(u=>{
    const role=u.role||'user';
    const chip='<span class="role-chip '+role+'">'+role.toUpperCase()+'</span>';
    const sel='<select class="role-sel" data-role-for="'+esc(u.uid)+'">'+ROLES.map(r=>'<option value="'+r[0]+'"'+(role===r[0]?' selected':'')+'>'+r[1]+'</option>').join('')+'</select>';
    return '<div class="item"><div class="av">'+esc(ini(u.nama))+'</div><div class="tx"><b>'+esc(u.nama)+' '+chip+'</b><span>'+esc(u.uid)+' · '+(u.ransel||[]).length+' item ransel</span></div><span class="chip green">'+num(u.coin).toLocaleString('id-ID')+' coin</span>'+sel+'<button class="x" data-tkpick="'+esc(u.uid)+'">&#9998;</button></div>';
  }).join(''):'<div class="empty">Belum ada akun yang masuk.</div>';
  box.querySelectorAll('[data-tkpick]').forEach(b=>b.onclick=()=>{ $('tkUid').value=b.dataset.tkpick; toast('Akun dipilih'); });
  box.querySelectorAll('[data-role-for]').forEach(s=>s.onchange=async()=>{
    const uidv=s.dataset.roleFor, role=s.value;
    const j=await tkApi({action:'panelRole',uid:uidv,role});
    if(j.ok){ toast('Peran '+role+' tersimpan'); tkLoad(); }
    else toast('Gagal: '+(j.error||''));
  });
}
async function tkLoad(){
  const a=await tkApi({action:'panelUsers'});
  if(a.ok){ TK_USERS=a.users||[]; tkRenderUsers(); } else toast('Gagal memuat akun: '+(a.error||''));
  const c=await tkApi({action:'catalog'});
  if(c.ok) TK_ITEMS=c.items||[];
  tkRenderItems();
}
if($('btnTokoKirim')) $('btnTokoKirim').onclick=async()=>{
  const items=tkKatalog();
  if(!items.length){ toast('Belum ada aset di panel'); return; }
  const j=await tkApi({action:'panelPublish',items});
  if(j.ok){ TK_ITEMS=j.items||[]; tkRenderItems(); toast('Katalog terkirim ke toko ('+items.length+' item)'); }
  else toast('Gagal: '+(j.error||''));
};
if($('btnTokoMuat')) $('btnTokoMuat').onclick=()=>{ tkLoad(); toast('Memuat data toko'); };
if($('tkCari')) $('tkCari').oninput=tkRenderUsers;
if($('btnTkCoin')) $('btnTkCoin').onclick=async()=>{
  const uidv=($('tkUid').value||'').trim(), jml=+$('tkJml').value||0;
  if(!uidv||!jml){ toast('Isi ID akun dan jumlah koin'); return; }
  const j=await tkApi({action:'panelCoin',uid:uidv,jumlah:jml});
  if(j.ok){ toast('Koin akun sekarang '+num(j.account.coin).toLocaleString('id-ID')); $('tkJml').value=''; tkLoad(); }
  else toast('Gagal: '+(j.error||''));
};
if($('btnTkGrant')) $('btnTkGrant').onclick=async()=>{
  const uidv=($('tkUid').value||'').trim(), it=$('tkItem').value;
  if(!uidv||!it){ toast('Isi ID akun dan pilih item'); return; }
  const j=await tkApi({action:'panelGrant',uid:uidv,itemId:it});
  if(j.ok){ toast('Item masuk ke ransel akun'); tkLoad(); }
  else toast('Gagal: '+(j.error||''));
};

/* ---------- util data ---------- */
const userById=id=>cfg.users.find(u=>u.id===id);
const isBanned=id=>cfg.banned.some(b=>b.id===id&&(!b.until||b.until>Date.now()));
function ensureUser(id,nama){ let u=userById(id); if(!u){ u={id,nama:nama||'Tamu',coin:0,role:'user',vip:false,frame:'',tag:'',idc:''}; cfg.users.push(u); } return u; }
const ROLE_LABEL={manager:'Manager',admin:'Admin',bd:'BD',agency:'Agency'};

/* ---------- pratinjau SVGA / gambar ---------- */
let svgaLibPromise=null;
function loadSvgaLib(){
  if(window.SVGA) return Promise.resolve();
  if(svgaLibPromise) return svgaLibPromise;
  svgaLibPromise=new Promise((res,rej)=>{
    const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.1/build/svga.min.js';
    s.onload=res; s.onerror=()=>rej(new Error('lib')); document.head.appendChild(s);
  });
  return svgaLibPromise;
}
async function preview(box,url){
  if(!isHttp(url)){ box.innerHTML='<span>Link harus diawali https://</span>'; return false; }
  box.innerHTML='<span>Memuat...</span>';
  if(isSvga(url)){
    try{
      await loadSvgaLib();
      box.innerHTML='<div class="pl"></div>';
      const player=new SVGA.Player(box.querySelector('.pl')); const parser=new SVGA.Parser();
      return await new Promise(ok=>{
        parser.load(url,v=>{ player.loops=0; player.setVideoItem(v); player.startAnimation(); ok(true); },()=>{ box.innerHTML='<span>Gagal memuat SVGA (cek link/CORS)</span>'; ok(false); });
      });
    }catch(e){ box.innerHTML='<span>Pustaka SVGA gagal dimuat</span>'; return false; }
  }
  return await new Promise(ok=>{
    const im=new Image(); im.onload=()=>{ box.innerHTML=''; box.appendChild(im); ok(true); };
    im.onerror=()=>{ box.innerHTML='<span>Gambar gagal dimuat</span>'; ok(false); }; im.src=url;
  });
}
function thumb(url){ return isSvga(url)?'<div class="pv">SVGA</div>':'<div class="pv"><img src="'+esc(url)+'" alt="" onerror="this.remove()"></div>'; }

/* ---------- render ---------- */
function refresh(){
  const totalCoin=cfg.users.reduce((a,u)=>a+(u.coin||0),0);
  $('dUsers').textContent=cfg.users.length;
  $('dBan').textContent=cfg.banned.filter(b=>!b.until||b.until>Date.now()).length;
  $('dVip').textContent=cfg.users.filter(u=>u.vip).length;
  $('dCoin').textContent=totalCoin.toLocaleString('id-ID');
  renderCek(); renderBan(); renderVip(); renderFrames(); renderTags(); renderIdc();
  renderGives(); renderStaff(); renderCoin(); renderBanners(); renderGames(); renderApp();
  $('jsonOut').value=exportJSON();
}
function userRow(u,extra){
  const ban=isBanned(u.id);
  return '<div class="item"><div class="av">'+esc(ini(u.nama))+'</div><div class="tx"><b>'+esc(u.nama||'-')+'</b><span>ID '+esc(u.id)+' · '+(u.coin||0).toLocaleString('id-ID')+' coin</span></div>'+
    (u.vip?'<span class="chip">'+esc(u.vip===true?'VIP':u.vip)+'</span>':'')+
    (u.role&&u.role!=='user'?'<span class="chip pink">'+esc(ROLE_LABEL[u.role]||u.role)+'</span>':'')+
    (ban?'<span class="chip red">BAND</span>':'')+(extra||'')+'</div>';
}
function renderCek(){
  const q=($('cQ').value||'').trim().toLowerCase();
  const r=cfg.users.filter(u=>!q||String(u.id).includes(q)||(u.nama||'').toLowerCase().includes(q)).slice(0,60);
  $('cRes').innerHTML=r.length?r.map(u=>{
    const fr=cfg.frames.find(f=>f.id===u.frame), tg=cfg.tags.find(t=>t.id===u.tag);
    return userRow(u,'<button class="mini" data-det="'+esc(u.id)+'">Detail</button><button class="x" data-del-u="'+esc(u.id)+'">&#10005;</button>')+
      '<div class="det hidden" id="det-'+esc(u.id)+'">Frame: '+esc(fr?fr.nama:'-')+' · Tag: '+esc(tg?tg.nama:'-')+' · ID cantik: '+esc(u.idc||'-')+(u.vipUntil?' · VIP sisa '+Math.max(0,Math.ceil((u.vipUntil-Date.now())/86400000))+' hari':'')+'</div>';
  }).join(''):'<div class="empty">Tidak ada pengguna.</div>';
}
function renderBan(){
  const act=cfg.banned.filter(b=>!b.until||b.until>Date.now());
  $('bnList').innerHTML=act.length?act.map(b=>{
    const u=userById(b.id)||{nama:'-',id:b.id};
    return '<div class="item"><div class="av">'+esc(ini(u.nama))+'</div><div class="tx"><b>'+esc(u.nama)+'</b><span>ID '+esc(b.id)+' · '+esc(b.alasan||'tanpa alasan')+' · '+(b.until?'sampai '+new Date(b.until).toLocaleDateString('id-ID'):'permanen')+'</span></div><button class="mini" data-unban="'+esc(b.id)+'">Buka</button></div>';
  }).join(''):'<div class="empty">Tidak ada user diblokir.</div>';
}
function renderVip(){
  const v=cfg.users.filter(u=>u.vip);
  $('vList').innerHTML=v.length?v.map(u=>{
    const sisa=u.vipUntil?Math.max(0,Math.ceil((u.vipUntil-Date.now())/86400000)):null;
    return '<div class="item"><div class="av">'+esc(ini(u.nama))+'</div><div class="tx"><b>'+esc(u.nama)+'</b><span>ID '+esc(u.id)+(sisa!=null?' · sisa '+sisa+' hari':'')+'</span></div><span class="chip">'+esc(u.vip===true?'VIP':u.vip)+'</span><button class="x" data-del-v="'+esc(u.id)+'">&#10005;</button></div>';
  }).join(''):'<div class="empty">Belum ada VIP aktif.</div>';
}
function renderFrames(){
  $('fList').innerHTML=cfg.frames.length?cfg.frames.map(f=>'<div class="item">'+thumb(f.url)+'<div class="tx"><b>'+esc(f.nama)+'</b><span>'+num(f.harga)+' coin · '+(f.hari?f.hari+' hari':'selamanya')+'</span></div><button class="x" data-del-f="'+esc(f.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada frame.</div>';
}
function renderTags(){
  $('tList').innerHTML=cfg.tags.length?cfg.tags.map(t=>'<div class="item">'+thumb(t.url)+'<div class="tx"><b>'+esc(t.nama)+'</b><span>'+(isSvga(t.url)?'SVGA':'gambar')+(t.pasang?' · terpasang ke '+esc(t.pasang):'')+'</span></div><button class="x" data-del-t="'+esc(t.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada tag official.</div>';
}
function renderIdc(){
  $('iList').innerHTML=cfg.idcantik.length?cfg.idcantik.map(i=>'<div class="item"><div class="av" style="font-size:11px">ID</div><div class="tx"><b style="letter-spacing:2px">'+esc(i.nomor)+'</b><span>'+esc(i.kat)+' · '+num(i.harga).toLocaleString('id-ID')+' coin'+(i.milik?' · milik '+esc(i.milik):' · tersedia')+'</span></div><button class="x" data-del-i="'+esc(i.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada ID cantik.</div>';
}
function renderGives(){
  $('gList').innerHTML=cfg.gives.length?cfg.gives.map(g=>'<div class="item">'+(g.url?thumb(g.url):'<div class="pv">&#127873;</div>')+'<div class="tx"><b>'+esc(g.nama)+'</b><span>'+num(g.harga)+' coin</span></div><button class="x" data-del-g="'+esc(g.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada hadiah.</div>';
  const c=cfg.cashback;
  if(document.activeElement&&!/^cb/.test(document.activeElement.id||'')){
    $('cbOn').checked=!!c.aktif; $('cbPct').value=c.persen; $('cbMin').value=c.min; $('cbMax').value=c.max; $('cbFx').value=c.fx||'';
  }
}
function renderStaff(){
  document.querySelectorAll('.sList').forEach(box=>{
    const r=box.dataset.r; const l=cfg.staff.filter(s=>s.role===r);
    box.innerHTML=l.length?l.map(s=>'<div class="item"><div class="av">'+esc(ini(s.nama))+'</div><div class="tx"><b>'+esc(s.nama)+'</b><span>ID '+esc(s.id||'-')+(s.bd?' · BD '+esc((cfg.staff.find(x=>x.uid===s.bd)||{}).nama||'-'):'')+'</span></div><span class="chip pink">'+esc(ROLE_LABEL[r])+'</span><button class="x" data-del-s="'+esc(s.uid)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada '+ROLE_LABEL[r].toLowerCase()+'.</div>';
  });
  const sel=$('agBd'); const cur=sel.value;
  sel.innerHTML='<option value="">Tanpa BD</option>'+cfg.staff.filter(s=>s.role==='bd').map(s=>'<option value="'+esc(s.uid)+'">'+esc(s.nama)+'</option>').join('');
  sel.value=cur;
}
function renderCoin(){
  const l=cfg.coinLog.slice(-30).reverse();
  $('cnList').innerHTML=l.length?l.map(c=>'<div class="item"><div class="av">'+(c.jml>=0?'+':'&minus;')+'</div><div class="tx"><b>'+(c.jml>=0?'+':'')+c.jml.toLocaleString('id-ID')+' coin</b><span>ID '+esc(c.id)+' · '+esc(c.cat||'-')+' · '+new Date(c.ts).toLocaleString('id-ID')+'</span></div></div>').join(''):'<div class="empty">Belum ada transaksi coin.</div>';
}
function renderBanners(){
  $('bList').innerHTML=cfg.banners.length?cfg.banners.map(b=>'<div class="item"><img class="bthumb" src="'+esc(b.img)+'" alt=""><div class="tx"><b>'+esc(b.judul||'Banner')+'</b><span>'+(b.aktif!==false?'aktif':'nonaktif')+'</span></div><button class="x" style="background:rgba(245,192,90,.2);color:#ffe9a8" data-tg-b="'+esc(b.uid)+'">&#8645;</button><button class="x" data-del-b="'+esc(b.uid)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada banner.</div>';
}
function renderGames(){
  $('gmList').innerHTML=cfg.games.length?cfg.games.map(g=>'<div class="item">'+(g.icon?'<div class="pv"><img src="'+esc(g.icon)+'" alt="" onerror="this.remove()"></div>':'<div class="pv">&#127918;</div>')+'<div class="tx"><b>'+esc(g.nama)+'</b><span>'+esc(g.url)+'</span></div><button class="x" data-del-gm="'+esc(g.id)+'">&#10005;</button></div>').join(''):'<div class="empty">Belum ada game.</div>';
}
function renderApp(){
  if(document.activeElement&&document.activeElement.id!=='sVer'&&!/^s(Max|Msg)$/.test(document.activeElement.id||'')){
    $('sVer').value=cfg.app.versi; $('sMax').value=cfg.app.maxPeserta; $('sChat').checked=!!cfg.app.fiturChat;
    $('sRiw').checked=!!cfg.app.fiturRiwayat; $('sMaint').checked=!!cfg.app.maintenance; $('sMsg').value=cfg.app.pesanMaintenance||'';
  }
}
function exportJSON(){ const o=JSON.parse(JSON.stringify(cfg)); delete o.updated; return JSON.stringify(o,null,2); }

/* ---------- hapus & aksi kecil ---------- */
document.addEventListener('click',e=>{
  const t=e.target.closest('button'); if(!t) return; const d=t.dataset;
  if(d.det){ const el=document.getElementById('det-'+d.det); if(el) el.classList.toggle('hidden'); return; }
  if(d.delU){ cfg.users=cfg.users.filter(u=>u.id!==d.delU); save(); toast('Pengguna dihapus'); }
  if(d.delV){ const u=userById(d.delV); if(u){ u.vip=false; delete u.vipUntil; } save(); toast('VIP dicabut'); }
  if(d.delF){ cfg.frames=cfg.frames.filter(f=>f.id!==d.delF); cfg.users.forEach(u=>{ if(u.frame===d.delF) u.frame=''; }); save(); toast('Frame dihapus'); }
  if(d.delT){ cfg.tags=cfg.tags.filter(x=>x.id!==d.delT); cfg.users.forEach(u=>{ if(u.tag===d.delT) u.tag=''; }); save(); toast('Tag dihapus'); }
  if(d.delI){ cfg.idcantik=cfg.idcantik.filter(x=>x.id!==d.delI); save(); toast('ID cantik dihapus'); }
  if(d.delG){ cfg.gives=cfg.gives.filter(x=>x.id!==d.delG); save(); toast('Give dihapus'); }
  if(d.delS){ const s=cfg.staff.find(x=>x.uid===d.delS); if(s&&s.id){ const u=userById(s.id); if(u&&u.role===s.role) u.role='user'; } cfg.staff=cfg.staff.filter(x=>x.uid!==d.delS); save(); toast('Dihapus'); }
  if(d.delB){ cfg.banners=cfg.banners.filter(b=>b.uid!==d.delB); save(); toast('Banner dihapus'); }
  if(d.tgB){ const b=cfg.banners.find(x=>x.uid===d.tgB); if(b) b.aktif=(b.aktif===false); save(); }
  if(d.delGm){ cfg.games=cfg.games.filter(x=>x.id!==d.delGm); save(); toast('Game dihapus'); }
  if(d.unban){ cfg.banned=cfg.banned.filter(b=>b.id!==d.unban); save(); toast('Blokir dibuka'); }
});
$('cQ').addEventListener('input',renderCek);

/* ---------- 1. dashboard ---------- */
$('btnUserSave').onclick=()=>{
  const id=($('uId').value||'').trim()||rid(); const nama=($('uNama').value||'').trim()||'Tamu';
  const u=ensureUser(id,nama); u.nama=nama; save(); toast('Pengguna disimpan'); $('uId').value=''; $('uNama').value='';
};
$('btnImportSeen').onclick=()=>{
  let seen=[]; try{ seen=JSON.parse(localStorage.getItem(SEEN)||'[]'); }catch(e){}
  let n=0; seen.forEach(s=>{ if(!userById(s.id)){ ensureUser(s.id,s.nama); n++; } });
  save(); toast(n?(n+' pengguna diimpor'):'Tidak ada pengguna baru');
};
$('btnBan').onclick=()=>{
  const id=($('bnId').value||'').trim(); if(!id){ toast('Isi ID pengguna'); return; }
  ensureUser(id);
  const hari=+$('bnDur').value||0;
  cfg.banned=cfg.banned.filter(b=>b.id!==id);
  cfg.banned.push({id,alasan:($('bnAlasan').value||'').trim(),until:hari?Date.now()+hari*86400000:0,ts:Date.now()});
  save(); toast('User diband'); $('bnId').value=''; $('bnAlasan').value='';
};

/* ---------- 2. aset ---------- */
$('btnVipSave').onclick=()=>{
  const id=($('vId').value||'').trim(); const u=userById(id);
  if(!u){ toast('ID belum ada di daftar pengguna'); return; }
  u.vip=$('vLevel').value; const hari=+$('vHari').value||30; u.vipUntil=Date.now()+hari*86400000;
  save(); toast(u.vip+' aktif '+hari+' hari'); $('vId').value='';
};
$('btnFramePrev').onclick=()=>preview($('fPrev'),($('fUrl').value||'').trim());
$('btnFrameSave').onclick=()=>{
  const nama=($('fNama').value||'').trim(), url=($('fUrl').value||'').trim();
  if(!nama){ toast('Isi nama frame'); return; }
  if(!isHttp(url)){ toast('Link SVGA harus diawali https://'); return; }
  cfg.frames.push({id:uid('f'),nama,url,harga:num($('fHarga').value),hari:num($('fHari').value)});
  save(); toast('Frame ditambahkan'); ['fNama','fUrl','fHarga','fHari'].forEach(k=>$(k).value=''); $('fPrev').innerHTML='<span>Pratinjau SVGA</span>';
};
$('btnTagPrev').onclick=()=>preview($('tPrev'),($('tUrl').value||'').trim());
$('btnTagSave').onclick=()=>{
  const nama=($('tNama').value||'').trim(), url=($('tUrl').value||'').trim(), pasang=($('tId').value||'').trim();
  if(!nama){ toast('Isi nama tag'); return; }
  if(!isHttp(url)){ toast('Link harus diawali https://'); return; }
  const id=uid('t'); cfg.tags.push({id,nama,url,pasang});
  if(pasang){ const u=ensureUser(pasang); u.tag=id; }
  save(); toast('Tag official ditambahkan'); ['tNama','tUrl','tId'].forEach(k=>$(k).value=''); $('tPrev').innerHTML='<span>Pratinjau</span>';
};
$('btnIdcSave').onclick=()=>{
  const nomor=($('iNomor').value||'').trim();
  if(!/^\d{4,12}$/.test(nomor)){ toast('Nomor 4-12 digit'); return; }
  if(cfg.idcantik.some(i=>i.nomor===nomor)){ toast('Nomor sudah ada'); return; }
  cfg.idcantik.push({id:uid('i'),nomor,harga:num($('iHarga').value),kat:$('iKat').value,milik:''});
  save(); toast('ID cantik ditambahkan'); $('iNomor').value=''; $('iHarga').value='';
};

/* ---------- 3. give ---------- */
$('btnGiveSave').onclick=()=>{
  const nama=($('gNama').value||'').trim(); if(!nama){ toast('Isi nama hadiah'); return; }
  const url=($('gUrl').value||'').trim(); if(url&&!isHttp(url)){ toast('Link harus https://'); return; }
  cfg.gives.push({id:uid('g'),nama,harga:num($('gHarga').value),url});
  save(); toast('Hadiah ditambahkan'); ['gNama','gHarga','gUrl'].forEach(k=>$(k).value='');
};
$('btnCbSave').onclick=()=>{
  const fx=($('cbFx').value||'').trim(); if(fx&&!isHttp(fx)){ toast('Link efek harus https://'); return; }
  cfg.cashback={aktif:$('cbOn').checked,persen:Math.min(100,num($('cbPct').value)),min:num($('cbMin').value),max:num($('cbMax').value),fx};
  save(); toast('Cash back disimpan');
};

/* ---------- 4. manajemen ---------- */
document.querySelectorAll('.btnStaff').forEach(b=>b.onclick=()=>{
  const r=b.dataset.r;
  const nama=(document.querySelector('.sNama[data-r="'+r+'"]').value||'').trim();
  const id=(document.querySelector('.sId[data-r="'+r+'"]').value||'').trim();
  if(!nama){ toast('Isi nama'); return; }
  const item={uid:uid('s'),nama,id,role:r};
  if(r==='agency') item.bd=$('agBd').value||'';
  cfg.staff.push(item);
  if(id){ const u=ensureUser(id,nama); u.role=r; }
  save(); toast(ROLE_LABEL[r]+' ditambahkan');
  document.querySelector('.sNama[data-r="'+r+'"]').value=''; document.querySelector('.sId[data-r="'+r+'"]').value='';
});

/* ---------- 5. coin ---------- */
function coinOp(sign){
  const id=($('cnId').value||'').trim(), jml=num($('cnJml').value);
  if(!id||!jml){ toast('Isi ID dan jumlah'); return; }
  const u=userById(id); if(!u){ toast('ID belum ada di daftar pengguna'); return; }
  if(sign<0&&(u.coin||0)<jml){ toast('Coin tidak cukup'); return; }
  u.coin=(u.coin||0)+sign*jml;
  cfg.coinLog.push({id,jml:sign*jml,cat:($('cnCat').value||'').trim(),ts:Date.now()});
  if(cfg.coinLog.length>300) cfg.coinLog=cfg.coinLog.slice(-300);
  save(); toast((sign>0?'+':'-')+jml+' coin untuk '+u.nama); $('cnJml').value=''; $('cnCat').value='';
}
$('btnCoinAdd').onclick=()=>coinOp(1);
$('btnCoinSub').onclick=()=>coinOp(-1);

/* ---------- 7. banner 1:3 ---------- */
let bData='';
$('bFile').onchange=e=>{
  const f=e.target.files&&e.target.files[0]; if(!f) return;
  const fr=new FileReader();
  fr.onload=()=>{
    const im=new Image();
    im.onload=()=>{
      const W=1200,H=400,ratio=W/H; let sw=im.width, sh=im.width/ratio;
      if(sh>im.height){ sh=im.height; sw=im.height*ratio; }
      const sx=(im.width-sw)/2, sy=(im.height-sh)/2;
      const c=document.createElement('canvas'); c.width=W; c.height=H;
      c.getContext('2d').drawImage(im,sx,sy,sw,sh,0,0,W,H);
      bData=c.toDataURL('image/jpeg',.8);
      $('bPrev').innerHTML='<img src="'+bData+'">'; $('bPrev').classList.remove('hidden');
      $('bDropTxt').textContent='Dipotong otomatis 1:3 (1200x400)';
    };
    im.src=fr.result;
  };
  fr.readAsDataURL(f);
};
$('btnBannerSave').onclick=()=>{
  if(!bData){ toast('Pilih gambar dulu'); return; }
  cfg.banners.push({uid:uid('b'),judul:($('bJudul').value||'').trim(),link:($('bLink').value||'').trim(),img:bData,aktif:true});
  if(!save()){ cfg.banners.pop(); return; }
  toast('Banner disimpan'); bData=''; $('bPrev').classList.add('hidden'); $('bJudul').value=''; $('bLink').value=''; $('bFile').value='';
  $('bDropTxt').textContent='Pilih gambar (otomatis dipotong rasio 1:3)';
};

/* ---------- 8. game ---------- */
$('btnGameSave').onclick=()=>{
  const nama=($('gmNama').value||'').trim(), url=($('gmUrl').value||'').trim(), icon=($('gmIcon').value||'').trim();
  if(!nama){ toast('Isi nama game'); return; }
  if(!isHttp(url)){ toast('Link game harus https://'); return; }
  cfg.games.push({id:uid('gm'),nama,url,icon}); save(); toast('Game ditambahkan'); ['gmNama','gmUrl','gmIcon'].forEach(k=>$(k).value='');
};

/* ---------- aplikasi & publikasi ---------- */
$('btnAppSave').onclick=()=>{
  cfg.app.versi=($('sVer').value||'1.0.0').trim(); cfg.app.maxPeserta=Math.min(12,Math.max(2,+$('sMax').value||8));
  cfg.app.fiturChat=$('sChat').checked; cfg.app.fiturRiwayat=$('sRiw').checked;
  cfg.app.maintenance=$('sMaint').checked; cfg.app.pesanMaintenance=($('sMsg').value||'').trim();
  save(); toast('Pengaturan disimpan');
};
$('btnReset').onclick=()=>{ if(!confirm('Hapus semua data panel di perangkat ini?')) return; localStorage.removeItem(KEY); cfg=load(); save(); toast('Data direset'); };
$('btnDownload').onclick=()=>{
  const blob=new Blob([exportJSON()],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='config.json'; document.body.appendChild(a); a.click(); a.remove(); toast('config.json diunduh');
};
$('btnCopy').onclick=()=>{
  const t=exportJSON();
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>toast('JSON disalin')).catch(()=>toast('Gagal menyalin'));
  else{ $('jsonOut').select(); document.execCommand('copy'); toast('JSON disalin'); }
};
$('btnImport').onclick=()=>{ try{ cfg=merge(DEFAULT,JSON.parse($('jsonIn').value)); save(); toast('Konfigurasi diimpor'); $('jsonIn').value=''; }catch(e){ toast('JSON tidak valid'); } };
})();
