/* ---------- start ---------- */
var startHash = location.hash || "";
renderClassBar(); renderXpChip();
var deferHash = startHash.indexOf("#login") === 0 || startHash.indexOf("#join") === 0;
if(!deferHash) routeFromHash(); else show("home","");
detectApi().then(loadMe).then(function(){
  renderFooterSocials();
  if(deferHash) routeFromHash();
  else show(currentPage, currentArg, true);
  if(ME) afterSignIn();
});
