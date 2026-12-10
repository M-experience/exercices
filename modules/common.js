// Données communes aux modules fondés sur la grille des agencements (STC) : cases, questions, pictogrammes, calcul.
// Vocabulaire conforme aux décisions de décembre 2026.
(function(){
const MODES=['Procédural','Par spécification','Exploratoire'];
const RELS=['Supervision','Délégation','Collégialité'];
const COGS=['conscience mutuelle','typification','conceptualisation'];
const CELLS=[
[{n:'Orchestré',c:'supervision procédurale',d:'La manière de faire est établie et l’encadrement conduit les étapes en gardant la main sur les arbitrages.',e:'chaîne de montage, circuit du médicament, restauration rapide',a:[.2,1,.4]},
 {n:'De métier',c:'délégation procédurale',d:'La manière de faire est établie par la profession ; on confie la conduite à un professionnel qui arbitre et en répond.',e:'avis médical spécialisé, cabinet d’avocats, ébéniste restaurateur',a:[.3,1,.3]},
 {n:'Coutumier',c:'collégialité procédurale',d:'Une manière de faire établie, conduite ensemble selon des usages partagés.',e:'exploitation familiale, relève infirmière selon les usages du service, communauté de pratique',a:[1,.8,.1]}],
[{n:'Piloté',c:'supervision par spécification',d:'Le résultat attendu est spécifié ; le commanditaire garde les arbitrages, par objectifs et indicateurs.',e:'plateforme de livraison, management par objectifs, centre d’appels',a:[.1,.4,1]},
 {n:'Par la commande',c:'délégation par spécification',d:'Le résultat attendu est spécifié ; on confie la réalisation à un prestataire qui arbitre dans le périmètre convenu et en répond.',e:'sous-traitance d’un lot de bâtiment, logiciel au forfait, traiteur pour un mariage',a:[.1,.4,1]},
 {n:'Partenarial',c:'collégialité par spécification',d:'Le résultat est défini et arbitré en commun entre partenaires qui répondent ensemble.',e:'groupement d’artisans sur un marché public, alliance, coentreprise',a:[.4,.3,1]}],
[{n:'Inspiré',c:'supervision exploratoire',d:'Rien n’est fixé à l’avance ; une personne conduit l’exploration et arbitre chemin faisant.',e:'start-up autour de son fondateur, chef créatif, chorégraphe',a:[1,.2,.3]},
 {n:'D’exploration mandatée',c:'délégation exploratoire',d:'Rien n’est fixé à l’avance ; on confie l’exploration à un chercheur ou un artiste qui arbitre et en répond.',e:'laboratoire sur contrat de recherche, commande artistique ouverte, contrat doctoral',a:[.3,.5,1]},
 {n:'Par projet de conception',c:'collégialité exploratoire',d:'Rien n’est fixé à l’avance ; les partenaires explorent ensemble et arbitrent en commun.',e:'studio de jeu vidéo, agence de design, logiciel libre',a:[1,.1,.8]}]];
const PARTS=[
{t:'Coopération',c:'var(--coop)',p:'Sur quoi le travail s’appuie-t-il, et comment juge-t-on sa valeur ? Ces trois questions situent le mode de coopération (les lignes de la grille).'},
{t:'Coordination relationnelle',c:'var(--rel)',p:'Qui conduit la réalisation, arbitre en cours de travail et en répond ? Ces trois questions situent la forme relationnelle (les colonnes).'},
{t:'Coordination cognitive',c:'var(--cog)',p:'Comment les partenaires se comprennent-ils ? La forme cognitive ne classe pas : elle confirme, départage les cases voisines et signale les écarts.'},
{t:'Modulateurs',c:'var(--mod)',p:'L’accès et le gradient d’autorité qualifient l’agencement sans le changer.'}];
const Q=[
{p:0,k:'mode',q:'Au départ, sur quoi le travail s’appuie-t-il ?',w:'Le mode de coopération dit ce qui est spécifié comme valeur à produire : une manière de faire, un résultat, ou ni l’un ni l’autre.',o:[
 ['i-recette','Sur une manière de faire établie','la recette, la gamme de montage, le protocole de soins'],
 ['i-cible','Sur une définition du résultat attendu','le cahier des charges d’une cuisine équipée, le plan d’une maison'],
 ['i-boussole','Sur rien de stable : tout se précise chemin faisant','le jeu à inventer, le menu d’un nouveau restaurant, une question de recherche']]},
{p:0,k:'mode',q:'Comment juge-t-on que le travail est réussi ?',w:'La manière d’évaluer révèle ce qui porte la valeur : la conformité au procédé, au livrable, ou une valeur qui se découvre.',o:[
 ['i-conforme','Il respecte la manière de faire','le plat est conforme à la recette, l’acte suit les règles de l’art'],
 ['i-livrable','Il correspond au résultat commandé','la recette du chantier, la livraison à l’heure, le logiciel qui passe les tests'],
 ['i-ampoule','On le découvre en avançant','les joueurs adorent le prototype, l’hypothèse se confirme']]},
{p:0,k:'mode',q:'Quand survient un imprévu, que fait-on ?',w:'Le traitement de l’imprévu montre si le cadre est un procédé, un résultat ou s’il se construit chemin faisant.',o:[
 ['i-regle','On applique la règle prévue','la procédure d’urgence, le geste appris pour ce cas'],
 ['i-renego','On renégocie le résultat','avenant au contrat, nouvel objectif, délai revu'],
 ['i-chemin','C’est normal, il fait partie du travail','l’imprévu relance l’exploration et change la cible']]},
{p:1,k:'rel',q:'Qui conduit les étapes de la réalisation ?',w:'Supervision : le commanditaire conduit lui-même les étapes. Délégation : il en confie la conduite. Collégialité : les partenaires conduisent ensemble.',o:[
 ['i-dir','Le commanditaire ou son encadrement','le chef d’atelier enchaîne les postes, la fondatrice décide de chaque étape'],
 ['i-confie','Un réalisateur à qui on l’a confiée','le chirurgien, l’entreprise de plomberie, le laboratoire mandaté'],
 ['i-ensemble','Les partenaires, ensemble','les artisans du groupement, l’équipe du studio, la famille']]},
{p:1,k:'rel',q:'En cours de travail, qui tranche les arbitrages ?',w:'C’est le critère qui distingue piloté et par la commande : dans les deux cas le résultat est spécifié, mais les arbitrages sont gardés ou confiés.',o:[
 ['i-dir','Le commanditaire garde la main','le manager valide chaque écart, la plateforme réaffecte les courses'],
 ['i-confie','Le réalisateur, dans le périmètre convenu','le plombier choisit le tracé, le médecin adapte le traitement'],
 ['i-ensemble','On décide en commun','réunion de chantier entre partenaires, revue d’équipe']]},
{p:1,k:'rel',q:'Qui répond du résultat ?',w:'Répondre du résultat, c’est en porter la responsabilité devant quelqu’un : l’encadrement, le commanditaire, ou le groupe.',o:[
 ['i-dir','L’encadrement, devant sa hiérarchie','le responsable de ligne répond du rendement'],
 ['i-confie','Le réalisateur, devant le commanditaire','l’artisan garantit son ouvrage, le prestataire sa livraison'],
 ['i-ensemble','Tous ensemble, devant le groupe ou un tiers','le groupement répond solidairement au maître d’ouvrage']]},
{p:2,k:'cog',q:'Sur quoi vous appuyez-vous surtout pour vous comprendre ?',w:'Trois formes de coordination cognitive, qui suivent les trois registres de la sémiose cognitive : sensible, pratique, conceptuelle.',o:[
 ['i-oeil','Le regard, la voix, la situation partagée','la brigade en plein service, la cordée, l’improvisation'],
 ['i-outil','Des habitudes, un métier, des procédures','check-lists, gestes appris, usages du service'],
 ['i-plan','Des documents, plans, indicateurs, modèles','cahier des charges, tableau de bord, maquette']]},
{p:2,k:'eval',q:'Le commanditaire pourrait-il évaluer le travail sans partager le métier ?',w:'Question de départage. Si non, on confie une manière de faire incorporée (le métier, obligation de moyens). Si oui, on confie un résultat (la commande, obligation de résultat).',o:[
 ['i-metier','Non, il faut être du métier','seul un médecin peut juger un diagnostic'],
 ['i-criteres','Oui, sur des critères explicites','délais, conformité au plan, indicateurs'],
 ['i-inconnu','Personne ne le peut encore','la valeur se précisera chemin faisant']]},
{p:3,k:'acc',q:'Comment les partenaires accèdent-ils les uns aux autres ?',w:'L’accès traverse tous les agencements : il les équipe et les module.',o:[
 ['i-presence','Surtout en présence','atelier, bloc opératoire, chantier'],
 ['i-distance','Surtout à distance, en direct','visioconférence, appels'],
 ['i-async','Surtout en différé','messagerie, tickets, documents partagés']]},
{p:3,k:'aut',q:'Quel est le poids relatif des acteurs dans les décisions ?',w:'Le gradient d’autorité est distinct de la forme relationnelle : une collégialité peut être inégale.',o:[
 ['i-hier','Hiérarchie','un acteur l’emporte nettement'],
 ['i-heter','Hétérarchie','le poids varie selon les questions'],
 ['i-parite','Parité','chacun pèse autant']]}];

const ICONS=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<g id="i-recette" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="10" y="6" width="28" height="36" rx="3"/><path d="M16 15h16M16 22h16M16 29h10"/><circle cx="16" cy="36" r="1.6" fill="currentColor"/></g>
<g id="i-cible" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="9"/><circle cx="24" cy="24" r="2.5" fill="currentColor"/></g>
<g id="i-boussole" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><circle cx="24" cy="24" r="17"/><path d="M30 18l-4 9-8 3 4-9z" fill="currentColor" fill-opacity=".25"/></g>
<g id="i-conforme" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="32" height="32" rx="4"/><path d="M15 25l6 6 12-14"/></g>
<g id="i-livrable" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M8 16l16-8 16 8v18l-16 8-16-8z"/><path d="M8 16l16 8 16-8M24 24v18"/></g>
<g id="i-ampoule" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M17 30c-4-3-6-7-6-11a13 13 0 0126 0c0 4-2 8-6 11v4H17z"/><path d="M19 39h10M21 43h6"/></g>
<g id="i-regle" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="6" y="17" width="36" height="14" rx="2"/><path d="M12 17v6M18 17v4M24 17v6M30 17v4M36 17v6"/></g>
<g id="i-renego" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 18h26l-6-6M38 30H12l6 6"/></g>
<g id="i-chemin" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 40c6-2 4-10 12-12s6-12 14-14" stroke-dasharray="3 4"/><circle cx="8" cy="40" r="3" fill="currentColor"/><path d="M36 8l4 2-2 4"/></g>
<g id="i-dir" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="13" r="5"/><path d="M6 32c0-6 4-10 8-10s8 4 8 10"/><circle cx="34" cy="27" r="3.5"/><circle cx="40" cy="37" r="3.5"/><circle cx="28" cy="37" r="3.5"/><path d="M20 18l10 4"/></g>
<g id="i-confie" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="14" r="5"/><path d="M4 34c0-6 3-10 7-10s7 4 7 10"/><circle cx="37" cy="14" r="5"/><path d="M30 34c0-6 3-10 7-10s7 4 7 10"/><path d="M18 22h10l-3-3M28 22l-3 3"/></g>
<g id="i-ensemble" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="24" cy="10" r="4.5"/><circle cx="11" cy="32" r="4.5"/><circle cx="37" cy="32" r="4.5"/><circle cx="24" cy="25" r="13" stroke-dasharray="3 3"/></g>
<g id="i-oeil" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 24c5-9 12-13 20-13s15 4 20 13c-5 9-12 13-20 13S9 33 4 24z"/><circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="2" fill="currentColor"/></g>
<g id="i-outil" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M30 8a8 8 0 00-7 11L9 33a3 3 0 004 4l14-14a8 8 0 0011-7l-5 3-4-1-1-4z"/></g>
<g id="i-plan" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="6" y="8" width="36" height="30" rx="3"/><path d="M12 32l7-9 6 5 9-12"/><path d="M12 14h8"/></g>
<g id="i-metier" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 18l20-9 20 9-20 9z"/><path d="M12 22v9c3 3 7 4 12 4s9-1 12-4v-9M40 20v12"/></g>
<g id="i-criteres" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="6" width="30" height="36" rx="3"/><path d="M14 16l3 3 5-6M26 16h8M14 28l3 3 5-6M26 28h8"/></g>
<g id="i-inconnu" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="24" cy="24" r="18"/><path d="M18 19a6 6 0 1112 1c0 4-6 4-6 9"/><circle cx="24" cy="35" r="1.6" fill="currentColor"/></g>
<g id="i-presence" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="16" cy="14" r="5"/><circle cx="32" cy="14" r="5"/><path d="M6 36c0-7 4-12 10-12s8 4 8 4 2-4 8-4 10 5 10 12"/></g>
<g id="i-distance" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="6" y="8" width="36" height="24" rx="2"/><path d="M18 40h12M24 32v8"/><circle cx="24" cy="18" r="4"/><path d="M17 29c1-4 4-6 7-6s6 2 7 6"/></g>
<g id="i-async" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="5" y="12" width="28" height="20" rx="2"/><path d="M5 13l14 10 14-10"/><circle cx="36" cy="32" r="8" fill="var(--card)"/><path d="M36 28v4l3 2" stroke-linecap="round"/></g>
<g id="i-hier" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="18" y="5" width="12" height="9" rx="2"/><rect x="5" y="34" width="12" height="9" rx="2"/><rect x="31" y="34" width="12" height="9" rx="2"/><path d="M24 14v10M11 34v-10h26v10"/></g>
<g id="i-heter" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="10" cy="12" r="5"/><circle cx="38" cy="14" r="5"/><circle cx="14" cy="38" r="5"/><circle cx="36" cy="36" r="5"/><path d="M15 13l18 1M12 17l1 16M19 37l12-1M36 19v12M14 16l18 17"/></g>
<g id="i-parite" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 19h24M12 29h24"/></g>
</defs></svg>`;

// calcul de l'agencement à partir de dix réponses (indices 0..2 ou null) - version d'algorithme « stc-1 »
function score(ans){
 const m=[0,0,0],r=[0,0,0];
 Q.forEach((q,i)=>{const o=ans[i];if(o===null||o===undefined)return;if(q.k==='mode')m[o]++;if(q.k==='rel')r[o]++;});
 const k=ans[6]??null,ev=ans[7]??null;
 const S=[];
 CELLS.forEach((row,i)=>row.forEach((c,j)=>{let s=m[i]+r[j];if(k!==null)s+=1.1*c.a[k];if(ev===0&&j===1)s+=i===0?1.2:.4;if(ev===0&&i===1&&j===1)s-=.5;if(ev===1&&i===1)s+=.6;if(ev===2&&i===2)s+=.6;S.push(s);}));
 const mx=Math.max(...S),ex=S.map(v=>Math.exp(1.1*(v-mx))),tot=ex.reduce((x,y)=>x+y,0),P=ex.map(v=>v/tot);
 const n=ans.filter(x=>x!==null&&x!==undefined).length;
 let top=0;P.forEach((p,i)=>{if(p>P[top])top=i;});
 const order=P.map((p,i)=>[p,i]).sort((a,b)=>b[0]-a[0]);
 const al=[];
 const split=(v,lab,names)=>{const u=v.map((x,i)=>x?i:-1).filter(i=>i>=0);if(u.length>1)al.push(`Vos réponses sur ${lab} hésitent entre ${u.map(i=>names[i].toLowerCase()).join(' et ')}. L’activité est peut-être hybride, ou trop large : essayez de la découper.`);};
 split(m,'la coopération',MODES);split(r,'la coordination relationnelle',RELS);
 const c=CELLS[Math.floor(top/3)][top%3];
 if(k!==null&&c.a[k]<.35){al.push(`Vous déclarez une coordination par ${COGS[k]}, alors qu’un agencement ${c.n.toLowerCase()} s’appuie d’ordinaire sur la ${COGS[c.a.indexOf(Math.max(...c.a))]}. Vérifiez vos réponses, ou bien vous tenez un agencement original ou en tension, ce qui mérite d’être analysé.`);}
 return {P,top,n,al,m,r,order,cell:c,i:Math.floor(top/3),j:top%3};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=id=>`<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#${id}"/></svg>`;
function ensureIcons(){if(!document.getElementById('i-recette')){const d=document.createElement('div');d.innerHTML=ICONS;document.body.prepend(d.firstChild);}}

// pictogrammes des modes (lignes) et des formes relationnelles (colonnes), repris du cours « Agencements et composites »
const PICT_M=["<defs><marker id=\"stcmk1\" viewBox=\"0 0 10 10\" refX=\"7\" refY=\"5\" markerWidth=\"3\" markerHeight=\"3\" orient=\"auto\"><path d=\"M0 0L10 5L0 10z\" fill=\"#1F7A5C\"/></marker></defs><rect x=\"12\" y=\"38\" width=\"40\" height=\"34\" rx=\"6\" fill=\"#A8D5B8\" stroke=\"#1F7A5C\" stroke-width=\"8\"/><rect x=\"70\" y=\"38\" width=\"40\" height=\"34\" rx=\"6\" fill=\"#A8D5B8\" stroke=\"#1F7A5C\" stroke-width=\"8\"/><rect x=\"128\" y=\"38\" width=\"40\" height=\"34\" rx=\"6\" fill=\"#A8D5B8\" stroke=\"#1F7A5C\" stroke-width=\"8\"/><rect x=\"186\" y=\"38\" width=\"40\" height=\"34\" rx=\"6\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"8\"/><line x1=\"54\" y1=\"55\" x2=\"68\" y2=\"55\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk1)\"/><line x1=\"112\" y1=\"55\" x2=\"126\" y2=\"55\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk1)\"/><line x1=\"170\" y1=\"55\" x2=\"184\" y2=\"55\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk1)\"/><path d=\"M206 82 Q206 102 120 102 Q32 102 32 82\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"7\" stroke-dasharray=\"8 10\" marker-end=\"url(#stcmk1)\"/>", "<defs><marker id=\"stcmk2\" viewBox=\"0 0 10 10\" refX=\"7\" refY=\"5\" markerWidth=\"3\" markerHeight=\"3\" orient=\"auto\"><path d=\"M0 0L10 5L0 10z\" fill=\"#1F7A5C\"/></marker></defs><circle cx=\"190\" cy=\"55\" r=\"38\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"8\"/><circle cx=\"190\" cy=\"55\" r=\"24\" fill=\"#A8D5B8\" stroke=\"#1F7A5C\" stroke-width=\"8\"/><circle cx=\"190\" cy=\"55\" r=\"8\" fill=\"#1F7A5C\"/><path d=\"M14 20 Q60 0 90 30 T150 50\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk2)\"/><path d=\"M14 92 Q50 110 90 80 T150 62\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk2)\"/><path d=\"M14 56 L60 56 L80 44 L150 56\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" marker-end=\"url(#stcmk2)\"/>", "<path d=\"M14 90 Q40 40 70 70 T120 50 Q140 20 170 40\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-dasharray=\"3 14\" stroke-linecap=\"round\"/><path d=\"M70 70 Q80 100 110 96\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"7\" stroke-dasharray=\"3 14\" stroke-linecap=\"round\"/><path d=\"M120 50 Q110 14 86 16\" fill=\"none\" stroke=\"#1F7A5C\" stroke-width=\"7\" stroke-dasharray=\"3 14\" stroke-linecap=\"round\"/><circle cx=\"14\" cy=\"90\" r=\"7\" fill=\"#1F7A5C\"/><path d=\"M200 14 L208 34 L229 35 L212 48 L218 69 L200 57 L182 69 L188 48 L171 35 L192 34 Z\" fill=\"#A8D5B8\" stroke=\"#1F7A5C\" stroke-width=\"8\" stroke-linejoin=\"round\"/>"];
const PICT_R=["<defs><marker id=\"stcmk3\" viewBox=\"0 0 10 10\" refX=\"7\" refY=\"5\" markerWidth=\"3\" markerHeight=\"3\" orient=\"auto\"><path d=\"M0 0L10 5L0 10z\" fill=\"#2B5F9E\"/></marker></defs><circle cx=\"44\" cy=\"18\" r=\"12.6\" fill=\"#2B5F9E\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><path d=\"M21.6 71.2 Q21.6 37.6 44 37.6 Q66.4 37.6 66.4 71.2\" fill=\"#2B5F9E\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\"/><rect x=\"112\" y=\"74\" width=\"32\" height=\"26\" rx=\"5\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><rect x=\"156\" y=\"74\" width=\"32\" height=\"26\" rx=\"5\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><rect x=\"200\" y=\"74\" width=\"32\" height=\"26\" rx=\"5\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><line x1=\"80\" y1=\"40\" x2=\"124\" y2=\"68\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk3)\"/><line x1=\"84\" y1=\"34\" x2=\"168\" y2=\"68\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk3)\"/><line x1=\"86\" y1=\"28\" x2=\"212\" y2=\"68\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk3)\"/>", "<defs><marker id=\"stcmk4\" viewBox=\"0 0 10 10\" refX=\"7\" refY=\"5\" markerWidth=\"3\" markerHeight=\"3\" orient=\"auto\"><path d=\"M0 0L10 5L0 10z\" fill=\"#2B5F9E\"/></marker></defs><circle cx=\"34\" cy=\"24\" r=\"9.9\" fill=\"#2B5F9E\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><path d=\"M16.4 65.8 Q16.4 39.4 34 39.4 Q51.6 39.4 51.6 65.8\" fill=\"#2B5F9E\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\"/><circle cx=\"150\" cy=\"24\" r=\"9.9\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><path d=\"M132.4 65.8 Q132.4 39.4 150 39.4 Q167.6 39.4 167.6 65.8\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\"/><rect x=\"124\" y=\"84\" width=\"24\" height=\"18\" rx=\"4\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><rect x=\"158\" y=\"84\" width=\"24\" height=\"18\" rx=\"4\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><rect x=\"192\" y=\"84\" width=\"24\" height=\"18\" rx=\"4\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><rect x=\"78\" y=\"34\" width=\"24\" height=\"20\" rx=\"3\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><line x1=\"62\" y1=\"44\" x2=\"74\" y2=\"44\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk4)\"/><line x1=\"106\" y1=\"44\" x2=\"124\" y2=\"44\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\" marker-end=\"url(#stcmk4)\"/><path d=\"M150 70 L150 78\" stroke=\"#2B5F9E\" stroke-width=\"7\"/><rect x=\"118\" y=\"6\" width=\"96\" height=\"104\" rx=\"10\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"5\" stroke-dasharray=\"8 10\"/>", "<ellipse cx=\"120\" cy=\"80\" rx=\"60\" ry=\"18\" fill=\"#B9C9DD\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><circle cx=\"60\" cy=\"14\" r=\"9\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><path d=\"M44 52 Q44 28 60 28 Q76 28 76 52\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\"/><circle cx=\"120\" cy=\"4\" r=\"9\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><path d=\"M104 42 Q104 18 120 18 Q136 18 136 42\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\"/><circle cx=\"180\" cy=\"14\" r=\"9\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\"/><path d=\"M164 52 Q164 28 180 28 Q196 28 196 52\" fill=\"none\" stroke=\"#2B5F9E\" stroke-width=\"8\" stroke-linecap=\"round\"/><rect x=\"104\" y=\"66\" width=\"32\" height=\"20\" rx=\"3\" fill=\"#FBF9F4\" stroke=\"#2B5F9E\" stroke-width=\"7\"/>"];
const pict=s=>`<svg class="pict" viewBox="0 -12 244 128" aria-hidden="true">${s}</svg>`;
const hcol=j=>`<div class="h">${pict(PICT_R[j])}<span>${RELS[j]}</span></div>`;
const hrow=i=>`<div class="r">${pict(PICT_M[i])}<span>${MODES[i]}</span></div>`;
const gridHead=()=>'<div></div>'+[0,1,2].map(hcol).join('');
// réglage d'administration (app_settings 'affichage'), chargé au démarrage par app.js
const OPTS={modulateurs:false};
const shown=qi=>OPTS.modulateurs||Q[qi].p!==3;
const shownQ=()=>Q.map((_,i)=>i).filter(shown);
window.STC={gridHead,hrow,MODES,RELS,COGS,CELLS,PARTS,Q,score,esc,ic,ensureIcons,OPTS,shown,shownQ,ALGO:'stc-1'};
})();
