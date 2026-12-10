// Exercices : espace enseignant (cours, classes, affectations, tableau d'avancement, évaluation) et administration.
'use strict';
const TEACH={};
const LETTERS=['A+','A','B+','B','C'];
const dtLocal=d=>{if(!d)return '';const x=new Date(d);x.setMinutes(x.getMinutes()-x.getTimezoneOffset());return x.toISOString().slice(0,16);};
const fromLocal=v=>v?new Date(v).toISOString():null;
const randCode=()=>'EX-'+Array.from(crypto.getRandomValues(new Uint8Array(4)),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');

// ---------------- liste des cours ----------------
TEACH.courses=async function(main){
 const mine=await q(sb.from('course_teachers').select('role, courses(*)').eq('teacher_id',ME.id));
 let all=mine.map(r=>({...r.courses,myrole:r.role}));
 let others=[];
 if(role()==='admin'){const ids=new Set(all.map(c=>c.id));others=(await q(sb.from('courses').select('*').order('created_at',{ascending:false}))).filter(c=>!ids.has(c.id));}
 const counts=await q(sb.from('assignments').select('course_id, published'));
 const nA={};counts.forEach(r=>nA[r.course_id]=(nA[r.course_id]||0)+1);
 const card=c=>`<a class="card" href="#cours-${c.id}"><span class="meta">${c.year}-${c.year+1}${c.archived?' · archivé':''}${c.myrole==='co'?' · co-enseignant·e':''}</span><h3>${esc(c.title)}</h3><span class="meta">${nA[c.id]||0} affectation${(nA[c.id]||0)>1?'s':''}</span></a>`;
 const act=all.filter(c=>!c.archived),arch=all.filter(c=>c.archived);
 main.innerHTML=`<h1>Mes cours</h1><div class="row"><button type="button" class="pri" id="btnNewCourse">Nouveau cours</button></div>
 <div class="panel" id="newCourse" hidden><h3 style="margin-top:0">Nouveau cours</h3><div class="grid3"><div><label class="f" for="ncT">Titre</label><input id="ncT" placeholder="ex. Coopération et information"></div><div><label class="f" for="ncY">Année universitaire (rentrée)</label><input id="ncY" type="number" value="${yearNow()}"></div><div><label class="f" for="ncD">Description</label><input id="ncD"></div></div><div class="row"><button type="button" class="pri" id="ncGo">Créer</button></div></div>
 ${act.length?`<div class="cards">${act.map(card).join('')}</div>`:'<p class="note">Vous n’avez pas encore de cours. Créez-en un, puis rattachez-y des classes et affectez des exercices.</p>'}
 ${arch.length?`<h2>Cours archivés</h2><div class="cards">${arch.map(card).join('')}</div>`:''}
 ${others.length?`<h2>Autres cours (administration)</h2><div class="cards">${others.map(card).join('')}</div>`:''}`;
 $('btnNewCourse').onclick=()=>{$('newCourse').hidden=false;$('ncT').focus();};
 $('ncGo').onclick=async()=>{const title=$('ncT').value.trim();if(!title)return toast('Indiquez un titre');
  const {data,error}=await sb.from('courses').insert({title,year:+$('ncY').value||yearNow(),description:$('ncD').value.trim(),owner_id:ME.id}).select().single();
  if(error)return toast(errMsg(error));location.hash='#cours-'+data.id+'~classes';};
};

// ---------------- page d'un cours ----------------
TEACH.course=async function(main,arg){
 const [cid,tab0]=arg.split('~');const tab=tab0||'affectations';
 const c=await q(sb.from('courses').select('*').eq('id',cid).maybeSingle());
 if(!c){main.innerHTML='<div class="banner err">Cours introuvable.</div>';return;}
 const TABS=[['affectations','Affectations'],['avancement','Avancement'],['classes','Classes et élèves'],['enseignants','Enseignants'],['reglages','Réglages']];
 main.innerHTML=`<p class="crumb"><a href="#cours">Mes cours</a></p><h1>${esc(c.title)}</h1><p class="note">${c.year}-${c.year+1}${c.archived?' · <b>cours archivé</b> (lecture seule pour les élèves)':''}${c.description?' · '+esc(c.description):''}</p>
 <nav class="tabs" role="tablist">${TABS.map(([k,l])=>`<a class="tab" role="tab" href="#cours-${cid}~${k}" aria-selected="${tab===k}" style="text-decoration:none">${l}</a>`).join('')}</nav><div id="ctab"></div>`;
 const el=$('ctab');
 if(tab==='affectations')await TEACH.tabAssignments(el,c);
 else if(tab==='avancement')await TEACH.board(el,c);
 else if(tab==='classes')await TEACH.tabClasses(el,c);
 else if(tab==='enseignants')await TEACH.tabTeachers(el,c);
 else await TEACH.tabSettings(el,c);
};

async function courseClasses(cid){
 const cc=await q(sb.from('course_classes').select('class_id, classes(*)').eq('course_id',cid));
 return cc.map(r=>r.classes).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'fr'));
}

// ---------------- affectations ----------------
TEACH.tabAssignments=async function(el,c){
 const [as,T,cls,acl]=await Promise.all([q(sb.from('assignments').select('*').eq('course_id',c.id).order('position')),types(),courseClasses(c.id),q(sb.from('assignment_classes').select('*'))]);
 const target={};acl.forEach(r=>(target[r.assignment_id]=target[r.assignment_id]||[]).push(r.class_id));
 const cname={};cls.forEach(x=>cname[x.id]=x.name);
 el.innerHTML=`<div class="row"><button type="button" class="pri" id="btnNewA">Nouvelle affectation</button>${cls.length?'':'<span class="banner" style="margin:0">Rattachez d’abord une classe au cours (onglet Classes et élèves).</span>'}</div><div id="aEditor"></div>
 ${as.length?`<div class="scroll"><table class="tbl"><thead><tr><th></th><th>Exercice</th><th>Classes</th><th>Ouverture / échéance</th><th>Tentatives</th><th>État</th><th></th></tr></thead><tbody>${as.map((a,i)=>`<tr><td style="white-space:nowrap"><button type="button" class="link" data-up="${i}" ${i?'':'disabled'} aria-label="Monter">↑</button><button type="button" class="link" data-down="${i}" ${i<as.length-1?'':'disabled'} aria-label="Descendre">↓</button></td>
 <td><a href="#affectation-${a.id}"><b>${esc(a.title)}</b></a><br><span class="note">${esc(T[a.type_code]?.name||a.type_code)}${a.prerequisite_id?' · après « '+esc(as.find(x=>x.id===a.prerequisite_id)?.title||'?')+' »':''}</span></td>
 <td>${target[a.id]?target[a.id].map(id=>esc(cname[id]||'?')).join(', '):'toutes'}</td><td class="note">${a.opens_at?fmtDT(a.opens_at):'ouverte'} → ${a.due_at?fmtDT(a.due_at):'sans échéance'}</td><td>${a.max_attempts||'illimitées'}</td>
 <td>${a.published?'<span class="pill st-rendu">publiée</span>':'<span class="pill st-afaire">brouillon</span>'}</td>
 <td style="white-space:nowrap"><button type="button" data-edit="${a.id}">Modifier</button> <button type="button" data-pub="${a.id}">${a.published?'Retirer':'Publier'}</button> <button type="button" data-prev="${a.id}">Aperçu</button> <button type="button" class="link" data-del="${a.id}">Supprimer</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="note">Aucune affectation pour le moment.</p>'}`;
 $('btnNewA').onclick=()=>TEACH.editor($('aEditor'),c,null,as,cls);
 el.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{TEACH.editor($('aEditor'),c,as.find(a=>a.id===b.dataset.edit),as,cls,target[b.dataset.edit]||[]);$('aEditor').scrollIntoView({behavior:'smooth'});});
 const swap=async(i,j)=>{const A=as[i],B=as[j];await Promise.all([sb.from('assignments').update({position:j}).eq('id',A.id),sb.from('assignments').update({position:i}).eq('id',B.id)]);as.forEach((x,k)=>{if(x.position!==k&&k!==i&&k!==j)sb.from('assignments').update({position:k}).eq('id',x.id);});route();};
 el.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>swap(+b.dataset.up,+b.dataset.up-1));
 el.querySelectorAll('[data-down]').forEach(b=>b.onclick=()=>swap(+b.dataset.down,+b.dataset.down+1));
 el.querySelectorAll('[data-pub]').forEach(b=>b.onclick=async()=>{const a=as.find(x=>x.id===b.dataset.pub);const {error}=await sb.from('assignments').update({published:!a.published}).eq('id',a.id);if(error)return toast(errMsg(error));
  await sb.from('activity').insert({actor_id:ME.id,kind:a.published?'affectation_retiree':'affectation_publiee',course_id:c.id,target_type:'assignment',target_id:a.id});
  if(!a.published&&a.notify_new){const r=await sb.functions.invoke('notify',{body:{kind:'nouvel_exercice',assignment_id:a.id}});toast(r.data?.sent?`Publiée ; ${r.data.sent} courriel${r.data.sent>1?'s':''} envoyé${r.data.sent>1?'s':''}.`:'Publiée'+(r.data?.note?' ('+r.data.note+')':''),5000);}else toast(a.published?'Affectation retirée':'Affectation publiée');route();});
 el.querySelectorAll('[data-prev]').forEach(b=>b.onclick=async()=>{const {data,error}=await sb.rpc('start_attempt',{p_assignment:b.dataset.prev,p_copy_from:null,p_preview:true});if(error)return toast(errMsg(error));location.hash='#tentative-'+data.id;});
 el.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const a=as.find(x=>x.id===b.dataset.del);const {count}=await sb.from('attempts').select('id',{count:'exact',head:true}).eq('assignment_id',a.id).eq('preview',false);
  if(!confirm(`Supprimer l’affectation « ${a.title} » ?${count?` Les ${count} tentative${count>1?'s':''} des élèves seront supprimées définitivement.`:''}`))return;const {error}=await sb.from('assignments').delete().eq('id',a.id);if(error)return toast(errMsg(error));toast('Affectation supprimée');route();});
};

// formulaire de réglages d'une affectation (les paramètres propres au type sont déduits de son JSON Schema)
TEACH.editor=async function(box,c,a,as,cls,targets){
 const T=await types();const act=Object.values(T).filter(t=>t.status==='actif'||(a&&t.code===a.type_code));
 const v=a||{type_code:act[0]?.code,title:'',instructions:'',settings:{},max_attempts:null,retained_mode:'derniere',late_policy:'signale',grading_scale:'sur20',eval_visibility:'main',notify_new:false,notify_eval:false,prerequisite_id:null};
 const tg=new Set(targets||[]);
 box.innerHTML=`<div class="panel"><h3 style="margin-top:0">${a?'Modifier l’affectation':'Nouvelle affectation'}</h3>
 <div class="grid2"><div><label class="f" for="edType">Type d’exercice</label><select id="edType" ${a?'disabled':''}>${act.map(t=>`<option value="${t.code}" ${t.code===v.type_code?'selected':''}>${esc(t.name)}</option>`).join('')}</select><p class="note" id="edTypeDesc"></p></div>
 <div><label class="f" for="edTitle">Titre</label><input id="edTitle" value="${esc(v.title)}" placeholder="titre du type par défaut"></div></div>
 <label class="f" for="edInstr">Consigne</label><textarea id="edInstr" rows="3" placeholder="ex. Analysez votre entreprise d’alternance">${esc(v.instructions)}</textarea>
 <fieldset style="border:0;padding:0;margin:10px 0"><legend class="note">Classes visées (aucune cochée = toutes les classes du cours)</legend><div class="row">${cls.map(x=>`<label class="row" style="margin:0 12px 0 0"><input type="checkbox" class="edCls" value="${x.id}" ${tg.has(x.id)?'checked':''}> ${esc(x.name)}</label>`).join('')||'<span class="note">aucune classe rattachée</span>'}</div></fieldset>
 <div class="grid3"><div><label class="f" for="edOpen">Ouverture</label><input id="edOpen" type="datetime-local" value="${dtLocal(v.opens_at)}"></div><div><label class="f" for="edDue">Échéance</label><input id="edDue" type="datetime-local" value="${dtLocal(v.due_at)}"></div><div><label class="f" for="edMax">Tentatives autorisées (vide = illimitées)</label><input id="edMax" type="number" min="1" value="${v.max_attempts||''}"></div>
 <div><label class="f" for="edRet">Tentative retenue pour l’évaluation</label><select id="edRet"><option value="derniere" ${v.retained_mode==='derniere'?'selected':''}>la dernière rendue</option><option value="choix" ${v.retained_mode==='choix'?'selected':''}>au choix de l’enseignant·e</option></select></div>
 <div><label class="f" for="edLate">Après l’échéance</label><select id="edLate"><option value="signale" ${v.late_policy==='signale'?'selected':''}>rendu en retard signalé</option><option value="lecture" ${v.late_policy==='lecture'?'selected':''}>lecture seule</option></select></div>
 <div><label class="f" for="edPre">Préalable</label><select id="edPre"><option value="">aucun</option>${as.filter(x=>!a||x.id!==a.id).map(x=>`<option value="${x.id}" ${v.prerequisite_id===x.id?'selected':''}>${esc(x.title)}</option>`).join('')}</select></div>
 <div><label class="f" for="edScale">Échelle d’évaluation</label><select id="edScale"><option value="sur20" ${v.grading_scale==='sur20'?'selected':''}>note sur 20</option><option value="lettres" ${v.grading_scale==='lettres'?'selected':''}>lettres A+, A, B+, B, C</option></select></div>
 <div><label class="f" for="edVis">Visibilité de l’évaluation</label><select id="edVis"><option value="main" ${v.eval_visibility==='main'?'selected':''}>publiée à la main</option><option value="auto" ${v.eval_visibility==='auto'?'selected':''}>dès la saisie</option></select></div>
 <div><label class="f">Courriels</label><label class="row" style="margin:0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="edNotify" ${v.notify_new?'checked':''}> annoncer l’exercice à la publication</label><label class="row" style="margin:0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="edRappel" ${v.settings?.rappel?'checked':''}> rappel deux jours avant l’échéance</label><label class="row" style="margin:0;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="edNotEval" ${v.notify_eval?'checked':''}> prévenir l’élève quand l’évaluation est publiée</label></div></div>
 <h4>Paramètres propres à l’exercice</h4><div id="edSettings" class="grid2"></div>
 <div class="row">${a?`<button type="button" class="pri" id="edSave">Enregistrer</button>`:`<button type="button" class="pri" id="edSavePub">Créer et publier</button><button type="button" id="edSave">Créer en brouillon</button>`}<button type="button" id="edCancel">Annuler</button></div></div>`;
 const drawSettings=()=>{const t=T[$('edType').value];$('edTypeDesc').textContent=t?.description||'';const props=t?.settings_schema?.properties||{};const cur=a&&a.type_code===t.code?v.settings||{}:{};
  $('edSettings').innerHTML=Object.entries(props).map(([k,p])=>{const val=cur[k]!==undefined?cur[k]:p.default;
   if(p.type==='boolean')return `<label class="row"><input type="checkbox" data-set="${k}" data-type="boolean" ${val?'checked':''}> ${esc(p.title||k)}</label>`;
   if(p.enum)return `<div><label class="f">${esc(p.title||k)}</label><select data-set="${k}">${p.enum.map(o=>`<option ${o===val?'selected':''}>${esc(o)}</option>`).join('')}</select></div>`;
   if(p.type==='integer'||p.type==='number')return `<div><label class="f">${esc(p.title||k)}</label><input type="number" data-set="${k}" data-type="number" ${p.minimum!==undefined?'min="'+p.minimum+'"':''} ${p.maximum!==undefined?'max="'+p.maximum+'"':''} value="${val??''}"></div>`;
   return `<div><label class="f">${esc(p.title||k)}</label><input data-set="${k}" value="${esc(val??'')}"></div>`;}).join('')||'<p class="note">Aucun paramètre.</p>';};
 drawSettings();$('edType').onchange=drawSettings;
 $('edCancel').onclick=()=>box.innerHTML='';
 const saveEd=async(publish)=>{
  const t=T[$('edType').value];const props=t.settings_schema?.properties||{};const settings={};
  box.querySelectorAll('[data-set]').forEach(i=>{const p=props[i.dataset.set]||{};let x=i.dataset.type==='boolean'?i.checked:i.dataset.type==='number'?(i.value===''?null:+i.value):i.value;if(i.dataset.type==='number'&&x!==null){if(p.minimum!==undefined)x=Math.max(p.minimum,x);if(p.maximum!==undefined)x=Math.min(p.maximum,x);}settings[i.dataset.set]=x;});
  settings.rappel=$('edRappel').checked;
  const row={course_id:c.id,type_code:t.code,title:$('edTitle').value.trim()||t.name,instructions:$('edInstr').value.trim(),settings,opens_at:fromLocal($('edOpen').value),due_at:fromLocal($('edDue').value),
   max_attempts:$('edMax').value?Math.max(1,+$('edMax').value):null,retained_mode:$('edRet').value,late_policy:$('edLate').value,grading_scale:$('edScale').value,eval_visibility:$('edVis').value,
   notify_new:$('edNotify').checked,notify_eval:$('edNotEval').checked,prerequisite_id:$('edPre').value||null};
  if(row.opens_at&&row.due_at&&row.due_at<row.opens_at)return toast('L’échéance précède l’ouverture.');
  let id=a?.id;
  if(a){const {error}=await sb.from('assignments').update(row).eq('id',a.id);if(error)return toast(errMsg(error));}
  else{row.position=as.length;row.created_by=ME.id;const {data,error}=await sb.from('assignments').insert(row).select().single();if(error)return toast(errMsg(error));id=data.id;}
  await sb.from('assignment_classes').delete().eq('assignment_id',id);
  const ch=[...box.querySelectorAll('.edCls:checked')].map(i=>({assignment_id:id,class_id:i.value}));
  if(ch.length){const {error}=await sb.from('assignment_classes').insert(ch);if(error)return toast(errMsg(error));}
  if(publish){const {error}=await sb.from('assignments').update({published:true}).eq('id',id);if(error)return toast(errMsg(error));
   if(row.notify_new){const r=await sb.functions.invoke('notify',{body:{kind:'nouvel_exercice',assignment_id:id}});toast(r.data?.sent?`Exercice créé et publié ; ${r.data.sent} courriel${r.data.sent>1?'s':''} envoyé${r.data.sent>1?'s':''}.`:'Exercice créé et publié.',5000);}
   else toast('Exercice créé et publié : les élèves le voient.',5000);
   return route();}
  toast(a?'Affectation enregistrée':'Affectation créée en brouillon : vérifiez-la avec l’aperçu, puis publiez-la pour que les élèves la voient.',6000);route();
 };
 $('edSave').onclick=()=>saveEd(false);
 if($('edSavePub'))$('edSavePub').onclick=()=>saveEd(true);
};

// ---------------- tableau d'avancement ----------------
async function boardData(c){
 const cls=await courseClasses(c.id);
 const clsIds=cls.map(x=>x.id);
 const [as,acl,enr]=await Promise.all([q(sb.from('assignments').select('*').eq('course_id',c.id).order('position')),q(sb.from('assignment_classes').select('*')),
  clsIds.length?q(sb.from('enrollments').select('class_id, status, student_id, profiles(id, full_name, email, etablissement, last_seen, is_test)').in('class_id',clsIds).neq('status','retire')):[]]);
 const aIds=as.map(a=>a.id);
 const [atts,ovs]=await Promise.all([aIds.length?q(sb.from('attempts').select('id, assignment_id, student_id, number, status, is_retained, late, updated_at, submitted_at, evaluations(scale, score, letter, published_at)').in('assignment_id',aIds).eq('preview',false)):[],
  aIds.length?q(sb.from('assignment_overrides').select('*').in('assignment_id',aIds)):[]]);
 const target={};acl.forEach(r=>(target[r.assignment_id]=target[r.assignment_id]||new Set()).add(r.class_id));
 const studs={};enr.forEach(e=>{if(!e.profiles)return;const s=studs[e.student_id]||(studs[e.student_id]={...e.profiles,classes:[],pending:false});s.classes.push(e.class_id);if(e.status==='a_valider')s.pending=true;});
 const by={};atts.forEach(t=>{const k=t.student_id+'|'+t.assignment_id;(by[k]=by[k]||[]).push(t);});
 const ov={};ovs.forEach(o=>ov[o.student_id+'|'+o.assignment_id]=o);
 const concerned=(a,s)=>!target[a.id]||s.classes.some(x=>target[a.id].has(x));
 const cell=(a,s)=>{const k=s.id+'|'+a.id,list=by[k]||[];const due=ov[k]?.due_at||a.due_at;const st=statusOf(a,list,Date.now(),due);
  const ret=list.find(t=>t.is_retained)||list.filter(t=>t.status!=='abandonnee').sort((x,y)=>y.number-x.number)[0];
  const ev=ret&&(Array.isArray(ret.evaluations)?ret.evaluations[0]:ret.evaluations);
  return {st,list,ret,ev,last:list.reduce((m,t)=>t.updated_at>m?t.updated_at:m,''),n:list.filter(t=>t.status!=='abandonnee').length};};
 return {cls,as,studs:Object.values(studs).filter(s=>!s.pending).sort((x,y)=>(x.full_name||x.email).localeCompare(y.full_name||y.email,'fr')),concerned,cell};
}
TEACH.board=async function(el,c){
 const D=await boardData(c);
 if(!D.as.length||!D.studs.length){el.innerHTML=`<p class="note">${!D.studs.length?'Aucun élève dans les classes du cours.':'Aucune affectation.'}</p>`;return;}
 let fCls='',fSt='';
 const draw=()=>{
  const studs=D.studs.filter(s=>!fCls||s.classes.includes(fCls));
  const head=D.as.map(a=>{const cs=studs.filter(s=>!s.is_test&&D.concerned(a,s)).map(s=>D.cell(a,s));const rendus=cs.filter(x=>['rendu','evalue'].includes(x.st.k)).length;const toEval=cs.filter(x=>x.ret&&x.ret.status==='rendue'&&!(x.ev&&x.ev.published_at)).length;
   return `<th><a href="#affectation-${a.id}">${esc(a.title)}</a>${a.published?'':' <span class="note">(brouillon)</span>'}<br><span class="note">rendus ${rendus}/${cs.length}${cs.length?' ('+Math.round(rendus*100/cs.length)+' %)':''} · à évaluer ${toEval}</span></th>`;}).join('');
  const rows=studs.map(s=>{const cells=D.as.map(a=>{if(!D.concerned(a,s))return '<td class="note">-</td>';const x=D.cell(a,s);if(fSt&&x.st.k!==fSt)return '<td></td>';
    return `<td><button type="button" class="cellbtn" data-go="${x.ret?'#tentative-'+x.ret.id:'#eleve-'+c.id+'~'+s.id}">${pill(x.st)}${x.ev&&x.ev.published_at!==undefined&&x.ev?`<b>${esc(gradeTxt(x.ev))}${x.ev.published_at?'':' (brouillon)'}</b>`:''}<span class="note">${x.n?x.n+' tent. · '+ago(x.last):''}</span></button></td>`;}).join('');
   return `<tr${s.is_test?' class="note"':''}><td><a href="#eleve-${c.id}~${s.id}"><b>${esc(s.full_name||s.email)}</b></a>${s.is_test?' <span class="tag">test</span>':''}<br><span class="note">${esc(D.cls.filter(k=>s.classes.includes(k.id)).map(k=>k.name).join(', '))}</span></td>${cells}</tr>`;}).join('');
  $('bTable').innerHTML=`<table class="board"><thead><tr><th>Élève (${studs.filter(s=>!s.is_test).length}${studs.some(s=>s.is_test)?' + test':''})</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  $('bTable').querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>location.hash=b.dataset.go);
 };
 el.innerHTML=`<div class="row"><label for="bCls" class="note">Classe</label><select id="bCls"><option value="">toutes</option>${D.cls.map(k=>`<option value="${k.id}">${esc(k.name)}</option>`).join('')}</select><label for="bSt" class="note">Statut</label><select id="bSt"><option value="">tous</option><option value="afaire">à faire</option><option value="encours">en cours</option><option value="rendu">rendu</option><option value="evalue">évalué</option><option value="retard">en retard</option></select><span class="grow"></span><button type="button" id="bCsv">Exporter en CSV</button></div><div class="scroll" id="bTable"></div>`;
 $('bCls').onchange=e=>{fCls=e.target.value;draw();};$('bSt').onchange=e=>{fSt=e.target.value;draw();};
 $('bCsv').onclick=()=>{const rows=[['Élève','Adresse','Compte de test','Classes',...D.as.flatMap(a=>[a.title+' - statut',a.title+' - tentatives',a.title+' - évaluation'])]];
  D.studs.forEach(s=>rows.push([s.full_name,s.email,s.is_test?'oui':'',D.cls.filter(k=>s.classes.includes(k.id)).map(k=>k.name).join(', '),...D.as.flatMap(a=>{if(!D.concerned(a,s))return ['','',''];const x=D.cell(a,s);return [x.st.l,x.n,x.ev&&x.ev.published_at?gradeTxt(x.ev):''];})]));
  downloadCSV(`avancement-${c.title.replace(/[^\w-]+/g,'_')}.csv`,rows);};
 draw();
};

// ---------------- vue d'une affectation ----------------
TEACH.assignment=async function(main,aid){
 const a=await q(sb.from('assignments').select('*, courses(*)').eq('id',aid).maybeSingle());
 if(!a){main.innerHTML='<div class="banner err">Affectation introuvable.</div>';return;}
 const c=a.courses,T=await types(),mod=await loadModule(a.type_code);
 const D=await boardData(c);
 const studs=D.studs.filter(s=>D.concerned(a,s)).map(s=>({s,x:D.cell(a,s)}));
 const retIds=studs.map(r=>r.x.ret?.id).filter(Boolean);
 const sums=await summaries(a.type_code,retIds);
 const real=studs.filter(r=>!r.s.is_test);
 const rendus=real.filter(r=>['rendu','evalue'].includes(r.x.st.k));
 const notStarted=studs.filter(r=>!r.x.n),notSubmitted=studs.filter(r=>r.x.n&&!['rendu','evalue'].includes(r.x.st.k));
 const drafts=studs.filter(r=>r.x.ev&&!r.x.ev.published_at);
 main.innerHTML=`<p class="crumb"><a href="#cours">Mes cours</a> · <a href="#cours-${c.id}">${esc(c.title)}</a></p><h1>${esc(a.title)}</h1>
 <p class="note">${esc(T[a.type_code]?.name||a.type_code)} · ${a.published?'publiée':'brouillon'} · ${a.due_at?'échéance '+fmtDT(a.due_at):'sans échéance'} · évaluation ${a.grading_scale==='lettres'?'en lettres':'sur 20'}</p>
 ${a.instructions?`<div class="consigne">${esc(a.instructions)}</div>`:''}
 <div class="kpis"><div class="kpi"><span>Élèves concernés</span><b>${real.length}</b></div><div class="kpi"><span>Rendus</span><b>${rendus.length}</b></div><div class="kpi"><span>Pas commencé</span><b>${notStarted.filter(r=>!r.s.is_test).length}</b></div><div class="kpi"><span>En cours ou en retard</span><b>${notSubmitted.filter(r=>!r.s.is_test).length}</b></div><div class="kpi"><span>Évaluations en brouillon</span><b>${drafts.length}</b></div></div>
 <div class="row"><a href="#cours-${c.id}"><button type="button">Modifier dans le cours</button></a><button type="button" id="aPrev">Aperçu</button><button type="button" id="aRel" ${notStarted.length+notSubmitted.length?'':'disabled'}>Relancer par courriel…</button><button type="button" id="aPub" ${drafts.length?'':'disabled'}>Publier les ${drafts.length} évaluation${drafts.length>1?'s':''} en brouillon</button></div>
 <div class="panel" id="relBox" hidden><h3 style="margin-top:0">Relancer</h3><label class="row"><input type="checkbox" id="relNS" checked> ${notStarted.length} élève${notStarted.length>1?'s':''} qui n’${notStarted.length>1?'ont':'a'} pas commencé</label><label class="row"><input type="checkbox" id="relNR" checked> ${notSubmitted.length} élève${notSubmitted.length>1?'s':''} qui n’${notSubmitted.length>1?'ont':'a'} pas rendu</label><label class="f" for="relMsg">Message ajouté (facultatif)</label><textarea id="relMsg" rows="2"></textarea><div class="row"><button type="button" class="pri" id="relGo">Envoyer</button></div></div>
 <h2>Tentatives retenues</h2><div class="scroll"><table class="tbl"><thead><tr><th>Élève</th><th>Statut</th><th>Résultat</th><th>Progression</th><th>Évaluation</th><th>Dernière activité</th></tr></thead><tbody>${studs.map(({s,x})=>{const sm=x.ret?sums[x.ret.id]||{}:{};return `<tr class="click" data-go="${x.ret?'#tentative-'+x.ret.id:'#eleve-'+c.id+'~'+s.id}"><td><b>${esc(s.full_name||s.email)}</b>${s.is_test?' <span class="tag">test</span>':''}${s.etablissement&&s.etablissement!=='EDM'?'<br><span class="note">'+esc(s.etablissement)+'</span>':''}</td><td>${pill(x.st)}${x.ret?.late?' <span class="pill st-retard">retard</span>':''}<br><span class="note">${x.n} tentative${x.n>1?'s':''}</span></td><td>${esc(sm.headline||'')}</td><td><div class="prog" title="${sm.progress||0} %"><i style="width:${sm.progress||0}%"></i></div></td><td>${x.ev?esc(gradeTxt(x.ev))+(x.ev.published_at?'':' <span class="note">(brouillon)</span>'):''}</td><td class="note">${ago(x.last)}</td></tr>`;}).join('')}</tbody></table></div>
 <div class="panel" id="synth"></div>`;
 main.querySelectorAll('[data-go]').forEach(tr=>tr.onclick=()=>location.hash=tr.dataset.go);
 $('aPrev').onclick=async()=>{const {data,error}=await sb.rpc('start_attempt',{p_assignment:a.id,p_copy_from:null,p_preview:true});if(error)return toast(errMsg(error));location.hash='#tentative-'+data.id;};
 $('aRel').onclick=()=>$('relBox').hidden=false;
 $('relGo').onclick=async()=>{const ids=[...($('relNS').checked?notStarted:[]),...($('relNR').checked?notSubmitted:[])].map(r=>r.s.id);if(!ids.length)return toast('Personne à relancer');
  $('relGo').disabled=true;const {data,error}=await sb.functions.invoke('notify',{body:{kind:'relance',assignment_id:a.id,student_ids:ids,message:$('relMsg').value.trim()}});$('relGo').disabled=false;
  toast(error?errMsg(error):data.note?data.note:`${data.sent} courriel${data.sent>1?'s':''} envoyé${data.sent>1?'s':''}`,5000);$('relBox').hidden=true;};
 $('aPub').onclick=async()=>{const ids=drafts.map(r=>r.x.ret.id);const {error}=await sb.from('evaluations').update({published_at:new Date().toISOString()}).in('attempt_id',ids);if(error)return toast(errMsg(error));
  if(a.notify_eval)await sb.functions.invoke('notify',{body:{kind:'evaluation',attempt_ids:ids}});toast('Évaluations publiées');route();};
 if(mod.classSynthesis){const rows=rendus.map(r=>({student:r.s,attempt:r.x.ret,result:(sums[r.x.ret.id]||{}).result||{}}));mod.classSynthesis($('synth'),rows);}else $('synth').hidden=true;
};

// ---------------- vue d'un élève dans un cours ----------------
TEACH.student=async function(main,arg){
 const [cid,sid]=arg.split('~');
 const c=await q(sb.from('courses').select('*').eq('id',cid).single());
 const D=await boardData(c);
 const s=D.studs.find(x=>x.id===sid)||await q(sb.from('profiles').select('*').eq('id',sid).maybeSingle());
 if(!s){main.innerHTML='<div class="banner err">Élève introuvable.</div>';return;}
 s.classes=s.classes||[];
 const ovs=await q(sb.from('assignment_overrides').select('*').eq('student_id',sid).in('assignment_id',D.as.map(a=>a.id).concat(['00000000-0000-0000-0000-000000000000'])));
 const ov={};ovs.forEach(o=>ov[o.assignment_id]=o);
 main.innerHTML=`<p class="crumb"><a href="#cours-${cid}~avancement">${esc(c.title)}</a></p><h1>${esc(s.full_name||s.email)}</h1><p class="note">${esc(s.email)}${s.etablissement?' · '+esc(s.etablissement):''}${s.last_seen?' · vu '+ago(s.last_seen):''}</p>
 ${D.as.filter(a=>D.concerned(a,s)).map(a=>{const x=D.cell(a,s);const o=ov[a.id]||{};return `<div class="panel"><div class="row" style="margin:0"><h3 style="margin:0" class="grow"><a href="#affectation-${a.id}">${esc(a.title)}</a></h3>${pill(x.st)}${x.ev?'<b>'+esc(gradeTxt(x.ev))+'</b>'+(x.ev.published_at?'':' <span class="note">(brouillon)</span>'):''}</div>
 ${x.list.length?`<table class="tbl"><tbody>${x.list.sort((p,r)=>r.number-p.number).map(t=>`<tr class="click" data-go="#tentative-${t.id}"><td>Tentative ${t.number}${t.is_retained?' <span class="tag">retenue</span>':''}</td><td>${pill(ATT_ST[t.status])}${t.late?' <span class="pill st-retard">retard</span>':''}</td><td class="note">${fmtDT(t.submitted_at||t.updated_at)}</td></tr>`).join('')}</tbody></table>${x.list.filter(t=>t.status!=='abandonnee').length>1?`<p><a href="#comparer-${a.id}~${sid}">Comparer deux tentatives</a></p>`:''}`:'<p class="note">Pas encore commencé.</p>'}
 <details><summary class="note">Dérogation : délai ou tentative supplémentaire</summary><div class="grid3"><div><label class="f">Échéance pour cet élève</label><input type="datetime-local" data-ovdue="${a.id}" value="${dtLocal(o.due_at)}"></div><div><label class="f">Tentatives supplémentaires</label><input type="number" min="0" data-ovext="${a.id}" value="${o.extra_attempts||0}"></div><div><label class="f">&nbsp;</label><button type="button" data-ovsave="${a.id}">Enregistrer la dérogation</button></div></div></details></div>`;}).join('')||'<p class="note">Aucune affectation concernant cet élève.</p>'}`;
 main.querySelectorAll('[data-go]').forEach(tr=>tr.onclick=()=>location.hash=tr.dataset.go);
 main.querySelectorAll('[data-ovsave]').forEach(b=>b.onclick=async()=>{const id=b.dataset.ovsave;const due=fromLocal(main.querySelector(`[data-ovdue="${id}"]`).value);const ext=Math.max(0,+main.querySelector(`[data-ovext="${id}"]`).value||0);
  const {error}=(!due&&!ext)?await sb.from('assignment_overrides').delete().eq('assignment_id',id).eq('student_id',sid):await sb.from('assignment_overrides').upsert({assignment_id:id,student_id:sid,due_at:due,extra_attempts:ext});
  if(error)return toast(errMsg(error));await sb.from('activity').insert({actor_id:ME.id,kind:'derogation',course_id:cid,target_type:'profile',target_id:sid,detail:{assignment:id,due_at:due,extra:ext}});toast('Dérogation enregistrée');});
};

// ---------------- panneau d'évaluation (sur la page d'une tentative) ----------------
TEACH.evalPanel=function(el,t,a,ev,annots,anchors,inst){
 const done=['rendue','evaluee'].includes(t.status);
 const scale=ev?.scale||a.grading_scale;
 const lab={};anchors.forEach(x=>lab[x.key]=x.label);
 el.innerHTML=`<div class="evalbox"><div class="row" style="margin:0"><h3 style="margin:0" class="grow">Évaluation</h3>${t.preview?'<span class="note">aperçu enseignant</span>':''}${done&&!t.preview?`<button type="button" id="evRet" ${t.is_retained?'disabled':''}>${t.is_retained?'Tentative retenue':'Retenir cette tentative'}</button><button type="button" id="evReopen">Rouvrir pour correction</button>`:''}</div>
 ${!done?`<p class="note">Tentative ${t.status==='en_cours'?'en cours : progression visible en lecture seule':'abandonnée'}. L’évaluation se fait une fois la tentative rendue.</p>`:`
 <div class="grid3"><div><label class="f" for="evVal">${scale==='lettres'?'Lettre':'Note sur 20'}</label>${scale==='lettres'?`<select id="evVal"><option value="">-</option>${LETTERS.map(l=>`<option ${ev?.letter===l?'selected':''}>${l}</option>`).join('')}</select>`:`<input id="evVal" type="number" min="0" max="20" step="0.25" value="${ev?.score??''}">`}</div>
 <div style="grid-column:span 2"><label class="f" for="evCom">Commentaire (2000 caractères au plus)</label><textarea id="evCom" rows="3" maxlength="2000">${esc(ev?.comment||'')}</textarea></div></div>
 <div class="row"><button type="button" id="evSave">Enregistrer en brouillon</button><button type="button" class="pri" id="evPub">${ev?.published_at?'Enregistrer (publiée)':'Publier'}</button>${ev?.published_at?'<button type="button" id="evUnpub">Retirer la publication</button>':''}<span class="note">${ev?(ev.published_at?'Publiée le '+fmtDT(ev.published_at):'Brouillon, invisible pour l’élève'):''}</span></div>`}
 <h4>Annotations</h4><div id="evAnn">${annots.map(n=>`<div class="annot"><b>${esc(lab[n.anchor?.key]||'Général')}</b> : ${esc(n.body)} <button type="button" class="link" data-adel="${n.id}">supprimer</button></div>`).join('')||'<p class="note">Aucune annotation.</p>'}</div>
 ${done?`<div class="grid3"><div><label class="f" for="anAnc">Partie concernée</label><select id="anAnc"><option value="">général</option>${anchors.map(x=>`<option value="${esc(x.key)}">${esc(x.label)}</option>`).join('')}</select></div><div style="grid-column:span 2"><label class="f" for="anBody">Remarque (visible par l’élève avec l’évaluation publiée)</label><div class="row" style="margin:0"><input id="anBody" class="grow" maxlength="2000"><button type="button" id="anAdd">Ajouter</button></div></div></div>`:''}</div>`;
 const save=async pub=>{
  const raw=$('evVal').value;if(raw==='')return toast(scale==='lettres'?'Choisissez une lettre':'Indiquez une note');
  const row={attempt_id:t.id,evaluator_id:ME.id,scale,comment:$('evCom').value.trim(),score:scale==='sur20'?Math.max(0,Math.min(20,+String(raw).replace(',','.'))):null,letter:scale==='lettres'?raw:null,published_at:pub===true?(ev?.published_at||new Date().toISOString()):pub===false?null:(ev?.published_at||null)};
  const {error}=await sb.from('evaluations').upsert(row);if(error)return toast(errMsg(error));
  await sb.from('activity').insert({actor_id:ME.id,kind:row.published_at?'evaluation_publiee':'evaluation_brouillon',course_id:a.course_id,target_type:'attempt',target_id:t.id});
  if(pub===true&&!ev?.published_at&&a.notify_eval)await sb.functions.invoke('notify',{body:{kind:'evaluation',attempt_ids:[t.id]}});
  toast(row.published_at?'Évaluation publiée':'Évaluation enregistrée en brouillon');route();
 };
 if($('evSave'))$('evSave').onclick=()=>save(null);
 if($('evPub'))$('evPub').onclick=()=>save(true);
 if($('evUnpub'))$('evUnpub').onclick=()=>save(false);
 if($('evRet'))$('evRet').onclick=async()=>{const {error}=await sb.rpc('set_retained',{p_attempt:t.id});if(error)return toast(errMsg(error));toast('Tentative retenue pour l’évaluation');route();};
 if($('evReopen'))$('evReopen').onclick=async()=>{if(!confirm('Rouvrir cette tentative ? L’élève pourra de nouveau la modifier puis la rendre. Une évaluation en brouillon sera supprimée.'))return;const {error}=await sb.rpc('reopen_attempt',{p_attempt:t.id});if(error)return toast(errMsg(error));toast('Tentative rouverte');route();};
 if($('anAdd'))$('anAdd').onclick=async()=>{const body=$('anBody').value.trim();if(!body)return;const key=$('anAnc').value;const {error}=await sb.from('annotations').insert({attempt_id:t.id,author_id:ME.id,anchor:key?{key}:{},body});if(error)return toast(errMsg(error));route();};
 el.querySelectorAll('[data-adel]').forEach(b=>b.onclick=async()=>{await sb.from('annotations').delete().eq('id',b.dataset.adel);route();});
 if($('anAnc')&&inst&&inst.focus)$('anAnc').onchange=e=>{inst.focus(e.target.value);const t=document.querySelector(`[data-anchor="${CSS.escape(e.target.value)}"]`);if(t)t.scrollIntoView({behavior:'smooth',block:'center'});};
};

// ---------------- classes et élèves ----------------
TEACH.tabClasses=async function(el,c){
 const cls=await courseClasses(c.id);
 const portal=(await q(sb.from('classes').select('*').eq('source','portail').order('year',{ascending:false}).order('name'))).filter(x=>!cls.some(k=>k.id===x.id));
 el.innerHTML=`<div class="grid2"><div class="panel"><h3 style="margin-top:0">Rattacher une classe du portail</h3>${portal.length?`<div class="row"><select id="clPortal" class="grow">${portal.map(x=>`<option value="${x.id}">${esc(x.name)} (${x.year}-${x.year+1}${x.semestre?', '+esc(x.semestre):''})</option>`).join('')}</select><button type="button" id="clAttach">Rattacher</button></div>`:'<p class="note">Aucune autre classe du portail (elles arrivent avec la synchronisation de l’administrateur).</p>'}</div>
 <div class="panel"><h3 style="margin-top:0">Créer une classe</h3><p class="note">Pour des élèves hors portail (invitation ou code d’inscription).</p><div class="row"><input id="clName" class="grow" placeholder="ex. Auditeurs libres 2026"><button type="button" id="clCreate">Créer</button></div></div></div>
 <div id="clList">${cls.length?'':'<p class="note">Aucune classe rattachée.</p>'}</div>`;
 if($('clAttach'))$('clAttach').onclick=async()=>{const {error}=await sb.from('course_classes').insert({course_id:c.id,class_id:$('clPortal').value});if(error)return toast(errMsg(error));toast('Classe rattachée');route();};
 $('clCreate').onclick=async()=>{const name=$('clName').value.trim();if(!name)return toast('Indiquez un nom');const {data,error}=await sb.from('classes').insert({name,year:c.year,source:'cours',owner_course:c.id}).select().single();if(error)return toast(errMsg(error));
  const r=await sb.from('course_classes').insert({course_id:c.id,class_id:data.id});if(r.error)return toast(errMsg(r.error));toast('Classe créée');route();};
 for(const k of cls){const box=document.createElement('div');box.className='panel';$('clList').appendChild(box);await TEACH.classBox(box,k,c);}
};
TEACH.classBox=async function(box,k,c){
 const [enr,inv,links,pend]=await Promise.all([
  q(sb.from('enrollments').select('status, joined_at, student_id, profiles(id, full_name, email, etablissement, last_seen, is_test)').eq('class_id',k.id)),
  q(sb.from('invitations').select('*').eq('class_id',k.id).is('used_at',null).order('created_at',{ascending:false})),
  q(sb.from('signup_links').select('*').eq('class_id',k.id).order('created_at',{ascending:false})),
  k.source==='portail'?q(sb.from('roster_classes').select('email, roster(full_name, gone)').eq('class_id',k.id)):[]]);
 const known=new Set(enr.map(e=>e.profiles?.email));
 const waiting=pend.filter(p=>!known.has(p.email));
 const act=enr.filter(e=>e.status==='actif'),av=enr.filter(e=>e.status==='a_valider'),ret=enr.filter(e=>e.status==='retire');
 const base=location.origin+location.pathname;
 box.innerHTML=`<div class="row" style="margin:0"><h3 style="margin:0" class="grow">${esc(k.name)} <small class="note" style="font-family:'Public Sans';font-size:14px">${k.source==='portail'?'classe du portail':'classe du cours'} · ${act.length} élève${act.length>1?'s':''} inscrit${act.length>1?'s':''}${waiting.length?' · '+waiting.length+' pas encore connecté'+(waiting.length>1?'s':''):''}</small></h3><button type="button" class="link" data-detach>${k.source==='cours'?'Supprimer la classe':'Détacher du cours'}</button></div>
 ${av.length?`<div class="banner"><b>${av.length} inscription${av.length>1?'s':''} à valider</b><table class="tbl"><tbody>${av.map(e=>`<tr><td>${esc(e.profiles?.full_name||'')}</td><td>${esc(e.profiles?.email||'')}</td><td>${esc(e.profiles?.etablissement||'')}</td><td style="white-space:nowrap"><button type="button" data-acc="${e.student_id}">Accepter</button> <button type="button" class="link" data-ref="${e.student_id}">Refuser</button></td></tr>`).join('')}</tbody></table>${av.length>1?'<button type="button" data-accall>Tout accepter</button>':''}</div>`:''}
 <details><summary>Élèves (${act.length})</summary><table class="tbl"><thead><tr><th>Nom</th><th>Adresse</th><th>Établissement</th><th>Vu</th><th></th></tr></thead><tbody>${act.map(e=>`<tr><td>${esc(e.profiles?.full_name||'')}${e.profiles?.is_test?' <span class="tag">test</span>':''}</td><td>${esc(e.profiles?.email||'')}</td><td>${esc(e.profiles?.etablissement||'')}</td><td class="note">${ago(e.profiles?.last_seen)}</td><td>${k.source==='cours'?`<button type="button" class="link" data-rm="${e.student_id}">Retirer</button>`:''}</td></tr>`).join('')}${waiting.map(p=>`<tr class="note"><td>${esc(p.roster?.full_name||'')}</td><td>${esc(p.email)}</td><td>EDM</td><td>jamais connecté·e</td><td></td></tr>`).join('')}${ret.map(e=>`<tr class="note"><td><s>${esc(e.profiles?.full_name||'')}</s></td><td>${esc(e.profiles?.email||'')}</td><td>retiré·e</td><td></td><td><button type="button" class="link" data-back="${e.student_id}">Réinscrire</button></td></tr>`).join('')}</tbody></table></details>
 <details><summary>Inviter des élèves par courriel</summary><p class="note">Une adresse par ligne (ou séparées par des virgules). Chaque personne reçoit un lien valable 7 jours ; elle choisit son mot de passe et rejoint directement la classe. Les personnes qui ont déjà un compte sont inscrites et prévenues.</p><textarea data-inv rows="3" placeholder="prenom.nom@exemple.fr"></textarea><div class="row"><button type="button" class="pri" data-invgo>Envoyer les invitations</button></div>
 ${inv.length?`<table class="tbl"><thead><tr><th>Invitation en attente</th><th>Envoyée</th><th>Expire</th><th></th></tr></thead><tbody>${inv.map(i=>`<tr><td>${esc(i.email)}</td><td class="note">${i.mailed_at?fmtD(i.mailed_at):'non'}</td><td class="note">${fmtD(i.expires_at)}</td><td style="white-space:nowrap"><button type="button" class="link" data-resend="${i.id}">Renvoyer</button><button type="button" class="link" data-idel="${i.id}">Annuler</button></td></tr>`).join('')}</tbody></table>`:''}</details>
 <details><summary>Codes d’inscription (${links.filter(l=>!l.revoked).length} actif${links.filter(l=>!l.revoked).length>1?'s':''})</summary><p class="note">La personne ouvre le lien ou saisit le code, crée son compte, confirme son adresse, puis attend votre validation (si l’option est cochée).</p>
 <div class="grid3"><div><label class="f">Expire le</label><input type="date" data-lexp value="${new Date(Date.now()+14*86400000).toISOString().slice(0,10)}"></div><div><label class="f">Utilisations au plus</label><input type="number" min="1" data-lmax value="40"></div><div><label class="f">&nbsp;</label><label class="row" style="margin:0"><input type="checkbox" data-lappr checked> validation par l’enseignant·e</label></div></div><div class="row"><button type="button" data-lnew>Créer un code</button></div>
 ${links.length?`<table class="tbl"><thead><tr><th>Code</th><th>Lien</th><th>Utilisations</th><th>Expire</th><th></th></tr></thead><tbody>${links.map(l=>`<tr class="${l.revoked?'note':''}"><td><b>${esc(l.code)}</b></td><td><code style="font-size:13px">${esc(base)}#inscription-${esc(l.code)}</code> <button type="button" class="link" data-copy="${esc(base)}#inscription-${esc(l.code)}">copier</button></td><td>${l.uses}${l.max_uses?' / '+l.max_uses:''}</td><td class="note">${l.expires_at?fmtD(l.expires_at):'jamais'}</td><td>${l.revoked?'révoqué':`<button type="button" class="link" data-lrev="${esc(l.code)}">Révoquer</button>`}</td></tr>`).join('')}</tbody></table>`:''}</details>`;
 const $b=s=>box.querySelector(s);
 $b('[data-detach]').onclick=async()=>{if(!confirm(k.source==='cours'?`Supprimer la classe « ${k.name} » et ses inscriptions ?`:`Détacher la classe « ${k.name} » de ce cours ?`))return;
  const {error}=k.source==='cours'?await sb.from('classes').delete().eq('id',k.id):await sb.from('course_classes').delete().eq('course_id',c.id).eq('class_id',k.id);if(error)return toast(errMsg(error));route();};
 const accept=async ids=>{const {error}=await sb.from('enrollments').update({status:'actif'}).eq('class_id',k.id).in('student_id',ids);if(error)return toast(errMsg(error));
  await sb.from('activity').insert({actor_id:ME.id,kind:'inscription_acceptee',course_id:c.id,target_type:'class',target_id:k.id,detail:{eleves:ids}});
  const r=await sb.functions.invoke('notify',{body:{kind:'inscription_acceptee',class_id:k.id,student_ids:ids}});toast('Inscription acceptée'+(r.data?.sent?' ; élève prévenu·e':''));route();};
 box.querySelectorAll('[data-acc]').forEach(b=>b.onclick=()=>accept([b.dataset.acc]));
 if($b('[data-accall]'))$b('[data-accall]').onclick=()=>accept(av.map(e=>e.student_id));
 box.querySelectorAll('[data-ref]').forEach(b=>b.onclick=async()=>{if(!confirm('Refuser cette inscription ?'))return;await sb.from('enrollments').delete().eq('class_id',k.id).eq('student_id',b.dataset.ref);route();});
 box.querySelectorAll('[data-rm]').forEach(b=>b.onclick=async()=>{await sb.from('enrollments').update({status:'retire'}).eq('class_id',k.id).eq('student_id',b.dataset.rm);route();});
 box.querySelectorAll('[data-back]').forEach(b=>b.onclick=async()=>{await sb.from('enrollments').update({status:'actif'}).eq('class_id',k.id).eq('student_id',b.dataset.back);route();});
 $b('[data-invgo]').onclick=async()=>{const emails=[...new Set($b('[data-inv]').value.split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).filter(x=>/^\S+@\S+\.\S+$/.test(x)))];if(!emails.length)return toast('Aucune adresse valable');
  const {data,error}=await sb.from('invitations').insert(emails.map(email=>({email,role:'etudiant',class_id:k.id,invited_by:ME.id}))).select('id');if(error)return toast(errMsg(error));
  const r=await sb.functions.invoke('notify',{body:{kind:'invitations',ids:data.map(x=>x.id)}});toast(r.data?.note?`Invitations créées, mais non envoyées : ${r.data.note}`:`${r.data?.sent||0} invitation${(r.data?.sent||0)>1?'s':''} envoyée${(r.data?.sent||0)>1?'s':''}`,6000);route();};
 box.querySelectorAll('[data-resend]').forEach(b=>b.onclick=async()=>{await sb.from('invitations').update({expires_at:new Date(Date.now()+7*86400000).toISOString()}).eq('id',b.dataset.resend);const r=await sb.functions.invoke('notify',{body:{kind:'invitations',ids:[b.dataset.resend]}});toast(r.data?.sent?'Invitation renvoyée':(r.data?.note||'Envoi impossible'));});
 box.querySelectorAll('[data-idel]').forEach(b=>b.onclick=async()=>{await sb.from('invitations').delete().eq('id',b.dataset.idel);route();});
 $b('[data-lnew]').onclick=async()=>{const exp=$b('[data-lexp]').value;const {error}=await sb.from('signup_links').insert({code:randCode(),class_id:k.id,created_by:ME.id,expires_at:exp?new Date(exp+'T23:59:59').toISOString():null,max_uses:+$b('[data-lmax]').value||null,needs_approval:$b('[data-lappr]').checked});if(error)return toast(errMsg(error));route();};
 box.querySelectorAll('[data-lrev]').forEach(b=>b.onclick=async()=>{await sb.from('signup_links').update({revoked:true}).eq('code',b.dataset.lrev);route();});
 box.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>navigator.clipboard?.writeText(b.dataset.copy).then(()=>toast('Lien copié')));
};

// ---------------- enseignants du cours ----------------
TEACH.tabTeachers=async function(el,c){
 const [ct,dir]=await Promise.all([q(sb.from('course_teachers').select('role, teacher_id, profiles(full_name, email)').eq('course_id',c.id)),q(sb.rpc('teacher_directory'))]);
 const ids=new Set(ct.map(r=>r.teacher_id));
 el.innerHTML=`<p class="note">Les co-enseignants ont les mêmes droits que le propriétaire du cours, sauf sa suppression.</p><table class="tbl"><tbody>${ct.map(r=>`<tr><td><b>${esc(r.profiles?.full_name||'')}</b></td><td>${esc(r.profiles?.email||'')}</td><td>${r.role==='proprietaire'?'propriétaire':'co-enseignant·e'}</td><td>${r.role==='co'?`<button type="button" class="link" data-rm="${r.teacher_id}">Retirer</button>`:''}</td></tr>`).join('')}</tbody></table>
 <div class="row"><select id="tAdd" class="grow"><option value="">Ajouter un·e co-enseignant·e…</option>${dir.filter(d=>!ids.has(d.id)).map(d=>`<option value="${d.id}">${esc(d.full_name||d.email)} (${esc(d.email)})</option>`).join('')}</select><button type="button" id="tAddGo">Ajouter</button></div>
 <p class="note">Un·e enseignant·e qui n’apparaît pas dans la liste doit d’abord avoir un compte : enseignants du portail après leur première connexion, vacataires sur invitation de l’administrateur.</p>`;
 $('tAddGo').onclick=async()=>{const id=$('tAdd').value;if(!id)return;const {error}=await sb.from('course_teachers').insert({course_id:c.id,teacher_id:id,role:'co'});if(error)return toast(errMsg(error));route();};
 el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=async()=>{await sb.from('course_teachers').delete().eq('course_id',c.id).eq('teacher_id',b.dataset.rm);route();});
};

// ---------------- réglages du cours ----------------
TEACH.tabSettings=async function(el,c){
 el.innerHTML=`<div class="panel"><div class="grid3"><div><label class="f" for="csT">Titre</label><input id="csT" value="${esc(c.title)}"></div><div><label class="f" for="csY">Année (rentrée)</label><input id="csY" type="number" value="${c.year}"></div><div><label class="f" for="csD">Description</label><input id="csD" value="${esc(c.description)}"></div></div><div class="row"><button type="button" class="pri" id="csSave">Enregistrer</button></div></div>
 <div class="panel"><h3 style="margin-top:0">${c.archived?'Cours archivé':'Archiver le cours'}</h3><p class="note">${c.archived?'Les tentatives restent consultables en lecture seule.':'En fin d’année : les tentatives restent en base et passent en lecture seule ; les élèves ne voient plus les exercices dans leur liste.'}</p><div class="row"><button type="button" id="csArch">${c.archived?'Désarchiver':'Archiver'}</button><button type="button" id="csExport">Exporter les tentatives (JSON par élève)</button></div></div>
 ${c.owner_id===ME.id||ME.role==='admin'?`<div class="panel"><h3 style="margin-top:0">Supprimer le cours</h3><p class="note">Supprime définitivement le cours, ses affectations et toutes les tentatives des élèves.</p><button type="button" class="danger" id="csDel">Supprimer le cours</button></div>`:''}`;
 $('csSave').onclick=async()=>{const {error}=await sb.from('courses').update({title:$('csT').value.trim()||c.title,year:+$('csY').value||c.year,description:$('csD').value.trim()}).eq('id',c.id);toast(error?errMsg(error):'Enregistré');if(!error)route();};
 $('csArch').onclick=async()=>{const {error}=await sb.from('courses').update({archived:!c.archived}).eq('id',c.id);if(error)return toast(errMsg(error));await sb.from('activity').insert({actor_id:ME.id,kind:c.archived?'cours_desarchive':'cours_archive',course_id:c.id});route();};
 $('csExport').onclick=async()=>{toast('Préparation de l’export…');const D=await boardData(c);const out={cours:c,exporte_le:new Date().toISOString(),eleves:[]};
  for(const s of D.studs){const e={eleve:{nom:s.full_name,email:s.email,etablissement:s.etablissement},affectations:[]};
   for(const a of D.as){if(!D.concerned(a,s))continue;const x=D.cell(a,s);const mod=await loadModule(a.type_code).catch(()=>null);const ts=[];for(const t of x.list){ts.push({numero:t.number,statut:t.status,retenue:t.is_retained,rendue_le:t.submitted_at,evaluation:t.evaluations,contenu:mod?await mod.load(sb,t.id):null});}e.affectations.push({titre:a.title,type:a.type_code,tentatives:ts});}
   out.eleves.push(e);}
  const b=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const l=document.createElement('a');l.href=u;l.download=`exercices-${c.title.replace(/[^\w-]+/g,'_')}.json`;l.click();URL.revokeObjectURL(u);};
 if($('csDel'))$('csDel').onclick=async()=>{if(prompt(`Pour confirmer la suppression définitive, tapez le titre du cours : ${c.title}`)!==c.title)return;const {error}=await sb.from('courses').delete().eq('id',c.id);if(error)return toast(errMsg(error));location.hash='#cours';};
};

// =========================================================
// Administration
// =========================================================
const ADMIN={};
const MAIL_KINDS={invitation:'Invitation (nouveau compte)',invitation_compte:'Invitation (compte existant)',portail:'Accès des inscrits du portail',nouvel_exercice:'Nouvel exercice',relance:'Relance',rappel_echeance:'Rappel d’échéance (J-2)',evaluation:'Évaluation publiée',inscription_acceptee:'Inscription acceptée',inscription_a_valider:'Inscription à valider (aux enseignants)'};
ADMIN.page=async function(main,tab){
 tab=tab||'comptes';
 const TABS=[['comptes','Comptes'],['portail','Portail'],['catalogue','Catalogue'],['journal','Journal'],['ia','Aide IA'],['courriels','Courriels'],['retours','Retours']];
 main.innerHTML=`<h1>Administration</h1><nav class="tabs" role="tablist">${TABS.map(([k,l])=>`<a class="tab" role="tab" href="#admin-${k}" aria-selected="${tab===k}" style="text-decoration:none">${l}</a>`).join('')}</nav><div id="atab"></div>`;
 const el=$('atab');
 await (ADMIN[tab]||ADMIN.comptes)(el);
};
ADMIN.comptes=async function(el){
 const ps=await q(sb.from('profiles').select('*').order('created_at',{ascending:false}));
 let f='';
 const draw=()=>{const L=ps.filter(p=>!f||(p.full_name+' '+p.email+' '+p.etablissement).toLowerCase().includes(f));
  $('acT').innerHTML=`<table class="tbl"><thead><tr><th>Nom</th><th>Adresse</th><th>Rôle</th><th>Actif</th><th>Origine</th><th title="Compte de test : signalé et exclu des taux de rendu et des synthèses">Test</th><th>Budget IA ($)</th><th>Vu</th></tr></thead><tbody>${L.map(p=>`<tr><td>${esc(p.full_name)}<br><span class="note">${esc(p.etablissement)}</span></td><td>${esc(p.email)}</td><td><select data-role="${p.id}" ${p.id===ME.id?'disabled':''}>${['etudiant','enseignant','admin'].map(r=>`<option value="${r}" ${p.role===r?'selected':''}>${{etudiant:'élève',enseignant:'enseignant·e',admin:'admin'}[r]}</option>`).join('')}</select></td><td><input type="checkbox" data-act="${p.id}" ${p.active?'checked':''} ${p.id===ME.id?'disabled':''}></td><td class="note">${p.source}</td><td><input type="checkbox" data-test="${p.id}" ${p.is_test?'checked':''} aria-label="Compte de test"></td><td><input type="number" step="0.5" min="0" data-bud="${p.id}" value="${p.ai_budget_usd}" style="width:6em"></td><td class="note">${ago(p.last_seen)}</td></tr>`).join('')}</tbody></table>`;
  $('acT').querySelectorAll('[data-role]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('profiles').update({role:s.value}).eq('id',s.dataset.role);toast(error?errMsg(error):'Rôle modifié');await sb.from('activity').insert({actor_id:ME.id,kind:'role_modifie',target_type:'profile',target_id:s.dataset.role,detail:{role:s.value}});});
  $('acT').querySelectorAll('[data-act]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('profiles').update({active:s.checked}).eq('id',s.dataset.act);toast(error?errMsg(error):s.checked?'Compte activé':'Compte désactivé');await sb.from('activity').insert({actor_id:ME.id,kind:s.checked?'compte_active':'compte_desactive',target_type:'profile',target_id:s.dataset.act});});
  $('acT').querySelectorAll('[data-test]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('profiles').update({is_test:s.checked}).eq('id',s.dataset.test);toast(error?errMsg(error):s.checked?'Marqué comme compte de test':'Compte de test retiré');const x=ps.find(p=>p.id===s.dataset.test);if(x&&!error)x.is_test=s.checked;});
  $('acT').querySelectorAll('[data-bud]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('profiles').update({ai_budget_usd:+s.value||0}).eq('id',s.dataset.bud);toast(error?errMsg(error):'Budget modifié');});};
 el.innerHTML=`<div class="panel"><h3 style="margin-top:0">Inviter un·e enseignant·e (vacataire) ou un·e admin</h3><div class="row"><input id="acInv" class="grow" type="email" placeholder="adresse"><select id="acInvR"><option value="enseignant">enseignant·e</option><option value="admin">admin</option></select><button type="button" id="acInvGo">Inviter</button></div></div>
 <p class="note">Compte élève de test : invitez une adresse « plus » (ex. manuel.experience+eleve@gmail.com) dans une classe, créez le compte depuis le courriel reçu, puis cochez « Test » ci-dessous. Il reste visible dans les cours, signalé « test », mais n’entre pas dans les taux de rendu ni dans les synthèses.</p>
 <div class="row"><input id="acF" class="grow" placeholder="Rechercher un nom, une adresse, un établissement"><span class="note">${ps.length} comptes</span></div><div class="scroll" id="acT"></div>`;
 $('acF').oninput=e=>{f=e.target.value.toLowerCase();draw();};
 $('acInvGo').onclick=async()=>{const email=$('acInv').value.trim().toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))return toast('Adresse invalide');
  const {data,error}=await sb.from('invitations').insert({email,role:$('acInvR').value,invited_by:ME.id}).select('id').single();if(error)return toast(errMsg(error));
  const r=await sb.functions.invoke('notify',{body:{kind:'invitations',ids:[data.id]}});toast(r.data?.sent?'Invitation envoyée':'Invitation créée'+(r.data?.note?' ('+r.data.note+')':''),5000);$('acInv').value='';};
 draw();
};
ADMIN.portail=async function(el){
 const [st,last,ro,ps,rc]=await Promise.all([q(sb.from('app_settings').select('value').eq('key','sync').maybeSingle()),q(sb.from('app_settings').select('value').eq('key','sync_last').maybeSingle()),
  q(sb.from('roster').select('*').order('full_name')),q(sb.from('profiles').select('id, email, active')),q(sb.from('roster_classes').select('email, classes(name)'))]);
 const s=st?.value||{},L=last?.value;
 const acc={};ps.forEach(p=>acc[p.email]=p);
 const cl={};rc.forEach(r=>(cl[r.email]=cl[r.email]||[]).push(r.classes?.name));
 const noAcc=ro.filter(r=>!acc[r.email]&&!r.gone);
 const goneActive=ro.filter(r=>r.gone&&acc[r.email]?.active);
 el.innerHTML=`<div class="panel"><h3 style="margin-top:0">Synchronisation avec le Portail EDM</h3><p class="note">Lecture directe de la base du portail (vue en lecture seule) : inscrits, rôles, promotions et classes. Aucun compte n’est créé ; personne n’est supprimé.</p>
 <p>${L?`Dernière synchronisation : <b>${fmtDT(L.at)}</b> (${esc(L.by)}) · ${L.personnes} personnes, ${L.classes} classes, ${L.nouveaux} nouveaux, ${L.inscriptions_ajoutees} inscriptions ajoutées${L.sortis?.length?`, <b>${L.sortis.length} sorti${L.sortis.length>1?'s':''} du portail</b>`:''}.`:'Jamais synchronisé.'}</p>
 <div class="row"><button type="button" class="pri" id="syGo">Synchroniser maintenant</button><label class="row" style="margin:0"><input type="checkbox" id="syAuto" ${s.auto!==false?'checked':''}> chaque nuit</label><label class="row" style="margin:0"><input type="checkbox" id="syInv" ${s.invite_new?'checked':''}> envoyer un courriel d’accès aux nouveaux inscrits</label></div></div>
 ${goneActive.length?`<div class="banner"><b>${goneActive.length} personne${goneActive.length>1?'s':''} sortie${goneActive.length>1?'s':''} du portail avec un compte actif</b> : à vous de décider de les désactiver.<table class="tbl"><tbody>${goneActive.map(r=>`<tr><td>${esc(r.full_name)}</td><td>${esc(r.email)}</td><td><button type="button" data-off="${acc[r.email].id}">Désactiver</button></td></tr>`).join('')}</tbody></table></div>`:''}
 <div class="row"><h3 class="grow" style="margin:0">Inscrits connus (${ro.length})</h3>${noAcc.length?`<button type="button" id="syMail">Envoyer le courriel d’accès aux ${noAcc.length} inscrits sans compte</button>`:''}</div>
 <div class="scroll"><table class="tbl"><thead><tr><th>Nom</th><th>Adresse</th><th>Rôle</th><th>Promotion</th><th>Classes</th><th>Compte</th></tr></thead><tbody>${ro.map(r=>`<tr class="${r.gone?'note':''}"><td>${esc(r.full_name)}${r.gone?' <span class="tag">sorti du portail</span>':''}</td><td>${esc(r.email)}</td><td>${r.role==='etudiant'?'élève':r.role}</td><td>${esc(r.promotion||'')}</td><td>${esc((cl[r.email]||[]).join(', '))}</td><td>${acc[r.email]?(acc[r.email].active?'actif':'désactivé'):'<span class="note">pas encore</span>'}</td></tr>`).join('')}</tbody></table></div>`;
 $('syGo').onclick=async()=>{$('syGo').disabled=true;$('syGo').textContent='Synchronisation…';const {data,error}=await sb.functions.invoke('sync-portail',{body:{}});
  if(error){const j=await error.context?.json?.().catch(()=>null);toast('Échec : '+(j?.error||errMsg(error)),8000);$('syGo').disabled=false;$('syGo').textContent='Synchroniser maintenant';return;}
  toast(`${data.personnes} personnes, ${data.classes} classes synchronisées`);route();};
 const saveS=async()=>{await sb.from('app_settings').upsert({key:'sync',value:{auto:$('syAuto').checked,invite_new:$('syInv').checked},updated_at:new Date().toISOString()});toast('Réglage enregistré');};
 $('syAuto').onchange=saveS;$('syInv').onchange=saveS;
 if($('syMail'))$('syMail').onclick=async()=>{if(!confirm(`Envoyer le courriel d’accès à ${noAcc.length} personnes ?`))return;const {data}=await sb.functions.invoke('notify',{body:{kind:'portail',emails:noAcc.map(r=>r.email)}});toast(data?.note||`${data?.sent||0} courriels envoyés`,6000);};
 el.querySelectorAll('[data-off]').forEach(b=>b.onclick=async()=>{await sb.from('profiles').update({active:false}).eq('id',b.dataset.off);route();});
};
ADMIN.catalogue=async function(el){
 TYPES=null;const T=await types();
 const af=await q(sb.from('app_settings').select('value').eq('key','affichage').maybeSingle()).catch(()=>null);const AF=af?.value||{};
 el.innerHTML=`<div class="card" style="margin-bottom:18px"><h3>Affichage des modules Clé et Atelier</h3><label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="afMod" style="width:20px;height:20px" ${AF.modulateurs?'checked':''}> Afficher les modulateurs (accès, gradient d’autorité : questions 9 et 10)</label><p class="note">Masqués par défaut. Ils ne changent pas l’agencement calculé ; le réglage vaut pour tous les élèves et enseignants, dès le prochain chargement de la page. Les réponses déjà données restent enregistrées.</p></div><p class="note">Chaque type d’exercice est un module autonome (fichier modules/&lt;code&gt;.js, tables ex_&lt;code&gt;_*, vue ex_&lt;code&gt;_summary). Un type retiré reste lisible dans les tentatives existantes mais ne peut plus être affecté.</p><table class="tbl"><thead><tr><th>Code</th><th>Nom</th><th>Version</th><th>Description</th><th>Statut</th></tr></thead><tbody>${Object.values(T).map(t=>`<tr><td><code>${esc(t.code)}</code></td><td><b>${esc(t.name)}</b></td><td>${t.version}</td><td class="note">${esc(t.description)}</td><td><select data-st="${t.code}">${['brouillon','actif','retire'].map(s=>`<option value="${s}" ${t.status===s?'selected':''}>${s==='retire'?'retiré':s}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`;
 $('afMod').onchange=async e=>{const v={...AF,modulateurs:e.target.checked};const {error}=await sb.from('app_settings').upsert({key:'affichage',value:v,updated_at:new Date().toISOString()});if(!error){Object.assign(AF,v);window.STC.OPTS.modulateurs=v.modulateurs;}toast(error?errMsg(error):(v.modulateurs?'Modulateurs affichés':'Modulateurs masqués'));};
 el.querySelectorAll('[data-st]').forEach(s=>s.onchange=async()=>{const {error}=await sb.from('exercise_types').update({status:s.value}).eq('code',s.dataset.st);TYPES=null;toast(error?errMsg(error):'Statut modifié');});
};
ADMIN.journal=async function(el){
 const [acts,ps]=await Promise.all([q(sb.from('activity').select('*').order('created_at',{ascending:false}).limit(300)),q(sb.from('profiles').select('id, full_name, email'))]);
 const nm={};ps.forEach(p=>nm[p.id]=p.full_name||p.email);
 el.innerHTML=`<p class="note">Les 300 dernières actions notables (connexions et créations de compte, ouvertures et rendus de tentatives, évaluations, synchronisations, invitations).</p><div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Qui</th><th>Action</th><th>Détail</th></tr></thead><tbody>${acts.map(a=>`<tr><td class="note" style="white-space:nowrap">${fmtDT(a.created_at)}</td><td>${esc(nm[a.actor_id]||(a.actor_id?'?':'système'))}</td><td>${esc(a.kind.replace(/_/g,' '))}</td><td class="note"><code style="font-size:12.5px">${esc(JSON.stringify(a.detail)).slice(0,220)}</code></td></tr>`).join('')}</tbody></table></div>`;
};
ADMIN.ia=async function(el){
 const y=yearNow();const [u,ps]=await Promise.all([q(sb.from('ai_usage').select('*').gte('created_at',new Date(y,8,1).toISOString())),q(sb.from('profiles').select('id, full_name, email, ai_budget_usd'))]);
 const agg={};u.forEach(r=>{const a=agg[r.user_id]||(agg[r.user_id]={n:0,cost:0});a.n++;a.cost+=+r.cost_usd;});
 const tot=u.reduce((s,r)=>s+ +r.cost_usd,0);
 el.innerHTML=`<p>Année ${y}-${y+1} : <b>${u.length}</b> appels, <b>${tot.toFixed(3)} $</b>.</p><table class="tbl"><thead><tr><th>Utilisateur</th><th>Appels</th><th>Coût ($)</th><th>Budget ($)</th></tr></thead><tbody>${ps.filter(p=>agg[p.id]).sort((a,b)=>agg[b.id].cost-agg[a.id].cost).map(p=>`<tr><td>${esc(p.full_name||p.email)}</td><td>${agg[p.id].n}</td><td>${agg[p.id].cost.toFixed(3)}</td><td>${p.ai_budget_usd}</td></tr>`).join('')||'<tr><td colspan="4" class="note">Aucun appel.</td></tr>'}</tbody></table>`;
};
ADMIN.courriels=async function(el){
 const st=await q(sb.from('app_settings').select('value').eq('key','mail_templates').maybeSingle());const v=st?.value||{};
 el.innerHTML=`<p class="note">Laissez un champ vide pour garder le texte par défaut. Variables : {classe}, {cours}, {enseignant}, {titre}, {echeance}, {echeance_phrase}, {message}, {personne}. Tous les courriels partent de noreply@design-mutation.org ; une réponse est dirigée vers l’enseignant·e.</p>${Object.entries(MAIL_KINDS).map(([k,l])=>`<details class="panel"><summary><b>${l}</b>${v[k]&&(v[k].subject||v[k].body)?' <span class="tag">personnalisé</span>':''}</summary><label class="f">Objet</label><input data-k="${k}" data-f="subject" value="${esc(v[k]?.subject||'')}"><label class="f">Texte</label><textarea data-k="${k}" data-f="body" rows="5">${esc(v[k]?.body||'')}</textarea><label class="f">Libellé du bouton</label><input data-k="${k}" data-f="button" value="${esc(v[k]?.button||'')}"></details>`).join('')}<div class="row"><button type="button" class="pri" id="mtSave">Enregistrer les modèles</button></div>`;
 $('mtSave').onclick=async()=>{const out={};el.querySelectorAll('[data-k]').forEach(i=>{if(i.value.trim()){(out[i.dataset.k]=out[i.dataset.k]||{})[i.dataset.f]=i.value.trim();}});const {error}=await sb.from('app_settings').upsert({key:'mail_templates',value:out,updated_at:new Date().toISOString()});toast(error?errMsg(error):'Modèles enregistrés');};
};
ADMIN.retours=async function(el){
 const [f,ps]=await Promise.all([q(sb.from('app_feedback').select('*').order('created_at',{ascending:false}).limit(200)),q(sb.from('profiles').select('id, full_name, email'))]);
 const nm={};ps.forEach(p=>nm[p.id]=p.full_name||p.email);
 el.innerHTML=f.length?`<table class="tbl"><thead><tr><th>Date</th><th>Qui</th><th>Message</th><th>Contexte</th></tr></thead><tbody>${f.map(r=>`<tr><td class="note" style="white-space:nowrap">${fmtDT(r.created_at)}</td><td>${esc(nm[r.user_id]||'')}</td><td style="white-space:pre-wrap">${esc(r.body)}</td><td class="note">${esc(r.context?.page||'')} · ${esc(r.context?.role||'')}</td></tr>`).join('')}</tbody></table>`:'<p class="note">Aucun retour.</p>';
};
