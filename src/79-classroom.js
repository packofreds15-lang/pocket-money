/* ---------- classroom mode: students ---------- */
// A student's class lives only on their device: a random ID, never a name or email.
function loadClass(){ try{ return JSON.parse(localStorage.getItem("i4t:class") || "null"); }catch(e){ return null; } }
var classState = loadClass();
function saveClass(){ try{ if(classState) localStorage.setItem("i4t:class", JSON.stringify(classState)); else localStorage.removeItem("i4t:class"); }catch(e){} }
function anonId(){ var b = crypto.getRandomValues(new Uint8Array(12)); return Array.from(b, function(x){ return ("0"+x.toString(36)).slice(-2); }).join("").replace(/[^a-z0-9]/g,"a").slice(0,24); }
function classEvent(kind, score, total){
  if(!classState || !API.ok) return;
  classState.steps = classState.steps || {}; classState.steps[kind] = true; saveClass(); renderClassBar();
  var body = {anonId:classState.anonId, kind:kind}; if(score != null){ body.score = score; body.total = total; }
  api("POST","/api/classes/"+classState.code+"/event", body).catch(function(e){ if(e.status === 410){ classState.closed = true; saveClass(); renderClassBar(); } });
}
var CLASS_STEPS = [
  {k:"before", label:"Starting quiz", go:"quiz"},
  {k:"lesson", label:"Lesson: diversification", go:"learn", arg:"diversify"},
  {k:"portfolio", label:"Practice portfolio", go:"portfolio"},
  {k:"exit", label:"Exit question", exit:true},
  {k:"after", label:"After quiz (later)", go:"quiz"}
];
function renderClassBar(){
  var bar = $("class-bar");
  if(!classState){ bar.hidden = true; document.body.classList.remove("in-class"); return; }
  bar.hidden = false; document.body.classList.add("in-class");
  var st = classState.steps || {};
  bar.innerHTML = '<div class="wrap class-inner"><b>Class: '+esc(classState.name)+'</b>'+(classState.closed ? ' <span class="muted small">(finished)</span>' : '')+
    '<ol class="class-steps">'+CLASS_STEPS.map(function(s, i){ return '<li><button class="'+(st[s.k]?"done":"")+'" data-cstep="'+i+'">'+(st[s.k]?"✓":(i+1))+' '+esc(s.label)+'</button></li>'; }).join("")+'</ol>'+
    '<button class="x" id="class-leave" title="Leave class" aria-label="Leave class">×</button></div>';
}
$("class-bar").addEventListener("click", function(e){
  if(e.target.id === "class-leave"){ if(confirm("Leave "+classState.name+" on this device?")){ classState = null; saveClass(); renderClassBar(); } return; }
  var b = e.target.closest("[data-cstep]"); if(!b) return;
  var s = CLASS_STEPS[+b.dataset.cstep];
  if(s.exit){ openExitQuestion(); return; }
  if(s.arg === "diversify"){ setTrack("invest"); lessonState.cur.invest = 3; save("lessons", lessonState); }
  go(s.go);
});
function openExitQuestion(){
  var opts = ["That's right: with two companies you're safe","Spreading out means one company's bad news hurts less, but both companies could still fall together","You only lose money if one of the companies closes down"];
  $("login-body").innerHTML = '<button class="x dlg-close" id="dlg-x" aria-label="Close">×</button><h2 id="login-title">Exit question</h2><p>A friend says: <b>"If I own two companies, I can\'t lose money."</b> Which reply is right?</p>'+
    '<div class="opts">'+opts.map(function(o,i){ return '<button class="opt" data-exit="'+i+'">'+esc(o)+'</button>'; }).join("")+'</div><p class="feedback" id="exit-fb"></p>';
  $("dlg-x").onclick = closeLogin;
  $("login-body").querySelectorAll("[data-exit]").forEach(function(b){ b.onclick = function(){
    if(classState.steps && classState.steps.exit) return;
    var ok = +b.dataset.exit === 1;
    b.classList.add(ok ? "right" : "wrong"); if(!ok) $("login-body").querySelector('[data-exit="1"]').classList.add("right");
    $("exit-fb").innerHTML = (ok?"<b>Right.</b> ":"<b>Not quite.</b> ")+"Owning more than one company lowers the damage from any single company's bad news, but several investments can fall at the same time.";
    classEvent("exit", ok ? 1 : 0, 1);
  }; });
  if(!dlg.open){ try{ dlg.showModal(); }catch(e){ dlg.setAttribute("open",""); } }
}
function joinFlow(code){
  code = String(code||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
  var b = $("login-body"), show = function(){ if(!dlg.open){ try{ dlg.showModal(); }catch(e){ dlg.setAttribute("open",""); } } };
  if(!API.ok){ b.innerHTML = '<h2 id="login-title">Join a class</h2><p>Classes work on the live Pocket Money site.</p><button class="btn" id="dlg-ok">OK</button>'; $("dlg-ok").onclick = closeLogin; show(); return; }
  b.innerHTML = '<p class="loading">Finding class '+esc(code)+'…</p>'; show();
  api("GET","/api/classes/"+code).then(function(c){
    if(!c.open){ b.innerHTML = '<h2 id="login-title">'+esc(c.name)+'</h2><p>This class has finished.</p><button class="btn" id="dlg-ok">OK</button>'; $("dlg-ok").onclick = closeLogin; return; }
    b.innerHTML = '<h2 id="login-title">Join '+esc(c.name)+'?</h2><p>You don\'t need an account and you won\'t be asked for your name. Your teacher will only see class totals, like how many people finished the quiz.</p>'+
      '<p class="muted small">Use the same device and browser for the whole activity, including the after quiz.</p><div class="row"><button class="btn" id="join-yes">Join class</button><button class="btn alt" id="join-no">Not now</button></div>';
    $("join-no").onclick = closeLogin;
    $("join-yes").onclick = function(){
      classState = {code:c.code, name:c.name, anonId:(classState && classState.code===c.code ? classState.anonId : anonId()), joinedAt:Date.now(), steps:{}};
      saveClass(); classEvent("joined"); emit("classJoin"); closeLogin(); go("quiz");
      toast("Joined "+c.name, "Start with the starting quiz");
    };
  }).catch(function(e){ b.innerHTML = '<h2 id="login-title">Join a class</h2><p class="msg err">'+esc(e.message)+'</p><button class="btn" id="dlg-ok">OK</button>'; $("dlg-ok").onclick = closeLogin; });
}
document.addEventListener("submit", function(e){
  var f = e.target.closest("[data-join-form]"); if(!f) return;
  e.preventDefault(); var v = f.querySelector("input").value; if(v.trim()) joinFlow(v);
});
// class events from the other features
onEvent("quizMain", function(d){ classEvent(d.kind, d.score, d.total); });
onEvent("lessonKey", function(d){ if(d.key === "invest-3") classEvent("lesson"); });
var pfDone = {trade:false, month:false};
onEvent("pfTrade", function(){ pfDone.trade = true; if(pfDone.month && !(classState && classState.steps && classState.steps.portfolio)) classEvent("portfolio"); });
onEvent("pfMonth", function(){ pfDone.month = true; if(pfDone.trade && !(classState && classState.steps && classState.steps.portfolio)) classEvent("portfolio"); });

/* ---------- classroom mode: teachers ---------- */
var clsTimer = null, clsOpen = null;
function renderClassPage(arg){
  var host = $("class-page");
  clearInterval(clsTimer);
  if(!API.ok){ host.innerHTML = '<div class="page-head"><h2>For teachers</h2><p>Classroom mode works on the live Pocket Money site.</p></div>'; return; }
  var intro = '<div class="page-head"><h2>Classroom mode</h2><p>Run Pocket Money with a class in 25 minutes. Students join with a code: no accounts, no names. You see class totals as they work: who\'s finished each step, and the average quiz score before and after.</p></div>';
  if(!ME){ host.innerHTML = intro+'<div class="card" style="max-width:640px"><p>Sign in to create a class. Teachers sign in with Google or email like everyone else.</p><button class="btn" data-open-login="signin">Sign in</button></div>'; return; }
  if(ME.ageBand !== "18+" && !ME.isAdmin){ host.innerHTML = intro+'<div class="card" style="max-width:640px"><p style="margin:0">Classes can be created by adults (18+) only, like teachers and club advisers. To join a class, use the code your teacher gives you on the home page.</p></div>'; return; }
  api("GET","/api/classes").then(function(d){
    host.innerHTML = intro+'<div class="acct"><div class="stack"><form class="card form" id="cls-new"><h3>Create a class</h3><label for="cls-name">Class name</label><input id="cls-name" maxlength="60" placeholder="e.g. 9B Economics"><div class="row" style="margin-top:12px"><button class="btn" type="submit">Create class</button></div><p class="msg" id="cls-msg"></p></form>'+
      '<div class="card"><h3>Your classes</h3>'+(d.classes.length ? '<ul class="tx">'+d.classes.map(function(c){ return '<li><div class="what"><b>'+esc(c.name)+'</b><small>Code '+esc(c.code)+' · '+c.joined+' joined'+(c.closed?' · finished':'')+'</small></div><button class="btn alt small" data-clsopen="'+esc(c.code)+'">Open</button></li>'; }).join("")+'</ul>' : '<p class="muted" style="margin:0">No classes yet.</p>')+'</div>'+
      '<div class="card"><h3>How a session runs</h3><ol style="margin:0;padding-left:20px"><li>Show the code on the projector. Students open Pocket Money and enter it on the home page.</li><li>They take the starting quiz, read the diversification lesson, try the practice portfolio and answer the exit question. The bar at the top guides them.</li><li>Within a week, they take the after quiz on the same device.</li><li>Watch the totals here. Nothing identifies a student.</li></ol></div></div>'+
      '<div id="cls-dash"></div></div>';
    $("cls-new").onsubmit = function(e){ e.preventDefault();
      api("POST","/api/classes",{name:$("cls-name").value}).then(function(c){ clsOpen = c.code; renderClassPage(); }).catch(function(er){ setMsg($("cls-msg"), er.message, "err"); }); };
    host.querySelectorAll("[data-clsopen]").forEach(function(b){ b.onclick = function(){ clsOpen = b.dataset.clsopen; showDash(); }; });
    if(!clsOpen && d.classes[0]) clsOpen = d.classes[0].code;
    if(clsOpen) showDash();
  }).catch(function(e){ host.innerHTML = intro+'<p class="msg err">'+esc(e.message)+'</p>'; });
}
function showDash(){
  clearInterval(clsTimer);
  var host = $("class-page");
  var draw = function(){
    if(currentPage !== "class"){ clearInterval(clsTimer); return; }
    api("GET","/api/classes/"+clsOpen+"/results").then(function(r){
      host.querySelectorAll("[data-clsopen]").forEach(function(b){ if(b.dataset.clsopen === r.code){ var sm = b.parentNode.querySelector("small"); if(sm) sm.textContent = "Code "+r.code+" · "+r.joined+" joined"+(r.open?"":" · finished"); } });
      var link = location.origin+"/#join/"+r.code, f1 = function(v){ return v==null ? "–" : v.toFixed(1); };
      var change = r.avgBefore != null && r.avgAfter != null ? r.avgAfter - r.avgBefore : null;
      $("cls-dash").innerHTML = '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">'+esc(r.name)+'</h3><span class="pill '+(r.open?'low':'')+'">'+(r.open?'Open':'Finished')+'</span></div>'+
        '<p class="big-code" aria-label="Class code">'+esc(r.code)+'</p><p class="muted small" style="text-align:center;margin-top:-6px">Join at '+esc(location.host)+' with this code, or use the link: <a href="'+esc(link)+'">'+esc(link)+'</a></p>'+
        '<div class="kpis">'+stat(r.joined,"Joined")+stat(r.before,"Did the starting quiz")+stat(r.lesson,"Read the lesson")+stat(r.portfolio,"Tried the portfolio")+
          stat(r.exitAnswered ? Math.round(r.exitCorrect/r.exitAnswered*100)+"%" : "–","Exit question right ("+r.exitAnswered+" answered)")+stat(r.after,"Did the after quiz")+'</div>'+
        '<h3>Quiz scores, students with both quizzes ('+r.pairs+')</h3><div class="compare"><div><div class="score">'+f1(r.avgBefore)+'</div><div class="muted">Before, out of 10</div></div><div><div class="score">'+f1(r.avgAfter)+'</div><div class="muted">After, out of 10</div></div><div><div class="score '+cls(change||0)+'">'+(change==null?"–":(change>0?"+":"")+change.toFixed(1))+'</div><div class="muted">Change ('+r.improved+' improved)</div></div></div>'+
        (r.leaderboard.length ? '<h3>Real-stock challenge leaderboard</h3><ol style="margin:0 0 12px;padding-left:20px">'+r.leaderboard.map(function(e){ return '<li>'+esc(e.nickname)+' <span class="'+cls(e.pct)+'">'+(e.pct>0?"+":"")+e.pct.toFixed(1)+'%</span></li>'; }).join("")+'</ol>' : '')+
        '<p class="muted small">Updates every 15 seconds. One class, one activity: treat the score change as a sign, not proof.</p>'+
        '<div class="row"><button class="btn alt small" id="cls-csv">Download totals (CSV)</button><button class="btn alt small" id="cls-close">'+(r.open?"Finish class":"Reopen class")+'</button><button class="btn danger small" id="cls-del">Delete class</button></div></div>';
      $("cls-csv").onclick = function(){
        var rows = [["Class",r.name],["Code",r.code],["Joined",r.joined],["Starting quiz",r.before],["Lesson",r.lesson],["Portfolio",r.portfolio],["Exit answered",r.exitAnswered],["Exit correct",r.exitCorrect],["After quiz",r.after],["Matched pairs",r.pairs],["Average before (out of 10)",f1(r.avgBefore)],["Average after (out of 10)",f1(r.avgAfter)],["Improved",r.improved]];
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.map(function(x){ return x.map(function(v){ v = String(v); return /[",\n]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; }).join(","); }).join("\n")], {type:"text/csv"}));
        a.download = "pocket-money-class-"+r.code+".csv"; a.click();
      };
      $("cls-close").onclick = function(){ api("POST","/api/classes/"+r.code+"/close",{closed:r.open}).then(draw); };
      $("cls-del").onclick = function(){ if(confirm("Delete "+r.name+" and its results? This can't be undone.")) api("DELETE","/api/classes/"+r.code).then(function(){ clsOpen = null; renderClassPage(); }); };
    }).catch(function(e){ $("cls-dash").innerHTML = '<p class="msg err">'+esc(e.message)+'</p>'; clearInterval(clsTimer); });
  };
  draw(); clsTimer = setInterval(draw, 15000);
}
RENDER["class"] = renderClassPage;
