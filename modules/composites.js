// Module « composites » : Atelier des composites. Reprend l'interface et les calculs de la page autonome ;
// seul l'enregistrement change (tables ex_composites_*, rattachées à une tentative).
(function(){
const {CELLS,MODES,RELS,COGS,Q,score,esc,ic,ensureIcons,OPTS,shown,shownQ,ALGO}=window.STC;
const PCOL=['var(--coop)','var(--rel)','var(--cog)','var(--mod)'];
const PNAME=['Coopération','Coordination relationnelle','Coordination cognitive','Modulateurs'];
const PH=['ex. la fiche technique du plat','ex. le chef goûte chaque assiette','ex. on suit la procédure de rappel','ex. le chef de chantier','ex. le conducteur de travaux tranche','ex. l’entreprise devant le maître d’ouvrage','ex. plans, planning partagé','ex. le client juge sur la réception','ex. réunion de chantier hebdomadaire','ex. le chef d’équipe décide'];
const uid=()=>crypto.randomUUID();
const blankTask=n=>({id:uid(),name:'Tâche '+n,desc:'',w:33,a:Q.map(()=>({o:null,t:''}))});
const T=(name,desc,w,os,ts)=>({id:uid(),name,desc,w,a:os.map((o,i)=>({o,t:ts[i]||''}))});
const example=()=>({name:'Entreprise de rénovation (exemple)',desc:'PME de douze salariés qui rénove des appartements pour des particuliers. Elle réalise elle-même la maçonnerie et la menuiserie, et sous-traite l’électricité.',artic:'imbriquée',analyse:'',recit:'',tasks:[
T('Travail des compagnons','Les menuisiers et maçons réalisent les ouvrages selon les règles de l’art ; le patron leur confie les pièces à refaire.',45,[0,0,0,1,1,1,1,0,0,1],['les règles de l’art du métier','le patron vérifie la finition','on adapte le geste au support','le compagnon sur sa pièce','le compagnon choisit la technique','le compagnon devant le patron','gestes appris, usages de l’atelier','seul un homme du métier juge','sur le chantier','le patron arbitre au besoin']),
T('Lot électricité sous-traité','Un électricien indépendant réalise l’installation selon le devis et la norme.',25,[1,1,1,1,1,1,2,1,2,1],['devis et norme NF C 15-100','le consuel valide l’installation','avenant si le client change d’avis','l’électricien','l’électricien dans son lot','l’électricien devant l’entreprise','plans et schéma électrique','conformité vérifiable','échanges par messages et photos','chacun dans son domaine']),
T('Conduite de travaux','Le patron planifie les interventions, suit les délais et le budget de chaque chantier.',30,[1,1,1,0,0,0,2,1,0,0],['délai et budget fixés au devis','livraison à la date promise','on replanifie les équipes','le patron','le patron garde les arbitrages','le patron devant le client','planning et tableau de suivi','le client juge sur délais et coût','réunion de chantier','le patron décide'])]});

function blank(settings){
 const n=Math.min(5,Math.max(2,+(settings?.nb_taches)||3));
 return {name:settings?.cas_impose||'',desc:'',artic:'juxtaposée',analyse:'',recit:'',tasks:Array.from({length:n},(_,i)=>blankTask(i+1))};
}

async function load(sb,id){
 const [c,t,a]=await Promise.all([
  sb.from('ex_composites_case').select('*').eq('attempt_id',id).maybeSingle(),
  sb.from('ex_composites_tasks').select('*').eq('attempt_id',id).order('rank'),
  sb.from('ex_composites_answers').select('*').eq('attempt_id',id)]);
 if(c.error)throw c.error;
 if(!c.data&&!(t.data||[]).length)return null;
 const s={name:c.data?.name||'',desc:c.data?.description||'',artic:c.data?.articulation||'juxtaposée',analyse:c.data?.analysis||'',recit:c.data?.recit||'',
  tasks:(t.data||[]).map(r=>({id:r.id,name:r.name,desc:r.description,w:r.weight,a:Q.map(()=>({o:null,t:''}))}))};
 const by={};s.tasks.forEach(x=>by[x.id]=x);
 (a.data||[]).forEach(r=>{const x=by[r.task_id];if(x)x.a[r.q-1]={o:r.option,t:r.precision||''};});
 return s;
}

function composite(cs){
 const ts=cs.tasks.map(t=>({t,s:score(t.a.map(x=>x.o))})).filter(x=>x.s.n>0);
 if(!ts.length)return null;
 const W=ts.reduce((x,y)=>x+(+y.t.w||0),0)||1;
 const wt=ts.map(x=>(+x.t.w||0)/W);
 let ci=0,cj=0;ts.forEach((x,k)=>{ci+=wt[k]*x.s.i;cj+=wt[k]*x.s.j;});
 const disp=ts.reduce((acc,x,k)=>acc+wt[k]*Math.hypot(x.s.i-ci,x.s.j-cj),0);
 const sum=Array(9).fill(0);ts.forEach((x,k)=>{sum[x.s.top]+=wt[k];});
 let dom=0;sum.forEach((v,i)=>{if(v>sum[dom])dom=i;});
 const kind=disp<.35?'idéal-type fort':disp<.8?'composite cohérent':'composite original';
 const near=CELLS[Math.round(ci)][Math.round(cj)];
 return {ts,wt,ci,cj,disp,sum,dom,domCell:CELLS[Math.floor(dom/3)][dom%3],domW:sum[dom],kind,near};
}

function result(s){
 const C=composite(s);
 const vis=shownQ(),answered=s.tasks.reduce((n,t)=>n+vis.filter(i=>t.a[i].o!==null).length,0);
 if(!C)return {tasks:[],dominant:null,dominant_weight:null,dispersion:null,gravity:null,kind:null,answered,expected:vis.length*s.tasks.length,algo_version:'composites-1/'+ALGO};
 return {tasks:C.ts.map((x,k)=>({name:x.t.name,weight:+C.wt[k].toFixed(3),cell:x.s.cell.n,cell_index:x.s.top,cog:x.t.a[6].o})),
  dominant:C.domCell.n,dominant_weight:+C.domW.toFixed(3),dispersion:+C.disp.toFixed(3),gravity:{i:+C.ci.toFixed(3),j:+C.cj.toFixed(3),near:C.near.n},kind:C.kind,
  answered,expected:vis.length*s.tasks.length,algo_version:'composites-1/'+ALGO};
}

async function save(sb,id,s){
 const now=new Date().toISOString();
 let r=await sb.from('ex_composites_case').upsert({attempt_id:id,name:s.name||'',description:s.desc||'',articulation:s.artic==='imbriquée'?'imbriquée':'juxtaposée',recit:s.recit||'',analysis:s.analyse||'',updated_at:now});
 if(r.error)throw r.error;
 const ids=s.tasks.map(t=>t.id);
 r=await sb.from('ex_composites_tasks').delete().eq('attempt_id',id).not('id','in','('+ids.join(',')+')');
 if(r.error)throw r.error;
 r=await sb.from('ex_composites_tasks').upsert(s.tasks.map((t,i)=>({id:t.id,attempt_id:id,rank:i+1,name:t.name||'',description:t.desc||'',weight:Math.max(0,Math.min(100,+t.w||0))})));
 if(r.error)throw r.error;
 r=await sb.from('ex_composites_answers').upsert(s.tasks.flatMap(t=>t.a.map((x,i)=>({task_id:t.id,attempt_id:id,q:i+1,option:x.o,precision:x.t||''}))));
 if(r.error)throw r.error;
 r=await sb.from('ex_composites_result').upsert({attempt_id:id,...result(s),computed_at:now});
 if(r.error)throw r.error;
}

function anchors(s){
 const a=[{key:'cas',label:'Le cas'}];
 s.tasks.forEach((t,ti)=>{a.push({key:'t'+ti,label:`Tâche ${ti+1} - ${t.name}`});});
 a.push({key:'composite',label:'Composite global'},{key:'recit',label:'Récit'},{key:'analyse',label:'Analyse'});
 return a;
}

const NR={3:['au commanditaire ou à son encadrement','à un réalisateur à qui on l’a confiée','aux partenaires, ensemble'],4:['le commanditaire garde la main','le réalisateur tranche dans le périmètre convenu','on décide en commun'],6:['le regard, la voix et la situation partagée','des habitudes, un métier, des procédures','des documents, plans, indicateurs ou modèles'],8:['accès surtout en présence','accès surtout à distance, en direct','accès surtout en différé'],9:['autorité hiérarchique','autorité hétérarchique','parité']};
const low=s=>s.charAt(0).toLowerCase()+s.slice(1);
function draft(cur,C){
 const out=[];
 out.push(`${cur.name}. ${cur.desc||''}`.trim());
 out.push(`L’organisation est analysée à travers ${C.ts.length} tâche${C.ts.length>1?'s':''}.`);
 C.ts.forEach((x,k)=>{const t=x.t,a=t.a,pr=q=>a[q].t?` (${a[q].t})`:'';const opt=q=>a[q].o!==null?low(Q[q].o[a[q].o][1]):null;
  const s=[`${t.name}, environ ${Math.round(C.wt[k]*100)} % de l’activité.${t.desc?' '+t.desc:''}`];
  if(opt(0))s.push(`Le travail s’appuie ${opt(0)}${pr(0)}.`);
  if(a[3].o!==null)s.push(`La conduite revient ${NR[3][a[3].o]}${pr(3)} ; pour les arbitrages, ${a[4].o!==null?NR[4][a[4].o]:'?'}${pr(4)}.`);
  if(a[6].o!==null)s.push(`On se comprend surtout par ${NR[6][a[6].o]}${pr(6)}.`);
  const md=!OPTS.modulateurs?[]:[a[8].o!==null?NR[8][a[8].o]:'',a[9].o!==null?NR[9][a[9].o]:''].filter(Boolean);if(md.length)s.push(`Modulateurs : ${md.join(', ')}${a[8].t||a[9].t?' ('+[a[8].t,a[9].t].filter(Boolean).join(' ; ')+')':''}.`);
  s.push(`Cette tâche relève de l’agencement ${x.s.cell.n.toLowerCase()} (${x.s.cell.c}).`);
  out.push(s.join(' '));});
 out.push(`Au total, l’agencement dominant est ${C.domCell.n.toLowerCase()} (${C.domCell.c}), qui pèse ${Math.round(C.domW*100)} % de l’activité. La dispersion (${C.disp.toFixed(2).replace('.',',')}) en fait un ${C.kind}, dont les agencements sont ${cur.artic==='imbriquée'?'imbriqués':'juxtaposés'}.`);
 return out.join('\n\n');
}
const wrap=(t,n)=>{const out=[];let l='';String(t).split(' ').forEach(w=>{if(l&&(l+' '+w).length>n){out.push(l);l=w;}else l=l?l+' '+w:w;});if(l)out.push(l);return out;};

// figure : grille, jetons des tâches pondérés, centre de gravité
function drawFig(svg,cur,C){
 if(!svg||!C)return;
 const W=svg.clientWidth||520,H=svg.clientHeight||450;
 const L=W<520?70:112,TP=34,cw=(W-L-6)/3,ch=(H-TP-6)/3;
 let h='',lab='';
 RELS.forEach((r,j)=>{h+=`<text x="${L+cw*j+cw/2}" y="20" text-anchor="middle" font-size="${W<520?12:14}" font-weight="600" fill="var(--rel)">${W<520?r.split(' ')[0]:r}</text>`;});
 MODES.forEach((m,i)=>{const ws=m==='Par spécification'?(W<520?['Spécif.']:['Par','spécification']):[m];h+=`<text x="${L-8}" y="${TP+ch*i+ch/2-(ws.length-1)*8}" text-anchor="end" font-size="${W<520?11:13}" font-weight="600" fill="var(--coop)">${ws.map((w,k)=>`<tspan x="${L-8}" dy="${k?16:0}">${w}</tspan>`).join('')}</text>`;});
 CELLS.forEach((row,i)=>row.forEach((c,j)=>{const k=i*3+j,x=L+cw*j,y=TP+ch*i,a=C.sum[k];h+=`<rect x="${x+3}" y="${y+3}" width="${cw-6}" height="${ch-6}" rx="8" fill="color-mix(in srgb,var(--cog) ${Math.round(a*40)}%,var(--card))" stroke="${k===C.dom?'var(--cog)':'var(--line)'}" stroke-width="${k===C.dom?2.5:1}"/>`;lab+=`<text x="${x+9}" y="${y+21}" font-size="${W<520?12:14}" font-family="EB Garamond,Georgia,serif" font-weight="600" fill="var(--ink)" style="paint-order:stroke;stroke:var(--card);stroke-width:4px">${wrap(c.n,cw<150?11:16).map((w,q)=>`<tspan x="${x+9}" dy="${q?15:0}">${w}</tspan>`).join('')}</text>`;}));
 const cx=j=>L+cw*j+cw/2,cy=i=>TP+ch*i+ch/2;
 const gx=cx(C.cj),gy=cy(C.ci);
 C.ts.forEach((x,k)=>{const same=C.ts.filter(y=>y.s.top===x.s.top);const off=C.ts.slice(0,k).filter(y=>y.s.top===x.s.top).length;const px=cx(x.s.j)+(off-0.5*(same.length-1))*Math.min(34,cw/4),py=cy(x.s.i),r=10+C.wt[k]*26;const n=cur.tasks.indexOf(x.t)+1;
  h+=`<line x1="${px}" y1="${py}" x2="${gx}" y2="${gy}" stroke="var(--cog)" stroke-dasharray="3 4" stroke-width="1.4"/><circle cx="${px}" cy="${py}" r="${r}" fill="var(--cog)" fill-opacity=".9"/><text x="${px}" y="${py+5}" text-anchor="middle" font-size="14" font-weight="600" fill="#fff">T${n}</text>`;
  lab+=`<text x="${px}" y="${py+r+14}" text-anchor="middle" font-size="${W<520?11:12.5}" fill="var(--ink)" style="paint-order:stroke;stroke:var(--card);stroke-width:4px">${wrap(x.t.name||('Tâche '+n),Math.max(10,Math.floor(cw/7.5))).slice(0,2).map((w,q)=>`<tspan x="${px}" dy="${q?14:0}">${esc(w)}</tspan>`).join('')}</text>`;});
 h+=`<g><circle cx="${gx}" cy="${gy}" r="9" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.5"/><path d="M${gx-14} ${gy}h28M${gx} ${gy-14}v28" stroke="var(--ink)" stroke-width="1.5"/></g>`;
 svg.innerHTML=h+lab;
}

function gridHTML(P,top){
 let g='<div></div>'+RELS.map(h=>`<div class="h">${h}</div>`).join('');
 CELLS.forEach((row,i)=>{g+=`<div class="r">${MODES[i]}</div>`+row.map((c,j)=>{const k=i*3+j,p=P?P[k]:0;const a=P?Math.min(.8,p*1.5):0;const dk=a>.42;return `<div class="cell${top===k?' top':''}" style="background:color-mix(in srgb,var(--ink) ${Math.round(a*100)}%,var(--card));color:${dk?'var(--bg)':'var(--ink)'}"><b>${c.n}</b><span>${P?Math.round(p*100)+' %':''}</span></div>`;}).join('');});
 return g;
}

function mount(el,ctx){
 ensureIcons();
 const cur=ctx.state,ro=ctx.readonly,set=ctx.settings||{};
 let tab=0,fro=null;
 const dis=ro?'disabled':'';
 const empty=()=>cur.tasks.every(t=>t.a.every(x=>x.o===null))&&!cur.desc;
 el.innerHTML=`<div class="compo"><div class="mod-case" data-anchor="cas"><div><label class="f" for="cpName">Nom du cas</label><input id="cpName" data-f="name" value="${esc(cur.name)}" ${ro||set.cas_impose?'disabled':''}></div><div><label class="f" for="cpDesc">L’organisation en quelques lignes</label><textarea id="cpDesc" data-f="desc" rows="2" ${dis}>${esc(cur.desc)}</textarea></div></div>
 ${!ro&&set.exemple!==false?`<p class="row" id="cpExRow" ${empty()?'':'hidden'}><button type="button" id="cpEx">Partir de l’exemple de la PME de rénovation</button><span class="note">Remplit le cas avec un exemple commenté, que vous pourrez modifier.</span></p>`:''}
 <nav class="tabs" role="tablist" id="cpTabs"></nav><div id="cpMain"></div></div>`;
 const $=id=>el.querySelector('#'+id);
 function tabs(){
  $('cpTabs').innerHTML=cur.tasks.map((t,i)=>{const s=score(t.a.map(x=>x.o));return `<button type="button" class="tab" role="tab" aria-selected="${tab===i}" data-tab="${i}">${esc(t.name||'Tâche '+(i+1))} <small>${s.n?esc(s.cell.n):'à décrire'}</small></button>`;}).join('')+`<button type="button" class="tab" role="tab" aria-selected="${tab===-1}" data-tab="-1">Composite global</button>`;
 }
 function taskBox(ti){
  const s=score(cur.tasks[ti].a.map(x=>x.o)),miss=shownQ().filter(i=>cur.tasks[ti].a[i].o===null).length;
  const R=s.n?`<p class="lab">Agencement de la tâche${miss?` (${miss} réponse${miss>1?'s':''} manquante${miss>1?'s':''})`:''}</p><p class="big">${s.cell.n}</p><p class="comp">${s.cell.c}</p><p>${s.cell.d}</p>${s.al.map(x=>`<div class="alert">${x}</div>`).join('')}`:'<p class="lab">Répondez aux questions : la grille désigne l’agencement de la tâche.</p>';
  return `<div class="gt">${gridHTML(s.n?s.P:null,s.n?s.top:-1)}</div><div class="res">${R}</div>`;
 }
 function taskHTML(ti){
  const t=cur.tasks[ti];
  const parts=[0,1,2,3].filter(p=>p!==3||OPTS.modulateurs).map(p=>`<div class="part" style="--c:${PCOL[p]}"><h3><i style="background:${PCOL[p]}"></i>${PNAME[p]}</h3>${Q.map((q,qi)=>q.p!==p?'':`<div class="qline" style="--c:${PCOL[p]}"><p><small>Q${qi+1}</small>${q.q}</p><div class="chips" role="group" aria-label="${esc(q.q)}">${q.o.map((o,oi)=>`<button type="button" class="chip" data-q="${qi}" data-o="${oi}" aria-pressed="${t.a[qi].o===oi}" title="${esc(o[2])}" ${dis}>${ic(o[0])}<span>${o[1]}</span></button>`).join('')}</div><input data-q="${qi}" aria-label="Précisez en quelques mots" placeholder="En quelques mots : ${esc(PH[qi])}" value="${esc(t.a[qi].t)}" ${dis}></div>`).join('')}</div>`).join('');
  return `<div class="sheet" data-anchor="t${ti}"><div><h3 class="h2">Tâche ${ti+1}</h3><div class="taskhead"><div><label class="f" for="tn${ti}">Nom de la tâche</label><input id="tn${ti}" data-tf="name" value="${esc(t.name)}" ${dis}></div><div><label class="f" for="tw${ti}">Poids dans l’activité</label><div class="w"><input type="range" min="5" max="90" step="5" id="tw${ti}" data-tf="w" value="${+t.w||33}" ${dis}><output id="two${ti}">${+t.w||33}</output></div></div></div><label class="f" for="td${ti}">Description de la tâche</label><textarea id="td${ti}" data-tf="desc" rows="3" placeholder="Qui fait quoi, pour qui, avec quels artefacts ?" ${dis}>${esc(t.desc)}</textarea>${parts}</div><aside class="side"><div class="gridbox" id="tbox">${taskBox(ti)}</div></aside></div>`;
 }
 function synHTML(){
  const C=composite(cur);
  if(!C)return '<p class="note" style="margin-top:20px">Décrivez au moins une tâche pour obtenir le composite.</p>';
  const rows=C.ts.map((x,k)=>`<tr><td>${esc(x.t.name)}</td><td style="white-space:nowrap">${Math.round(C.wt[k]*100)} %</td><td>${x.s.cell.n}<br><small class="note">${x.s.cell.c}</small></td><td>${x.t.a[6].o!==null?COGS[x.t.a[6].o]:'?'}</td>${OPTS.modulateurs?`<td>${[8,9].map(q=>x.t.a[q].o!==null?Q[q].o[x.t.a[q].o][1].replace(/^Surtout /,'').toLowerCase():'').filter(Boolean).join(', ')}</td>`:''}</tr>`).join('');
  const d=C.domCell;
  return `<div class="syn"><div data-anchor="composite"><h3 class="h2">Composite global</h3><div class="fig"><svg id="cpFig" role="img" aria-label="Grille des agencements avec les tâches placées et le centre de gravité"></svg></div><div class="kpis"><div class="kpi"><span>Agencement dominant</span><b>${d.n}</b><br><small class="note">${d.c}, ${Math.round(C.domW*100)} %</small></div><div class="kpi"><span>Dispersion</span><b>${C.disp.toFixed(2).replace('.',',')}</b><br><small class="note">${C.kind}</small></div><div class="kpi"><span>Centre de gravité</span><b>${C.near.n}</b><br><small class="note">case la plus proche</small></div></div><div class="scroll"><table class="tbl"><thead><tr><th>Tâche</th><th>Poids</th><th>Agencement</th><th>Forme cognitive</th>${OPTS.modulateurs?'<th>Modulateurs</th>':''}</tr></thead><tbody>${rows}</tbody></table></div><div class="row"><label for="cpArtic" class="note">Articulation des agencements</label><select id="cpArtic" ${dis}>${['juxtaposée','imbriquée'].map(v=>`<option${cur.artic===v?' selected':''}>${v}</option>`).join('')}</select></div><p class="note"><b>Juxtaposée</b> : les agencements coexistent côte à côte, dans des activités ou des unités distinctes. <b>Imbriquée</b> : un agencement s’exerce à l’intérieur d’un autre qui le cadre.</p></div><div><h3 class="h2">Le cas en récit</h3><p class="note">Brouillon composé à partir de vos descriptions et de vos précisions${set.aide_claude?', que vous pouvez faire rédiger par Claude':''}, puis votre analyse.</p><div class="recit" id="cpRecit" data-anchor="recit">${esc(cur.recit||draft(cur,C))}</div>${ro?'':`<div class="row"><button type="button" id="cpCopy">Copier le récit</button><button type="button" id="cpRegen">Recomposer le brouillon</button>${set.aide_claude&&ctx.askClaude?'<button type="button" class="pri" id="cpAsk">Rédiger avec Claude</button>':''}<span class="note" id="cpAskSt"></span></div>`}<label class="f" for="cpAna">Votre analyse du composite</label><textarea id="cpAna" data-f="analyse" rows="8" data-anchor="analyse" placeholder="Pourquoi cet agencement domine-t-il ? Les tâches s’imbriquent-elles ou se juxtaposent-elles ? Quelles tensions, quels glissements possibles ?" ${dis}>${esc(cur.analyse)}</textarea></div></div>`;
 }
 function render(){
  tabs();
  $('cpMain').innerHTML=tab>=0?taskHTML(tab):synHTML();
  if(tab<0){const f=$('cpFig');if(f){drawFig(f,cur,composite(cur));if(fro)fro.disconnect();fro=new ResizeObserver(()=>drawFig(f,cur,composite(cur)));fro.observe(f.parentNode);}}
 }
 const changed=()=>{ctx.onChange(cur);const er=$('cpExRow');if(er)er.hidden=!empty();};
 el.addEventListener('click',async e=>{
  const tb=e.target.closest('.tab');if(tb&&el.contains(tb)&&tb.dataset.tab!==undefined){tab=+tb.dataset.tab;render();return;}
  if(ro)return;
  const chp=e.target.closest('.chip');
  if(chp){const t=cur.tasks[tab],qi=+chp.dataset.q,oi=+chp.dataset.o;t.a[qi].o=t.a[qi].o===oi?null:oi;chp.parentNode.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',String(t.a[qi].o===+c.dataset.o)));$('tbox').innerHTML=taskBox(tab);tabs();cur.recit='';changed();return;}
  if(e.target.id==='cpEx'){const x=example();const n=cur.tasks.length;Object.assign(cur,x,{name:set.cas_impose||x.name});while(cur.tasks.length<n)cur.tasks.push(blankTask(cur.tasks.length+1));cur.tasks=cur.tasks.slice(0,Math.max(n,3));el.querySelector('#cpName').value=cur.name;el.querySelector('#cpDesc').value=cur.desc;tab=0;render();changed();}
  if(e.target.id==='cpCopy'){navigator.clipboard?.writeText($('cpRecit').textContent).then(()=>{$('cpAskSt').textContent='Récit copié';},()=>{});}
  if(e.target.id==='cpRegen'){cur.recit='';$('cpRecit').textContent=draft(cur,composite(cur));changed();}
  if(e.target.id==='cpAsk'){
   const C=composite(cur),st=$('cpAskSt'),b=$('cpAsk');st.textContent='Rédaction…';b.disabled=true;
   const data={cas:cur.name,description:cur.desc,articulation:cur.artic,taches:C.ts.map((x,k)=>({nom:x.t.name,poids:Math.round(C.wt[k]*100),description:x.t.desc,agencement:x.s.cell.n+' ('+x.s.cell.c+')',reponses:Q.map((q,i)=>shown(i)&&({question:q.q,reponse:x.t.a[i].o!==null?q.o[x.t.a[i].o][1]:null,precision:x.t.a[i].t||null})).filter(Boolean)})),composite:{dominant:C.domCell.n+' ('+C.domCell.c+')',poids:Math.round(C.domW*100),dispersion:+C.disp.toFixed(2),type:C.kind}};
   const prompt=`Tu aides des étudiants à analyser une organisation avec la grille des agencements de la sémiotique des transactions coopératives (STC). Vocabulaire à respecter : modes de coopération (procédural, par spécification, exploratoire), formes de coordination relationnelle (supervision, délégation, collégialité), formes de coordination cognitive (conscience mutuelle, typification, conceptualisation), ${OPTS.modulateurs?"modulateurs (accès, gradient d'autorité), ":''}agencements (prescrit, de métier, coutumier, piloté, par la commande, partenarial, inspiré, d'exploration mandatée, par projet de conception), composite organisationnel, agencement dominant, dispersion. Rédige en français un récit du cas en trois ou quatre paragraphes : présente l'organisation, raconte chaque tâche en justifiant son agencement par les réponses et les précisions, puis caractérise le composite (agencement dominant, dispersion, articulation) et termine par une tension ou un glissement possible. N'invente aucun fait absent des données. N'utilise ni tiret long ni tiret moyen, seulement le trait d'union. Texte brut, sans titres ni listes. Données : ${JSON.stringify(data)}`;
   try{const txt=await ctx.askClaude(prompt,'recit');cur.recit=txt;$('cpRecit').textContent=txt;st.textContent='';changed();}
   catch(err){st.textContent=err.message||'Rédaction indisponible';}
   finally{b.disabled=false;}
  }
 });
 el.addEventListener('input',e=>{
  if(ro)return;const t=e.target;
  if(t.dataset.f){cur[t.dataset.f]=t.value;changed();return;}
  if(t.dataset.tf){const k=cur.tasks[tab];k[t.dataset.tf]=t.dataset.tf==='w'?+t.value:t.value;if(t.dataset.tf==='w')$('two'+tab).textContent=t.value;if(t.dataset.tf==='name')tabs();changed();return;}
  if(t.dataset.q!==undefined&&t.tagName==='INPUT'){cur.tasks[tab].a[+t.dataset.q].t=t.value;changed();}
 });
 el.addEventListener('change',e=>{if(e.target.id==='cpArtic'&&!ro){cur.artic=e.target.value;cur.recit='';changed();render();}});
 render();
 return {destroy(){if(fro)fro.disconnect();},focus(anchor){const m=/^t(\d+)$/.exec(anchor||'');if(m){tab=+m[1];render();}else if(['composite','recit','analyse'].includes(anchor)){tab=-1;render();}}};
}

// synthèse de classe : centres de gravité de tous les cas sur une même grille, et répartition des dominantes
function classSynthesis(el,rows){
 const pts=rows.map(r=>r.result).filter(x=>x&&x.gravity);
 const doms={};pts.forEach(p=>{doms[p.dominant]=(doms[p.dominant]||0)+1;});
 const W=520,H=420,L=112,TP=34,cw=(W-L-6)/3,ch=(H-TP-6)/3;
 let h='';
 RELS.forEach((r,j)=>{h+=`<text x="${L+cw*j+cw/2}" y="20" text-anchor="middle" font-size="14" font-weight="600" fill="var(--rel)">${r}</text>`;});
 MODES.forEach((m,i)=>{h+=`<text x="${L-8}" y="${TP+ch*i+ch/2}" text-anchor="end" font-size="13" font-weight="600" fill="var(--coop)">${m}</text>`;});
 CELLS.forEach((row,i)=>row.forEach((c,j)=>{const x=L+cw*j,y=TP+ch*i;h+=`<rect x="${x+3}" y="${y+3}" width="${cw-6}" height="${ch-6}" rx="8" fill="var(--card)" stroke="var(--line)"/><text x="${x+9}" y="${y+21}" font-size="13" font-family="EB Garamond,Georgia,serif" font-weight="600" fill="var(--mute)">${esc(c.n)}</text>`;}));
 pts.forEach((p,k)=>{const x=L+cw*p.gravity.j+cw/2+((k*37)%17-8),y=TP+ch*p.gravity.i+ch/2+((k*53)%17-8);h+=`<circle cx="${x}" cy="${y}" r="7" fill="var(--cog)" fill-opacity=".75" stroke="var(--bg)" stroke-width="1.5"><title>${esc(p.cas||'')} : ${esc(p.kind||'')}</title></circle>`;});
 el.innerHTML=`<h3>Synthèse de la classe</h3><p class="note">Centres de gravité des ${pts.length} composite${pts.length>1?'s':''} retenu${pts.length>1?'s':''} (un point par élève).</p><svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:620px;height:auto" role="img" aria-label="Centres de gravité des composites de la classe">${h}</svg>${Object.keys(doms).length?`<table class="tbl"><thead><tr><th>Agencement dominant</th><th>Élèves</th></tr></thead><tbody>${Object.entries(doms).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join('')}</tbody></table>`:''}`;
}

window.EX.register('composites',{version:1,blank,load,save,mount,anchors,classSynthesis,result});
})();
