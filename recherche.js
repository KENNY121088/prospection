// Recherche automatique de nouveaux contacts, sans Claude : GitHub lance ce fichier, Gemini cherche sur internet.
const fs=require("fs");
const KEY=process.env.GEMINI_API_KEY;
if(!KEY){console.log("Pas de cle Gemini : recherche non lancee.");process.exit(0)}
const MODELS=(process.env.GEMINI_MODELS||"gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest").split(",");
const PLATS=["TikTok","Facebook","Instagram","LinkedIn","Sites & forums"],TYPES=["relais","cible","accomp"];
const norm=x=>String(x||"").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g,"");
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,"")}catch(e){return ""}};
const contacts=JSON.parse(fs.readFileSync("contacts.json","utf8"));
const aujourdhui=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris"}).format(new Date());
// Secours : si Claude a deja trouve des contacts ce matin, on ne lance rien (et on ne depense rien).
if(process.env.FORCER!=="1"&&contacts.some(r=>r.auto&&r.ajout===aujourdhui)){console.log("Des contacts ont deja ete ajoutes aujourd'hui : pas besoin du secours.");process.exit(0)}
const connus=contacts.map(r=>r.nom).join(" ; ").slice(0,6000);
const ANGLES=["les comptes TikTok et Instagram qui mettent gratuitement en avant les petites entreprises","les groupes Facebook publics d'entraide pour trouver un emploi sans diplome","les sites et forums de reconversion professionnelle et de retour a l'emploi","les associations et conseillers qui accompagnent les mamans seules vers l'emploi","les pages et groupes d'insertion professionnelle hors Ile-de-France","les comptes qui parlent de metiers qui recrutent sans diplome","les blogs, lettres d'information et podcasts sur l'emploi et la reconversion"];
const angle=ANGLES[new Date().getDay()%ANGLES.length];
const prompt=`Tu aides FORMA-GARD, une formation en ligne francaise au metier de gardien d'immeuble, a trouver ou se faire connaitre gratuitement. Cherche sur le web, en francais et en France, de NOUVEAUX endroits de trois sortes : (1) "relais" : comptes ou pages TikTok, Instagram, Facebook ou LinkedIn qui ont de la visibilite et partagent gratuitement les petites entreprises des autres ; (2) "cible" : comptes, groupes, forums ou sites ou se trouvent des personnes qui cherchent du travail sans diplome, en reconversion ou en difficulte (beaucoup de mamans seules), qui ne connaissent pas ce metier ; (3) "accomp" : associations, structures et groupes qui accompagnent vers l'emploi. Aujourd'hui, cherche surtout : ${angle}. Exclus : les organismes qui forment deja au metier de gardien, les bailleurs sociaux, les structures du handicap, les publics sortant de prison, les structures pour personnes sans papiers, les profils personnels de particuliers, et tout ce qui n'est pas en francais. N'invente rien : ne donne que ce que tu as trouve dans tes recherches, avec son adresse reelle et complete. Ne redonne pas ces contacts deja connus : ${connus}. Reponds UNIQUEMENT par un tableau JSON de 0 a 6 objets, sans texte autour, chacun avec : "nom" (nom du compte, groupe ou site), "plateforme" (exactement "TikTok", "Facebook", "Instagram", "LinkedIn" ou "Sites & forums"), "type" ("relais", "cible" ou "accomp"), "lien" (adresse complete en https), "taille" (nombre d'abonnes ou de membres si tu l'as lu, sinon ""), "quoi" (une phrase simple : ce que fait ce compte ou ce site), "utile" (une phrase simple : en quoi il peut servir et quoi y faire).`;

async function ask(model){
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":KEY},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],tools:[{google_search:{}}],generationConfig:{temperature:0.7}})});
  const t=await r.text();
  if(!r.ok){const e=new Error("HTTP "+r.status+" "+t.slice(0,300).replace(/\s+/g," "));e.status=r.status;throw e}
  const j=JSON.parse(t),c=j.candidates&&j.candidates[0];
  const txt=((c&&c.content&&c.content.parts)||[]).map(p=>p.text||"").join("");
  const cherche=!!(c&&c.groundingMetadata&&((c.groundingMetadata.webSearchQueries||[]).length||(c.groundingMetadata.groundingChunks||[]).length));
  if(process.env.DEBUG==="1")console.log("DEBUG cles="+Object.keys(c||{}).join(",")+" | meta="+JSON.stringify(c&&c.groundingMetadata||null).slice(0,600)+" | fin="+(c&&c.finishReason)+" | texte="+txt.slice(0,400).replace(/\s+/g," "));
  return{txt,cherche};
}
function parse(txt){const a=txt.indexOf("["),b=txt.lastIndexOf("]");if(a<0||b<=a)return[];try{const v=JSON.parse(txt.slice(a,b+1));return Array.isArray(v)?v:[]}catch(e){return[]}}
async function vivant(u){
  // On ecarte seulement les adresses qui n'existent pas. Les reseaux sociaux bloquent souvent les robots : on ne peut pas les verifier ici.
  if(/tiktok\.com|instagram\.com|facebook\.com|linkedin\.com/.test(host(u)))return "non verifie";
  try{const r=await fetch(u,{redirect:"follow",signal:AbortSignal.timeout(12000),headers:{"user-agent":"Mozilla/5.0"}});return (r.status===404||r.status===410)?"mort":"ok"}catch(e){return /ENOTFOUND|EAI_AGAIN/.test(String(e&&e.cause&&e.cause.code||e))?"mort":"non verifie"}
}
(async()=>{
  let res=null,err="";
  for(const m of MODELS){try{res=await ask(m.trim());console.log("Modele utilise : "+m+(res.cherche?" (recherche internet faite)":" (PAS de recherche internet)"));if(res.cherche)break;err="Le modele "+m+" a repondu sans chercher sur internet.";res=null}catch(e){err=m+" : "+e.message;console.log("Echec "+err)}}
  if(!res){console.log("Recherche impossible aujourd'hui. "+err);process.exit(1)}
  const vus=new Set(contacts.flatMap(r=>[norm(r.nom),norm(r.lien)]).filter(Boolean));
  const d=new Date(),p=n=>String(n).padStart(2,"0"),jour=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris"}).format(d),tag=jour.split("/").reverse().join("");
  let n=contacts.filter(r=>String(r.id).startsWith("gem-"+tag)).length;const neu=[];
  for(const c of parse(res.txt).slice(0,6)){
    if(!c||!c.nom||!PLATS.includes(c.plateforme)||!TYPES.includes(c.type))continue;
    const lien=/^https:\/\/[^\s]+$/.test(c.lien||"")?String(c.lien).slice(0,400):"";
    if(!lien||vus.has(norm(c.nom))||vus.has(norm(lien)))continue;
    const etat=await vivant(lien);if(etat==="mort"){console.log("Ecarte (adresse introuvable) : "+c.nom+" "+lien);continue}
    vus.add(norm(c.nom));vus.add(norm(lien));n++;
    neu.push({id:"gem-"+tag+"-"+n,ajout:jour,auto:true,source:"gemini",lien,nom:String(c.nom).slice(0,120),plateforme:c.plateforme,type:c.type,taille:String(c.taille||"").slice(0,80),quoi:String(c.quoi||"").slice(0,400),utile:String(c.utile||"").slice(0,400),note:etat==="ok"?"Trouvé par la recherche automatique : page vérifiée en ligne, contenu à relire.":"Trouvé par la recherche automatique : à vérifier avant de contacter.",ordre:500,prochaine:"",statut:"a_voir"});
  }
  console.log(neu.length+" nouveau(x) contact(s) : "+neu.map(r=>r.nom).join(", "));
  if(neu.length)fs.writeFileSync("contacts.json",JSON.stringify([...contacts,...neu],null,1)+"\n");
})().catch(e=>{console.log("Erreur : "+e.message);process.exit(1)});
