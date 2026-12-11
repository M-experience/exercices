// Module « cle » : Clé des agencements. Reprend l'interface et le calcul de la page autonome ;
// seul l'enregistrement change (tables ex_cle_*, rattachées à une tentative).
(function(){
const {CELLS,MODES,RELS,COGS,PARTS,Q,score,esc,ic,ensureIcons,OPTS,shown,shownQ,ALGO}=window.STC;
const PRESETS=[
['Chaîne de montage automobile',[0,0,0,0,0,0,1,1,0,0]],
['Avis médical spécialisé',[0,0,0,1,1,1,1,0,0,1]],
['Exploitation agricole familiale',[0,0,0,2,2,2,0,0,0,2]],
['Plateforme de livraison de repas',[1,1,1,0,0,0,2,1,2,0]],
['Lot de plomberie sous-traité',[1,1,1,1,1,1,2,1,0,1]],
['Start-up autour de sa fondatrice',[2,2,2,0,0,0,0,2,0,0]],
['Laboratoire sur contrat de recherche',[2,2,2,1,1,1,2,2,2,1]],
['Équipe de création d’un jeu vidéo',[2,2,2,2,2,2,0,2,1,2]],
['Groupement d’artisans sur un marché public',[1,1,1,2,2,2,2,1,0,2]],
['Grand restaurant pendant le service (cas en tension)',[0,0,0,0,0,0,0,0,0,0]]];
const cellName=k=>CELLS[Math.floor(k/3)][k%3].n;

function blank(settings){
 return {activity:{name:settings?.activite_imposee||'',description:''},answers:Q.map(()=>({o:null,t:''})),training:{}};
}

async function load(sb,id){
 const [a,b,c]=await Promise.all([
  sb.from('ex_cle_activity').select('*').eq('attempt_id',id).maybeSingle(),
  sb.from('ex_cle_answers').select('*').eq('attempt_id',id),
  sb.from('ex_cle_training').select('*').eq('attempt_id',id)]);
 if(a.error)throw a.error;
 if(!a.data&&!(b.data||[]).length&&!(c.data||[]).length)return null;
 const s=blank();
 if(a.data)s.activity={name:a.data.name,description:a.data.description};
 (b.data||[]).forEach(r=>{s.answers[r.q-1]={o:r.option,t:r.precision||''};});
 (c.data||[]).forEach(r=>{s.training[r.case_index]={case_name:r.case_name,proposed:r.proposed,expected:r.expected,success:r.success};});
 return s;
}

function result(s){
 const sc=score(s.answers.map(x=>x.o));
 const vis=shownQ();
 return {cell:sc.n?sc.cell.n:null,cell_index:sc.n?sc.top:null,probs:sc.n?sc.P.map(p=>+p.toFixed(4)):[],alerts:sc.n?sc.al:[],answered:vis.filter(i=>s.answers[i].o!==null).length,expected:vis.length,algo_version:'cle-1/'+ALGO};
}

async function save(sb,id,s){
 const ops=[
  sb.from('ex_cle_activity').upsert({attempt_id:id,name:s.activity.name||'',description:s.activity.description||'',updated_at:new Date().toISOString()}),
  sb.from('ex_cle_answers').upsert(s.answers.map((x,i)=>({attempt_id:id,q:i+1,option:x.o,precision:x.t||''}))),
  sb.from('ex_cle_result').upsert({attempt_id:id,...result(s),computed_at:new Date().toISOString()})];
 const tr=Object.entries(s.training||{}).map(([i,v])=>({attempt_id:id,case_index:+i,case_name:v.case_name||'',proposed:v.proposed,expected:v.expected,success:v.success}));
 if(tr.length)ops.push(sb.from('ex_cle_training').upsert(tr));
 const res=await Promise.all(ops);
 const err=res.find(r=>r.error);if(err)throw err.error;
}

function anchors(s){
 return [{key:'activite',label:'Activité analysée'},...Q.map((q,i)=>({key:'q'+(i+1),label:'Q'+(i+1)+' - '+q.q})).filter((_,i)=>shown(i))];
}

function mount(el,ctx){
 ensureIcons();
 const s=ctx.state,ro=ctx.readonly,set=ctx.settings||{};
 const imposed=!!set.activite_imposee;
 let trainSel='';
 el.innerHTML=`<div class="cle">
 <div class="mod-bar" id="cleBar"><span>Agencement provisoire :</span> <b id="cleBarName">à déterminer</b> <span id="cleBarP"></span></div>
 <div class="mod-case">
  <div><label class="f" for="cleAct">Activité analysée</label><input id="cleAct" value="${esc(s.activity.name)}" ${ro||imposed?'disabled':''} placeholder="ex. le service du soir d’un restaurant"></div>
  <div><label class="f" for="cleDesc">L’activité en quelques lignes</label><textarea id="cleDesc" rows="2" ${ro?'disabled':''} placeholder="Qui fait quoi, pour qui, avec quels outils ?">${esc(s.activity.description)}</textarea></div>
 </div>
 ${set.entrainement!==false&&!ro?`<details class="train"><summary>Cas d’entraînement : trouvez l’agencement d’un cas type</summary><p class="note">Choisissez un cas, cliquez sur la case de la grille que vous pensez juste : la clé vous dit si c’est juste, explique pourquoi et montre la solution complète. Vos essais sont enregistrés avec la tentative.</p><div class="row"><select id="cleTrain"><option value="">Choisir un cas</option>${PRESETS.map((p,i)=>`<option value="${i}">${esc(p[0])}${s.training[i]?(s.training[i].success?' ✓':' ✗'):''}</option>`).join('')}</select><span class="note" id="cleTrainMsg"></span></div><div class="gt small" id="cleTrainGrid"></div><div class="trainexp" id="cleTrainExp"></div></details>`:''}
 <div class="mod-wrap"><div id="cleQs"></div><aside class="mod-panel"><div class="gridbox"><div class="gt" id="cleGrid"></div><div class="res" id="cleRes"></div></div></aside></div></div>`;
 const $=id=>el.querySelector('#'+id);
 $('cleQs').innerHTML=PARTS.map((P,pi)=>pi===3&&!OPTS.modulateurs?'':`<section class="part" style="--c:${P.c}"><h3><i style="background:${P.c}"></i>${P.t}</h3><p class="note">${P.p}</p>${Q.map((q,qi)=>q.p!==pi?'':`<div class="q" id="cleq${qi}" data-anchor="q${qi+1}" style="--c:${P.c}"><h4><small>Q${qi+1}</small>${q.q}</h4><details><summary>Pourquoi cette question ?</summary>${q.w}</details><div class="opts" role="group" aria-label="${esc(q.q)}">${q.o.map((o,oi)=>`<button type="button" class="opt" data-q="${qi}" data-o="${oi}" aria-pressed="${s.answers[qi].o===oi}" ${ro?'disabled':''}>${ic(o[0])}<div><b>${o[1]}</b><em>${o[2]}</em></div></button>`).join('')}</div><input class="prec" data-q="${qi}" value="${esc(s.answers[qi].t)}" ${ro?'disabled':''} placeholder="Précisez en quelques mots (facultatif)" aria-label="Précision pour la question ${qi+1}"></div>`).join('')}</section>`).join('');
 function grid(P,top,n,click){
  let g=window.STC.gridHead();
  CELLS.forEach((row,i)=>{g+=window.STC.hrow(i)+row.map((c,j)=>{const k=i*3+j,p=P?P[k]:0,a=n?Math.min(.85,p*1.6):0;const dk=a>.42;return `<${click?'button type="button"':'div'} class="cell${n&&k===top?' top':''}" data-k="${k}" style="background:color-mix(in srgb,var(--ink) ${Math.round(a*100)}%,var(--card));color:${dk?'var(--bg)':'var(--ink)'}" title="${c.c}"><b>${c.n}</b><span>${n&&P?Math.round(p*100)+' %':''}</span></${click?'button':'div'}>`;}).join('');});
  return g;
 }
 function render(){
  const sc=score(s.answers.map(x=>x.o));
  $('cleGrid').innerHTML=grid(sc.P,sc.top,sc.n);
  el.querySelectorAll('.q').forEach((d,qi)=>d.classList.toggle('done',s.answers[qi].o!==null));
  const R=$('cleRes');
  if(!sc.n){R.innerHTML='<p class="lab">La grille croise le mode de coopération (lignes) et la forme de coordination relationnelle (colonnes). Répondez aux questions.</p>';$('cleBarName').textContent='à déterminer';$('cleBarP').textContent='';return;}
  const c=sc.cell,pt=sc.order[0][0],sec=sc.order[1],scn=CELLS[Math.floor(sec[1]/3)][sec[1]%3];
  const k=s.answers[6].o;
  const mods=!OPTS.modulateurs?[]:[s.answers[8].o!==null?'Accès : '+Q[8].o[s.answers[8].o][1].toLowerCase():'',s.answers[9].o!==null?'Autorité : '+Q[9].o[s.answers[9].o][1].toLowerCase():''].filter(Boolean);
  const left=shownQ().filter(i=>s.answers[i].o===null).length;
  R.innerHTML=`<p class="lab">Agencement le plus probable${left?` (encore ${left} question${left>1?'s':''})`:''}</p><p class="big">${c.n}</p><p class="comp">${c.c}</p><div class="meter" aria-label="Confiance"><i style="width:${Math.round(pt*100)}%"></i></div><p>${c.d}</p><p><b>Exemples :</b> ${c.e}.</p><p><b>Forme cognitive attendue :</b> ${COGS[c.a.indexOf(Math.max(...c.a))]}${k!==null?` ; déclarée : ${COGS[k]}`:''}.</p>${mods.length?`<p>${mods.map(t=>`<span class="tag">${t}</span>`).join('')}</p>`:''}${sc.al.map(t=>`<div class="alert">${t}</div>`).join('')}<p class="lab">Ensuite : ${scn.n} (${Math.round(sec[0]*100)} %).</p>`;
  $('cleBarName').textContent=c.n;$('cleBarP').textContent=Math.round(pt*100)+' %';
 }
 // explication pédagogique d'un cas d'entraînement : pourquoi la clé désigne cette case, et la solution complète
 let reveal=false;
 const quote=(a,q)=>`<b>Q${q+1}</b> « ${esc(Q[q].o[a[q]][1])} »`;
 function explain(ci,done){
  const a=PRESETS[ci][1],sc=score(a),ei=sc.i,ej=sc.j,c=sc.cell;
  const pk=done?CELLS.flat().findIndex(x=>x.n===done.proposed):-1,pi=pk>=0?Math.floor(pk/3):-1,pj=pk>=0?pk%3:-1;
  const k=a[6],att=c.a.indexOf(Math.max(...c.a));
  let h='';
  if(done)h+=done.success?`<p class="ok"><b>Juste : ${esc(c.n)}</b> (${esc(c.c)}).</p>`:`<p class="ko"><b>Pas tout à fait.</b> Vous aviez proposé ${esc(done.proposed)} ; la clé désigne <b>${esc(c.n)}</b> (${esc(c.c)}).</p>`;
  else h+=`<p><b>Solution : ${esc(c.n)}</b> (${esc(c.c)}).</p>`;
  h+=`<p><b>La ligne, mode ${esc(MODES[ei].toLowerCase())}</b>${done&&pi>=0&&pi!==ei?` (vous aviez choisi la ligne ${esc(MODES[pi].toLowerCase())})`:''} : ${[0,1,2].map(q=>quote(a,q)).join(' ; ')}.</p>`;
  h+=`<p><b>La colonne, ${esc(RELS[ej].toLowerCase())}</b>${done&&pj>=0&&pj!==ej?` (vous aviez choisi ${esc(RELS[pj].toLowerCase())})`:''} : ${[3,4,5].map(q=>quote(a,q)).join(' ; ')}.</p>`;
  if(k!==null&&k!==undefined)h+=`<p><b>La coordination cognitive</b> confirme ou nuance : ${quote(a,6)}. Pour un agencement ${esc(c.n.toLowerCase())}, on attend d’ordinaire la ${esc(COGS[att])}${k===att?' : c’est le cas.':` ; ici la ${esc(COGS[k])} signale une variante ou une tension.`}</p>`;
  if(a[7]!==null&&a[7]!==undefined)h+=`<p><b>Le départage</b> : ${quote(a,7)}.</p>`;
  h+=`<p class="note">${esc(c.d)} Exemples : ${esc(c.e)}.</p>`;
  if(sc.al.length)h+=sc.al.map(t=>`<div class="alert">${t}</div>`).join('');
  const qs=Q.map((q,i)=>i).filter(i=>window.STC.shown(i));
  h+=`<details class="sol"${done?'':' open'}><summary>Voir la solution complète (les réponses de la clé et la grille)</summary><div class="solwrap"><div class="gt small">${grid(sc.P,sc.top,1,false)}</div><table class="tbl"><thead><tr><th>Question</th><th>Réponse de la clé</th></tr></thead><tbody>${qs.map(q=>`<tr><td><b>Q${q+1}</b> ${esc(Q[q].q)}</td><td>${esc(Q[q].o[a[q]][1])}<br><span class="note">${esc(Q[q].o[a[q]][2])}</span></td></tr>`).join('')}</tbody></table></div></details>`;
  return h;
 }
 function renderTrain(){
  const g=$('cleTrainGrid'),x=$('cleTrainExp');if(!g)return;
  if(trainSel===''){g.innerHTML='';x.innerHTML='';$('cleTrainMsg').textContent='';return;}
  const done=s.training[trainSel];
  g.innerHTML=grid(null,-1,0,true);
  if(done){
   const ek=CELLS.flat().findIndex(c=>c.n===done.expected),pk=CELLS.flat().findIndex(c=>c.n===done.proposed);
   g.querySelectorAll('.cell').forEach(b=>{const k=+b.dataset.k;if(k===ek)b.classList.add('top');if(k===pk&&!done.success)b.classList.add('wrong');});
   $('cleTrainMsg').textContent=done.success?'Juste.':'Vous pouvez rejouer en choisissant une autre case.';
   x.innerHTML=explain(trainSel,done);
  }else{
   $('cleTrainMsg').textContent='Cliquez sur la case que vous pensez juste.';
   x.innerHTML=reveal?explain(trainSel,null):'<button type="button" id="cleReveal" class="link">Voir la solution sans répondre</button>';
  }
 }
 if(!ro){
  el.addEventListener('click',e=>{
   const b=e.target.closest('.opt');
   if(b){const qi=+b.dataset.q,oi=+b.dataset.o;s.answers[qi].o=s.answers[qi].o===oi?null:oi;b.parentNode.querySelectorAll('.opt').forEach(x=>x.setAttribute('aria-pressed',String(s.answers[qi].o===+x.dataset.o)));render();ctx.onChange(s);
    const nx=s.answers.findIndex((a,i)=>a.o===null&&i>qi);if(s.answers[qi].o!==null&&nx>=0){const t=$('cleq'+nx);if(t.getBoundingClientRect().top>innerHeight*.8)t.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'center'});}
    return;}
   if(e.target.id==='cleReveal'){reveal=true;renderTrain();return;}
   const tc=e.target.closest('#cleTrainGrid .cell');
   if(tc&&trainSel!==''){const exp=score(PRESETS[trainSel][1]);const prop=cellName(+tc.dataset.k);s.training[trainSel]={case_name:PRESETS[trainSel][0],proposed:prop,expected:exp.cell.n,success:prop===exp.cell.n};renderTrain();ctx.onChange(s);}
  });
  el.addEventListener('input',e=>{
   const t=e.target;
   if(t.id==='cleAct'){s.activity.name=t.value;ctx.onChange(s);}
   else if(t.id==='cleDesc'){s.activity.description=t.value;ctx.onChange(s);}
   else if(t.classList.contains('prec')){s.answers[+t.dataset.q].t=t.value;ctx.onChange(s);}
  });
  const ts=$('cleTrain');if(ts)ts.addEventListener('change',()=>{trainSel=ts.value===''?'':+ts.value;reveal=false;renderTrain();});
 }
 render();
 return {};
}

// synthèse de classe : la grille avec le nombre d'élèves par case, et la réussite par cas d'entraînement
function classSynthesis(el,rows){
 const cnt=Array(9).fill(0);let n=0;const tr={};
 rows.forEach(r=>{const res=r.result||{};if(res.cell_index!==null&&res.cell_index!==undefined){cnt[res.cell_index]++;n++;}(res.training||[]).forEach(t=>{tr[t.i]=tr[t.i]||{ok:0,n:0};tr[t.i].n++;if(t.ok)tr[t.i].ok++;});});
 const mx=Math.max(1,...cnt);
 let g=window.STC.gridHead();
 CELLS.forEach((row,i)=>{g+=window.STC.hrow(i)+row.map((c,j)=>{const k=i*3+j,a=cnt[k]/mx*.8;return `<div class="cell" style="background:color-mix(in srgb,var(--ink) ${Math.round(a*100)}%,var(--card));color:${a>.42?'var(--bg)':'var(--ink)'}"><b>${c.n}</b><span>${cnt[k]} élève${cnt[k]>1?'s':''}</span></div>`;}).join('');});
 const trs=Object.entries(tr).sort((a,b)=>a[0]-b[0]);
 el.innerHTML=`<h3>Synthèse de la classe</h3><p class="note">${n} tentative${n>1?'s':''} retenue${n>1?'s':''} avec un agencement désigné.</p><div class="gt">${g}</div>${trs.length?`<h4>Cas d’entraînement</h4><table class="tbl"><thead><tr><th>Cas</th><th>Réussite</th></tr></thead><tbody>${trs.map(([i,v])=>`<tr><td>${esc(PRESETS[i]?.[0]||'Cas '+i)}</td><td>${v.ok} / ${v.n}</td></tr>`).join('')}</tbody></table>`:''}`;
}

window.EX.register('cle',{version:1,blank,load,save,mount,anchors,classSynthesis,result});
})();
