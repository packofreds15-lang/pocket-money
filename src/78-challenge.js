/* ---------- real-stock challenge: pretend money, real US-listed companies, real prices ---------- */
var CH_START = 10000;
function loadCh(){ return load("challenge", null); }
var CH = loadCh(), CHQ = {}, chPick = null, pfTab = "practice";
RELOADERS.push(function(){ CH = loadCh(); });
var NICK_A = ["Brave","Clever","Calm","Swift","Bright","Lucky","Bold","Sunny","Quiet","Mighty","Happy","Wise"];
var NICK_B = ["Otter","Falcon","Tiger","Panda","Comet","Koala","Lynx","Heron","Bison","Gecko","Orca","Fox"];
function makeNick(){ var r = crypto.getRandomValues(new Uint8Array(3)); return NICK_A[r[0]%12]+" "+NICK_B[r[1]%12]+" "+(r[2]%99+1); }
function saveCh(){ save("challenge", CH); }
function fetchQuotes(syms){
  syms = syms.filter(function(s){ return s && !CHQ[s] || (CHQ[s] && Date.now()-CHQ[s].at > 5*60*1000); });
  if(!syms.length || !API.ok) return Promise.resolve();
  return fetch("/api/quotes?s="+encodeURIComponent(syms.join(","))).then(function(r){ return r.json(); }).then(function(d){
    Object.keys(d.quotes||{}).forEach(function(s){ CHQ[s] = Object.assign({at:Date.now()}, d.quotes[s]); });
  }).catch(function(){});
}
function chValue(){ var v = CH.cash; Object.keys(CH.h).forEach(function(s){ var q = CHQ[s]; v += CH.h[s].sh * (q ? q.price : CH.h[s].cost/CH.h[s].sh); }); return v; }

function setPfTab(t){
  pfTab = t;
  document.querySelectorAll("[data-pftab]").forEach(function(b){ b.setAttribute("aria-pressed", b.dataset.pftab === t); });
  $("pf-practice").hidden = t !== "practice"; $("pf-challenge").hidden = t !== "challenge";
  if(t === "challenge") renderChallenge(); else renderPortfolio();
}
document.querySelectorAll("[data-pftab]").forEach(function(b){ b.onclick = function(){ setPfTab(b.dataset.pftab); }; });

function renderChallenge(){
  var host = $("pf-challenge");
  if(!API.ok){ host.innerHTML = '<div class="card"><p style="margin:0">The real-stock challenge needs live prices, so it works on the live Pocket Money site.</p></div>'; return; }
  if(!CH){
    host.innerHTML = '<div class="card" style="max-width:760px"><h3>The real-stock challenge</h3><p>Get <b>$10,000 of pretend money</b> to invest in real companies listed in the US, like Apple, NVIDIA, Tesla or Infosys, at their real prices. See how your picks do against the S&amp;P 500 over the coming weeks.</p>'+
      '<ul class="risks"><li>No real money, ever. It\'s practice.</li><li>Prices come from Yahoo Finance and can be delayed by about 15 minutes.</li><li>Only US-listed companies: India\'s NSE doesn\'t allow its prices to be used for pretend trading.</li>'+(classState ? '<li>You\'re in <b>'+esc(classState.name)+'</b>, so you\'ll appear on its leaderboard under a made-up nickname.</li>' : '')+'</ul>'+
      '<div class="row" style="margin-top:14px"><button class="btn" id="ch-start">Start the challenge</button></div><p class="msg" id="ch-msg"></p></div>';
    $("ch-start").onclick = function(){
      this.disabled = true; setMsg($("ch-msg"), "Getting today's prices…");
      fetchQuotes(["SPY"]).then(function(){
        var spy = CHQ.SPY;
        if(!spy){ $("ch-start").disabled = false; setMsg($("ch-msg"), "Live prices aren't available right now. Try again in a few minutes.", "err"); return; }
        CH = {cash:CH_START, h:{}, startedAt:Date.now(), bench:spy.price, history:[[Date.now(), CH_START]], trades:[], nick:makeNick()};
        saveCh(); renderChallenge();
      });
    };
    return;
  }
  host.innerHTML = '<p class="loading">Getting the latest prices…</p>';
  fetchQuotes(Object.keys(CH.h).concat(["SPY"])).then(drawChallenge);
}
function drawChallenge(){
  var host = $("pf-challenge"), val = chValue(), ret = val/CH_START - 1;
  var spy = CHQ.SPY, bench = spy ? spy.price/CH.bench - 1 : null;
  var last = CH.history[CH.history.length-1];
  if(!last || Date.now() - last[0] > 3*3600*1000){ CH.history.push([Date.now(), Math.round(val*100)/100]); if(CH.history.length > 400) CH.history.shift(); saveCh(); }
  else { last[1] = Math.round(val*100)/100; }
  var days = Math.max(0, Math.floor((Date.now()-CH.startedAt)/864e5));
  var rows = Object.keys(CH.h);
  var sectors = {}; rows.forEach(function(s){ var r = IDX && IDX.by[s]; var sec = r ? IDX.sectors[r[5]] : "Other"; var q = CHQ[s]; sectors[sec] = (sectors[sec]||0) + CH.h[s].sh*(q?q.price:0); });
  var biggest = rows.length ? Math.max.apply(null, rows.map(function(s){ var q = CHQ[s]; return CH.h[s].sh*(q?q.price:0)/val; })) : 0;
  host.innerHTML = '<div class="pf-top">'+stat('$'+val.toLocaleString("en-US",{maximumFractionDigits:0}),"Challenge value")+
    stat('<span class="'+cls(ret)+'">'+pct(ret)+'</span>',"Your return")+
    stat(bench==null?"–":'<span class="'+cls(bench)+'">'+pct(bench)+'</span>',"S&P 500 since you started")+
    stat(days+" day"+(days===1?"":"s"),"Since you started")+'</div>'+
    '<div class="pf-grid"><div class="stack">'+
    (CH.history.length > 1 ? '<div class="card"><h3>Your challenge so far</h3>'+lineChart([{d:CH.history.map(function(p){ return p[1]; }),c:"var(--blue)",w:3}],{h:200,fmt:function(v){ return "$"+(v/1000).toFixed(1)+"k"; },label:"Challenge value over time"})+'</div>' : '')+
    '<div class="card"><h3>What you own</h3><div class="scroll-x">'+(rows.length ? '<table><thead><tr><th>Company</th><th class="num">Price</th><th class="num">Value</th><th class="num">Gain or loss</th><th></th></tr></thead><tbody>'+
      rows.map(function(s){ var hld = CH.h[s], q = CHQ[s], v = hld.sh*(q?q.price:hld.cost/hld.sh), g = v-hld.cost, r = IDX && IDX.by[s];
        return '<tr><td><b>'+esc(s)+'</b> <span class="muted">'+esc(r?r[2]:"")+'</span></td><td class="num">'+(q?"$"+q.price.toFixed(2):"–")+'</td><td class="num">$'+v.toFixed(0)+'</td><td class="num '+cls(g)+'">'+(g<0?"−":"")+"$"+Math.abs(g).toFixed(0)+' ('+pct(g/hld.cost)+')</td><td><button class="btn alt small" data-chsell="'+esc(s)+'">Sell</button></td></tr>'; }).join("")+'</tbody></table>'
      : '<p class="muted" style="margin:0">You haven\'t bought anything yet. Search for a company to buy your first shares.</p>')+'</div>'+
      '<p class="muted small" style="margin:8px 0 0">Cash: $'+CH.cash.toFixed(2)+(rows.length ? ' · '+Object.keys(sectors).length+' sector'+(Object.keys(sectors).length===1?'':'s')+' · biggest holding '+Math.round(biggest*100)+'%' : '')+'</p></div></div>'+
    '<div class="stack"><div class="card form"><h3>Buy shares</h3><label for="ch-q">Company (US-listed)</label><input id="ch-q" placeholder="e.g. Apple, NVDA, Infosys" autocomplete="off"><div id="ch-results" class="results" style="margin-top:6px"></div>'+
      '<div id="ch-pick"></div><p class="msg" id="ch-msg" role="status"></p></div>'+
    (classState ? '<div class="card"><h3>'+esc(classState.name)+' leaderboard</h3><div id="ch-board"><p class="loading" style="padding:8px 0">Loading…</p></div><p class="muted small" style="margin:6px 0 0">You\'re <b>'+esc(CH.nick)+'</b>. Nicknames are made up, so nobody\'s real name is shown.</p></div>' : '')+
    '<div class="tip" style="margin:0"><b>Remember.</b> A few weeks of results mostly shows luck, not skill. Look at whether you\'re spread across sectors, and how you\'d feel if a share fell 30%.</div>'+
    '<p class="muted small" style="margin:0">Prices from Yahoo Finance, which can be delayed by about 15 minutes. <a href="#" id="ch-reset">Start over</a></p></div></div>';
  wireChallenge();
  if(classState) postChallengeScore(ret);
}
function wireChallenge(){
  var tmr;
  $("ch-q").oninput = function(){ clearTimeout(tmr); var q = this.value; tmr = setTimeout(function(){
    loadIndex().then(function(){
      var res = searchCompanies(q).filter(function(r){ return r[3] === "US"; }).slice(0, 6);
      $("ch-results").innerHTML = res.map(function(r){ return '<button class="result" data-chpick="'+esc(r[0])+'"><span class="tk">'+esc(r[1])+'</span><span class="nm"><b>'+esc(r[2])+'</b><small>'+esc(IDX.sectors[r[5]]||"")+'</small></span></button>'; }).join("") || (q.trim() ? '<p class="muted small">No US-listed company matches. Indian-listed shares aren\'t part of the challenge.</p>' : "");
    });
  }, 150); };
  $("ch-results").onclick = function(e){ var b = e.target.closest("[data-chpick]"); if(!b) return; chPick = b.dataset.chpick; $("ch-results").innerHTML = ""; $("ch-q").value = ""; drawPick(); };
  $("pf-challenge").onclick = function(e){
    var s = e.target.closest("[data-chsell]");
    if(s){ chPick = s.dataset.chsell; drawPick(true); $("ch-pick").scrollIntoView({block:"center"}); }
    if(e.target.id === "ch-reset"){ e.preventDefault(); if(confirm("Start the challenge over with a fresh $10,000? Your current challenge will be cleared.")){ CH = null; saveCh(); renderChallenge(); } }
  };
}
function drawPick(selling){
  var s = chPick, r = IDX && IDX.by[s], box = $("ch-pick");
  box.innerHTML = '<p class="loading" style="padding:8px 0">Getting the price of '+esc(s)+'…</p>';
  fetchQuotes([s]).then(function(){
    var q = CHQ[s];
    if(!q){ box.innerHTML = '<p class="msg err">No live price for '+esc(s)+' right now. Try another company.</p>'; return; }
    var own = CH.h[s] ? CH.h[s].sh*q.price : 0;
    box.innerHTML = '<div class="tip" style="margin:8px 0"><b>'+esc(r?r[2]:s)+'</b> ('+esc(s)+')<br>Price: $'+q.price.toFixed(2)+(own ? ' · you own $'+own.toFixed(0) : '')+'</div>'+
      '<label for="ch-amt">Amount in dollars</label><input id="ch-amt" type="number" min="1" step="any" value="'+(selling && own ? Math.floor(own) : 1000)+'">'+
      '<div class="row" style="margin-top:10px"><button class="btn" id="ch-buy">Buy</button>'+(own?'<button class="btn alt" id="ch-sell">Sell</button>':'')+'</div>';
    $("ch-buy").onclick = function(){ chTrade(s, +$("ch-amt").value, true); };
    if($("ch-sell")) $("ch-sell").onclick = function(){ chTrade(s, +$("ch-amt").value, false); };
  });
}
function chTrade(s, amt, buy){
  var q = CHQ[s], msg = $("ch-msg");
  if(!q || !(amt > 0)){ setMsg(msg, "Enter an amount above $0.", "err"); return; }
  if(buy){
    if(amt > CH.cash + 0.005){ setMsg(msg, "You only have $"+CH.cash.toFixed(2)+" in cash.", "err"); return; }
    var h = CH.h[s] || {sh:0, cost:0}; h.sh += amt/q.price; h.cost += amt; CH.h[s] = h; CH.cash -= amt;
  } else {
    var hd = CH.h[s]; if(!hd) return;
    var own = hd.sh*q.price; if(amt > own + 0.005){ setMsg(msg, "You only own $"+own.toFixed(2)+" of "+s+".", "err"); return; }
    var frac = Math.min(1, amt/own); hd.cost *= (1-frac); hd.sh *= (1-frac); CH.cash += Math.min(amt, own);
    if(frac >= 0.9999) delete CH.h[s];
  }
  CH.trades.push({t:Date.now(), s:s, side:buy?"buy":"sell", amt:Math.round(amt*100)/100, price:q.price});
  if(CH.trades.length > 300) CH.trades.shift();
  saveCh(); emit("challengeTrade");
  chPick = null; drawChallenge();
  setMsg($("ch-msg"), (buy?"Bought $":"Sold $")+amt.toFixed(2)+" of "+s+" at $"+q.price.toFixed(2)+".", "good");
}
var lastChPost = 0;
function postChallengeScore(p){
  if(!classState || !API.ok) return;
  var go = function(){ return fetch("/api/classes/"+classState.code+"/leaderboard").then(function(r){ return r.json(); }).then(function(d){
    var el = $("ch-board"); if(!el) return;
    el.innerHTML = (d.entries||[]).length ? '<ol style="margin:0;padding-left:20px">'+d.entries.map(function(e){ return '<li'+(e.nickname===CH.nick?' style="font-weight:700"':'')+'>'+esc(e.nickname)+' <span class="'+cls(e.pct)+'">'+(e.pct>0?"+":"")+e.pct.toFixed(1)+'%</span></li>'; }).join("")+'</ol>' : '<p class="muted small" style="margin:0">Nobody has posted a score yet.</p>';
  }).catch(function(){}); };
  if(Date.now() - lastChPost < 60000){ go(); return; }
  lastChPost = Date.now();
  api("POST","/api/classes/"+classState.code+"/challenge",{anonId:classState.anonId, nickname:CH.nick, pct:Math.round(p*10000)/100}).catch(function(){}).then(go);
}
