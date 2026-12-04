(() => {
"use strict";
const $ = id => document.getElementById(id);
const PREFIX = "integral-checkers-v1-";
const KEY_HASH = "72137873a8850ca8a51fa9480b76698ca7cc93ff81f163864d4ab5ec89d8965b";
const STALE_MS = 20000, DROP_MS = 10*60*1000;
const DIFF = {easy:"Жеңіл", medium:"Орташа", hard:"Анықталған"};
const rooms = new Map();   // code -> {d, at, gone}
let hist = [];
try { hist = JSON.parse(localStorage.getItem("ic_admin_hist")||"[]"); if(!Array.isArray(hist)) hist=[]; } catch { hist = []; }
const saveHist = () => { try { localStorage.setItem("ic_admin_hist", JSON.stringify(hist.slice(0,200))); } catch {} };

function peerOptions(){
  const q=new URLSearchParams(location.search);
  if (q.get("peerhost")) return {host:q.get("peerhost"), port:+(q.get("peerport")||9000), path:q.get("peerpath")||"/", secure:q.get("peersecure")==="1"};
  return {};
}
function live(state,msg){ const l=$("live"); l.className="live"+(state?" "+state:""); $("liveMsg").textContent=msg; }
function gate(msg){ $("panel").classList.add("hidden"); $("gate").classList.remove("hidden"); if(msg) $("gateMsg").textContent=msg; }
async function sha256(s){
  const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function tex(el,s){ el.textContent=""; if(window.katex){ try{ window.katex.render(String(s),el,{throwOnError:false,strict:false,trust:false,maxSize:20,maxExpand:200}); return; }catch{} } el.textContent=s; }
const str = (v,n=40) => String(v ?? "").slice(0,n);
const num = v => Number.isFinite(+v) ? +v : 0;
const fmtDur = ms => { const d=Math.max(0,Math.floor(ms/1000)); return `${String(Math.floor(d/60)).padStart(2,"0")}:${String(d%60).padStart(2,"0")}`; };
const fmtTime = t => { const d=new Date(t); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; };

/* -------- incoming reports from room hosts -------- */
function clean(m){
  const pair = o => ({blue:num(o?.blue), red:num(o?.red)});
  return {
    code: str(m.code,8).toUpperCase().replace(/[^A-Z0-9]/g,""),
    status: ["waiting","playing","finished","closed"].includes(m.status)?m.status:"waiting",
    names: {blue:str(m.names?.blue,18)||"Көк", red:str(m.names?.red,18)},
    guestOnline: !!m.guestOnline, difficulty: DIFF[m.difficulty]?m.difficulty:"easy",
    turn: m.turn==="red"?"red":"blue", winner: m.winner==="red"||m.winner==="blue"?m.winner:null,
    scores: pair(m.scores), correct: pair(m.correct), wrong: pair(m.wrong), captured: pair(m.captured), pieces: pair(m.pieces),
    started: num(m.started), solving: str(m.solving,160)
  };
}
function onReport(raw){
  if (!raw || typeof raw!=="object" || raw.t!=="room") return;
  const d=clean(raw); if (!d.code) return;
  const prev=rooms.get(d.code);
  if (d.status==="finished" && d.started && !hist.some(h=>h.code===d.code && h.started===d.started)){
    hist.unshift({code:d.code, started:d.started, ended:Date.now(), names:d.names, winner:d.winner, scores:d.scores, correct:d.correct, wrong:d.wrong});
    saveHist();
  }
  if (d.status==="closed"){ if (prev) { prev.gone=true; prev.at=Date.now(); } schedule(); return; }
  rooms.set(d.code,{d, at:Date.now(), gone:false});
  schedule();
}

/* -------- rendering -------- */
let pending=false;
function schedule(){ if(!pending){ pending=true; requestAnimationFrame(()=>{ pending=false; render(); }); } }
const STATUS_TXT = {playing:"Ойын жүріп жатыр", waiting:"Қарсылас күтуде", finished:"Аяқталды", stale:"Байланыс жоқ"};
function el(tag,cls,text){ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function player(d,color,right){
  const p=el("div","pl"+(right?" r":"")+(d.status==="playing"&&d.turn===color?" turn":""));
  const nm=el("div","nm"); const dot=el("span","dot "+(color==="blue"?"blue-dot":"red-dot"));
  const name = d.names[color] || (color==="red" ? "— күтуде —" : "Көк");
  nm.append(dot, document.createTextNode(name));
  const sub=el("div","sub",`Дұрыс ${d.correct[color]} · қате ${d.wrong[color]} · ${d.pieces[color]} дойбы`);
  p.append(nm,sub); return p;
}
function render(){
  const now=Date.now();
  for (const [k,r] of rooms) if (now-r.at>DROP_MS || (r.gone && now-r.at>4000)) rooms.delete(k);
  const list=[...rooms.values()].map(r=>({...r, stale: now-r.at>STALE_MS}));
  const order={playing:0,waiting:1,finished:2};
  list.sort((a,b)=> (a.stale-b.stale) || (order[a.d.status]-order[b.d.status]) || (b.d.started-a.d.started) || a.d.code.localeCompare(b.d.code));
  const fresh=list.filter(r=>!r.stale&&!r.gone);
  const playing=fresh.filter(r=>r.d.status==="playing");
  $("kPlaying").textContent=playing.length;
  $("kWaiting").textContent=fresh.filter(r=>r.d.status==="waiting").length;
  $("kPlayers").textContent=fresh.reduce((n,r)=>n+1+(r.d.guestOnline&&r.d.names.red?1:0),0);
  let c=0,w=0; for (const r of fresh){ c+=r.d.correct.blue+r.d.correct.red; w+=r.d.wrong.blue+r.d.wrong.red; }
  $("kAcc").textContent = c+w ? Math.round(100*c/(c+w))+"%" : "—";

  const box=$("rooms"); box.innerHTML="";
  if (!list.length){
    box.append(el("div","empty","Әзірге бөлме жоқ. Оқушылар «Онлайн · досыңмен ойна» режимінде бөлме ашқанда, олар осында шығады."));
  }
  for (const r of list){
    const d=r.d, st=r.stale?"stale":d.status;
    const card=el("article","room "+st+(r.stale?" stale":""));
    const top=el("div","room-top");
    const left=el("div"); left.append(el("span","code",d.code), document.createTextNode("  ·  "+DIFF[d.difficulty]));
    top.append(left, el("span","badge "+st, d.status==="finished" && d.winner && !r.stale ? `Жеңді: ${d.names[d.winner]||d.winner}` : STATUS_TXT[st]));
    card.append(top);
    const vs=el("div","vs");
    const sc=el("div","sc"); sc.append(document.createTextNode(`${d.scores.blue} : ${d.scores.red}`)); sc.append(el("small",null,"ұпай"));
    vs.append(player(d,"blue",false), sc, player(d,"red",true));
    card.append(vs);
    if (d.status!=="waiting"){
      const tb=d.pieces.blue+d.pieces.red||1, bar=el("div","bar");
      const b=el("i","b"); b.style.width=(100*d.pieces.blue/tb)+"%"; const rr=el("i","r"); rr.style.width=(100*d.pieces.red/tb)+"%";
      bar.append(b,rr); bar.title="Тақтада қалған дойбылар"; card.append(bar);
    }
    if (d.status==="playing" && d.solving && !r.stale){
      const s=el("div","solv"); s.append(document.createTextNode((d.names[d.turn]||"Ойыншы")+" шешіп жатыр: ")); const m=el("span"); tex(m,d.solving); s.append(m); card.append(s);
    }
    const foot=el("div","room-foot");
    const add=(label,val)=>{ const sp=el("span"); sp.append(document.createTextNode(label+" ")); sp.append(el("b",null,val)); foot.append(sp); };
    if (d.started) add("Ұзақтығы", fmtDur(now-d.started));
    add("Ұрды", `${d.captured.blue} / ${d.captured.red}`);
    if (d.status!=="waiting" && !d.guestOnline) add("Қызыл", "байланыста жоқ");
    add("Жаңартылды", r.stale ? `${Math.round((now-r.at)/1000)} с бұрын` : "жаңа ғана");
    card.append(foot);
    box.append(card);
  }
  $("updated").textContent = list.length ? `${fresh.length} белсенді бөлме` : "";

  const tb=$("hist"); tb.innerHTML="";
  if (!hist.length){ const tr=el("tr"); const td=el("td",null,"Әзірге аяқталған ойын жоқ."); td.colSpan=7; td.style.color="var(--muted)"; tr.append(td); tb.append(tr); }
  for (const h of hist.slice(0,50)){
    const tr=el("tr");
    tr.append(el("td",null,fmtTime(h.ended)));
    tr.append(el("td",h.winner==="blue"?"win":null,h.names.blue));
    tr.append(el("td",h.winner==="red"?"win":null,h.names.red||"—"));
    tr.append(el("td",null,h.winner?(h.names[h.winner]||"—"):"—"));
    tr.append(el("td","num",`${h.scores.blue} : ${h.scores.red}`));
    tr.append(el("td","num",`${h.correct.blue+h.correct.red} / ${h.wrong.blue+h.wrong.red}`));
    tr.append(el("td","num",fmtDur(h.ended-h.started)));
    tb.append(tr);
  }
}
$("clearHist").onclick=()=>{ hist=[]; saveHist(); render(); };

/* -------- the teacher's peer -------- */
let peer=null, retry=null;
function start(key){
  if (typeof window.Peer!=="function"){ live("err","Байланыс кітапханасы жүктелмеді. Интернетті тексеріп, бетті жаңартыңыз."); return; }
  try{ peer && peer.destroy(); }catch{}
  live("","Қосылуда…");
  peer=new Peer(PREFIX+"teacher-"+key, peerOptions());
  peer.on("open",()=>live("on","Қосулы. Бөлмелер осында шығады."));
  peer.on("connection",conn=>{
    conn.on("data",onReport);
    conn.on("error",()=>{});
  });
  peer.on("disconnected",()=>{ live("err","Байланыс үзілді. Қайта қосылуда…"); try{ peer.reconnect(); }catch{} });
  peer.on("error",err=>{
    if (err.type==="unavailable-id"){ live("err","Панель басқа қойындыда не құрылғыда ашық тұр. Сол жерді жауып, 30 секундтан кейін осы бет өзі қайта қосылады."); clearTimeout(retry); retry=setTimeout(()=>start(key),30000); return; }
    if (err.type==="network"||err.type==="server-error"||err.type==="socket-error"){ live("err","Байланыс серверіне қосылу мүмкін болмады. Қайта көруде…"); clearTimeout(retry); retry=setTimeout(()=>start(key),8000); }
  });
}
(async()=>{
  const key=(new URLSearchParams(location.search).get("k")||"").trim();
  if (!key){ gate(); return; }
  let ok=false; try{ ok = (await sha256(key))===KEY_HASH; }catch{ ok=false; }
  if (!ok){ gate("Сілтемедегі кілт дұрыс емес. Мұғалімге берілген толық сілтемені ашыңыз."); return; }
  render(); setInterval(render,2000);
  start(key);
})();
})();
