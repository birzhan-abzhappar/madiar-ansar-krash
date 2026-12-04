(() => {
"use strict";
const $ = id => document.getElementById(id);

/* ---------------- state ---------------- */
const state = {
  board: [], turn: "blue", selected: null, legal: [], pending: null,
  mode: "local", difficulty: "medium",
  scores: {blue:0, red:0}, correct: {blue:0, red:0}, wrong: {blue:0, red:0}, captured: {blue:0, red:0},
  attempts: 0, totalCorrect: 0, totalWrong: 0, started: 0, seconds: 45, timer: null,
  log: [], chain: false, chainPiece: null, finished: false, winner: null,
  oppSolving: null
};
// Everything both online players must agree on.
const SHARED = ["board","turn","difficulty","scores","correct","wrong","captured","totalCorrect","totalWrong","log","chain","chainPiece","finished","winner","started"];

/* ---------------- rules ---------------- */
const dirs = {blue:[[-1,-1],[-1,1]], red:[[1,-1],[1,1]], king:[[-1,-1],[-1,1],[1,-1],[1,1]]};
function initialBoard(){
  const b = Array.from({length:8}, () => Array(8).fill(null));
  for (let r=0;r<3;r++) for (let c=0;c<8;c++) if ((r+c)%2) b[r][c] = {color:"red", king:false};
  for (let r=5;r<8;r++) for (let c=0;c<8;c++) if ((r+c)%2) b[r][c] = {color:"blue", king:false};
  return b;
}
const dirsFor = p => p.king ? dirs.king : dirs[p.color];
function movesFor(b,r,c,capturesOnly=false){
  const p = b[r][c]; if (!p) return [];
  const out = [];
  for (const [dr,dc] of dirsFor(p)){
    const nr=r+dr, nc=c+dc;
    if (nr<0||nr>7||nc<0||nc>7) continue;
    if (!b[nr][nc] && !capturesOnly) out.push({from:[r,c], to:[nr,nc], capture:null});
    else if (b[nr][nc] && b[nr][nc].color !== p.color){
      const jr=nr+dr, jc=nc+dc;
      if (jr>=0&&jr<8&&jc>=0&&jc<8&&!b[jr][jc]) out.push({from:[r,c], to:[jr,jc], capture:[nr,nc]});
    }
  }
  return out;
}
function allMoves(b,color){
  const moves=[];
  for (let r=0;r<8;r++) for (let c=0;c<8;c++) if (b[r][c]?.color===color) moves.push(...movesFor(b,r,c));
  const caps = moves.filter(m=>m.capture);
  return caps.length ? caps : moves;
}
const count = (b,color) => b.flat().filter(p=>p?.color===color).length;
function legalForSelected(r,c){
  if (state.chain) return (state.chainPiece[0]===r && state.chainPiece[1]===c) ? movesFor(state.board,r,c,true) : [];
  return allMoves(state.board,state.turn).filter(m=>m.from[0]===r&&m.from[1]===c);
}

/* ---------------- rendering ---------------- */
const isOnline = () => state.mode === "online";
const myColor = () => net.role === "host" ? "blue" : "red";
const flipped = () => isOnline() && myColor() === "red";
const COLOR_NAME={blue:"Көк",red:"Қызыл"};
const nameOf = color => isOnline() ? (net.names[color] || COLOR_NAME[color]) : (state.mode==="cpu"&&color==="red"?"Компьютер":COLOR_NAME[color]);

function render(){
  const board = $("board"); board.innerHTML = "";
  const flip = flipped();
  for (let dr=0;dr<8;dr++) for (let dc=0;dc<8;dc++){
    const r = flip?7-dr:dr, c = flip?7-dc:dc;
    const sq = document.createElement("button");
    sq.className = `square ${(r+c)%2?"dark":"light"}`;
    sq.setAttribute("role","gridcell");
    sq.setAttribute("aria-label",`${String.fromCharCode(65+c)}${8-r}`);
    if (state.selected?.[0]===r && state.selected?.[1]===c) sq.classList.add("selected");
    const target = state.legal.find(m=>m.to[0]===r&&m.to[1]===c);
    if (target) sq.classList.add(target.capture?"capture-target":"target");
    const p = state.board[r][c];
    if (p){ const piece=document.createElement("div"); piece.className=`piece ${p.color}${p.king?" king":""}`; sq.append(piece); }
    sq.addEventListener("click",()=>squareClick(r,c));
    board.append(sq);
  }
  const mine = isOnline() && state.turn === myColor();
  $("turnLabel").textContent = isOnline() ? (mine ? "СІЗДІҢ ЖҮРІСІҢІЗ" : nameOf(state.turn).toUpperCase()+" ЖҮРЕДІ") : nameOf(state.turn).toUpperCase()+" ЖҮРЕДІ";
  $("blueCard").classList.toggle("active",state.turn==="blue");
  $("redCard").classList.toggle("active",state.turn==="red");
  $("blueScore").innerHTML = state.scores.blue+' <small>ҰПАЙ</small>';
  $("redScore").innerHTML = state.scores.red+' <small>ҰПАЙ</small>';
  $("blueCaptured").textContent = state.captured.blue; $("redCaptured").textContent = state.captured.red;
  $("blueCorrect").textContent = state.correct.blue; $("redCorrect").textContent = state.correct.red;
  $("blueRemain").textContent = count(state.board,flip?"red":"blue")+" дойбы";
  $("redRemain").textContent = count(state.board,flip?"blue":"red")+" дойбы";
  const total = state.totalCorrect+state.totalWrong, acc = total?Math.round(100*state.totalCorrect/total):0;
  $("accuracy").textContent = acc+"%"; $("accuracyBar").style.width = acc+"%";
  $("rightCount").textContent = state.totalCorrect; $("wrongCount").textContent = state.totalWrong;
  const log = $("moveLog"); log.innerHTML = "";
  if (!state.log.length) log.textContent = "Жүрістер тарихы осында шығады.";
  for (const x of state.log.slice(-12)){ const d=document.createElement("div"); d.className=x.ok?"good":"bad"; d.textContent=x.text; log.append(d); }
  let status;
  if (isOnline() && state.oppSolving && !mine) status = nameOf(state.turn).toUpperCase()+" ЕСЕП ШЫҒАРУДА: "+state.oppSolving;
  else if (isOnline() && !mine) status = "ҚАРСЫЛАСТЫҢ ЖҮРІСІ";
  else status = state.chain ? "ҰРУДЫ ЖАЛҒАСТЫРЫҢЫЗ" : (allMoves(state.board,state.turn).some(m=>m.capture) ? "ҰРУ МІНДЕТТІ" : "ДОЙБЫНЫ ТАҢДАҢЫЗ");
  $("boardStatus").textContent = status;
  $("topLeft").innerHTML = flip ? 'ҚЫЗЫЛ <small>▲</small>' : 'КӨК <small>▲</small>';
  $("topRight").innerHTML = flip ? 'КӨК <small>▼</small>' : 'ҚЫЗЫЛ <small>▼</small>';
}

function squareClick(r,c){
  if (state.finished || state.pending) return;
  if (state.mode==="cpu" && state.turn==="red") return;
  if (isOnline() && (state.turn!==myColor() || !net.connected)) return;
  const p = state.board[r][c];
  if (state.selected){
    const m = state.legal.find(x=>x.to[0]===r&&x.to[1]===c);
    if (m){ startChallenge(m); return; }
    if (p?.color===state.turn && !state.chain){ selectPiece(r,c); return; }
    if (!state.chain){ state.selected=null; state.legal=[]; }
    render(); return;
  }
  if (p?.color===state.turn) selectPiece(r,c);
}
function selectPiece(r,c){
  const moves = legalForSelected(r,c);
  if (!moves.length){ if(!state.chain){state.selected=null; state.legal=[];} render(); return; }
  state.selected=[r,c]; state.legal=moves; render();
}

/* ---------------- questions ---------------- */
const qBank = {
easy:[
{q:"∫ 2x dx",a:"x^2",h:"Дәреже ережесі: ∫xⁿdx = xⁿ⁺¹/(n+1). Сонда 2·x²/2 = x²."},
{q:"∫ 3x² dx",a:"x^3",h:"3·x³/3 = x³."},
{q:"∫ 4x³ dx",a:"x^4",h:"4·x⁴/4 = x⁴."},
{q:"∫ x dx",a:"x^2/2",h:"x¹ → x²/2."},
{q:"∫ 5 dx",a:"5x",h:"Тұрақты k-ның интегралы kx."},
{q:"∫ (2x + 1) dx",a:"x^2+x",h:"Әр мүшені бөлек интегралдаңыз: x² + x."},
{q:"∫ (3x² + 2x) dx",a:"x^3+x^2",h:"Әр мүшені бөлек: x³ + x²."},
{q:"∫ cos x dx",a:"sin(x)",h:"(sin x)′ = cos x."},
{q:"∫ sin x dx",a:"-cos(x)",h:"(−cos x)′ = sin x."},
{q:"∫ eˣ dx",a:"e^x",h:"eˣ-тің туындысы өзіне тең."},
{q:"∫ 2eˣ dx",a:"2e^x",h:"Тұрақты көбейткішті сыртқа шығарыңыз: 2eˣ."},
{q:"∫ 1/x dx",a:"ln(abs(x))",h:"∫ 1/x dx = ln|x|."}],
medium:[
{q:"∫ (x² + 1) dx",a:"x^3/3+x",h:"Дәреже ережесі: x³/3 + x."},
{q:"∫ (eˣ + 1) dx",a:"e^x+x",h:"Әр мүшені бөлек: eˣ + x."},
{q:"∫ (cos x + 1) dx",a:"sin(x)+x",h:"Әр мүшені бөлек: sin x + x."},
{q:"∫ 2cos x dx",a:"2sin(x)",h:"Тұрақтыны сыртқа шығарыңыз: 2 sin x."},
{q:"∫ 3/x dx",a:"3ln(abs(x))",h:"3 · ln|x|."},
{q:"∫ e²ˣ dx",a:"e^(2x)/2",h:"u = 2x алмастыруы: e²ˣ/2."},
{q:"∫ cos(2x) dx",a:"sin(2x)/2",h:"u = 2x алмастыруы: sin(2x)/2."},
{q:"∫ sin(2x) dx",a:"-cos(2x)/2",h:"u = 2x алмастыруы: −cos(2x)/2."},
{q:"∫ 1/(x+1) dx",a:"ln(abs(x+1))",h:"u = x+1 алмастыруы: ln|x+1|."},
{q:"∫ 2(x+1) dx",a:"(x+1)^2",h:"u = x+1 алмастыруы: (x+1)²."},
{q:"∫ 2x·e^(x²) dx",a:"e^(x^2)",h:"u = x², du = 2x dx. Жауабы: e^(x²)."},
{q:"∫ 2x/(x²+1) dx",a:"ln(x^2+1)",h:"u = x²+1, du = 2x dx. Жауабы: ln(x²+1)."}],
hard:[
{q:"∫₀¹ 2x dx",a:"1",definite:true,h:"x² |₀¹ = 1 − 0 = 1."},
{q:"∫₀² x dx",a:"2",definite:true,h:"x²/2 |₀² = 2."},
{q:"∫₀³ 2 dx",a:"6",definite:true,h:"2x |₀³ = 6."},
{q:"∫₀¹ 3x² dx",a:"1",definite:true,h:"x³ |₀¹ = 1."},
{q:"∫₁² 2x dx",a:"3",definite:true,h:"x² |₁² = 4 − 1 = 3."},
{q:"∫₀² 3x² dx",a:"8",definite:true,h:"x³ |₀² = 8."},
{q:"∫₀¹ (2x + 1) dx",a:"2",definite:true,h:"(x² + x) |₀¹ = 2."},
{q:"∫₀¹ 4x³ dx",a:"1",definite:true,h:"x⁴ |₀¹ = 1."},
{q:"∫₀^π sin x dx",a:"2",definite:true,h:"−cos x |₀^π = 1 + 1 = 2."},
{q:"∫₀^(π/2) cos x dx",a:"1",definite:true,h:"sin x |₀^(π/2) = 1."},
{q:"∫₁^e 1/x dx",a:"1",definite:true,h:"ln x |₁^e = 1 − 0 = 1."}]
};
const DIFF_NAME={easy:"ЖЕҢІЛ",medium:"ОРТАША",hard:"АНЫҚТАЛҒАН"};
function pickQuestion(){ const arr=qBank[state.difficulty]||qBank.medium; return {...arr[Math.floor(Math.random()*arr.length)]}; }

/* ---------------- challenge ---------------- */
function startChallenge(m){
  state.pending=m; state.attempts=0;
  const q=pickQuestion(); state.currentQ=q;
  $("challengeTag").textContent=`ИНТЕГРАЛ ЕСЕБІ · ${DIFF_NAME[state.difficulty]||""}`;
  $("question").textContent=q.q;
  $("questionHint").textContent=q.definite?"Жауапты сан түрінде жазыңыз.":"Алғашқы функцияны жазыңыз. +C жазбасаңыз да болады.";
  $("answer").value=""; $("feedback").textContent=""; $("feedback").className="feedback";
  $("attempts").textContent="2 мүмкіндік бар"; $("submitAnswer").disabled=false;
  $("challenge").classList.remove("hidden"); $("answer").focus();
  startClock();
  if (isOnline()) net.send({t:"solving", q:q.q});
}
function startClock(){
  state.seconds=45; $("timer").textContent="45"; $("timerBar").style.width="100%";
  clearInterval(state.timer);
  state.timer=setInterval(()=>{
    state.seconds--; $("timer").textContent=state.seconds; $("timerBar").style.width=(state.seconds/45*100)+"%";
    if (state.seconds<=0){ clearInterval(state.timer); wrongAnswer(true); }
  },1000);
}
function tokenize(s){s=s.toLowerCase().replace(/\|([^|]+)\|/g,"(abs($1))").replace(/(atan|sin|cos|tan|ln|exp|sqrt)x/g,"$1(x)").replace(/arctg/g,"atan").replace(/tg/g,"tan").replace(/π/g,"pi").replace(/²/g,"^2").replace(/³/g,"^3").replace(/−/g,"-").replace(/×/g,"*").replace(/÷/g,"/").replace(/\s+/g,"").replace(/,/g,".");s=s.replace(/(\d)(x|e|pi|ln|sin|cos|tan|atan)/g,"$1*$2").replace(/(x|e|pi|\))(?=(x|e|pi|\())/g,"$1*").replace(/(\d)\(/g,"$1*(").replace(/\)(\d|x|e|p)/g,")*$1");return s}
function parseExpression(input,x){let s=tokenize(input).replace(/\+c/g,"");let i=0;function eat(t){if(s.slice(i,i+t.length)===t){i+=t.length;return true}return false}function expr(){let v=term();while(true){if(eat("+"))v+=term();else if(eat("-"))v-=term();else break}return v}function term(){let v=power();while(true){if(eat("*"))v*=power();else if(eat("/"))v/=power();else break}return v}function power(){let v=unary();if(eat("^"))v=Math.pow(v,power());return v}function unary(){if(eat("+"))return unary();if(eat("-"))return -unary();return atom()}function atom(){if(eat("(")){let v=expr();if(!eat(")"))throw Error(")");return v}for(let fn of ["atan","sqrt","abs","sin","cos","tan","ln","log","exp"]){if(eat(fn)){if(!eat("("))throw Error("(");let v=expr();if(!eat(")"))throw Error(")");return ({atan:Math.atan,sqrt:Math.sqrt,abs:Math.abs,sin:Math.sin,cos:Math.cos,tan:Math.tan,ln:Math.log,log:Math.log,exp:Math.exp})[fn](v)}}if(eat("pi"))return Math.PI;if(eat("e"))return Math.E;if(eat("x"))return x;let m=s.slice(i).match(/^(?:\d+\.?\d*|\.\d+)/);if(m){i+=m[0].length;return Number(m[0])}throw Error("token")}let v=expr();if(i!==s.length||!Number.isFinite(v))throw Error("invalid");return v}
function derivativeOf(input,x){const h=1e-5*Math.max(1,Math.abs(x));return (parseExpression(input,x+h)-parseExpression(input,x-h))/(2*h)}
function equivalent(user,q){if(q.definite){try{return Math.abs(parseExpression(user,0)-parseExpression(q.a,0))<1e-3}catch{return false}}const expr=user.replace(/\+c/ig,"").replace(/c$/i,"");const pts=[0.37,0.71,1.13,1.61,2.17,2.83,-0.43,-1.27];try{let ok=0;for(const x of pts){let b;try{b=derivativeOf(q.a,x)}catch{continue}if(!Number.isFinite(b))continue;let a;try{a=derivativeOf(expr,x)}catch(e){if(e.message==="invalid")continue;throw e}if(!Number.isFinite(a))continue;if(Math.abs(a-b)>=0.018*Math.max(1,Math.abs(b)))return false;ok++}return ok>=4}catch{return false}}

function wrongAnswer(timeout=false){
  state.attempts++; state.totalWrong++; state.wrong[state.turn]++;
  render(); sendState();
  if (state.attempts<2){
    $("feedback").textContent=timeout?"Уақыт бітті. Тағы бір рет көріңіз.":"Дұрыс емес. Ережені тексеріп, қайта көріңіз.";
    if (timeout) startClock();
    $("attempts").textContent="1 мүмкіндік қалды"; $("answer").value=""; $("answer").focus();
  } else {
    clearInterval(state.timer);
    $("feedback").textContent=`Мүмкіндік бітті. Дұрыс жауап: ${state.currentQ.a}${state.currentQ.definite?"":" + C"}. ${state.currentQ.h}`;
    $("attempts").textContent="Жүріс жасалмады"; $("submitAnswer").disabled=true;
    state.log.push({ok:false,text:`✗ ${nameOf(state.turn)} шеше алмады: ${state.currentQ.q}`});
    setTimeout(()=>{ closeChallenge(); cancelMove(); },3600);
  }
}
function checkAnswer(){
  const val=$("answer").value.trim(); if (!val || !state.pending) return;
  $("submitAnswer").disabled=true;
  if (equivalent(val,state.currentQ)){
    clearInterval(state.timer);
    state.totalCorrect++; state.correct[state.turn]++; state.scores[state.turn]+=state.pending.capture?3:1;
    state.log.push({ok:true,text:`✓ ${nameOf(state.turn)} шешті: ${state.currentQ.q}`});
    $("feedback").textContent="Дұрыс! Жүріс қабылданды."; $("feedback").className="feedback success";
    render();
    setTimeout(()=>{ const m=state.pending; closeChallenge(); applyMove(m); },550);
  } else { wrongAnswer(); $("submitAnswer").disabled=false; }
}
function closeChallenge(){
  clearInterval(state.timer); $("challenge").classList.add("hidden"); $("submitAnswer").disabled=false;
  if (isOnline()) net.send({t:"idle"});
}
function cancelMove(){
  state.pending=null;
  if (state.chain){ endTurn(); return; }
  state.selected=null; state.legal=[]; render(); sendState();
}

/* ---------------- moves & turns ---------------- */
function applyMove(m){
  if (!m) return;
  state.pending=null;
  const [r,c]=m.from, [nr,nc]=m.to, p=state.board[r][c];
  state.board[nr][nc]=p; state.board[r][c]=null;
  if (m.capture){ state.board[m.capture[0]][m.capture[1]]=null; state.captured[state.turn]++; state.scores[state.turn]+=2; }
  let crowned=false;
  if ((p.color==="blue"&&nr===0)||(p.color==="red"&&nr===7)){ crowned=!p.king; p.king=true; }
  state.log.push({ok:true,text:`${nameOf(state.turn)}: ${String.fromCharCode(65+c)}${8-r} → ${String.fromCharCode(65+nc)}${8-nr}${m.capture?" · ұрды":""}${crowned?" · дамка":""}`});
  if (m.capture && !crowned){
    const follow=movesFor(state.board,nr,nc,true);
    if (follow.length){
      state.chain=true; state.chainPiece=[nr,nc]; state.selected=[nr,nc]; state.legal=follow;
      render(); sendState();
      if (state.mode==="cpu"&&state.turn==="red") setTimeout(cpuTurn,550);
      return;
    }
  }
  endTurn();
}
function endTurn(){
  state.chain=false; state.chainPiece=null; state.selected=null; state.legal=[];
  const opponent = state.turn==="blue"?"red":"blue";
  state.turn=opponent; render();
  if (count(state.board,opponent)===0 || allMoves(state.board,opponent).length===0){
    finish(opponent==="blue"?"red":"blue"); return;
  }
  sendState();
  if (state.mode==="cpu"&&state.turn==="red") setTimeout(cpuTurn,650);
}
function cpuTurn(){
  if (state.finished||state.turn!=="red") return;
  const moves = state.chain ? state.legal.slice() : allMoves(state.board,"red");
  if (!moves.length){ finish("blue"); return; }
  const m = moves.sort((a,b)=>(b.capture?10:0)+(Math.random()*2)-(a.capture?10:0)-(Math.random()*2))[0];
  state.currentQ=pickQuestion(); state.totalCorrect++; state.correct.red++; state.scores.red+=m.capture?3:1;
  state.log.push({ok:true,text:`✓ Компьютер шешті: ${state.currentQ.q}`});
  applyMove(m);
}
function finish(winner){
  state.finished=true; state.winner=winner;
  sendState(); showResult();
}
function showResult(){
  clearInterval(state.timer); $("challenge").classList.add("hidden");
  const winner=state.winner;
  const total=state.totalCorrect+state.totalWrong, acc=total?Math.round(state.totalCorrect/total*100):0;
  const d=Math.floor((Date.now()-state.started)/1000), fmt=`${String(Math.floor(d/60)).padStart(2,"0")}:${String(d%60).padStart(2,"0")}`;
  let title = nameOf(winner).toUpperCase()+" ЖЕҢДІ", sub = "Тамаша ойын! Стратегия мен интеграл бірге жеңді.";
  if (isOnline()){ const won = winner===myColor(); title = won?"СІЗ ЖЕҢДІҢІЗ":nameOf(winner).toUpperCase()+" ЖЕҢДІ"; sub = won?"Тамаша ойын! Стратегия мен интеграл бірге жеңді.":"Жақсы ойын болды. Қайта ойнап көріңіз!"; }
  $("winner").textContent=title; $("winner").style.color=winner==="blue"?"#69b4ff":"#ff7184";
  $("resultSubtitle").textContent=sub;
  $("finalScore").textContent=`${state.scores.blue}–${state.scores.red}`; $("finalAccuracy").textContent=acc+"%";
  $("finalCorrect").textContent=state.totalCorrect; $("finalWrong").textContent=state.totalWrong;
  $("finalCaptures").textContent=state.captured.blue+state.captured.red; $("duration").textContent=fmt;
  $("againBtn").textContent = isOnline() ? "Қайта ойнау →" : "Тағы ойнау →";
  $("result").classList.remove("hidden");
  const hist=loadStats(); hist.games=(hist.games||0)+1; hist.best=Math.max(hist.best||0,acc);
  try{ localStorage.setItem("ic_stats",JSON.stringify(hist)); }catch{}
  updateStats();
}
function loadStats(){ try{ return JSON.parse(localStorage.getItem("ic_stats")||"{}"); }catch{ return {}; } }
function updateStats(){ const s=loadStats(); $("gamesPlayed").textContent=s.games||0; $("bestAccuracy").textContent=s.best==null?"—":s.best+"%"; }

function freshGame(){
  Object.assign(state,{board:initialBoard(),turn:"blue",selected:null,legal:[],pending:null,scores:{blue:0,red:0},correct:{blue:0,red:0},wrong:{blue:0,red:0},captured:{blue:0,red:0},attempts:0,totalCorrect:0,totalWrong:0,started:Date.now(),log:[],chain:false,chainPiece:null,finished:false,winner:null,oppSolving:null});
}
function showGame(){
  $("blueLabel").textContent = isOnline() ? (myColor()==="blue"?"СІЗ":"ҚАРСЫЛАС") : "1-ОЙЫНШЫ";
  $("redLabel").textContent = isOnline() ? (myColor()==="red"?"СІЗ":"ҚАРСЫЛАС") : (state.mode==="cpu"?"КОМПЬЮТЕР":"2-ОЙЫНШЫ");
  $("blueName").textContent = nameOf("blue").toUpperCase();
  $("redName").textContent = nameOf("red").toUpperCase();
  $("newGameBtn").textContent = isOnline() ? "Ойыннан шығу" : "Жаңа ойын ↗";
  $("setup").classList.add("hidden"); $("game").classList.remove("hidden"); $("result").classList.add("hidden");
  render();
}
function newGame(){
  state.mode=$("mode").value; state.difficulty=$("difficulty").value;
  freshGame(); showGame();
}
function showHome(){
  $("game").classList.add("hidden"); $("setup").classList.remove("hidden"); $("result").classList.add("hidden");
  $("challenge").classList.add("hidden"); clearInterval(state.timer);
  syncSetup();
}
function askConfirm(t,m,yes){
  $("cfTitle").textContent=t; $("cfMsg").textContent=m; $("confirm").classList.remove("hidden");
  $("cfYes").onclick=()=>{ $("confirm").classList.add("hidden"); yes(); };
  $("cfNo").onclick=()=>$("confirm").classList.add("hidden");
}

/* ---------------- online (PeerJS) ---------------- */
const ALPH="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PREFIX="integral-checkers-v1-";
const net = { peer:null, conn:null, role:null, code:"", names:{blue:"",red:""}, connected:false, myName:"" };
function peerOptions(){
  const q=new URLSearchParams(location.search);
  if (q.get("peerhost")) return {host:q.get("peerhost"), port:+(q.get("peerport")||9000), path:q.get("peerpath")||"/", secure:q.get("peersecure")==="1"};
  return {};
}
net.send = msg => { if (net.conn && net.conn.open) { try{ net.conn.send(msg); }catch{} } };
function sendState(){
  if (!isOnline()) return;
  const s={}; for (const k of SHARED) s[k]=state[k];
  net.send({t:"state", s: JSON.parse(JSON.stringify(s))});
}
function receiveState(s){
  for (const k of SHARED) if (k in s) state[k]=s[k];
  state.oppSolving=null;
  if (state.turn===myColor() && state.chain){ state.selected=state.chainPiece; state.legal=movesFor(state.board,state.chainPiece[0],state.chainPiece[1],true); }
  else if (state.turn!==myColor()){ state.selected=null; state.legal=[]; }
  render();
  if (state.finished && $("result").classList.contains("hidden")) showResult();
  if (!state.finished) $("result").classList.add("hidden");
}
function setLobby(msg, isError=false){ const el=$("lobbyMsg"); el.textContent=msg; el.classList.toggle("err",isError); }
function banner(msg, actionLabel, action){
  const b=$("netBanner");
  if (!msg){ b.classList.add("hidden"); return; }
  $("netMsg").textContent=msg; b.classList.remove("hidden");
  const btn=$("netAction");
  if (actionLabel){ btn.textContent=actionLabel; btn.onclick=action; btn.classList.remove("hidden"); } else btn.classList.add("hidden");
}
function myNickname(){
  let n=$("nickname").value.trim().replace(/\s+/g," ").slice(0,18);
  if (!n){ setLobby("Алдымен атыңызды жазыңыз.",true); $("nickname").focus(); return null; }
  try{ localStorage.setItem("ic_name",n); }catch{}
  return n;
}
function teardown(){
  try{ net.conn && net.conn.close(); }catch{}
  try{ net.peer && net.peer.destroy(); }catch{}
  net.peer=null; net.conn=null; net.connected=false; net.role=null; net.oppLeft=false;
  banner(null);
}
function needPeer(){
  if (typeof window.Peer!=="function"){ setLobby("Онлайн ойын жүктелмеді. Интернетті тексеріп, бетті жаңартыңыз.",true); return false; }
  return true;
}
function wireConn(conn){
  if (net.role!=="host") net.conn=conn;
  conn.on("data", msg=>onData(msg,conn));
  conn.on("close", ()=>{ if (net.conn!==conn) return; net.connected=false; onDisconnect(); });
  conn.on("error", ()=>{});
}
function onDisconnect(){
  if (net.oppLeft) return;
  if (!isOnline() || $("game").classList.contains("hidden")){ if(net.role==="host"){ setLobby("Қарсылас шығып кетті. Біреудің қосылуын күтудеміз…"); } return; }
  state.oppSolving=null; render();
  if (net.role==="host") banner("Қарсыласпен байланыс үзілді. Сол кодпен қайта кіруін күтудеміз…");
  else banner("Бөлме иесімен байланыс үзілді.","Қайта қосылу",()=>joinRoom(net.code,true));
}

function createRoom(){
  if (!needPeer()) return;
  const name=myNickname(); if (!name) return;
  teardown();
  net.role="host"; net.myName=name; net.names={blue:name, red:""};
  state.difficulty=$("difficulty").value;
  const tryOpen = (attempt) => {
    net.code=Array.from({length:5},()=>ALPH[Math.floor(Math.random()*ALPH.length)]).join("");
    const peer=new Peer(PREFIX+net.code, peerOptions()); net.peer=peer;
    setLobby("Бөлме ашылып жатыр…");
    peer.on("open", ()=>{
      $("roomCode").textContent=net.code; $("waiting").classList.remove("hidden"); $("onlineForm").classList.add("hidden");
      setLobby("Осы кодты досыңызға жіберіңіз. Ол қосылғанда ойын басталады.");
    });
    peer.on("connection", conn=>wireConn(conn));
    peer.on("disconnected", ()=>{ try{ peer.reconnect(); }catch{} });
    peer.on("error", err=>{
      if (err.type==="unavailable-id" && attempt<4){ try{peer.destroy();}catch{} tryOpen(attempt+1); return; }
      if (err.type==="peer-unavailable") return;
      setLobby("Байланыс қатесі ("+(err.type||"белгісіз")+"). Қайта көріңіз.",true);
    });
  };
  tryOpen(0);
}
function joinRoom(code, rejoin=false){
  if (!needPeer()) return;
  code=(code||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
  if (code.length!==5){ setLobby("Бөлме коды 5 таңбадан тұрады.",true); return; }
  const name = rejoin ? net.myName : myNickname(); if (!name) return;
  teardown();
  net.role="guest"; net.code=code; net.myName=name;
  setLobby(code+" бөлмесіне қосылуда…");
  if (rejoin) banner("Қайта қосылуда…");
  const peer=new Peer(peerOptions()); net.peer=peer;
  const timeout=setTimeout(()=>{ if(!net.connected){ const m=code+" бөлмесіне қосылу мүмкін болмады. Кодты және досыңыздың ойынды жаппағанын тексеріңіз."; setLobby(m,true); if(rejoin) banner(m,"Қайта көру",()=>joinRoom(code,true)); } },15000);
  peer.on("open", ()=>{
    const conn=peer.connect(PREFIX+code,{reliable:true});
    wireConn(conn);
    conn.on("open", ()=>{ clearTimeout(timeout); conn.send({t:"hello", name}); });
  });
  peer.on("error", err=>{
    clearTimeout(timeout);
    const m = err.type==="peer-unavailable" ? code+" бөлмесі табылмады. Кодты тексеріңіз." : "Байланыс қатесі ("+(err.type||"белгісіз")+").";
    setLobby(m,true); if (rejoin) banner(m,"Қайта көру",()=>joinRoom(code,true));
  });
}
function hostStart(resume){
  state.mode="online";
  if (!resume){ state.difficulty=$("difficulty").value; freshGame(); }
  const s={}; for (const k of SHARED) s[k]=state[k];
  net.send({t:"start", names:net.names, s:JSON.parse(JSON.stringify(s))});
  banner(null); showGame();
  if (state.finished) showResult();
}
function onData(msg,conn){
  if (!msg || typeof msg!=="object") return;
  if (net.role==="host" && conn!==net.conn && msg.t!=="hello") return;
  switch (msg.t){
    case "hello": {
      if (net.role!=="host") return;
      const name=String(msg.name||"2-ойыншы").slice(0,18);
      const busy = net.conn && net.conn!==conn && net.conn.open && net.connected;
      // The same student coming back (e.g. after a page reload) takes the seat back; anyone else is turned away.
      if (busy && name!==net.names.red){ conn.send({t:"full"}); setTimeout(()=>conn.close(),300); return; }
      const old=net.conn; net.conn=conn; if (old && old!==conn){ try{ old.close(); }catch{} }
      net.connected=true;
      net.names.red=name;
      hostStart(isOnline() && !$("game").classList.contains("hidden") && state.started>0);
      break; }
    case "start":
      if (net.role!=="guest") return;
      net.connected=true; net.oppLeft=false; state.mode="online";
      net.names={blue:String(msg.names?.blue||"1-ойыншы").slice(0,18), red:String(msg.names?.red||net.myName).slice(0,18)};
      banner(null);
      for (const k of SHARED) if (msg.s && k in msg.s) state[k]=msg.s[k];
      showGame(); receiveState(msg.s||{});
      break;
    case "state": receiveState(msg.s||{}); break;
    case "solving": state.oppSolving=String(msg.q||"").slice(0,60); render(); break;
    case "idle": state.oppSolving=null; render(); break;
    case "rematch":
      if (net.role==="host") hostStart(false);
      else { $("result").classList.add("hidden"); banner("Жаңа ойын басталуда…"); }
      break;
    case "bye":
      net.connected=false; net.oppLeft=true;
      banner(nameOf(net.role==="host"?"red":"blue")+" ойыннан шықты.","Басты бетке",()=>{ teardown(); showHome(); });
      break;
    case "full": setLobby("Бұл бөлмеде екі ойыншы бар.",true); teardown(); break;
  }
}
function leaveOnline(){ net.send({t:"bye"}); setTimeout(()=>{ teardown(); showHome(); },150); }

/* ---------------- setup screen ---------------- */
function syncSetup(){
  const online=$("mode").value==="online";
  $("onlinePanel").classList.toggle("hidden",!online);
  $("startBtn").classList.toggle("hidden",online);
  $("diffNote").classList.toggle("hidden",!online);
  if (!online){ teardown(); }
  if (!net.peer){ $("waiting").classList.add("hidden"); $("onlineForm").classList.remove("hidden"); setLobby(""); }
}
$("mode").addEventListener("change",syncSetup);
$("createBtn").onclick=createRoom;
$("joinBtn").onclick=()=>joinRoom($("joinCode").value);
$("joinCode").addEventListener("keydown",e=>{ if(e.key==="Enter") joinRoom($("joinCode").value); });
$("joinCode").addEventListener("input",e=>{ e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5); });
$("cancelRoom").onclick=()=>{ teardown(); syncSetup(); };
$("copyCode").onclick=async()=>{ try{ await navigator.clipboard.writeText(net.code); $("copyCode").textContent="Көшірілді"; setTimeout(()=>$("copyCode").textContent="Кодты көшіру",1500);}catch{} };
try{ $("nickname").value=localStorage.getItem("ic_name")||""; }catch{}

$("startBtn").onclick=newGame;
$("newGameBtn").onclick=()=> isOnline()
  ? askConfirm("Ойыннан шығасыз ба?","Қарсыласыңызға шыққаныңыз туралы хабар барады.",leaveOnline)
  : askConfirm("Жаңа ойын бастайсыз ба?","Қазіргі ойын жоғалады.",newGame);
$("submitAnswer").onclick=checkAnswer;
$("answer").addEventListener("keydown",e=>{ if(e.key==="Enter") checkAnswer(); });
$("closeChallenge").onclick=()=>askConfirm("Жүрістен бас тартасыз ба?","Бұл жүріс жасалмайды.",()=>{ closeChallenge(); cancelMove(); });
$("againBtn").onclick=()=>{
  if (!isOnline()){ newGame(); return; }
  if (!net.connected){ banner("Қарсылас қосылмаған."); return; }
  if (net.role==="host") hostStart(false); else { net.send({t:"rematch"}); $("result").classList.add("hidden"); banner("Қайта ойнауға сұраныс жіберілді…"); }
};
$("homeBtn").onclick=()=>{ if (isOnline()) leaveOnline(); else showHome(); };
$("helpBtn").onclick=$("rulesBtn").onclick=()=>$("help").classList.remove("hidden");
$("closeHelp").onclick=$("gotIt").onclick=()=>$("help").classList.add("hidden");
window.addEventListener("beforeunload",()=>{ if (isOnline()) net.send({t:"bye"}); });
updateStats(); syncSetup();
})();
