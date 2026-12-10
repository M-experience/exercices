// Exercices : socle (connexion, navigation, parcours de l'élève, moteur des tentatives).
// Le socle ne connaît aucun exercice en particulier : chaque type est un module chargé depuis modules/<code>.js
// qui s'enregistre par EX.register(code, module) et respecte le contrat (blank, load, save, mount, anchors, classSynthesis).
'use strict';
const CFG=window.EXERCICES_CONFIG||{};
const sb=supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,detectSessionInUrl:true,flowType:'pkce'}});
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtD=d=>d?new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'}):'';
const fmtDT=d=>d?new Date(d).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
const ago=d=>{if(!d)return '';const s=(Date.now()-new Date(d))/1000;if(s<90)return 'à l’instant';if(s<3600)return 'il y a '+Math.round(s/60)+' min';if(s<86400)return 'il y a '+Math.round(s/3600)+' h';return fmtD(d);};
const yearNow=()=>{const d=new Date();return d.getMonth()>=8?d.getFullYear():d.getFullYear()-1;};
let toastT;function toast(t,ms=3500){const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,ms);}
function errMsg(e){const m=(e&&(e.message||e.error_description||e.error))||String(e);return m.replace(/^.*?exception: /i,'');}
async function q(p){const r=await p;if(r.error)throw r.error;return r.data;}

// ---------------- registre des modules ----------------
const MODS={},MODLOAD={};
window.EX={register(code,m){MODS[code]=m;}};
function loadModule(code){
 if(MODS[code])return Promise.resolve(MODS[code]);
 if(!/^[a-z][a-z0-9_]{1,30}$/.test(code))return Promise.reject(new Error('Type inconnu'));
 return MODLOAD[code]||(MODLOAD[code]=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='modules/'+code+'.js?v='+(CFG.version||'1');s.onload=()=>MODS[code]?ok(MODS[code]):ko(new Error('Module '+code+' invalide'));s.onerror=()=>ko(new Error('Module '+code+' introuvable'));document.head.appendChild(s);}));
}

// ---------------- état ----------------
let ME=null,BOOTED=false,PREVIEW=false,VIEW='';   // VIEW : '' (rôle réel), 'enseignant' (admin vu comme enseignant), 'eleve' (aperçu élève)
let WS=null;            // espace de travail ouvert (tentative en cours)
let TYPES=null;
const role=()=>ME?(PREVIEW?'etudiant':(ME.role==='admin'&&VIEW==='enseignant'?'enseignant':ME.role)):null;
const isTeacher=()=>ME&&(ME.role==='enseignant'||ME.role==='admin');
async function types(){if(!TYPES){const d=await q(sb.from('exercise_types').select('*').order('position'));TYPES={};d.forEach(t=>TYPES[t.code]=t);}return TYPES;}

// statut d'un élève sur une affectation, à partir de ses tentatives
function statusOf(a,atts,now=Date.now(),due){
 const list=(atts||[]).filter(t=>!t.preview);
 const eff=due!==undefined?due:a.due_at;
 if(list.some(t=>t.status==='evaluee'))return {k:'evalue',l:'évalué'};
 if(list.some(t=>t.status==='rendue'))return {k:'rendu',l:'rendu'};
 if(eff&&new Date(eff)<now)return {k:'retard',l:'en retard'};
 if(list.some(t=>t.status==='en_cours'))return {k:'encours',l:'en cours'};
 return {k:'afaire',l:'à faire'};
}
const pill=s=>`<span class="pill st-${s.k}">${s.l}</span>`;
const ATT_ST={en_cours:{k:'encours',l:'en cours'},rendue:{k:'rendu',l:'rendue'},evaluee:{k:'evalue',l:'évaluée'},abandonnee:{k:'abandon',l:'abandonnée'}};
const gradeTxt=ev=>!ev?'':ev.scale==='lettres'?ev.letter:(String(ev.score).replace('.',',')+' / 20');

// ---------------- connexion ----------------
const redirect=()=>location.origin+location.pathname;
function loginMsg(t,kind=''){$('loginMsg').innerHTML=t?`<div class="banner ${kind}">${t}</div>`:'';}
function show(v){['vLoading','vLogin','vApp'].forEach(x=>$(x).hidden=x!==v);}
$('btnGoogle').onclick=async()=>{const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect(),queryParams:{prompt:'select_account'}}});if(error)loginMsg(esc(error.message),'err');};
$('btnMagic').onclick=async()=>{const email=$('mlEmail').value.trim().toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))return loginMsg('Indiquez votre adresse électronique.','err');
 $('btnMagic').disabled=true;const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:redirect(),shouldCreateUser:true}});$('btnMagic').disabled=false;
 loginMsg(error?esc(errMsg(error)):`Un lien de connexion vient d’être envoyé à <b>${esc(email)}</b>. Il est valable une heure et ne sert qu’une fois.`,error?'err':'ok');};
$('btnLogin').onclick=async()=>{const email=$('lgEmail').value.trim(),password=$('lgPass').value;if(!email||!password)return loginMsg('Indiquez votre adresse et votre mot de passe.','err');
 const {error}=await sb.auth.signInWithPassword({email,password});if(error)loginMsg(/invalid/i.test(error.message)?'Adresse ou mot de passe incorrect.':/confirm/i.test(error.message)?'Confirmez d’abord votre adresse avec le lien reçu par courriel.':esc(error.message),'err');};
$('btnForgot').onclick=async()=>{const email=$('lgEmail').value.trim();if(!email)return loginMsg('Indiquez votre adresse, puis cliquez à nouveau sur « Mot de passe oublié ».','err');
 const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:redirect()});loginMsg(error?esc(error.message):'Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé (valable une heure).',error?'err':'ok');};
$('btnNewPass').onclick=async()=>{const a=$('np1').value,b=$('np2').value;if(a.length<10)return loginMsg('Le mot de passe doit compter au moins 10 caractères.','err');if(a!==b)return loginMsg('Les deux saisies diffèrent.','err');
 const {error}=await sb.auth.updateUser({password:a});if(error)return loginMsg(/weak|pwned|leak/i.test(error.message)?'Ce mot de passe figure dans des fuites connues : choisissez-en un autre.':esc(error.message),'err');$('newPassBox').hidden=true;toast('Mot de passe enregistré');boot(true);};
$('btnLogout').onclick=async()=>{await flushWS();if(ME&&ME.is_test&&homeSession())return goHome();await sb.auth.signOut({scope:'local'});try{localStorage.removeItem('exHome');sessionStorage.removeItem('exView');}catch(e){}location.hash='';location.reload();};

// inscription par code de classe : #inscription-EX7K2Q
function signupCode(){try{return localStorage.getItem('exSignup')||'';}catch(e){return '';}}
async function showSignup(code){
 const info=await sb.rpc('signup_link_info',{p_code:code});
 const box=$('signupBox');box.hidden=false;$('loginCols').hidden=true;
 if(!info.data){box.innerHTML=`<h2 style="margin-top:0">Code d’inscription</h2><div class="banner err">Ce code (${esc(code)}) n’est pas ou plus valable. Demandez un nouveau code à votre enseignant·e.</div><button type="button" class="link" onclick="location.hash='';location.reload()">Retour à la connexion</button>`;return;}
 box.innerHTML=`<h2 style="margin-top:0">Rejoindre la classe ${esc(info.data.classe)}</h2><p class="note">${info.data.cours?'Cours : '+esc(info.data.cours)+'. ':''}Créez votre compte : vous confirmerez votre adresse par courriel, puis l’enseignant·e validera votre inscription.</p>
 <div class="grid2"><div><label class="f" for="suName">Prénom et nom</label><input id="suName" autocomplete="name"></div><div><label class="f" for="suEtab">Établissement</label><input id="suEtab" placeholder="ex. Université de Nantes"></div>
 <div><label class="f" for="suEmail">Adresse électronique</label><input id="suEmail" type="email" autocomplete="email"></div><div><label class="f" for="suPass">Mot de passe (10 caractères au moins)</label><input id="suPass" type="password" autocomplete="new-password"></div></div>
 <p class="note">Vos données servent uniquement au suivi de vos exercices par vos enseignants (nom, adresse, classe, travaux). <a href="confidentialite.html">En savoir plus</a>.</p>
 <div class="row"><button type="button" class="pri" id="suGo">Créer mon compte</button><span class="note">Déjà un compte ? <button type="button" class="link" id="suLogin">Se connecter</button> : l’inscription dans la classe se fera à la connexion.</span></div>`;
 $('suLogin').onclick=()=>{box.hidden=true;$('loginCols').hidden=false;};
 $('suGo').onclick=async()=>{
  const full_name=$('suName').value.trim(),etablissement=$('suEtab').value.trim(),email=$('suEmail').value.trim().toLowerCase(),password=$('suPass').value;
  if(full_name.length<2||!/^\S+@\S+\.\S+$/.test(email))return loginMsg('Indiquez votre nom et votre adresse.','err');
  if(password.length<10)return loginMsg('Le mot de passe doit compter au moins 10 caractères.','err');
  $('suGo').disabled=true;
  const {data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:redirect(),data:{full_name,etablissement,signup_code:code}}});
  $('suGo').disabled=false;
  if(error)return loginMsg(/weak|pwned|leak/i.test(error.message)?'Ce mot de passe figure dans des fuites connues : choisissez-en un autre.':/registered|exists/i.test(error.message)?'Un compte existe déjà pour cette adresse : connectez-vous, l’inscription dans la classe se fera à la connexion.':esc(error.message),'err');
  if(data.session){boot(true);return;}
  box.innerHTML=`<h2 style="margin-top:0">Vérifiez votre messagerie</h2><p>Un courriel de confirmation vient d’être envoyé à <b>${esc(email)}</b>. Cliquez sur le lien qu’il contient (valable 24 heures) : vous serez alors connecté·e et inscrit·e dans la classe, en attente de validation.</p>`;
 };
}

// invitation nominative : #invitation-<jeton>
async function showInvite(token){
 const {data:info}=await sb.rpc('invitation_info',{p_token:token});
 const box=$('inviteBox');box.hidden=false;$('loginCols').hidden=true;
 if(!info){box.innerHTML=`<h2 style="margin-top:0">Invitation</h2><div class="banner err">Ce lien d’invitation n’est plus valable (il l’est 7 jours, et ne sert qu’une fois). Demandez-en un nouveau à votre enseignant·e, ou connectez-vous si votre compte existe déjà.</div><button type="button" class="link" id="ivBack">Se connecter</button>`;$('ivBack').onclick=()=>{box.hidden=true;$('loginCols').hidden=false;history.replaceState(null,'',location.pathname);};return;}
 if(info.existe){box.innerHTML=`<h2 style="margin-top:0">Invitation${info.classe?' dans la classe '+esc(info.classe):''}</h2><p>Un compte existe déjà pour <b>${esc(info.email)}</b> : connectez-vous, l’invitation sera prise en compte automatiquement.</p>`;$('loginCols').hidden=false;try{localStorage.setItem('exInvite',token);}catch(e){}return;}
 box.innerHTML=`<h2 style="margin-top:0">Invitation${info.classe?' dans la classe '+esc(info.classe):''}</h2><p class="note">Créez votre accès pour <b>${esc(info.email)}</b>. Vous choisissez vous-même votre mot de passe ; il ne vous sera jamais envoyé par courriel.</p>
 <div class="grid2"><div><label class="f" for="ivName">Prénom et nom</label><input id="ivName" autocomplete="name"></div><div><label class="f" for="ivEtab">Établissement</label><input id="ivEtab"></div>
 <div><label class="f" for="ivPass">Mot de passe (10 caractères au moins)</label><input id="ivPass" type="password" autocomplete="new-password"></div><div><label class="f" for="ivPass2">Confirmation</label><input id="ivPass2" type="password" autocomplete="new-password"></div></div>
 <p class="note">Vos données servent uniquement au suivi de vos exercices. <a href="confidentialite.html">En savoir plus</a>.</p>
 <div class="row"><button type="button" class="pri" id="ivGo">Créer mon accès</button></div>`;
 $('ivGo').onclick=async()=>{
  const p=$('ivPass').value;if(p.length<10)return loginMsg('Le mot de passe doit compter au moins 10 caractères.','err');if(p!==$('ivPass2').value)return loginMsg('Les deux saisies diffèrent.','err');
  $('ivGo').disabled=true;
  const {data,error}=await sb.functions.invoke('accept-invite',{body:{token,password:p,full_name:$('ivName').value,etablissement:$('ivEtab').value}});
  let msg=error?(await error.context?.json?.().catch(()=>null))?.error||errMsg(error):data?.error;
  if(msg){$('ivGo').disabled=false;return loginMsg(esc(msg),'err');}
  const r=await sb.auth.signInWithPassword({email:data.email,password:p});
  if(r.error){$('ivGo').disabled=false;return loginMsg(esc(r.error.message),'err');}
  history.replaceState(null,'',location.pathname);boot(true);
 };
}

// ---------------- démarrage ----------------
async function boot(force){
 if(BOOTED&&!force)return;
 const {data:{session}}=await sb.auth.getSession();
 const h=location.hash;
 const mi=h.match(/^#inscription-([A-Za-z0-9-]{4,20})$/);if(mi){try{localStorage.setItem('exSignup',mi[1].toUpperCase());}catch(e){}}
 const mv=h.match(/^#invitation-([a-f0-9]{20,64})$/);
 if(!session){
  show('vLogin');
  if(mv)return showInvite(mv[1]);
  if(mi)return showSignup(mi[1].toUpperCase());
  return;
 }
 BOOTED=true;
 let me=await q(sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle()).catch(()=>null);
 if(!me){await new Promise(r=>setTimeout(r,800));me=await q(sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle()).catch(()=>null);}
 // code d'inscription ou invitation en attente
 const code=signupCode()||session.user.user_metadata?.signup_code;
 if(code&&me){const {data:r}=await sb.rpc('claim_signup',{p_code:code});try{localStorage.removeItem('exSignup');}catch(e){}
  if(r==='a_valider'){sb.functions.invoke('notify',{body:{kind:'inscription_a_valider'}}).catch(()=>{});toast('Inscription enregistrée : elle attend la validation de l’enseignant·e.',6000);}
  else if(r==='ok')toast('Vous êtes inscrit·e dans la classe.');
  else if(r==='lien_invalide')toast('Le code d’inscription n’est plus valable.',6000);
  me=await q(sb.from('profiles').select('*').eq('id',session.user.id).single());}
 let inv=null;try{inv=localStorage.getItem('exInvite');}catch(e){}
 if(mv)inv=mv[1];
 if(inv&&me){const {data:r}=await sb.rpc('accept_invitation',{p_token:inv});try{localStorage.removeItem('exInvite');}catch(e){}
  if(r==='ok'){toast('Invitation acceptée.');me=await q(sb.from('profiles').select('*').eq('id',session.user.id).single());}
  else if(r==='autre_adresse')toast('Cette invitation est adressée à une autre adresse que celle de votre compte.',7000);
  if(mv)history.replaceState(null,'',location.pathname);}
 ME=me;
 if(!ME||!ME.active){
  show('vLogin');$('loginCols').hidden=true;
  loginMsg(`<b>Votre compte (${esc(session.user.email)}) n’est pas encore ouvert dans Exercices.</b><br>Si vous êtes à l’EDM, connectez-vous avec votre adresse @ecole-edm.fr (bouton Google ou lien par courriel) : votre compte s’ouvre aussitôt. Sinon, demandez à votre enseignant·e une invitation ou un code d’inscription. <button type="button" class="link" onclick="sb.auth.signOut().then(()=>location.reload())">Se déconnecter</button>`);
  return;
 }
 const af=await q(sb.from('app_settings').select('value').eq('key','affichage').maybeSingle()).catch(()=>null);
 if(window.STC)window.STC.OPTS.modulateurs=!!af?.value?.modulateurs;
 try{VIEW=sessionStorage.getItem('exView')||'';}catch(e){}
 if(!isTeacher()||(VIEW==='enseignant'&&ME.role!=='admin'))VIEW='';
 PREVIEW=VIEW==='eleve';
 $('whoName').textContent=(ME.full_name||ME.email)+(ME.is_test?' (test)':'');
 show('vApp');
 sb.from('profiles').update({last_seen:new Date().toISOString()}).eq('id',ME.id).then(()=>{});
 route();
}
sb.auth.onAuthStateChange((ev)=>{
 if(ev==='PASSWORD_RECOVERY'){show('vLogin');$('loginCols').hidden=true;$('newPassBox').hidden=false;return;}
 if(ev==='SIGNED_IN'&&!BOOTED)setTimeout(()=>boot(),0);
});
window.addEventListener('hashchange',()=>{if(ME)route();});

// ---------------- navigation ----------------
function navFor(){
 const r=role();
 const L=[['#','Mes exercices']];
 if(r!=='etudiant')L.splice(0,1,['#cours','Mes cours']);
 if(r==='admin')L.push(['#admin','Administration']);
 return L;
}
function setNav(cur){
 $('nav').innerHTML=navFor().map(([h,l])=>`<a href="${h}" ${cur===h?'aria-current="page"':''}>${l}</a>`).join('');
 $('btnPreview').hidden=!PREVIEW&&!(ME.is_test&&homeSession());
 $('btnPreview').textContent=ME.is_test&&homeSession()?'Revenir à mon compte':'Quitter l’aperçu';
}
$('btnPreview').onclick=()=>{if(ME.is_test&&homeSession())return goHome();setView('');};
let ROUTE_ID=0;
async function route(){
 const my=++ROUTE_ID;
 await flushWS();closeWS();
 if(my!==ROUTE_ID)return;
 const h=location.hash.replace(/^#/,'');
 const main=$('main');main.innerHTML='<p class="note">Chargement…</p>';
 const m=h.match(/^([a-z]+)(?:-(.+))?$/)||[];
 const page=m[1]||'',arg=m[2]||'';
 const r=role();
 setNav(page===''?(r==='etudiant'?'#':'#cours'):page==='admin'?'#admin':['cours','affectation','eleve'].includes(page)?'#cours':'#');
 try{
  if(page===''||page==='accueil'){if(r==='etudiant')await studentHome(main);else{location.replace('#cours');}}
  else if(page==='exercice')await exercisePage(main,arg);
  else if(page==='tentative')await attemptPage(main,arg);
  else if(page==='comparer')await comparePage(main,arg);
  else if(page==='profil')await profilePage(main);
  else if(page==='cours'&&isTeacher()&&!PREVIEW)await (arg?TEACH.course(main,arg):TEACH.courses(main));
  else if(page==='affectation'&&isTeacher())await TEACH.assignment(main,arg);
  else if(page==='eleve'&&isTeacher())await TEACH.student(main,arg);
  else if(page==='admin'&&role()==='admin')await ADMIN.page(main,arg);
  else if(page==='invitation'||page==='inscription'){location.replace('#');}
  else main.innerHTML='<p>Page introuvable. <a href="#">Retour à l’accueil</a></p>';
 }catch(e){if(my!==ROUTE_ID)return;console.error(e);main.innerHTML=`<div class="banner err">Erreur : ${esc(errMsg(e))}</div><p><a href="#">Retour à l’accueil</a></p>`;}
 window.scrollTo(0,0);
}

// ---------------- élève : accueil ----------------
async function studentHome(main){
 const [as,atts,ovs,courses]=await Promise.all([
  (PREVIEW?q(sb.from('assignments').select('*, courses(title, archived)').order('position')):q(sb.from('assignments').select('*, courses(title, archived)').eq('published',true).order('position'))),
  q(sb.from('attempts').select('id, assignment_id, status, number, updated_at, submitted_at, preview').eq('student_id',ME.id).eq('preview',false)),
  q(sb.from('assignment_overrides').select('*').eq('student_id',ME.id)),
  q(sb.from('courses').select('id, title, archived'))]);
 const pend=await q(sb.from('enrollments').select('status, classes(name)').eq('student_id',ME.id).eq('status','a_valider'));
 const by={};atts.forEach(t=>(by[t.assignment_id]=by[t.assignment_id]||[]).push(t));
 const ov={};ovs.forEach(o=>ov[o.assignment_id]=o);
 const now=Date.now();
 const done=new Set(as.filter(a=>(by[a.id]||[]).some(t=>['rendue','evaluee'].includes(t.status))).map(a=>a.id));
 const items=as.filter(a=>!a.courses?.archived).map(a=>{const due=ov[a.id]?.due_at||a.due_at;const st=statusOf(a,by[a.id],now,due);const locked=(a.prerequisite_id&&!done.has(a.prerequisite_id))||(a.opens_at&&new Date(a.opens_at)>now);return {a,due,st,locked,n:(by[a.id]||[]).filter(t=>t.status!=='abandonnee').length};});
 const rank=x=>x.st.k==='retard'?0:x.st.k==='encours'||x.st.k==='afaire'?1:x.st.k==='rendu'?2:3;
 items.sort((x,y)=>rank(x)-rank(y)||(x.due?new Date(x.due):Infinity)-(y.due?new Date(y.due):Infinity)||x.a.position-y.a.position);
 const card=x=>{const a=x.a,soon=x.due&&new Date(x.due)-now<3*86400000&&new Date(x.due)>now;return `<a class="card" href="#exercice-${a.id}"><span class="meta">${esc(a.courses?.title||'')}</span><h3>${esc(a.title)}</h3><div class="row" style="margin:0">${a.published?'':'<span class="pill st-avalider">brouillon, invisible pour les élèves</span>'}${x.locked?'<span class="pill st-verrou">verrouillé</span>':pill(x.st)}${x.n?`<span class="meta">${x.n} tentative${x.n>1?'s':''}</span>`:''}</div><span class="meta">${x.due?(soon?'<b style="color:var(--err)">À rendre '+fmtDT(x.due)+'</b>':'À rendre '+fmtDT(x.due)):'Sans échéance'}</span></a>`;};
 const todo=items.filter(x=>!['rendu','evalue'].includes(x.st.k)),fin=items.filter(x=>['rendu','evalue'].includes(x.st.k));
 main.innerHTML=`<h1>Mes exercices</h1>${PREVIEW?'<div class="banner">Aperçu élève avec votre propre compte : vous voyez les exercices de vos cours comme un élève, brouillons compris ; vos essais ne comptent pas dans l’avancement. Pour voir exactement ce que voit un élève, ouvrez un compte élève de test depuis le menu en haut à droite.</div>':''}${ME.is_test?`<div class="banner ok">Vous êtes connecté·e comme <b>${esc(ME.full_name)}</b>, compte élève de test. Vous voyez exactement ce que voient les élèves de ses classes (exercices publiés seulement).${homeSession()?' Bouton « Revenir à mon compte » en haut.':''}</div>`:''}${pend.length?`<div class="banner">Inscription en attente de validation : ${pend.map(p=>esc(p.classes?.name)).join(', ')}.</div>`:''}
 ${items.length?'':`<p class="note">Aucun exercice pour le moment. Vos enseignants vous en affecteront dans vos cours${courses.length?' ('+courses.map(c=>esc(c.title)).join(', ')+')':''}.</p>`}
 ${todo.length?`<h2>À faire</h2><div class="cards">${todo.map(card).join('')}</div>`:''}${fin.length?`<h2>Rendus</h2><div class="cards">${fin.map(card).join('')}</div>`:''}`;
}

// ---------------- élève : page d'un exercice ----------------
async function exercisePage(main,aid){
 const a=await q(sb.from('assignments').select('*, courses(id, title, archived)').eq('id',aid).maybeSingle());
 if(!a){main.innerHTML='<div class="banner err">Exercice introuvable ou non disponible.</div>';return;}
 if(isTeacher()&&!PREVIEW){location.replace('#affectation-'+aid);return;}
 const T=await types();const ty=T[a.type_code]||{name:a.type_code};
 const [atts,ov,pre]=await Promise.all([
  q(sb.from('attempts').select('*, evaluations(*)').eq('assignment_id',aid).eq('student_id',ME.id).order('number',{ascending:false})),
  q(sb.from('assignment_overrides').select('*').eq('assignment_id',aid).eq('student_id',ME.id).maybeSingle()),
  a.prerequisite_id?q(sb.from('assignments').select('id,title').eq('id',a.prerequisite_id).maybeSingle()):null]);
 const mine=atts.filter(t=>!!t.preview===PREVIEW);
 const due=ov?.due_at||a.due_at,now=Date.now();
 const sumsBy=await summaries(a.type_code,mine.map(t=>t.id));
 const counted=mine.filter(t=>t.status!=='abandonnee').length;
 const maxA=a.max_attempts?a.max_attempts+(ov?.extra_attempts||0):null;
 const open=mine.find(t=>t.status==='en_cours');
 const closed=a.courses?.archived||(a.opens_at&&new Date(a.opens_at)>now)||(due&&new Date(due)<now&&a.late_policy==='lecture');
 let preOk=true;if(a.prerequisite_id&&!PREVIEW){const p=await q(sb.from('attempts').select('id').eq('assignment_id',a.prerequisite_id).eq('student_id',ME.id).in('status',['rendue','evaluee']).limit(1));preOk=p.length>0;}
 const canNew=!closed&&preOk&&(PREVIEW||maxA===null||counted<maxA||!!open);
 const last=mine.find(t=>t.status!=='abandonnee');
 main.innerHTML=`<p class="crumb"><a href="#">Mes exercices</a> · ${esc(a.courses?.title||'')}</p><h1>${esc(a.title)}</h1>
 <p class="note">${esc(ty.name)} · ${due?'À rendre '+fmtDT(due)+(new Date(due)<now?' (échéance passée'+(a.late_policy==='signale'?' : un rendu sera signalé en retard)':')'):'')+'':'Sans échéance'}${maxA?` · ${counted} / ${maxA} tentative${maxA>1?'s':''}`:''}</p>
 ${!a.published?'<div class="banner">Brouillon : cet exercice n’est pas encore visible pour les élèves. Publiez-le depuis l’onglet Affectations du cours.</div>':''}
 ${a.instructions?`<div class="consigne">${esc(a.instructions)}</div>`:''}
 ${!preOk?`<div class="banner">Cet exercice se débloque quand vous aurez rendu « ${esc(pre?.title||'l’exercice préalable')} ».</div>`:''}
 ${a.opens_at&&new Date(a.opens_at)>now?`<div class="banner">Ouverture le ${fmtDT(a.opens_at)}.</div>`:''}
 <div class="row" style="margin:16px 0">${open?`<a class="pri" href="#tentative-${open.id}" style="text-decoration:none"><button type="button" class="pri">Continuer la tentative ${open.number}</button></a>`:''}
 ${canNew?`<button type="button" ${open?'':'class="pri"'} id="btnNew">Nouvelle tentative</button>`:''}
 ${!canNew&&!open&&maxA&&counted>=maxA?'<span class="note">Nombre maximal de tentatives atteint.</span>':''}</div>
 <div id="newBox" class="panel" hidden><h3 style="margin-top:0">Nouvelle tentative</h3>${open?`<p class="banner">Votre tentative ${open.number} est encore en cours : elle sera marquée abandonnée (elle reste consultable).</p>`:''}
 <label class="row"><input type="radio" name="nf" value="zero" checked> Repartir de zéro</label>${last?`<label class="row"><input type="radio" name="nf" value="copy"> Partir d’une copie de ma tentative ${last.number}</label>`:''}
 <div class="row"><button type="button" class="pri" id="btnNewGo">Commencer</button><button type="button" id="btnNewNo">Annuler</button></div></div>
 <h2>Mes tentatives</h2>${mine.length?`<div class="scroll"><table class="tbl"><thead><tr><th>N°</th><th>Statut</th><th>Commencée</th><th>Rendue</th><th>Résultat</th><th>Évaluation</th></tr></thead><tbody>${mine.map(t=>{const s=sumsBy[t.id]||{};const ev=Array.isArray(t.evaluations)?t.evaluations[0]:t.evaluations;return `<tr class="click" data-go="#tentative-${t.id}"><td>${t.number}${t.is_retained?' <span class="tag" title="Tentative retenue pour l’évaluation">retenue</span>':''}</td><td>${pill(ATT_ST[t.status])}${t.late?' <span class="pill st-retard">en retard</span>':''}</td><td>${fmtDT(t.started_at)}</td><td>${fmtDT(t.submitted_at)}</td><td>${esc(s.headline||'')}<div class="prog" title="${s.progress||0} %"><i style="width:${s.progress||0}%"></i></div></td><td>${ev&&ev.published_at?'<b>'+esc(gradeTxt(ev))+'</b>'+(ev.comment?'<br><span class="note">'+esc(ev.comment.slice(0,140))+(ev.comment.length>140?'…':'')+'</span>':''):''}</td></tr>`;}).join('')}</tbody></table></div>${mine.filter(t=>t.status!=='abandonnee').length>1?`<p><a href="#comparer-${a.id}">Comparer deux tentatives côte à côte</a></p>`:''}`:'<p class="note">Aucune tentative pour le moment.</p>'}`;
 main.querySelectorAll('[data-go]').forEach(tr=>tr.onclick=()=>location.hash=tr.dataset.go);
 if($('btnNew'))$('btnNew').onclick=()=>{$('newBox').hidden=false;$('btnNew').hidden=true;};
 if($('btnNewNo'))$('btnNewNo').onclick=()=>{$('newBox').hidden=true;$('btnNew').hidden=false;};
 if($('btnNewGo'))$('btnNewGo').onclick=async()=>{
  const copy=main.querySelector('input[name=nf]:checked')?.value==='copy'&&last?last.id:null;
  $('btnNewGo').disabled=true;
  const {data,error}=await sb.rpc('start_attempt',{p_assignment:aid,p_copy_from:copy,p_preview:PREVIEW});
  if(error){$('btnNewGo').disabled=false;return toast(errMsg(error),6000);}
  location.hash='#tentative-'+data.id;
 };
}

// résumés fournis par le module (vue ex_<code>_summary)
async function summaries(code,ids){
 const out={};if(!ids.length)return out;
 for(let i=0;i<ids.length;i+=150){const d=await q(sb.from('ex_'+code+'_summary').select('*').in('attempt_id',ids.slice(i,i+150))).catch(()=>[]);d.forEach(r=>out[r.attempt_id]=r);}
 return out;
}

// ---------------- tentative : espace de travail ou lecture ----------------
async function attemptPage(main,id){
 const t=await q(sb.from('attempts').select('*, assignments(*, courses(id,title,archived))').eq('id',id).maybeSingle());
 if(!t){main.innerHTML='<div class="banner err">Tentative introuvable.</div>';return;}
 const a=t.assignments,T=await types(),ty=T[a.type_code]||{name:a.type_code};
 const mod=await loadModule(a.type_code);
 const own=t.student_id===ME.id;
 const teacherView=!own&&isTeacher();
 const [ev,annots,student,ov]=await Promise.all([
  q(sb.from('evaluations').select('*').eq('attempt_id',id).maybeSingle()),
  q(sb.from('annotations').select('*').eq('attempt_id',id).order('created_at')).catch(()=>[]),
  own?ME:q(sb.from('profiles').select('id, full_name, email, etablissement').eq('id',t.student_id).maybeSingle()),
  q(sb.from('assignment_overrides').select('*').eq('assignment_id',a.id).eq('student_id',t.student_id).maybeSingle())]);
 const due=ov?.due_at||a.due_at;
 const writable=own&&t.status==='en_cours'&&!a.courses?.archived&&(t.preview||a.late_policy==='signale'||!due||new Date(due)>Date.now());
 // état : serveur, tampon local, ou copie de la tentative d'origine
 let state=await mod.load(sb,id);
 let local=null;try{local=JSON.parse(localStorage.getItem('ex-att-'+id)||'null');}catch(e){}
 let fromLocal=false;
 if(writable&&local&&!local.synced&&local.t>Date.parse(t.updated_at)){state=local.state;fromLocal=true;}
 if(!state&&t.copied_from){state=await mod.load(sb,t.copied_from);if(state&&a.type_code==='composites')state.tasks.forEach(x=>x.id=crypto.randomUUID());fromLocal=!!state;}
 if(!state)state=mod.blank(a.settings||{});
 const back=teacherView?`<a href="#cours-${a.course_id}">${esc(a.courses?.title||'')}</a> · <a href="#affectation-${a.id}">${esc(a.title)}</a>`:`<a href="#">Mes exercices</a> · <a href="#exercice-${a.id}">${esc(a.title)}</a>`;
 const evPub=ev&&ev.published_at;
 main.innerHTML=`<p class="crumb">${back}</p><h1>${esc(a.title)} <small class="note" style="font-family:'Public Sans';font-size:16px">tentative ${t.number}${t.preview?' (aperçu)':''}</small></h1>
 ${teacherView?`<p class="note">${esc(student?.full_name||'')} · ${esc(student?.email||'')}${student?.etablissement?' · '+esc(student.etablissement):''}</p>`:''}
 <div class="savebar"><span>${pill(ATT_ST[t.status])}${t.late?' <span class="pill st-retard">rendue en retard</span>':''}</span>${writable?`<span class="savest" id="saveSt">${fromLocal?'Enregistré sur cet appareil':'Enregistré'}</span><span class="grow"></span><button type="button" class="pri" id="btnSubmit">Rendre la tentative</button>`:`<span class="note">${own?(t.status==='en_cours'?'Lecture seule : l’échéance est passée.':'Lecture seule.'):'Lecture seule.'}</span><span class="grow"></span>`}
 ${!writable&&own&&t.status!=='abandonnee'?`<a href="#exercice-${a.id}">Retour à l’exercice</a>`:''}</div>
 ${a.instructions&&own?`<details ${t.number===1&&writable?'open':''}><summary>Consigne</summary><div class="consigne">${esc(a.instructions)}</div></details>`:''}
 ${own&&evPub?evalHTML(ev,annots,mod.anchors(state)):''}
 ${teacherView?'<div id="evalPanel"></div>':''}
 <div id="modRoot" style="margin-top:12px"></div>`;
 const ctx={state,settings:a.settings||{},readonly:!writable,attempt:t,
  onChange:s=>{if(WS)WS.change(s);},
  askClaude:(a.settings||{}).aide_claude?((prompt,task)=>askClaude(id,prompt,task)):null};
 const inst=mod.mount($('modRoot'),ctx)||{};
 if(writable){openWS(t,mod,state,inst);if(fromLocal)WS.change(state);}
 else WS={inst,ro:true};
 markAnnotations(annots);
 if($('btnSubmit'))$('btnSubmit').onclick=async()=>{
  if(!confirm('Rendre cette tentative ? Vous ne pourrez plus la modifier ; vous pourrez en ouvrir une nouvelle si l’exercice le permet.'))return;
  $('btnSubmit').disabled=true;
  await flushWS(true);
  if(WS&&WS.dirty){$('btnSubmit').disabled=false;return toast('Enregistrement impossible : vérifiez votre connexion, puis réessayez.',6000);}
  const {error}=await sb.rpc('submit_attempt',{p_attempt:id});
  if(error){$('btnSubmit').disabled=false;return toast(errMsg(error),6000);}
  try{localStorage.removeItem('ex-att-'+id);}catch(e){}
  closeWS();toast('Tentative rendue.');location.hash=t.preview?'#tentative-'+id:'#exercice-'+a.id;if(t.preview)route();
 };
 if(teacherView)TEACH.evalPanel($('evalPanel'),t,a,ev,annots,mod.anchors(state),inst);
}
function evalHTML(ev,annots,anch){
 const lab={};(anch||[]).forEach(x=>lab[x.key]=x.label);
 return `<div class="evalbox"><p class="lab" style="margin:0">Évaluation de l’enseignant·e</p><p class="big">${esc(gradeTxt(ev))}</p>${ev.comment?`<p style="white-space:pre-wrap">${esc(ev.comment)}</p>`:''}${annots.length?`<h4>Remarques sur votre travail</h4>${annots.map(n=>`<div class="annot"><b>${esc(lab[n.anchor?.key]||'Remarque')}</b> : ${esc(n.body)}</div>`).join('')}`:''}</div>`;
}
function markAnnotations(annots){(annots||[]).forEach(n=>{const k=n.anchor?.key;if(!k)return;document.querySelectorAll(`[data-anchor="${CSS.escape(k)}"]`).forEach(e=>{e.classList.add('annotated');e.title='Remarque : '+n.body;});});}

async function askClaude(attemptId,prompt,task){
 const {data,error}=await sb.functions.invoke('claude',{body:{attempt_id:attemptId,task:task||'aide',model:'claude-sonnet-5-5',max_tokens:2000,messages:[{role:'user',content:prompt}]}});
 if(error){const j=await error.context?.json?.().catch(()=>null);throw new Error(j?.error?.message||errMsg(error));}
 return (data.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim();
}

// ---------------- moteur d'enregistrement (tampon local, reprise, arbitrage par la date) ----------------
function openWS(t,mod,state,inst){
 WS={t,mod,state,inst,dirty:false,saving:false,timer:null,last:t.updated_at,retry:null,
  change(s){this.state=s;this.dirty=true;try{localStorage.setItem('ex-att-'+t.id,JSON.stringify({state:s,t:Date.now(),synced:false}));}catch(e){}setSt('Modifié…');clearTimeout(this.timer);this.timer=setTimeout(()=>flushWS(),2500);}};
 WS.onOnline=()=>flushWS();WS.onVis=()=>{if(document.visibilityState==='hidden')flushWS();};
 window.addEventListener('online',WS.onOnline);document.addEventListener('visibilitychange',WS.onVis);
 WS.retry=setInterval(()=>{if(WS&&WS.dirty)flushWS();},15000);
}
function setSt(t,cls){const e=$('saveSt');if(e){e.textContent=t;e.className='savest '+(cls||'');}}
async function flushWS(){
 const w=WS;if(!w||w.ro||!w.dirty||w.saving)return;
 if(!navigator.onLine){setSt('Enregistré sur cet appareil','warn');return;}
 w.saving=true;setSt('Enregistrement…');
 try{
  const cur=await q(sb.from('attempts').select('updated_at,status').eq('id',w.t.id).single());
  if(cur.status!=='en_cours'){w.dirty=false;setSt('Cette tentative a été rendue ou close ailleurs : vos dernières modifications ne sont pas enregistrées.','warn');return;}
  const other=Date.parse(cur.updated_at)>Date.parse(w.last)+1500;
  await w.mod.save(sb,w.t.id,w.state,w.t.assignments?.settings||{});
  const {data:ts,error}=await sb.rpc('touch_attempt',{p_attempt:w.t.id});if(error)throw error;
  w.last=ts;w.dirty=false;
  try{localStorage.setItem('ex-att-'+w.t.id,JSON.stringify({state:w.state,t:Date.now(),synced:true}));}catch(e){}
  setSt(other?'Enregistré (une version enregistrée depuis un autre appareil a été remplacée par celle-ci, plus récente)':'Enregistré',other?'warn':'ok');
 }catch(e){console.warn(e);setSt('Enregistré sur cet appareil','warn');}
 finally{w.saving=false;}
}
function closeWS(){if(!WS)return;if(WS.inst&&WS.inst.destroy)WS.inst.destroy();if(WS.retry)clearInterval(WS.retry);if(WS.onOnline)window.removeEventListener('online',WS.onOnline);if(WS.onVis)document.removeEventListener('visibilitychange',WS.onVis);clearTimeout(WS.timer);WS=null;}
window.addEventListener('beforeunload',e=>{if(WS&&WS.dirty){flushWS();e.preventDefault();}});

// ---------------- comparaison de deux tentatives ----------------
async function comparePage(main,arg){
 const [aid,sidArg]=arg.split('~');
 const a=await q(sb.from('assignments').select('*').eq('id',aid).single());
 const mod=await loadModule(a.type_code);
 const sid=sidArg||ME.id;
 const atts=await q(sb.from('attempts').select('id,number,status').eq('assignment_id',aid).eq('student_id',sid).neq('status','abandonnee').order('number'));
 if(atts.length<2){main.innerHTML='<p>Il faut au moins deux tentatives pour comparer.</p>';return;}
 const opt=sel=>atts.map(t=>`<option value="${t.id}" ${t.id===sel?'selected':''}>Tentative ${t.number}</option>`).join('');
 main.innerHTML=`<p class="crumb"><a href="#exercice-${a.id}">${esc(a.title)}</a></p><h1>Comparer deux tentatives</h1><div class="cmp"><div><select id="cmpA">${opt(atts[atts.length-2].id)}</select><div id="cmpAv"></div></div><div><select id="cmpB">${opt(atts[atts.length-1].id)}</select><div id="cmpBv"></div></div></div>`;
 const draw=async(sel,box)=>{const s=await mod.load(sb,$(sel).value)||mod.blank(a.settings||{});mod.mount($(box),{state:s,settings:a.settings||{},readonly:true,onChange:()=>{}});};
 $('cmpA').onchange=()=>draw('cmpA','cmpAv');$('cmpB').onchange=()=>draw('cmpB','cmpBv');
 await draw('cmpA','cmpAv');await draw('cmpB','cmpBv');
}

// ---------------- mon compte ----------------
async function profilePage(main){
 main.innerHTML=`<h1>Mon compte</h1><div class="panel"><div class="grid2"><div><label class="f" for="pfName">Prénom et nom</label><input id="pfName" value="${esc(ME.full_name)}"></div><div><label class="f">Adresse</label><input value="${esc(ME.email)}" disabled></div><div><label class="f" for="pfEtab">Établissement</label><input id="pfEtab" value="${esc(ME.etablissement)}"></div><div><label class="f">Rôle</label><input value="${esc({etudiant:'élève',enseignant:'enseignant·e',admin:'administrateur·rice'}[ME.role])}" disabled></div></div><div class="row"><button type="button" class="pri" id="pfSave">Enregistrer</button></div></div>
 ${isTeacher()?`<div class="panel"><h3 style="margin-top:0">Aperçu élève</h3><p class="note">Voir l’application comme un élève, dans vos cours (les tentatives faites en aperçu ne comptent pas).</p><button type="button" id="pfPreview">Passer en aperçu élève</button></div>`:''}
 <div class="panel"><h3 style="margin-top:0">Mot de passe</h3><p class="note">Facultatif pour les comptes de l’EDM (connexion Google ou par lien).</p><div class="grid2"><div><label class="f" for="pfP1">Nouveau mot de passe (10 caractères au moins)</label><input id="pfP1" type="password" autocomplete="new-password"></div><div><label class="f" for="pfP2">Confirmation</label><input id="pfP2" type="password" autocomplete="new-password"></div></div><div class="row"><button type="button" id="pfPass">Changer le mot de passe</button></div></div>
 <div class="panel"><h3 style="margin-top:0">Mes données</h3><p class="note">Téléchargez toutes les données vous concernant (profil, classes, tentatives et leur contenu, évaluations publiées).</p><button type="button" id="pfExport">Exporter mes données (JSON)</button></div>`;
 $('pfSave').onclick=async()=>{const {error}=await sb.from('profiles').update({full_name:$('pfName').value.trim(),etablissement:$('pfEtab').value.trim()}).eq('id',ME.id);if(error)return toast(errMsg(error));ME.full_name=$('pfName').value.trim();ME.etablissement=$('pfEtab').value.trim();$('whoName').textContent=ME.full_name||ME.email;toast('Enregistré');};
 if($('pfPreview'))$('pfPreview').onclick=()=>setView('eleve');
 $('pfPass').onclick=async()=>{const a=$('pfP1').value;if(a.length<10)return toast('10 caractères au moins');if(a!==$('pfP2').value)return toast('Les deux saisies diffèrent');const {error}=await sb.auth.updateUser({password:a});toast(error?(/weak|pwned|leak/i.test(error.message)?'Mot de passe présent dans des fuites connues : choisissez-en un autre.':errMsg(error)):'Mot de passe changé');};
 $('pfExport').onclick=async()=>{
  const atts=await q(sb.from('attempts').select('*, assignments(title, type_code, courses(title)), evaluations(*)').eq('student_id',ME.id));
  for(const t of atts){try{const m=await loadModule(t.assignments.type_code);t.contenu=await m.load(sb,t.id);}catch(e){t.contenu=null;}}
  const out={profil:ME,classes:await q(sb.from('enrollments').select('status, joined_at, classes(name, year)').eq('student_id',ME.id)),tentatives:atts,exporte_le:new Date().toISOString()};
  const b=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const l=document.createElement('a');l.href=u;l.download='exercices-mes-donnees.json';l.click();URL.revokeObjectURL(u);
 };
}

// ---------------- menu de comptes : vue (admin, enseignant, élève) et comptes élèves de test ----------------
function homeSession(){try{return JSON.parse(localStorage.getItem('exHome')||'null');}catch(e){return null;}}
function setView(v){VIEW=v;PREVIEW=v==='eleve';try{sessionStorage.setItem('exView',v);}catch(e){}closeAcct();const h=v==='eleve'?'':'#cours';if(location.hash===h||(h===''&&location.hash==='#'))route();else location.hash=h||'#';}
async function goHome(){
 const h=homeSession();if(!h)return;await flushWS();closeWS();
 const {error}=await sb.auth.setSession({access_token:h.access_token,refresh_token:h.refresh_token});
 try{localStorage.removeItem('exHome');sessionStorage.removeItem('exView');}catch(e){}
 if(error){await sb.auth.signOut({scope:'local'});toast('Session de votre compte expirée : reconnectez-vous.',6000);}
 location.hash='#cours';location.reload();
}
async function openTestAccount(id){
 await flushWS();
 const {data:{session}}=await sb.auth.getSession();
 if(!ME.is_test){try{localStorage.setItem('exHome',JSON.stringify({access_token:session.access_token,refresh_token:session.refresh_token,name:ME.full_name||ME.email}));}catch(e){return toast('Stockage local indisponible : impossible de changer de compte.');}}
 const {data,error}=await sb.functions.invoke('test-accounts',{body:{action:'login',user_id:id}});
 if(error||!data?.token_hash){const j=await error?.context?.json?.().catch(()=>null);return toast(j?.error||data?.error||'Ouverture impossible');}
 const r=await sb.auth.verifyOtp({token_hash:data.token_hash,type:'magiclink'});
 if(r.error)return toast(errMsg(r.error));
 try{sessionStorage.removeItem('exView');}catch(e){}
 location.hash='#';location.reload();
}
function closeAcct(){const m=$('acctMenu');if(m)m.hidden=true;$('btnAcct').setAttribute('aria-expanded','false');}
async function openAcct(){
 const m=$('acctMenu');m.hidden=false;$('btnAcct').setAttribute('aria-expanded','true');
 const h=homeSession(),real=ME.role,lab={etudiant:'élève',enseignant:'enseignant·e',admin:'administrateur·rice'};
 let html=`<p style="margin:0"><b>${esc(ME.full_name||ME.email)}</b>${ME.is_test?' <span class="tag">test</span>':''}<br><span class="note">${esc(ME.email)} · ${lab[real]}</span></p>`;
 if(ME.is_test&&h)html+=`<button type="button" class="pri" id="acHome" style="width:100%;margin-top:10px">Revenir à mon compte (${esc(h.name)})</button>`;
 if(isTeacher()){
  const opts=[...(real==='admin'?[['','Administrateur','tout voir et tout gérer']]:[]),[real==='admin'?'enseignant':'','Enseignant','mes cours, sans l’administration'],['eleve','Élève (aperçu)','mes exercices comme un élève']];
  const cur=PREVIEW?'eleve':(real==='admin'&&VIEW==='enseignant'?'enseignant':'');
  html+=`<h4>Voir l’application en tant que</h4>${opts.map(([v,l,d])=>`<button type="button" class="acv${v===cur?' on':''}" data-view="${v}"><b>${l}</b><span class="note">${d}</span></button>`).join('')}`;
 }
 if(real==='admin'&&!ME.is_test){
  html+=`<h4>Comptes élèves de test</h4><div id="acTests" class="note">Chargement…</div>
  <details><summary class="note" style="cursor:pointer">Créer un élève de test</summary><label class="f" for="acTName">Nom</label><input id="acTName" value="Élève test"><label class="f" for="acTCls">Classe</label><select id="acTCls" style="width:100%"></select><div class="row"><button type="button" class="pri" id="acTGo">Créer et ouvrir</button></div><p class="note">Le compte ne reçoit aucun courriel ; il est signalé « test » et exclu des taux de rendu et des synthèses.</p></details>`;
 }
 html+=`<div class="row" style="justify-content:space-between;margin-top:12px"><a href="#profil" id="acProfil">Mon compte</a><button type="button" class="link" id="acClose">Fermer</button></div>`;
 m.innerHTML=html;
 if($('acHome'))$('acHome').onclick=goHome;
 m.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
 $('acClose').onclick=closeAcct;$('acProfil').onclick=closeAcct;
 if($('acTests')){
  const {data,error}=await sb.functions.invoke('test-accounts',{body:{action:'list'}});
  const L=data?.accounts||[];
  $('acTests').innerHTML=error?'Liste indisponible.':L.length?L.map(a=>`<button type="button" class="acv" data-test="${a.id}"><b>${esc(a.full_name||'Élève test')}</b><span class="note">${a.classes.length?esc(a.classes.join(', ')):'aucune classe'} · ouvrir</span></button>`).join(''):'Aucun pour le moment.';
  $('acTests').querySelectorAll('[data-test]').forEach(b=>b.onclick=()=>openTestAccount(b.dataset.test));
  const cls=await q(sb.from('classes').select('id, name, year, source').order('year',{ascending:false}).order('name')).catch(()=>[]);
  $('acTCls').innerHTML=`<option value="">aucune pour l’instant</option>`+cls.map(c=>`<option value="${c.id}">${esc(c.name)} (${c.year}-${c.year+1}${c.source==='cours'?', classe de cours':''})</option>`).join('');
  $('acTGo').onclick=async()=>{$('acTGo').disabled=true;const {data:d,error:e}=await sb.functions.invoke('test-accounts',{body:{action:'create',full_name:$('acTName').value,class_id:$('acTCls').value||null}});
   if(e||!d?.id){$('acTGo').disabled=false;const j=await e?.context?.json?.().catch(()=>null);return toast(j?.error||'Création impossible');}
   openTestAccount(d.id);};
 }
}
$('btnAcct').onclick=e=>{e.stopPropagation();$('acctMenu').hidden?openAcct():closeAcct();};
document.addEventListener('click',e=>{const m=$('acctMenu');if(m&&!m.hidden&&!m.contains(e.target)&&e.target!==$('btnAcct'))closeAcct();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAcct();});

// ---------------- retours ----------------
$('btnFeedback').onclick=async()=>{
 const t=prompt('Décrivez le problème ou votre idée (la page et votre navigateur sont joints automatiquement) :');if(!t||!t.trim())return;
 const {error}=await sb.from('app_feedback').insert({user_id:ME.id,body:t.trim().slice(0,4000),context:{page:location.hash,role:role(),navigateur:navigator.userAgent.slice(0,160)}});
 toast(error?errMsg(error):'Merci, votre message a été transmis.');
};

// ---------------- export CSV ----------------
function downloadCSV(name,rows){
 const c=v=>{const s=String(v??'');return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
 const b=new Blob(['﻿'+rows.map(r=>r.map(c).join(';')).join('\n')],{type:'text/csv;charset=utf-8'});
 const u=URL.createObjectURL(b);const l=document.createElement('a');l.href=u;l.download=name;l.click();URL.revokeObjectURL(u);
}

// connexion Google masquée tant qu'elle n'est pas configurée
if(!CFG.google){$('btnGoogle').hidden=true;const n=$('btnGoogle').previousElementSibling;if(n)n.textContent='Sans mot de passe : saisissez votre adresse @ecole-edm.fr, vous recevrez un lien de connexion.';const l=document.querySelector('label[for=mlEmail]');if(l)l.textContent='Votre adresse @ecole-edm.fr';}
window.addEventListener('load',()=>{boot();});
