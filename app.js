'use strict';
(function(){
const $=id=>document.getElementById(id);
const HOST_PREFIX='rapsvoice-host-';
const ICE={iceServers:[
  {urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']},
  {urls:'stun:global.stun.twilio.com:3478'}
]};

let peer=null, myId='', myName='', roomCode='', isHost=false;
let localStream=null, audioCtx=null;
const dataConns={};      // peerId -> DataConnection
const mediaCalls={};     // peerId -> MediaConnection
const remoteStreams={};  // peerId -> MediaStream
const roster={};         // peerId -> {name, mic, host}
const analysers={};      // peerId -> {an, data}
let meterRAF=null, hostConn=null;

function rvtUid(){ try{ return localStorage.getItem('rv_uid')||''; }catch(e){ return ''; } }
function rvtRole(){ try{ return (typeof RV_ACC!=='undefined'&&RV_ACC&&RV_ACC.role)||'user'; }catch(e){ return 'user'; } }
function canManageSeats(){ const r=rvtRole(); return r==='owner'||r==='admin'; }
const lockedSeats=new Set();

/* ---------- util ---------- */
const rid=n=>{let s='';const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';for(let i=0;i<n;i++)s+=c[(Math.random()*c.length)|0];return s;};
const initials=n=>{n=(n||'?').trim();const p=n.split(/\s+/);return ((p[0]||'?')[0]+(p[1]?p[1][0]:'')).toUpperCase();};
function setMsg(t){const m=$('msg');if(m)m.textContent=t||'';}
function status(t){const s=$('status');if(s)s.textContent=t||'';}
function esc(t){return String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

/* ---------- layar ---------- */
function show(id){
  if(id==='room'){ $('room').classList.add('show'); }
  else if(id==='lobby'){ $('room').classList.remove('show'); }
}
function toast(t){
  const el=$('toast'); if(!el) return;
  el.textContent=t; el.classList.add('show');
  clearTimeout(toast._t); toast._t=setTimeout(()=>el.classList.remove('show'),1700);
}

/* ---------- audio lokal ---------- */
async function getMic(){
  try{
    localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    return true;
  }catch(e){
    setMsg('Mikrofon tidak bisa diakses: '+(e.name||e.message));
    return false;
  }
}
function ensureAudioCtx(){
  if(!audioCtx){ const AC=window.AudioContext||window.webkitAudioContext; if(AC) audioCtx=new AC(); }
  if(audioCtx&&audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
}
function attachAnalyser(id,stream){
  if(!audioCtx||!stream) return;
  try{
    if(analysers[id]){ try{analysers[id].src.disconnect();}catch(e){} }
    const src=audioCtx.createMediaStreamSource(stream);
    const an=audioCtx.createAnalyser(); an.fftSize=512; an.smoothingTimeConstant=.65;
    src.connect(an);
    analysers[id]={an,src,data:new Uint8Array(an.frequencyBinCount)};
  }catch(e){}
}
function levelOf(id){
  const a=analysers[id]; if(!a) return 0;
  a.an.getByteFrequencyData(a.data);
  let sum=0; for(let i=0;i<a.data.length;i++) sum+=a.data[i];
  return sum/a.data.length/255;
}
function startMeter(){
  if(meterRAF) return;
  const loop=()=>{
    const lv=levelOf(myId);
    const f=$('meterFill'); if(f) f.style.width=Math.min(100,Math.round(lv*260))+'%';
    const me=document.querySelector('.seat[data-id="'+myId+'"]');
    if(me) me.classList.toggle('speaking', lv>0.055 && micOn);
    document.querySelectorAll('.seat[data-id]').forEach(t=>{
      const id=t.dataset.id;
      if(id===myId) return;
      t.classList.toggle('speaking', levelOf(id)>0.055);
    });
    meterRAF=requestAnimationFrame(loop);
  };
  meterRAF=requestAnimationFrame(loop);
}

/* ---------- render peserta: 8 kursi ---------- */
const SEAT_LABEL=['MC','No.2','No.3','No.4','No.5','No.6','No.7','No.8'];
const SEAT_SVG_SOFA='<svg viewBox="0 0 48 48" fill="currentColor"><path d="M12 20a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v3a5 5 0 0 1 5 5v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7a5 5 0 0 1 5-5z"/><rect x="12" y="38" width="3" height="4" rx="1.500"/><rect x="33" y="38" width="3" height="4" rx="1.500"/></svg>';
const SEAT_SVG_MIC='<svg viewBox="0 0 48 48" fill="currentColor"><rect x="17" y="6" width="14" height="24" rx="7"/><path d="M10 24a14 14 0 0 0 28 0" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"/><rect x="22.500" y="36" width="3" height="7" rx="1.500"/></svg>';
let seatMap={};            // id -> nomor kursi (0..7)
function seatOf(id){ return seatMap[id]; }
function assignSeats(){
  const ids=Object.keys(roster);
  // buang yang sudah keluar
  Object.keys(seatMap).forEach(id=>{ if(!roster[id]) delete seatMap[id]; });
  const used=new Set(Object.values(seatMap));
  ids.forEach(id=>{
    if(seatMap[id]!=null) return;
    const pref=roster[id]&&roster[id].seat;
    if(pref!=null && !used.has(pref)){ seatMap[id]=pref; used.add(pref); return; }
    for(let i=0;i<8;i++){ if(!used.has(i)){ seatMap[id]=i; used.add(i); return; } }
  });
}
function renderRoster(){
  const grid=$('grid'); if(!grid) return;
  assignSeats();
  const bySeat={}; Object.keys(seatMap).forEach(id=>{ bySeat[seatMap[id]]=id; });
  grid.innerHTML='';
  for(let i=0;i<8;i++){
    const id=bySeat[i];
    const p=id?(roster[id]||{}):null;
    const el=document.createElement('div');
    const locked=lockedSeats.has(i);
    el.className='seat'+(id?' taken tile':'')+(id===myId?' me':'')+(locked?' locked':'');
    if(id) el.dataset.id=id;
    el.dataset.seat=i;
    let inner='<div class="seat-c">';
    if(id){
      inner+='<span class="seat-ring"></span><div class="seat-av">'+esc(initials(p.name))+'</div>';
      if(p.host) inner+='<span class="seat-host">HOST</span>';
      if(!p.mic) inner+='<span class="seat-mute"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M18 6L6 18M6 6l12 12"/></svg></span>';
      if(p.role==='owner'||p.role==='admin') inner+='<span class="seat-role'+(p.role==='owner'?' owner':'')+'">'+(p.role==='owner'?'OWNER':'ADMIN')+'</span>';
    }else{
      inner+='<span class="seat-ring"></span><div class="seat-empty '+(i===0?'mc':'')+'">'+(i===0?SEAT_SVG_MIC:SEAT_SVG_SOFA)+'</div>';
    }
    if(locked) inner+='<span class="seat-lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span>';
    inner+='</div><b class="seat-n">'+(id?esc((p.name||'Tamu')):SEAT_LABEL[i])+'</b>'+
           '<span class="seat-s"><i></i>'+(id?(p.score||0):0)+'</span>';
    el.innerHTML=inner;
    el.onclick=()=>{
      if(id){
        if(canManageSeats() && window.RVTools && RVTools.seatMenu){ RVTools.seatMenu(id); return; }
        if(id===myId) toast('Itu kamu'); else toast(esc(p.name||'Tamu')+' ada di kursi '+SEAT_LABEL[i]);
        return;
      }
      moveSeat(i);
    };
    grid.appendChild(el);
  }
  const cnt=$('rtCount'); if(cnt) cnt.textContent=Object.keys(roster).length;
  const alone=$('alone'); if(alone) alone.classList.toggle('hidden', Object.keys(roster).length>1);
  const jn=$('rtJoinName'); if(jn && roster[myId]) jn.textContent=roster[myId].name||'RAPS';
  const cv=$('rtCover'); if(cv) cv.textContent=(roomCode||'R')[0];
}
function moveSeat(i){
  const taken=Object.keys(seatMap).some(id=>seatMap[id]===i);
  if(taken) return;
  if(lockedSeats.has(i) && !canManageSeats()){ toast('Kursi ini dikunci admin'); return; }
  seatMap[myId]=i;
  if(roster[myId]) roster[myId].seat=i;
  renderRoster();
  const msg={t:'seat',seat:i};
  if(isHost) Object.keys(dataConns).forEach(id=>{const c=dataConns[id]; if(c&&c.open) try{c.send(msg);}catch(e){}});
  else if(hostConn&&hostConn.open) try{hostConn.send(msg);}catch(e){}
  toast('Pindah ke kursi '+SEAT_LABEL[i]);
}

function setSeatLock(seat,on){
  if(!canManageSeats()){ toast('Hanya admin dan owner yang bisa mengunci kursi'); return false; }
  seat=+seat;
  if(seat<0||seat>=8) return false;
  if(on) lockedSeats.add(seat); else lockedSeats.delete(seat);
  renderRoster();
  const msg={t:'seatlock',seat,on:!!on};
  if(isHost) broadcastRoster();
  else if(hostConn&&hostConn.open) try{hostConn.send(msg);}catch(e){}
  toast(on?('Kursi '+SEAT_LABEL[seat]+' dikunci'):('Kunci kursi '+SEAT_LABEL[seat]+' dibuka'));
  return true;
}

function doMoveUser(id,to){
  to=+to;
  if(!id||to<0||to>=8) return;
  const now=seatMap[id];
  if(now==null||now===to) return;
  const other=Object.keys(seatMap).find(k=>k!==id&&seatMap[k]===to);
  seatMap[id]=to;
  if(roster[id]) roster[id].seat=to;
  if(other){ seatMap[other]=now; if(roster[other]) roster[other].seat=now; }
  renderRoster();
  if(isHost) broadcastRoster();
}

function moveUserBy(id,dir){
  if(!canManageSeats()){ toast('Hanya admin dan owner yang bisa menggeser kursi'); return; }
  const now=seatMap[id];
  if(now==null){ toast('Peserta belum duduk'); return; }
  const to=now+ (dir<0?-1:1);
  if(to<0||to>=8){ toast('Sudah di kursi paling '+(dir<0?'atas':'bawah')); return; }
  doMoveUser(id,to);
  if(!isHost && hostConn && hostConn.open) try{hostConn.send({t:'move',id,to});}catch(e){}
  toast('Pindah ke kursi '+SEAT_LABEL[to]);
}

/* ---------- koneksi peer ---------- */
function openRoom(code,name,host){
  roomCode=code; myName=name; isHost=host;
  myId=(isHost?HOST_PREFIX+code:('rapsvoice-'+rid(10)));
  roster[myId]={name:myName,mic:true,host:isHost,seat:isHost?0:undefined,role:rvtRole(),uid:rvtUid()};
  if(isHost) seatMap[myId]=0;
  renderRoster();
  $('roomCode').textContent=code;
  $('roomTitle').textContent=isHost?(myName+' ROOM'):'ROOM '+code;
  show('room');
  addRecent(code,isHost);
  status('menghubungkan...');

  peer=new Peer(myId,{debug:1,config:ICE});

  peer.on('open',()=>{
    ensureAudioCtx();
    attachAnalyser(myId,localStream);
    startMeter();
    if(!localStream) status('mode dengar');
    else if(isHost){
      status('room aktif');
    }else{
      connectToHost();
    }
  });

  peer.on('error',err=>{
    const t=err&&err.type;
    if(t==='unavailable-id'){
      if(isHost){ setMsg('Kode bentrok, coba lagi.'); leaveRoom(); }
    }else if(t==='peer-unavailable'){
      status('host tidak ditemukan');
      setMsg('Room '+roomCode+' tidak ditemukan. Cek kodenya.');
    }else if(t==='network'||t==='server-error'||t==='socket-error'){
      status('jaringan bermasalah');
    }else{
      status('error: '+t);
    }
  });

  /* host menerima tamu */
  peer.on('connection',conn=>{
    if(window.RVTools&&RVTools.isLocked()){ try{ conn.on('open',()=>{ conn.send({t:'locked'}); setTimeout(()=>conn.close(),300); }); }catch(e){} return; }
    const maxP=(DEV.cfg&&DEV.cfg.app&&DEV.cfg.app.maxPeserta)||8;
    if(Object.keys(roster).length>=maxP){ try{ conn.on('open',()=>{ conn.send({t:'full'}); setTimeout(()=>conn.close(),300); }); }catch(e){} return; }
    dataConns[conn.peer]=conn;
    conn.on('data',d=>onData(conn.peer,d));
    conn.on('open',()=>{ broadcastRoster(); if(window.RVTools) RVTools.sendInfo(conn.peer); });
    conn.on('close',()=>dropPeer(conn.peer));
    conn.on('error',()=>dropPeer(conn.peer));
  });

  /* semua pihak menerima panggilan audio */
  peer.on('call',call=>{
    if(localStream) call.answer(localStream); else call.answer();
    mediaCalls[call.peer]=call;
    call.on('stream',stream=>{
      remoteStreams[call.peer]=stream;
      playRemote(call.peer,stream);
    });
    call.on('close',()=>dropPeer(call.peer));
  });

  peer.on('disconnected',()=>{ try{peer.reconnect();}catch(e){} });
}

function connectToHost(){
  const target=HOST_PREFIX+roomCode;
  hostConn=peer.connect(target,{reliable:true,metadata:{name:myName}});
  dataConns[target]=hostConn;
  hostConn.on('open',()=>{
    status('tersambung');
    hostConn.send({t:'hello',name:myName,uid:rvtUid(),role:rvtRole()});
  });
  hostConn.on('data',d=>onData(target,d));
  hostConn.on('close',()=>{ status('koneksi terputus'); dropPeer(target); });
  hostConn.on('error',()=>{ status('gagal menyambung'); });
}

/* ---------- protokol data ---------- */
function onData(from,d){
  if(!d||typeof d!=='object') return;
  if(window.RVTools&&RVTools.onData(from,d)) return;
  if(d.t==='hello'&&isHost){
    roster[from]={name:(d.name||'Tamu').slice(0,16),mic:true,host:false,uid:d.uid||'',role:d.role||'user'};
    renderRoster();
    broadcastRoster();
    pushChat({who:'sistem',text:(roster[from].name+' masuk room'),ts:Date.now(),sys:true});
    return;
  }
  if(d.t==='roster'){
    // daftar lengkap dari host
    Object.keys(roster).forEach(id=>{ if(id!==myId && !d.ids.includes(id)) delete roster[id]; });
    d.ids.forEach(id=>{ if(id!==myId){ roster[id]=d.info[id]||{name:'Tamu',mic:true}; if(d.info[id]&&d.info[id].seat!=null) seatMap[id]=d.info[id].seat; } });
    Object.keys(seatMap).forEach(id=>{ if(id!==myId && !d.ids.includes(id)) delete seatMap[id]; });
    if(Array.isArray(d.locks)){ lockedSeats.clear(); d.locks.forEach(s=>lockedSeats.add(+s)); }
    renderRoster();
    meshAudio();
    return;
  }
  if(d.t==='mic'){
    if(roster[from]) roster[from].mic=!!d.on;
    renderRoster();
    return;
  }
  if(d.t==='seat'){
    const taken=Object.keys(seatMap).some(id=>id!==from&&seatMap[id]===d.seat);
    if(!taken && d.seat>=0 && d.seat<8){ seatMap[from]=d.seat; if(roster[from]) roster[from].seat=d.seat; }
    renderRoster();
    if(isHost) broadcastRoster();
    return;
  }
  if(d.t==='chat'){
    pushChat({who:d.name||'Tamu',text:d.text,ts:d.ts||Date.now(),mine:false});
    return;
  }
  if(d.t==='seatlock' && isHost){
    const r=(roster[from]&&roster[from].role)||'user';
    if(r==='admin'||r==='owner'){
      const seat=+d.seat;
      if(seat>=0&&seat<8){ if(d.on) lockedSeats.add(seat); else lockedSeats.delete(seat); broadcastRoster(); }
    }
    return;
  }
  if(d.t==='move' && isHost){
    const r=(roster[from]&&roster[from].role)||'user';
    if(r==='admin'||r==='owner') doMoveUser(d.id,d.to);
    return;
  }
  if(d.t==='full'){ setMsg('Room penuh.'); toast('Room penuh'); leaveRoom(); return; }
  if(d.t==='bye'){
    dropPeer(from);
  }
}

function broadcastRoster(){
  if(!isHost) return;
  const ids=Object.keys(roster);
  const info={}; ids.forEach(id=>info[id]={name:roster[id].name,mic:roster[id].mic,host:!!roster[id].host,seat:seatMap[id],uid:roster[id].uid||'',role:roster[id].role||'user'});
  Object.keys(dataConns).forEach(id=>{
    const c=dataConns[id];
    if(c&&c.open) try{c.send({t:'roster',ids,info,locks:Array.from(lockedSeats)});}catch(e){}
  });
  meshAudio();
}

function meshAudio(){
  if(!localStream) return; // mode dengar: hanya menerima panggilan
  const ids=Object.keys(roster).filter(id=>id!==myId);
  ids.forEach(id=>{
    if(mediaCalls[id]) return;
    if(myId<id){ // inisiator tunggal agar tidak dobel
      try{
        const call=peer.call(id,localStream);
        if(!call) return;
        mediaCalls[id]=call;
        call.on('stream',stream=>{
          remoteStreams[id]=stream;
          playRemote(id,stream);
        });
        call.on('close',()=>dropPeer(id));
      }catch(e){}
    }
  });
}

function playRemote(id,stream){
  let a=document.getElementById('audio-'+id);
  if(!a){ a=document.createElement('audio'); a.id='audio-'+id; a.autoplay=true; a.playsInline=true; document.body.appendChild(a); }
  if(a.srcObject!==stream) a.srcObject=stream;
  a.play().catch(()=>{});
  attachAnalyser(id,stream);
}

function dropPeer(id){
  if(mediaCalls[id]){ try{mediaCalls[id].close();}catch(e){} delete mediaCalls[id]; }
  if(dataConns[id]){ try{dataConns[id].close();}catch(e){} delete dataConns[id]; }
  const a=document.getElementById('audio-'+id); if(a) a.remove();
  if(analysers[id]){ try{analysers[id].src.disconnect();}catch(e){} delete analysers[id]; }
  delete remoteStreams[id];
  if(roster[id]){
    const nm=roster[id].name;
    delete roster[id];
    renderRoster();
    if(isHost){ broadcastRoster(); pushChat({who:'sistem',text:(nm+' keluar room'),ts:Date.now(),sys:true}); }
  }
}

/* ---------- chat ---------- */
function pushChat(m){
  const feed=$('chatList'), panel=$('chatMsgs');
  if(feed){
    const r=document.createElement('div');
    if(m.sys){ r.className='rt-sys'; r.textContent=m.text; }
    else{ r.className='rt-msg'+(m.mine?' me':''); r.innerHTML='<b>'+esc(m.mine?'Kamu':m.who)+'</b> '+esc(m.text); }
    feed.appendChild(r);
    feed.scrollTop=feed.scrollHeight;
  }
  if(panel){
    const b=document.createElement('div');
    b.className='bubble'+(m.mine?' me':'')+(m.sys?' sys':'');
    if(m.sys){ b.style.alignSelf='center'; b.style.background='transparent'; b.style.border='none'; b.style.color='#8b7f75'; b.style.fontSize='11px'; }
    b.innerHTML=(m.mine?'':(m.sys?'':'<span class="who">'+esc(m.who)+'</span>'))+esc(m.text);
    panel.appendChild(b); panel.scrollTop=panel.scrollHeight;
  }
  if(!$('chatPanel').classList.contains('open')&&!m.mine){ $('chatDot').classList.remove('hidden'); if(!m.sys){ unread++; updBadge(); const mb=$('rtMailBadge'); if(mb){ mb.textContent=unread>99?'99+':unread; mb.classList.remove('hidden'); } } }
}

function sendChat(text){
  const msg={t:'chat',name:myName,text:text.slice(0,200),ts:Date.now()};
  if(isHost){
    Object.keys(dataConns).forEach(id=>{const c=dataConns[id]; if(c&&c.open) try{c.send(msg);}catch(e){}});
  }else if(hostConn&&hostConn.open){
    try{hostConn.send(msg);}catch(e){}
  }
  pushChat({who:myName,text:msg.text,ts:msg.ts,mine:true});
}

/* ---------- kontrol ---------- */
let micOn=true;
function setMic(on){
  if(!localStream){ status('mic tidak tersedia'); return; }
  micOn=on;
  if(localStream) localStream.getAudioTracks().forEach(t=>t.enabled=on);
  $('btnMic').classList.toggle('off',!on);
  $('btnMic').classList.toggle('on',on);
  if(roster[myId]) roster[myId].mic=on;
  renderRoster();
  const msg={t:'mic',on};
  if(isHost) Object.keys(dataConns).forEach(id=>{const c=dataConns[id]; if(c&&c.open) try{c.send(msg);}catch(e){}});
  else if(hostConn&&hostConn.open) try{hostConn.send(msg);}catch(e){}
}

function leaveRoom(){
  try{
    Object.keys(dataConns).forEach(id=>{const c=dataConns[id]; if(c&&c.open) try{c.send({t:'bye'});}catch(e){}});
    if(peer) peer.destroy();
  }catch(e){}
  Object.keys(mediaCalls).forEach(id=>{try{mediaCalls[id].close();}catch(e){}});
  document.querySelectorAll('audio[id^="audio-"]').forEach(a=>a.remove());
  if(localStream){ localStream.getTracks().forEach(t=>t.stop()); localStream=null; }
  Object.keys(roster).forEach(k=>delete roster[k]);
  Object.keys(analysers).forEach(k=>delete analysers[k]);
  if(meterRAF){ cancelAnimationFrame(meterRAF); meterRAF=null; }
  document.querySelectorAll('#chatList .rt-msg,#chatList .rt-sys').forEach(n=>n.remove());
  const cm=$('chatMsgs'); if(cm) cm.innerHTML='';
  seatMap={};
  $('chatPanel').classList.remove('open');
  $('roomTitle').textContent='ROOM';
  show('lobby');
  status('menyiapkan...');
}

/* ---------- event UI ---------- */
$('btnJoinMode').onclick=()=>{
  $('joinBox').classList.toggle('hidden');
  if(!$('joinBox').classList.contains('hidden')) $('inCode').focus();
};

$('btnCreate').onclick=async()=>{
  const name=($('inName').value||'').trim()||('Tamu'+((Math.random()*90+10)|0));
  localStorage.setItem('rv_name',name);
  loadProfile();
  setMsg('');
  ensureAudioCtx();
  if(!localStream){ await getMic(); }
  openRoom(rid(6),name,true);
};

$('btnJoin').onclick=async()=>{
  const name=($('inName').value||'').trim()||('Tamu'+((Math.random()*90+10)|0));
  const code=($('inCode').value||'').trim().toUpperCase();
  if(code.length<5){ setMsg('Kode room minimal 5 karakter'); return; }
  localStorage.setItem('rv_name',name);
  setMsg('');
  ensureAudioCtx();
  if(!localStream){ await getMic(); }
  openRoom(code,name,false);
};

$('btnLeave').onclick=leaveRoom;
$('btnMic').onclick=()=>setMic(!micOn);

$('btnCode').onclick=()=>{
  const txt=location.origin+location.pathname+'?room='+roomCode;
  const done=()=>{ toast('Link undangan disalin'); };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done).catch(done);
  else{ const i=document.createElement('input'); i.value=txt; document.body.appendChild(i); i.select(); try{document.execCommand('copy');}catch(e){} i.remove(); done(); }
};

$('btnChat').onclick=()=>{ $('chatPanel').classList.add('open'); $('chatDot').classList.add('hidden'); };
$('btnChatClose').onclick=()=>$('chatPanel').classList.remove('open');

$('chatForm').onsubmit=e=>{
  e.preventDefault();
  const v=$('chatInput').value.trim();
  if(!v) return;
  sendChat(v);
  $('chatInput').value='';
};


/* ================= PROFIL, TAB, RIWAYAT ================= */
function loadProfile(){
  let id=localStorage.getItem('rv_uid');
  if(!id){ id=String(30000000+((Math.random()*9999999)|0)); localStorage.setItem('rv_uid',id); }
  $('meId').textContent=id;
  const nm=localStorage.getItem('rv_name')||'RAPS';
  $('meName').innerHTML=esc(nm)+' <span class="gender">&#9794;</span>';
  $('pfpInit').textContent=initials(nm);
  const img=localStorage.getItem('rv_pfp');
  if(img){ $('pfpImg').src=img; $('pfpImg').classList.add('has'); }
  $('inName').value=localStorage.getItem('rv_name')||'';
  $('stFollow').textContent=localStorage.getItem('rv_follow')||'0';
  $('stFans').textContent=localStorage.getItem('rv_fans')||'0';
  $('stVisit').textContent=localStorage.getItem('rv_visit')||'0';
}
function squarePhoto(file,cb){
  const fr=new FileReader();
  fr.onload=()=>{
    const im=new Image();
    im.onload=()=>{
      const side=Math.min(im.width,im.height), sx=(im.width-side)/2, sy=(im.height-side)/2;
      const c=document.createElement('canvas'); c.width=c.height=240;
      c.getContext('2d').drawImage(im,sx,sy,side,side,0,0,240,240);
      cb(c.toDataURL('image/jpeg',.82));
    };
    im.src=fr.result;
  };
  fr.readAsDataURL(file);
}
$('pfpFile').onchange=e=>{
  const f=e.target.files&&e.target.files[0]; if(!f) return;
  squarePhoto(f,url=>{
    try{ localStorage.setItem('rv_pfp',url); }catch(err){ toast('Foto terlalu besar'); return; }
    $('pfpImg').src=url; $('pfpImg').classList.add('has'); toast('Foto profil diperbarui');
  });
};
$('meIdBtn').onclick=()=>{
  const t=$('meId').textContent;
  const ok=()=>toast('ID disalin');
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(ok); else ok();
};
$('meEdit').onclick=()=>{
  const cur=localStorage.getItem('rv_name')||'';
  const nn=(prompt('Ubah nama tampilan (maks 16 huruf):',cur)||'').trim().slice(0,16);
  if(nn){ localStorage.setItem('rv_name',nn); loadProfile(); toast('Nama diperbarui'); }
};
document.querySelectorAll('[data-tool]').forEach(b=>{
  b.addEventListener('click',()=>toast((b.dataset.tool||'Fitur')+' segera hadir'));
});

/* navigasi tab */
function goTab(id){
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('show',t.id===id));
  document.querySelectorAll('.nb').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));
  if(id==='tabRoom') renderRecent();
  if(id==='tabMessage'){ unread=0; updBadge(); }
}
document.querySelectorAll('.nb').forEach(b=>b.addEventListener('click',()=>goTab(b.dataset.tab)));

let unread=0;
function updBadge(){
  const el=$('nbBadge'); if(!el) return;
  el.textContent=unread>9?'9+':String(unread);
  el.classList.toggle('hidden',unread<=0);
}

/* riwayat room */
function getRecent(){ try{ return JSON.parse(localStorage.getItem('rv_recent')||'[]'); }catch(e){ return []; } }
function addRecent(code,host){
  const list=getRecent().filter(r=>r.code!==code);
  list.unshift({code,host:!!host,ts:Date.now()});
  localStorage.setItem('rv_recent',JSON.stringify(list.slice(0,8)));
}
let rvSort='hot', rvFeed='mine';

function renderRanks(list){
  const box=document.getElementById('rvRanks'); if(!box) return;
  const top=(list||[]).slice(0,3);
  box.innerHTML='';
  for(let i=0;i<3;i++){
    const r=top[i];
    const d=document.createElement('div'); d.className='rv-rk';
    const nm=r?String(r.code||'R') : '?';
    d.innerHTML='<i>'+(i+1)+'</i><div class="rv-av" style="'+(r?'':'opacity:.4')+'">'+esc(nm[0])+'</div><span>'+(r?('Room '+esc(nm)):'kosong')+'</span>';
    box.appendChild(d);
  }
}

function renderRecent(){
  const box=document.getElementById('recentList'); if(!box) return;
  const empty=document.getElementById('rvEmpty');
  let list=getRecent();
  if(rvFeed==='mine') list=list.filter(r=>r.host);
  list=list.slice().sort((a,b)=> rvSort==='new' ? (b.ts-a.ts) : ((b.visits||1)-(a.visits||1) || b.ts-a.ts));
  if(!list.length){ box.innerHTML=''; if(empty) empty.classList.remove('hidden'); renderRanks([]); return; }
  if(empty) empty.classList.add('hidden');
  box.innerHTML='';
  list.forEach(r=>{
    const d=document.createElement('div'); d.className='rv-room';
    const mins=Math.max(1,Math.round((Date.now()-r.ts)/60000));
    const ago=mins<60?mins+' mnt lalu':(mins<1440?Math.round(mins/60)+' jam lalu':Math.round(mins/1440)+' hari lalu');
    d.innerHTML='<div class="rv-room-av">'+esc(String(r.code||'R')[0])+'</div>'+
      '<div class="rv-room-tx"><b>Room '+esc(r.code)+'</b><span>'+(r.host?'Room kamu':'Bergabung')+' &middot; '+ago+'</span></div>'+
      '<i class="rv-room-go">'+(r.host?'Buka':'Masuk')+'</i>';
    d.onclick=()=>{
      openSheet();
      if(r.host){ toast('Room host hanya aktif saat kamu membuatnya'); }
      else { document.getElementById('joinBox').classList.remove('hidden'); const ic=document.getElementById('inCode'); ic.value=r.code; ic.focus(); }
    };
    box.appendChild(d);
  });
  renderRanks(list);
}

function openSheet(){ const sh=document.getElementById('rvSheet'); if(sh) sh.classList.remove('hidden'); }
function closeSheet(){ const sh=document.getElementById('rvSheet'); if(sh) sh.classList.add('hidden'); }

loadProfile();
renderRecent();

/* ================= KONFIG DEVELOPER (dari panel) ================= */
const DEV={cfg:null};
const DEV_DEFAULT={
  app:{nama:'RAPS VOICE',versi:'1.0.0',maintenance:false,pesanMaintenance:'Sedang perawatan, coba lagi nanti.',
       maxPeserta:8,fiturChat:true,fiturRiwayat:true},
  banners:[],frames:[],tags:[],idcantik:[],gives:[],games:[],
  staff:[],users:[],banned:[],coinLog:[],
  cashback:{aktif:false,persen:10,min:100,max:5000,fx:''}
};
function devMerge(base,over){
  const o=JSON.parse(JSON.stringify(base));
  if(!over||typeof over!=='object') return o;
  Object.keys(over).forEach(k=>{
    if(o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k])&&over[k]&&typeof over[k]==='object') o[k]=Object.assign(o[k],over[k]);
    else o[k]=over[k];
  });
  return o;
}
async function loadDevConfig(){
  let remote=null;
  try{
    const r=await fetch('config.json?ts='+Date.now(),{cache:'no-store'});
    if(r.ok) remote=await r.json();
  }catch(e){}
  let local=null;
  try{ local=JSON.parse(localStorage.getItem('rvdev_cfg')||'null'); }catch(e){}
  DEV.cfg=devMerge(DEV_DEFAULT,devMerge(remote||{},local||{}));
  applyDevConfig();
}
function applyDevConfig(){
  const c=DEV.cfg; if(!c) return;
  // maintenance
  let mb=document.getElementById('maintBar');
  if(c.app.maintenance){
    if(!mb){ mb=document.createElement('div'); mb.id='maintBar'; mb.className='maint'; document.body.appendChild(mb); }
    mb.textContent=c.app.pesanMaintenance||'Sedang perawatan.';
  }else if(mb) mb.remove();
  // fitur
  const chatBtn=document.getElementById('btnChat'); if(chatBtn) chatBtn.style.display=c.app.fiturChat?'':'none';
  const recent=document.getElementById('recentList'), sorts=document.querySelector('.rv-sorts');
  [recent,sorts].forEach(el=>{ if(el) el.style.display=c.app.fiturRiwayat?'':'none'; });
  renderBanner();
  // identitas pengguna dari panel
  const uid=localStorage.getItem('rv_uid');
  const me=(c.users||[]).find(u=>u.id===uid);
  const nmEl=document.getElementById('meName');
  const banned=(c.banned||[]).some(b=>b.id===uid&&(!b.until||b.until>Date.now()));
  if(banned){
    let bb=document.getElementById('banBar');
    if(!bb){ bb=document.createElement('div'); bb.id='banBar'; bb.className='maint'; bb.style.background='linear-gradient(90deg,#ef4444,#b91c1c)'; bb.style.color='#fff'; document.body.appendChild(bb); }
    bb.textContent='Akun kamu diblokir. Hubungi admin.';
    const bc=document.getElementById('btnCreate'), bj=document.getElementById('btnJoin');
    if(bc) bc.disabled=true; if(bj) bj.disabled=true;
  }
  if(nmEl){
    let extra='';
    if(me){
      if(me.vip) extra+=' <span class="tagv">'+esc(me.vip===true?'VIP':me.vip)+'</span>';
      if(me.role&&me.role!=='user') extra+=' <span class="tagr">'+esc(String(me.role).toUpperCase())+'</span>';
      const tg=(c.tags||[]).find(t=>t.id===me.tag);
      if(tg){ extra+=' <span class="tagv" style="background:linear-gradient(135deg,#e0457b,#8a1b5f);color:#fff">'+esc(tg.nama)+'</span>'; }
      if(me.idc){ const idEl=document.getElementById('meId'); if(idEl) idEl.textContent=me.idc; }
      const fr=(c.frames||[]).find(f=>f.id===me.frame);
      const ring=document.querySelector('.pfp-wrap');
      if(ring&&fr){ ring.style.boxShadow='0 0 0 3px #f5c05a,0 0 22px rgba(245,192,90,.9)'; ring.title=fr.nama; }
      const stF=document.getElementById('stFollow');
    }
    nmEl.innerHTML=esc(localStorage.getItem('rv_name')||'RAPS')+' <span class="gender">&#9794;</span>'+extra;
  }
  renderGames();
}
function renderGames(){
  const c=DEV.cfg; if(!c) return;
  const body=document.querySelector('#tabMe .body'); if(!body) return;
  let box=document.getElementById('gameBox');
  const gs=c.games||[];
  if(!gs.length){ if(box) box.remove(); return; }
  if(!box){
    box=document.createElement('div'); box.id='gameBox'; box.className='gbox';
    const tools=body.querySelector('.tools'); body.insertBefore(box,tools?tools.nextSibling:null);
  }
  box.innerHTML='<h3>Game</h3><div class="ggrid">'+gs.map(g=>'<a class="gi" href="'+esc(g.url)+'" target="_blank" rel="noopener"><span class="gi-ic">'+(g.icon?'<img src="'+esc(g.icon)+'" alt="">':'&#127918;')+'</span><i>'+esc(g.nama)+'</i></a>').join('')+'</div>';
}
function renderBanner(){
  const c=DEV.cfg; if(!c) return;
  const body=document.querySelector('#tabMe .body'); if(!body) return;
  let box=document.getElementById('bannerBox');
  const act=(c.banners||[]).filter(b=>b.aktif!==false&&b.img);
  if(!act.length){ if(box) box.remove(); return; }
  if(!box){ box=document.createElement('div'); box.id='bannerBox'; box.className='bnr'; body.insertBefore(box,body.firstChild); }
  box.innerHTML='<div class="bnr-track">'+act.map(b=>'<a class="bnr-i" '+(b.link?'href="'+esc(b.link)+'" target="_blank" rel="noopener"':'')+'><img src="'+esc(b.img)+'" alt="'+esc(b.judul||'')+'"></a>').join('')+'</div>';
  let i=0; clearInterval(renderBanner._t);
  if(act.length>1){
    renderBanner._t=setInterval(()=>{ i=(i+1)%act.length; box.firstChild.style.transform='translateX(-'+(i*100)+'%)'; },3800);
  }
}
/* daftarkan pengguna ke registri lokal agar tampil di panel (perangkat yang sama) */
function registerSelf(){
  try{
    const uid=localStorage.getItem('rv_uid'); if(!uid) return;
    const list=JSON.parse(localStorage.getItem('rvdev_seen')||'[]');
    const nm=localStorage.getItem('rv_name')||'Tamu';
    const f=list.find(u=>u.id===uid);
    if(f){ f.nama=nm; f.last=Date.now(); } else list.push({id:uid,nama:nm,first:Date.now(),last:Date.now()});
    localStorage.setItem('rvdev_seen',JSON.stringify(list.slice(-300)));
  }catch(e){}
}
loadDevConfig();
registerSelf();
const bd=document.getElementById('btnDev'); if(bd) bd.onclick=()=>{ location.href='dev/?v=8'; };

window.addEventListener('beforeunload',()=>{ try{ if(peer) peer.destroy(); }catch(e){} });

/* nama tersimpan */
const savedName=localStorage.getItem('rv_name');
if(savedName){ $('inName').value=savedName; }

/* tautan undangan ?room=KODE */
(function(){
  try{
    const q=new URLSearchParams(location.search);
    const r=(q.get('room')||'').trim().toUpperCase();
    if(r){
      goTab('tabRoom');
      $('joinBox').classList.remove('hidden');
      $('inCode').value=r;
      setMsg('Kamu diundang ke room '+r);
    }
  }catch(e){}
})();
/* ================= BERANDA: sheet, filter, chip ================= */
(function(){
  const fab=document.getElementById('rvFab');
  if(fab) fab.onclick=openSheet;
  const x=document.getElementById('rvSheetClose'); if(x) x.onclick=closeSheet;
  const bg=document.querySelector('.rv-sheetbg'); if(bg) bg.onclick=closeSheet;
  document.querySelectorAll('.rv-feed').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('.rv-feed').forEach(o=>o.classList.toggle('active',o===b));
    rvFeed=b.dataset.feed; renderRecent();
  }));
  document.querySelectorAll('.rv-chip').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('.rv-chip').forEach(o=>o.classList.toggle('active',o===b));
    rvSort=b.dataset.sort; renderRecent();
  }));
  const bell=document.getElementById('rvBell'); if(bell) bell.onclick=()=>toast('Belum ada notifikasi baru');
  const s=document.getElementById('rvSearch'); if(s) s.onclick=()=>toast('Pencarian room segera hadir');
  const h=document.getElementById('rvHome'); if(h) h.onclick=()=>{ renderRecent(); window.scrollTo(0,0); const t=document.getElementById('tabRoom'); if(t) t.scrollTop=0; };
  renderRecent();
})();

/* ================= ROOM: tombol & tab ala singgasana ================= */
(function(){
  const on=(id,fn)=>{ const e=document.getElementById(id); if(e) e.onclick=fn; };
  on('rtPower',()=>leaveRoom());
  on('rtFlag',()=>toast('Laporan terkirim ke admin'));
  on('rtTask',()=>toast('Tugas room segera hadir'));
  on('rtGiftBox',()=>toast('Hadiah belum tersedia'));
  on('rtRocket',()=>toast('Roket 0%, kumpulkan gift dulu'));
  on('rtGame',()=>{ const g=(DEV&&DEV.cfg&&DEV.cfg.games)||[]; if(g.length&&g[0].url) window.open(g[0].url,'_blank'); else toast('Game segera hadir'); });
  on('rtMail',()=>{ unread=0; updBadge(); const mb=$('rtMailBadge'); if(mb) mb.classList.add('hidden'); $('chatPanel').classList.add('open'); $('chatDot').classList.add('hidden'); });
  on('rtMenu',()=>toast('Menu room segera hadir'));
  on('rtPromo',()=>toast('Promo koin segera hadir'));
  on('rtInvite',()=>$('btnCode').click());
  on('rtTopic',()=>{ const t=prompt('Tulis topik room:'); if(t){ pushChat({who:myName,text:'Topik: '+t.slice(0,80),ts:Date.now(),sys:true}); } });
  document.querySelectorAll('.rt-tab').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('.rt-tab').forEach(o=>o.classList.toggle('active',o===b));
    const feed=$('chatList'); if(!feed) return;
    feed.classList.toggle('talk-only', b.dataset.rt==='talk');
  }));
  window.RV={
    get roster(){return roster;},
    get dataConns(){return dataConns;},
    get myId(){return myId;},
    get myName(){return myName;},
    get isHost(){return isHost;},
    get roomCode(){return roomCode;},
    get seatMap(){return seatMap;},
    get hostConn(){return hostConn;},
    get uid(){ return rvtUid(); },
    pushChat, broadcastRoster, setMic, leaveRoom, openRoom,
    canManageSeats, setSeatLock, moveUserBy, doMoveUser,
    get lockedSeats(){ return Array.from(lockedSeats); },
    get myRole(){ return rvtRole(); },
    seatLabel(i){ return SEAT_LABEL[i]; },
    renderRoster(){ renderRoster(); }
  };
})();
})();
