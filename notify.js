const fs=require("fs"),cp=require("child_process"),webpush=require("web-push");
const PUB="BBifMgkJxyXtC0emZkyNY3ndmz4cMuwVEXQT8B37AWgZ4twuBHjgTCdysvWAG9McG-LZp6TMdwf-7OIOD4M9X30";
const priv=process.env.VAPID_PRIVATE_KEY;
if(!priv){console.log("Pas de cle privee : rien envoye.");process.exit(0)}
const subs=JSON.parse(fs.readFileSync("subs.json","utf8"));
if(!subs.length){console.log("Aucun appareil inscrit.");process.exit(0)}
const git=a=>{try{return cp.execSync("git "+a,{encoding:"utf8"})}catch(e){return ""}};
const changed=git("diff --name-only HEAD~1 HEAD").split("\n");
let title="Prospection FORMA-GARD",body="",badge=1;
if(changed.includes("contacts.json")){
  const now=JSON.parse(fs.readFileSync("contacts.json","utf8"));let old=[];
  try{old=JSON.parse(git("show HEAD~1:contacts.json")||"[]")}catch(e){}
  const ids=new Set(old.map(r=>r.id)),neu=now.filter(r=>!ids.has(r.id));
  if(neu.length)badge=neu.length;
  if(neu.length)body=neu.length+" nouveau"+(neu.length>1?"x":"")+" contact"+(neu.length>1?"s":"")+" : "+neu.slice(0,3).map(r=>r.nom).join(", ")+(neu.length>3?"…":"");
}
if(!body&&changed.includes("notif-test.txt"))body="Test : les notifications de ton appli fonctionnent.";
if(!body){console.log("Rien de nouveau a annoncer.");process.exit(0)}
webpush.setVapidDetails("https://kenny121088.github.io/prospection/",PUB,priv);
(async()=>{let ok=0;for(const s of subs){try{await webpush.sendNotification(s,JSON.stringify({title,body,badge,url:"./"}),{TTL:86400,urgency:"high"});ok++}catch(e){console.log("Echec",e.statusCode,String(e.body||e.message).slice(0,200))}}
console.log("Envoye a "+ok+" appareil(s) sur "+subs.length+" : "+body);if(!ok)process.exit(1)})();
