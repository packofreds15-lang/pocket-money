/* ---------- events other features listen to ---------- */
var HOOKS = {};
function onEvent(name, fn){ (HOOKS[name] = HOOKS[name] || []).push(fn); }
function emit(name, data){ (HOOKS[name] || []).forEach(function(fn){ try{ fn(data || {}); }catch(e){} }); }

/* ---------- XP, streaks and badges ---------- */
var XP_RULES = { // points, and how many times a day they count
  lesson:{xp:20, cap:20}, quiz:{xp:10, cap:3}, topic:{xp:5, cap:6}, money:{xp:3, cap:5}, goal:{xp:10, cap:3}, goalDone:{xp:40, cap:3},
  budget:{xp:10, cap:1}, pfTrade:{xp:2, cap:5}, pfMonth:{xp:1, cap:10}, research:{xp:3, cap:5}, challengeTrade:{xp:5, cap:5},
  classJoin:{xp:10, cap:2}, tool:{xp:2, cap:4}
};
var LEVELS = ["Beginner","Saver","Budgeter","Planner","Investor in training","Analyst","Strategist","Money pro"];
var BADGES = [
  {id:"first", name:"First steps", how:"Earn your first XP"},
  {id:"lesson", name:"Lesson one", how:"Finish a lesson"},
  {id:"moneygrad", name:"Money basics graduate", how:"Finish all 8 money lessons"},
  {id:"investgrad", name:"Investing graduate", how:"Finish all 8 investing lessons"},
  {id:"improver", name:"Quiz improver", how:"Beat your starting quiz score"},
  {id:"scam", name:"Scam spotter", how:"Get 8/8 in Spot the scam"},
  {id:"whiz", name:"Money whiz", how:"Get 8/8 in the Money basics quiz"},
  {id:"tracker", name:"Tracker", how:"Log 10 money entries"},
  {id:"budget", name:"Budget boss", how:"Set a monthly budget"},
  {id:"goal", name:"Goal getter", how:"Reach a saving goal"},
  {id:"researcher", name:"Researcher", how:"Research 10 companies"},
  {id:"diversified", name:"Diversified", how:"Own 5 industries in the practice portfolio"},
  {id:"challenger", name:"Challenger", how:"Make a trade in the real-stock challenge"},
  {id:"classact", name:"Class act", how:"Join a class"},
  {id:"streak3", name:"3-day streak", how:"Use Pocket Money 3 days in a row"},
  {id:"streak7", name:"7-day streak", how:"Use Pocket Money 7 days in a row"}
];
function loadXp(){ var x = load("xp", null) || {}; x.total = x.total || 0; x.days = x.days || {}; x.daily = x.daily || {}; x.badges = x.badges || {}; x.counts = x.counts || {}; return x; }
var XP = loadXp();
RELOADERS.push(function(){ XP = loadXp(); });
function dayKey(d){ d = d || new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function streak(){
  var n = 0, d = new Date();
  if(!XP.days[dayKey(d)]){ d.setDate(d.getDate()-1); if(!XP.days[dayKey(d)]) return 0; }
  while(XP.days[dayKey(d)]){ n++; d.setDate(d.getDate()-1); }
  return n;
}
function level(){ return Math.floor(XP.total/100)+1; }
function levelName(l){ return LEVELS[Math.min(LEVELS.length, l)-1]; }
function award(type){
  var rule = XP_RULES[type]; if(!rule) return;
  var today = dayKey(), key = today+":"+type;
  XP.counts[type] = (XP.counts[type]||0) + 1;
  var used = XP.daily[key] || 0, gained = 0;
  if(used < rule.cap){ XP.daily[key] = used+1; gained = rule.xp; }
  var before = level();
  XP.total += gained; XP.days[today] = true;
  // keep only the last 14 days of daily caps
  Object.keys(XP.daily).forEach(function(k){ if(k.slice(0,10) < dayKey(new Date(Date.now()-14*864e5))) delete XP.daily[k]; });
  var fresh = checkBadges();
  save("xp", XP);
  if(gained) toast("+"+gained+" XP", level() > before ? "Level "+level()+": "+levelName(level())+"!" : "");
  fresh.forEach(function(b, i){ setTimeout(function(){ toast("Badge earned", b.name); }, 900*(i+1)); });
  renderXpChip();
}
function earned(id){ return !!XP.badges[id]; }
function checkBadges(){
  var got = [], give = function(id){ if(!XP.badges[id]){ XP.badges[id] = dayKey(); got.push(BADGES.filter(function(b){ return b.id===id; })[0]); } };
  var done = lessonState.done || {}, cnt = function(t){ return TRACKS[t].filter(function(_,i){ return done[t+"-"+i]; }).length; };
  if(XP.total > 0) give("first");
  if(cnt("money") + cnt("invest") > 0) give("lesson");
  if(cnt("money") === TRACKS.money.length) give("moneygrad");
  if(cnt("invest") === TRACKS.invest.length) give("investgrad");
  if(quizState.before != null && quizState.after != null && quizState.after > quizState.before) give("improver");
  var tp = quizState.topics || {};
  if(tp.scam && tp.scam.best === tp.scam.total) give("scam");
  if(tp.money && tp.money.best === tp.money.total) give("whiz");
  if(MM.tx.length >= 10) give("tracker");
  if(MM.budget > 0) give("budget");
  if(MM.goals.some(function(g){ return g.saved >= g.target - 0.001; }) || (XP.counts.goalDone||0) > 0) give("goal");
  if((XP.counts.research||0) >= 10) give("researcher");
  var inds = {}; Object.keys(pf.h||{}).forEach(function(s){ if(pf.h[s] > 1e-9 && BY[s]) inds[BY[s].ind] = 1; });
  if(Object.keys(inds).length >= 5) give("diversified");
  if((XP.counts.challengeTrade||0) > 0) give("challenger");
  if((XP.counts.classJoin||0) > 0) give("classact");
  var s = streak();
  if(s >= 3) give("streak3");
  if(s >= 7) give("streak7");
  return got.filter(Boolean);
}

/* ---------- toasts ---------- */
var toastBox = null;
function toast(title, sub){
  if(!toastBox){ toastBox = document.createElement("div"); toastBox.className = "toasts"; toastBox.setAttribute("aria-live","polite"); document.body.appendChild(toastBox); }
  var t = document.createElement("div"); t.className = "toast";
  t.innerHTML = '<b>'+esc(title)+'</b>'+(sub ? '<span>'+esc(sub)+'</span>' : '');
  toastBox.appendChild(t);
  while(toastBox.children.length > 3) toastBox.removeChild(toastBox.firstChild);
  setTimeout(function(){ t.classList.add("out"); }, 2600);
  setTimeout(function(){ t.remove(); }, 3100);
}

/* ---------- showing progress ---------- */
var FLAME = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.7 2.3-4.8C9.6 9.4 11 9 12 2z" fill="#F59E0B"/><path d="M12 12c.6 1.6 2.5 2.4 2.5 4.3a2.5 2.5 0 0 1-5 0c0-1.2.7-2 1.5-2.6.6-.5 1-.9 1-1.7z" fill="#FFE45C"/></svg>';
function renderXpChip(){
  var el = $("xp-chip"); if(!el) return;
  var s = streak();
  el.hidden = XP.total === 0;
  el.innerHTML = FLAME+'<span>'+s+'</span><span class="xp-sep"></span><span>'+XP.total+' XP</span>';
  el.title = s+"-day streak · level "+level()+" ("+levelName(level())+")";
}
function progressCard(){
  var l = level(), into = XP.total % 100, s = streak();
  return '<div class="card xp-card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Your progress</h3><span class="pill gold">Level '+l+' · '+esc(levelName(l))+'</span></div>'+
    '<div class="meter" aria-label="Progress to next level"><div style="width:'+into+'%;background:var(--blue)"></div></div>'+
    '<p class="muted small" style="margin:0 0 12px">'+XP.total+' XP · '+(100-into)+' XP to level '+(l+1)+' · '+FLAME+' '+s+'-day streak</p>'+
    '<div class="badges">'+BADGES.map(function(b){ var on = earned(b.id); return '<div class="badge'+(on?' on':'')+'" title="'+esc(b.how)+'"><span class="b-ico" aria-hidden="true">'+(on?"★":"☆")+'</span><b>'+esc(b.name)+'</b><small>'+esc(on ? "Earned" : b.how)+'</small></div>'; }).join("")+'</div></div>';
}

/* ---------- hooks from the other features ---------- */
onEvent("lesson", function(){ award("lesson"); });
onEvent("quiz", function(){ award("quiz"); });
onEvent("topic", function(){ award("topic"); });
onEvent("money", function(){ award("money"); });
onEvent("goal", function(){ award("goal"); });
onEvent("goalDone", function(){ award("goalDone"); });
onEvent("budget", function(){ award("budget"); });
onEvent("pfTrade", function(){ award("pfTrade"); });
onEvent("pfMonth", function(){ award("pfMonth"); });
onEvent("research", function(d){
  var seen = XP.counts.seen = XP.counts.seen || {};
  if(seen[d.sym]) return; seen[d.sym] = 1;
  var keys = Object.keys(seen); if(keys.length > 60) delete seen[keys[0]];
  award("research");
});
onEvent("challengeTrade", function(){ award("challengeTrade"); });
onEvent("classJoin", function(){ award("classJoin"); });
onEvent("tool", function(){ award("tool"); });
