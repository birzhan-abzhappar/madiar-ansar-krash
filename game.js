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
  for (const x of state.log.slice(-12)){ const d=document.createElement("div"); d.className=x.ok?"good":"bad"; d.append(document.createTextNode(x.text+(x.tex?" ":""))); if(x.tex){ const m=document.createElement("span"); tex(m,x.tex); d.append(m); } log.append(d); }
  let status;
  const bs=$("boardStatus");
  if (isOnline() && state.oppSolving && !mine){ bs.textContent=nameOf(state.turn).toUpperCase()+" ЕСЕП ШЫҒАРУДА: "; const m=document.createElement("span"); m.className="status-math"; tex(m,state.oppSolving); bs.append(m); status=null; }
  else if (isOnline() && !mine) status = "ҚАРСЫЛАСТЫҢ ЖҮРІСІ";
  else status = state.chain ? "ҰРУДЫ ЖАЛҒАСТЫРЫҢЫЗ" : (allMoves(state.board,state.turn).some(m=>m.capture) ? "ҰРУ МІНДЕТТІ" : "ДОЙБЫНЫ ТАҢДАҢЫЗ");
  if (status!==null) bs.textContent = status;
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

/* ---------------- questions (multiple choice, LaTeX) ----------------
   q: the integral, a: correct option, w: three wrong options, h: short worked step */
const Q = (q,a,w,h) => ({q,a,w,h});
const qBank = {
easy:[
Q("\\int 2x\\,dx","x^{2}+C",["2x^{2}+C","\\dfrac{x^{2}}{2}+C","2+C"],"\\int x^{n}dx=\\dfrac{x^{n+1}}{n+1}+C \\;\\Rightarrow\\; 2\\cdot\\dfrac{x^{2}}{2}=x^{2}"),
Q("\\int 3x^{2}\\,dx","x^{3}+C",["6x+C","3x^{3}+C","\\dfrac{x^{3}}{3}+C"],"3\\cdot\\dfrac{x^{3}}{3}=x^{3}"),
Q("\\int 4x^{3}\\,dx","x^{4}+C",["12x^{2}+C","4x^{4}+C","\\dfrac{x^{4}}{4}+C"],"4\\cdot\\dfrac{x^{4}}{4}=x^{4}"),
Q("\\int x\\,dx","\\dfrac{x^{2}}{2}+C",["x^{2}+C","1+C","2x^{2}+C"],"\\int x^{1}dx=\\dfrac{x^{2}}{2}+C"),
Q("\\int x^{5}\\,dx","\\dfrac{x^{6}}{6}+C",["5x^{4}+C","x^{6}+C","\\dfrac{x^{5}}{5}+C"],"\\int x^{5}dx=\\dfrac{x^{6}}{6}+C"),
Q("\\int 5\\,dx","5x+C",["5+C","\\dfrac{5x^{2}}{2}+C","x^{5}+C"],"\\int k\\,dx=kx+C"),
Q("\\int (2x+1)\\,dx","x^{2}+x+C",["x^{2}+C","2x^{2}+x+C","2+C"],"\\int 2x\\,dx+\\int 1\\,dx=x^{2}+x+C"),
Q("\\int \\cos x\\,dx","\\sin x+C",["-\\sin x+C","\\cos x+C","-\\cos x+C"],"(\\sin x)'=\\cos x"),
Q("\\int \\sin x\\,dx","-\\cos x+C",["\\cos x+C","-\\sin x+C","\\sin x+C"],"(-\\cos x)'=\\sin x"),
Q("\\int e^{x}\\,dx","e^{x}+C",["xe^{x-1}+C","\\dfrac{e^{x+1}}{x+1}+C","e+C"],"(e^{x})'=e^{x}"),
Q("\\int 2e^{x}\\,dx","2e^{x}+C",["e^{2x}+C","2xe^{x}+C","\\dfrac{e^{x}}{2}+C"],"\\int k\\,e^{x}dx=k\\,e^{x}+C"),
Q("\\int \\dfrac{1}{x}\\,dx","\\ln|x|+C",["-\\dfrac{1}{x^{2}}+C","\\dfrac{1}{x^{2}}+C","x+C"],"(\\ln|x|)'=\\dfrac{1}{x}"),
Q("\\int \\dfrac{1}{x^{2}}\\,dx","-\\dfrac{1}{x}+C",["\\dfrac{1}{x}+C","-\\dfrac{2}{x^{3}}+C","\\ln x^{2}+C"],"\\int x^{-2}dx=\\dfrac{x^{-1}}{-1}=-\\dfrac{1}{x}"),
Q("\\int \\sqrt{x}\\,dx","\\dfrac{2}{3}x^{\\frac{3}{2}}+C",["\\dfrac{1}{2\\sqrt{x}}+C","\\dfrac{3}{2}x^{\\frac{3}{2}}+C","x^{\\frac{3}{2}}+C"],"\\int x^{\\frac{1}{2}}dx=\\dfrac{x^{\\frac{3}{2}}}{\\frac{3}{2}}=\\dfrac{2}{3}x^{\\frac{3}{2}}")],
medium:[
Q("\\int (x^{2}+1)\\,dx","\\dfrac{x^{3}}{3}+x+C",["x^{3}+x+C","2x+C","\\dfrac{x^{3}}{3}+C"],"\\dfrac{x^{3}}{3}+x+C"),
Q("\\int (3x^{2}+2x)\\,dx","x^{3}+x^{2}+C",["6x+2+C","3x^{3}+2x^{2}+C","\\dfrac{x^{3}}{3}+\\dfrac{x^{2}}{2}+C"],"3\\cdot\\dfrac{x^{3}}{3}+2\\cdot\\dfrac{x^{2}}{2}=x^{3}+x^{2}"),
Q("\\int (e^{x}+1)\\,dx","e^{x}+x+C",["e^{x}+C","e^{x}+1+C","xe^{x}+C"],"\\int e^{x}dx+\\int 1\\,dx=e^{x}+x+C"),
Q("\\int 2\\cos x\\,dx","2\\sin x+C",["-2\\sin x+C","2\\cos x+C","\\sin 2x+C"],"2\\int\\cos x\\,dx=2\\sin x+C"),
Q("\\int \\dfrac{3}{x}\\,dx","3\\ln|x|+C",["\\dfrac{3}{x^{2}}+C","-\\dfrac{3}{x^{2}}+C","3x+C"],"3\\int\\dfrac{1}{x}dx=3\\ln|x|+C"),
Q("\\int \\dfrac{1}{\\sqrt{x}}\\,dx","2\\sqrt{x}+C",["\\dfrac{\\sqrt{x}}{2}+C","\\sqrt{x}+C","-\\dfrac{1}{2x\\sqrt{x}}+C"],"\\int x^{-\\frac{1}{2}}dx=\\dfrac{x^{\\frac{1}{2}}}{\\frac{1}{2}}=2\\sqrt{x}"),
Q("\\int e^{2x}\\,dx","\\dfrac{e^{2x}}{2}+C",["2e^{2x}+C","e^{2x}+C","\\dfrac{e^{2x+1}}{2x+1}+C"],"u=2x,\\; du=2\\,dx \\;\\Rightarrow\\; \\dfrac{1}{2}e^{2x}"),
Q("\\int \\cos 2x\\,dx","\\dfrac{\\sin 2x}{2}+C",["2\\sin 2x+C","\\sin 2x+C","-\\dfrac{\\sin 2x}{2}+C"],"u=2x \\;\\Rightarrow\\; \\dfrac{1}{2}\\sin 2x"),
Q("\\int \\sin 2x\\,dx","-\\dfrac{\\cos 2x}{2}+C",["\\dfrac{\\cos 2x}{2}+C","-2\\cos 2x+C","\\cos 2x+C"],"u=2x \\;\\Rightarrow\\; -\\dfrac{1}{2}\\cos 2x"),
Q("\\int \\dfrac{1}{x+1}\\,dx","\\ln|x+1|+C",["\\dfrac{1}{(x+1)^{2}}+C","-\\dfrac{1}{(x+1)^{2}}+C","\\ln|x|+1+C"],"u=x+1,\\; du=dx \\;\\Rightarrow\\; \\ln|x+1|"),
Q("\\int 2(x+1)\\,dx","(x+1)^{2}+C",["2(x+1)^{2}+C","\\dfrac{(x+1)^{2}}{2}+C","2+C"],"u=x+1 \\;\\Rightarrow\\; 2\\cdot\\dfrac{u^{2}}{2}=(x+1)^{2}"),
Q("\\int 2x\\,e^{x^{2}}\\,dx","e^{x^{2}}+C",["2e^{x^{2}}+C","x^{2}e^{x^{2}}+C","e^{2x}+C"],"u=x^{2},\\; du=2x\\,dx \\;\\Rightarrow\\; \\int e^{u}du=e^{x^{2}}"),
Q("\\int \\dfrac{2x}{x^{2}+1}\\,dx","\\ln(x^{2}+1)+C",["\\dfrac{1}{x^{2}+1}+C","2\\ln(x^{2}+1)+C","\\ln|2x|+C"],"u=x^{2}+1,\\; du=2x\\,dx \\;\\Rightarrow\\; \\int\\dfrac{du}{u}=\\ln(x^{2}+1)")],
hard:[
Q("\\int_{0}^{1} 2x\\,dx","1",["2","\\dfrac{1}{2}","0"],"x^{2}\\Big|_{0}^{1}=1-0=1"),
Q("\\int_{0}^{2} x\\,dx","2",["4","1","\\dfrac{1}{2}"],"\\dfrac{x^{2}}{2}\\Big|_{0}^{2}=\\dfrac{4}{2}=2"),
Q("\\int_{0}^{3} 2\\,dx","6",["3","2","9"],"2x\\Big|_{0}^{3}=6"),
Q("\\int_{0}^{1} 3x^{2}\\,dx","1",["3","\\dfrac{1}{3}","2"],"x^{3}\\Big|_{0}^{1}=1"),
Q("\\int_{1}^{2} 2x\\,dx","3",["4","2","1"],"x^{2}\\Big|_{1}^{2}=4-1=3"),
Q("\\int_{0}^{2} 3x^{2}\\,dx","8",["12","6","4"],"x^{3}\\Big|_{0}^{2}=8"),
Q("\\int_{0}^{1} (2x+1)\\,dx","2",["1","3","\\dfrac{3}{2}"],"(x^{2}+x)\\Big|_{0}^{1}=2"),
Q("\\int_{0}^{1} 4x^{3}\\,dx","1",["4","\\dfrac{1}{4}","3"],"x^{4}\\Big|_{0}^{1}=1"),
Q("\\int_{0}^{\\pi} \\sin x\\,dx","2",["0","1","\\pi"],"-\\cos x\\Big|_{0}^{\\pi}=1+1=2"),
Q("\\int_{0}^{\\frac{\\pi}{2}} \\cos x\\,dx","1",["0","-1","\\dfrac{\\pi}{2}"],"\\sin x\\Big|_{0}^{\\frac{\\pi}{2}}=1-0=1"),
Q("\\int_{1}^{e} \\dfrac{1}{x}\\,dx","1",["e","0","e-1"],"\\ln x\\Big|_{1}^{e}=1-0=1"),
Q("\\int_{1}^{2} \\dfrac{1}{x^{2}}\\,dx","\\dfrac{1}{2}",["1","-\\dfrac{1}{2}","\\dfrac{3}{4}"],"-\\dfrac{1}{x}\\Big|_{1}^{2}=-\\dfrac{1}{2}+1=\\dfrac{1}{2}"),
Q("\\int_{0}^{4} \\sqrt{x}\\,dx","\\dfrac{16}{3}",["8","\\dfrac{8}{3}","4"],"\\dfrac{2}{3}x^{\\frac{3}{2}}\\Big|_{0}^{4}=\\dfrac{2}{3}\\cdot 8=\\dfrac{16}{3}")]
};
const DIFF_NAME={easy:"ЖЕҢІЛ",medium:"ОРТАША",hard:"АНЫҚТАЛҒАН"};
const QTIME=30;
const decks={};
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
// Deal questions from a shuffled deck so the same one doesn't come back until all have been asked.
function pickQuestion(){
  const lv=qBank[state.difficulty]?state.difficulty:"easy";
  if(!decks[lv]||!decks[lv].length) decks[lv]=shuffle(qBank[lv].slice());
  return decks[lv].pop();
}
function tex(el,s,display=false){
  el.textContent="";
  if(window.katex){ try{ window.katex.render(String(s),el,{displayMode:display,throwOnError:false,strict:false,trust:false,maxSize:20,maxExpand:200}); return; }catch{} }
  el.textContent=s;
}

/* ---------------- challenge ---------------- */
function startChallenge(m){
  state.pending=m; state.answered=false;
  const q=pickQuestion(); state.currentQ=q;
  state.options=shuffle([{t:q.a,ok:true},...q.w.map(t=>({t,ok:false}))]);
  $("challengeTag").textContent=`ИНТЕГРАЛ ЕСЕБІ · ${DIFF_NAME[state.difficulty]||""}`;
  tex($("question"),q.q,true);
  const box=$("options"); box.innerHTML="";
  state.options.forEach((o,i)=>{
    const b=document.createElement("button"); b.className="opt"; b.type="button";
    const k=document.createElement("span"); k.className="opt-key"; k.textContent="ABCD"[i];
    const v=document.createElement("span"); v.className="opt-val"; tex(v,o.t);
    b.append(k,v); b.onclick=()=>choose(i); box.append(b);
  });
  $("feedback").textContent=""; $("feedback").className="feedback"; $("explain").textContent=""; $("explain").classList.add("hidden");
  $("challenge").classList.remove("hidden");
  setTimeout(()=>box.querySelector(".opt")?.focus(),50);
  startClock();
  if (isOnline()){ net.send({t:"solving", q:q.q}); if (net.role==="host") reportAdmin(); }
}
function startClock(){
  state.seconds=QTIME; $("timer").textContent=QTIME; $("timerBar").style.width="100%";
  clearInterval(state.timer);
  state.timer=setInterval(()=>{
    state.seconds--; $("timer").textContent=state.seconds; $("timerBar").style.width=(state.seconds/QTIME*100)+"%";
    if (state.seconds<=0){ clearInterval(state.timer); choose(-1); }
  },1000);
}
function choose(i){
  if (state.answered || !state.pending) return;
  state.answered=true; clearInterval(state.timer);
  const btns=[...$("options").children];
  btns.forEach((b,j)=>{ b.disabled=true; if(state.options[j].ok) b.classList.add("right"); });
  const picked=state.options[i];
  if (picked && picked.ok){
    state.totalCorrect++; state.correct[state.turn]++; state.scores[state.turn]+=state.pending.capture?3:1;
    state.log.push({ok:true,text:`✓ ${nameOf(state.turn)} шешті:`,tex:state.currentQ.q});
    $("feedback").textContent="Дұрыс! Жүріс қабылданды."; $("feedback").className="feedback success";
    render();
    setTimeout(()=>{ const m=state.pending; closeChallenge(); applyMove(m); },700);
    return;
  }
  if (i>=0) btns[i].classList.add("wrong");
  state.totalWrong++; state.wrong[state.turn]++;
  state.log.push({ok:false,text:`✗ ${nameOf(state.turn)} шеше алмады:`,tex:state.currentQ.q});
  $("feedback").textContent = i<0 ? "Уақыт бітті. Жүріс жасалмады." : "Қате. Жүріс жасалмады.";
  tex($("explain"),state.currentQ.h,true); $("explain").classList.remove("hidden");
  render(); sendState();
  setTimeout(()=>{ closeChallenge(); cancelMove(); },3600);
}
function closeChallenge(){
  clearInterval(state.timer); $("challenge").classList.add("hidden");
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
  state.log.push({ok:true,text:"✓ Компьютер шешті:",tex:state.currentQ.q});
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
/* Teacher panel: the room host reports a short summary to the teacher's page (admin.html). */
const ADMIN_PEER=PREFIX+"teacher-shh51nqbie";
const admin={conn:null,lastTry:0,timer:null};
function roomSummary(){
  const inGame = isOnline() && !$("game").classList.contains("hidden") && state.board.length===8;
  const status = !inGame ? "waiting" : state.finished ? "finished" : "playing";
  const solving = state.pending && state.currentQ ? state.currentQ.q : (state.oppSolving||"");
  return {t:"room", code:net.code, status, names:{...net.names}, guestOnline:!!net.connected,
    difficulty:state.difficulty, turn:state.turn, winner:state.winner||null,
    scores:{...state.scores}, correct:{...state.correct}, wrong:{...state.wrong}, captured:{...state.captured},
    pieces: inGame?{blue:count(state.board,"blue"),red:count(state.board,"red")}:{blue:12,red:12},
    started:inGame?state.started:0, solving, at:Date.now()};
}
function reportAdmin(force=false){
  if (net.role!=="host" || !net.peer || net.peer.destroyed || !net.peer.open) return;
  const c=admin.conn;
  if (c && c.open){ try{ c.send(roomSummary()); }catch{} return; }
  if (!force && Date.now()-admin.lastTry<15000) return;
  admin.lastTry=Date.now();
  try{ c && c.close(); }catch{}
  try{
    const nc=net.peer.connect(ADMIN_PEER,{reliable:true}); admin.conn=nc;
    nc.on("open",()=>{ try{ nc.send(roomSummary()); }catch{} });
    nc.on("close",()=>{ if (admin.conn===nc) admin.conn=null; });
    nc.on("error",()=>{});
  }catch{}
}
net.send = msg => { if (net.conn && net.conn.open) { try{ net.conn.send(msg); }catch{} } };
function sendState(){
  if (!isOnline()) return;
  if (net.role==="host") setTimeout(()=>reportAdmin(),0);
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
  clearInterval(admin.timer);
  if (net.role==="host" && admin.conn && admin.conn.open){ try{ admin.conn.send({...roomSummary(),status:"closed"}); }catch{} }
  try{ admin.conn && admin.conn.close(); }catch{}
  admin.conn=null; admin.lastTry=0;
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
  state.oppSolving=null; render(); reportAdmin();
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
      clearInterval(admin.timer); admin.timer=setInterval(()=>reportAdmin(),5000); reportAdmin(true);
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
      reportAdmin();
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
    case "solving": state.oppSolving=String(msg.q||"").slice(0,120); render(); reportAdmin(); break;
    case "idle": state.oppSolving=null; render(); reportAdmin(); break;
    case "rematch":
      if (net.role==="host") hostStart(false);
      else { $("result").classList.add("hidden"); banner("Жаңа ойын басталуда…"); }
      break;
    case "bye":
      net.connected=false; net.oppLeft=true; reportAdmin();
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
document.addEventListener("keydown",e=>{
  if ($("challenge").classList.contains("hidden") || !$("confirm").classList.contains("hidden")) return;
  const i="1234".indexOf(e.key)>=0?"1234".indexOf(e.key):"abcd".indexOf(e.key.toLowerCase());
  if (i>=0 && e.key.length===1) choose(i);
});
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
