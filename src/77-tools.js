/* ---------- money tools: calculators ---------- */
function numVal(id, d){ var v = parseFloat($(id).value); return isFinite(v) ? v : d; }
function fmtBig(v){ return curCode()==="INR" ? bigMoney(v,"INR") : cm(Math.round(v)); }
var toolTimer = null;
function toolUsed(){ clearTimeout(toolTimer); toolTimer = setTimeout(function(){ emit("tool"); }, 1500); }

function renderSip(){
  var m = numVal("sip-amt", 0), y = Math.min(60, Math.max(1, Math.round(numVal("sip-yrs", 10)))), r = numVal("sip-rate", 0)/100;
  var vals = futureValue(m, y, r), invested = m*12*y, final = vals[vals.length-1] || 0;
  $("sip-out").innerHTML = '<div class="facts"><div><b>'+fmtBig(final)+'</b><span>Value after '+y+' years</span></div><div><b>'+fmtBig(invested)+'</b><span>You put in</span></div><div><b class="up">'+fmtBig(final-invested)+'</b><span>Growth</span></div></div>'+
    lineChart([{d:vals.map(function(_,i){ return m*12*(i+1); }),c:"var(--muted)",w:2,dash:true},{d:vals,c:"var(--blue)",w:3}],{h:200,fmt:function(v){ return fmtBig(v); },pl:72,xlabels:[{i:0,t:"Year 1"},{i:vals.length-1,t:"Year "+y}],label:"Value of a monthly investment over time"})+
    '<div class="legend"><span style="--c:var(--blue)">Value</span><span style="--c:var(--muted)">What you put in</span></div>';
}
function renderGoalPlan(){
  var target = numVal("gp-target", 0), months = Math.max(1, Math.round(numVal("gp-months", 12))), have = numVal("gp-have", 0), r = numVal("gp-rate", 0)/100/12;
  var grow = Math.pow(1+r, months), need = target - have*grow;
  var monthly = need <= 0 ? 0 : (r > 0 ? need * r / (grow - 1) : need / months);
  $("gp-out").innerHTML = need <= 0 ? '<p class="up" style="margin:0"><b>You already have enough</b>, if your savings earn that interest.</p>' :
    '<div class="facts"><div><b>'+cm(Math.ceil(monthly))+'</b><span>Save each month</span></div><div><b>'+cm(Math.ceil(monthly*12/52))+'</b><span>About this much a week</span></div><div><b>'+cm(Math.round(monthly*months))+'</b><span>Total you\'ll add</span></div></div>';
}
function renderEmi(){
  var P = numVal("emi-amt", 0), months = Math.max(1, Math.round(numVal("emi-months", 12))), r = numVal("emi-rate", 0)/100/12;
  var emi = r > 0 ? P*r*Math.pow(1+r,months)/(Math.pow(1+r,months)-1) : P/months, total = emi*months;
  $("emi-out").innerHTML = '<div class="facts"><div><b>'+cm(Math.round(emi))+'</b><span>Monthly payment (EMI)</span></div><div><b>'+cm(Math.round(total))+'</b><span>Total you pay back</span></div><div><b class="down">'+cm(Math.round(total-P))+'</b><span>Interest: the cost of borrowing</span></div></div>'+
    '<p class="muted small" style="margin:0">Borrowing '+cm(P)+' costs you '+(P>0?Math.round((total-P)/P*100):0)+'% extra over '+months+' months.</p>';
}
function renderInflation(){
  var a = numVal("inf-amt", 0), y = Math.max(1, Math.round(numVal("inf-yrs", 10))), i = numVal("inf-rate", 0)/100;
  var future = a*Math.pow(1+i, y), power = a/Math.pow(1+i, y);
  $("inf-out").innerHTML = '<div class="facts"><div><b>'+fmtBig(future)+'</b><span>What costs '+cm(a)+' today may cost in '+y+' years</span></div><div><b>'+fmtBig(power)+'</b><span>What '+cm(a)+' kept as cash would buy then, in today\'s money</span></div></div>';
}
var TOOL_DEFAULTS = {INR:{sip:500, goal:3000, have:500, emi:50000, inf:1000}, other:{sip:50, goal:300, have:50, emi:5000, inf:100}};
var toolsCur = null;
function setupTools(){
  var code = curCode(); if(code === toolsCur) return; toolsCur = code;
  var d = code === "INR" ? TOOL_DEFAULTS.INR : TOOL_DEFAULTS.other, sym = (CUR[code]||CUR.INR).sym;
  $("sip-amt").value = d.sip; $("gp-target").value = d.goal; $("gp-have").value = d.have; $("emi-amt").value = d.emi; $("inf-amt").value = d.inf;
  document.querySelectorAll(".cur-sym").forEach(function(s){ s.textContent = sym; });
}
function renderTools(){ setupTools(); renderSip(); renderGoalPlan(); renderEmi(); renderInflation(); }
$("page-tools").addEventListener("input", function(e){
  var card = e.target.closest("[data-tool]"); if(!card) return;
  ({sip:renderSip, goal:renderGoalPlan, emi:renderEmi, inf:renderInflation})[card.dataset.tool]();
  toolUsed();
});
RENDER.tools = renderTools;
RELOADERS.push(function(){ toolsCur = null; });
