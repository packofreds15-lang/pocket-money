/* ---------- extra topic quizzes ---------- */
var TOPIC_QUIZZES = {
  money: {title:"Money basics quiz", intro:"Eight quick questions on budgeting, saving and smart spending. Take it as often as you like; your best score is saved.", qs:[
    {p:"You choose a ₹300 movie ticket instead of a ₹300 book. What's the opportunity cost?",o:["Nothing, you wanted the movie","The book you didn't buy","₹600"],a:1,e:"The opportunity cost is the next-best thing you gave up: the book."},
    {p:"Which of these is a need?",o:["A data pack your school requires for online classes","A new game skin","A third hoodie"],a:0,e:"Something you must have to do what's expected of you, like school work, is a need."},
    {p:"From ₹800 pocket money you plan 70% to spend, 20% to save and 10% to share. How much do you save?",o:["₹80","₹160","₹560"],a:1,e:"20% of ₹800 is ₹160."},
    {p:"Headphones cost ₹2,000. You can save ₹250 a week. How many weeks until you can buy them?",o:["5 weeks","8 weeks","10 weeks"],a:1,e:"₹2,000 ÷ ₹250 = 8 weeks."},
    {p:"Which pack is cheapest per 100 g?",o:["250 g for ₹60","400 g for ₹100","1 kg for ₹260"],a:0,e:"₹24, ₹25 and ₹26 per 100 g. The smallest pack is the best deal here."},
    {p:"A subscription costs ₹149 a month. How much is that a year?",o:["₹1,490","₹1,788","₹14,900"],a:1,e:"₹149 × 12 = ₹1,788."},
    {p:"₹1,000 in a savings account paying 4% a year earns about how much interest in a year?",o:["₹4","₹40","₹400"],a:1,e:"4% of ₹1,000 is ₹40."},
    {p:"When is it best to save up instead of borrowing?",o:["When the thing is a want and interest would make it cost more","Never, borrowing is always cheaper","Only when the shop has a sale"],a:0,e:"Interest makes borrowed things cost more, so wants are better saved for."}
  ]},
  scam: {title:"Spot the scam", intro:"Eight real-life situations. Is each one a scam or red flag, or does it look safe? Take it as often as you like; your best score is saved.", opts:["Scam or red flag","Looks safe"], qs:[
    {p:"A caller says they're from your bank and asks for the OTP on your phone to \"stop a fraud\".",a:0,e:"No real bank ever asks for your OTP. Hang up and call the number on your card or the official app."},
    {p:"A friend's Instagram account messages you: \"Join my trading group, ₹1,000 becomes ₹3,000 in a week, guaranteed!\"",a:0,e:"Guaranteed returns are a scam sign, and friends' accounts are often hacked to send these."},
    {p:"You're selling an old phone. The buyer sends a UPI \"collect request\" and says it's how they'll pay you.",a:0,e:"A collect request asks you to pay. You never need to enter your PIN to receive money."},
    {p:"Your bank app shows a notification for a payment you just made yourself at a shop.",a:1,e:"A notification for a payment you made yourself is normal. Check any you don't recognise."},
    {p:"A website offers the newest phone for ₹9,999, but only if you pay in the next 10 minutes. \"Only 3 left!\"",a:0,e:"A price far too low plus pressure to hurry are classic signs of a fake shop."},
    {p:"A YouTuber says a small company will \"10x by Diwali\" and asks you to join their paid Telegram group for tips.",a:0,e:"Paid tips and price predictions are red flags. Anyone giving paid investment advice in India must be registered with SEBI."},
    {p:"You get an SMS: \"Your bank account will be blocked today. Update your KYC here:\" followed by a link.",a:0,e:"This is phishing. Banks don't block accounts through SMS links. Go to the bank's official app or branch instead."},
    {p:"You pay your school fees through the payment page linked from your school's official website, with a parent.",a:1,e:"Paying through an official site you navigated to yourself, with a parent, is the safe way to do it."}
  ]}
};
var quizSet = "main";
function renderQuizPicker(){
  var sets = [["main","Starting & after quiz"],["money","Money basics quiz"],["scam","Spot the scam"]];
  $("quiz-pick").innerHTML = sets.map(function(x){
    var best = x[0] !== "main" && quizState.topics && quizState.topics[x[0]] ? " · best "+quizState.topics[x[0]].best+"/"+quizState.topics[x[0]].total : "";
    return '<button class="chip" data-quizset="'+x[0]+'" aria-pressed="'+(x[0]===quizSet)+'">'+esc(x[1]+best)+'</button>';
  }).join("");
}
$("quiz-pick").addEventListener("click", function(e){
  var b = e.target.closest("[data-quizset]"); if(!b) return;
  quizSet = b.dataset.quizset; RENDER.quiz();
});
function renderTopicQuiz(key){
  var t = TOPIC_QUIZZES[key], opts = function(q){ return q.o || t.opts; };
  var best = quizState.topics && quizState.topics[key];
  $("quiz-intro").textContent = t.intro;
  $("quiz-results").innerHTML = best ? '<div class="card" style="margin-bottom:22px;max-width:760px"><p style="margin:0"><b>Your best score:</b> '+best.best+'/'+best.total+' · <b>Last time:</b> '+best.last+'/'+best.total+'</p></div>' : "";
  $("quiz-feedback").innerHTML = "";
  quizAnswers = {}; quizSubmitted = false;
  $("quiz").innerHTML = '<h3>'+esc(t.title)+'</h3>'+t.qs.map(function(q,i){
    return '<div class="q"><h3>'+(i+1)+'. '+esc(q.p)+'</h3><div class="opts">'+opts(q).map(function(o,j){ return '<button class="opt" data-q="'+i+'" data-o="'+j+'">'+esc(o)+'</button>'; }).join("")+'</div><p class="feedback" id="qf'+i+'"></p></div>';
  }).join("")+'<button class="btn" id="quiz-submit">Check my answers</button> <span class="msg" id="quiz-msg" role="status"></span>';
  $("quiz-submit").onclick = function(){
    var n = Object.keys(quizAnswers).length;
    if(n < t.qs.length){ $("quiz-msg").textContent = "Answer all "+t.qs.length+" questions first ("+n+" done)."; return; }
    quizSubmitted = true; var score = 0;
    t.qs.forEach(function(q,i){
      var ok = quizAnswers[i] === q.a; if(ok) score++;
      document.querySelectorAll('#quiz .opt[data-q="'+i+'"]').forEach(function(x){ var o=+x.dataset.o; x.removeAttribute("aria-pressed"); if(o===q.a) x.classList.add("right"); else if(o===quizAnswers[i]) x.classList.add("wrong"); });
      $("qf"+i).innerHTML = (ok?"<b>Right.</b> ":"<b>Not quite.</b> ")+esc(q.e);
    });
    quizState.topics = quizState.topics || {};
    var prev = quizState.topics[key];
    quizState.topics[key] = {best: Math.max(score, prev ? prev.best : 0), last: score, total: t.qs.length};
    save("quiz", quizState); emit("topic");
    if(ME && !ME.needsProfile) api("POST","/api/quiz",{kind:key, score:score, total:t.qs.length}).catch(function(){});
    this.style.display = "none";
    $("quiz-msg").innerHTML = 'You scored <b>'+score+'/'+t.qs.length+'</b>'+(prev && score > prev.best ? ': a new best!' : '.')+' <button class="btn alt small" id="quiz-again">Try again</button>';
    $("quiz-again").onclick = function(){ renderTopicQuiz(key); renderQuizPicker(); window.scrollTo(0,0); };
    renderQuizPicker();
  };
}
RENDER.quiz = function(){ renderQuizPicker(); if(quizSet === "main") renderQuiz(); else renderTopicQuiz(quizSet); };

/* ---------- the downloadable guide ---------- */
document.addEventListener("click", function(e){ if(e.target.closest("[data-guide]")) trackPage("guide-download"); });
