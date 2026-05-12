import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, getDocs, arrayUnion } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = { apiKey:"AIzaSyALDHOw43-LoPuiapg6kwnEoFgeCyH_7pY", authDomain:"projetos-adm-dp.firebaseapp.com", projectId:"projetos-adm-dp", storageBucket:"projetos-adm-dp.firebasestorage.app", messagingSenderId:"233956964536", appId:"1:233956964536:web:356b039b16646aad669c4d", measurementId:"G-VVC2W7QL3B" };
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>Array.from(r.querySelectorAll(s));
const appEl = $('#app');
let state = { user:null, profile:null, role:null, unsub:[], selectedChat:null, currentView:'home' };
const MAX_MESSAGE_LENGTH = 1200;
const EMOJIS = ['😀','😄','😂','😊','😍','😎','🤩','😇','👍','👏','🙏','🎮','⚽','🏀','🎨','📚','⭐','❤️','🔥','🎉'];
const BAD_WORDS = ['merda','porra','caralho','bosta','idiota','burro','otario','otário','desgraça','droga','fdp','puta','pqp','cacete','inferno','imbecil','palhaço','lixo','nojento','babaca'];
const avatars = Array.from({length:20},(_,i)=>({id:`avatar_${i+1}`,src:`assets/images/avatars/avatar_${i+1}.svg`}));
const agePresets = {
  strict:{label:'6 a 8 anos',dailyLimitMinutes:45,allowedStartTime:'16:00',allowedEndTime:'19:30',allowGroups:false,allowPrivateChats:true,contactsOnly:true,requireParentApprovalForOutgoing:true,requireParentApprovalForIncoming:true,blockLinks:true,blockPersonalData:true},
  moderate:{label:'9 a 11 anos',dailyLimitMinutes:75,allowedStartTime:'15:00',allowedEndTime:'20:30',allowGroups:true,allowPrivateChats:true,contactsOnly:true,requireParentApprovalForOutgoing:true,requireParentApprovalForIncoming:true,blockLinks:true,blockPersonalData:true},
  teen:{label:'12 a 13 anos',dailyLimitMinutes:100,allowedStartTime:'14:00',allowedEndTime:'21:00',allowGroups:true,allowPrivateChats:true,contactsOnly:true,requireParentApprovalForOutgoing:false,requireParentApprovalForIncoming:true,blockLinks:true,blockPersonalData:true}
};
function toast(msg){ const t=$('#toast'); if(!t) return alert(msg); t.textContent=msg; t.classList.remove('hidden'); setTimeout(()=>t.classList.add('hidden'),3600); }
function clone(id){ return document.importNode($(id).content,true); }
function esc(s=''){ return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m])); }
function ts(v){ try{return v?.toDate ? v.toDate().toLocaleString('pt-BR') : ''}catch{return ''} }
function imgFor(id){ return avatars.find(a=>a.id===id)?.src || avatars[0].src; }
function cleanUnsubs(){ state.unsub.forEach(u=>{try{u()}catch{}}); state.unsub=[]; }
function navIcon(id){ return ({home:'🏠',friends:'👥',groups:'🎮',notifications:'🔔',profile:'🙂',rules:'📜',children:'🧒',requests:'✅',chats:'💬',alerts:'⚠️',reports:'📊',settings:'⚙️',parents:'👪',audit:'🧾',badwords:'🛡️',legal:'⚖️',health:'💚',modes:'⏸️',onboarding:'🧭'}[id]||'•'); }
function filterContent(text){ let out=text.trim(); const findings=[]; BAD_WORDS.forEach(w=>{ const re=new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'giu'); out=out.replace(re,m=>{findings.push({type:'bad_word',value:m,severity:'medium'});return '*'.repeat(m.length);}); });
  [{type:'phone',re:/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\d{4}|\d{4})[-\s]?\d{4}\b/g,severity:'high'}, {type:'email',re:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,severity:'high'}, {type:'link',re:/\b(?:https?:\/\/|www\.)\S+\b/gi,severity:'medium'}, {type:'address',re:/\b(?:rua|avenida|av\.|alameda|travessa|cep|bairro)\b[^.!?]{0,50}/gi,severity:'high'}].forEach(p=>{ out=out.replace(p.re,m=>{findings.push({type:p.type,value:p.type,severity:p.severity}); return '*'.repeat(Math.min(m.length,18));}); });
  const severity=findings.some(f=>f.severity==='high')?'high':findings.length?'medium':'none'; return {text:out, findings, severity, hasAlert:findings.length>0}; }
async function audit(action,details={}){ try{ await addDoc(collection(db,'auditLogs'),{action,actorId:state.user?.uid||null,actorRole:state.role||null,details,createdAt:serverTimestamp(),userAgent:navigator.userAgent}); }catch{} }
async function notifyUser(userId,title,body,severity='info'){ try{ await addDoc(collection(db,'notifications'),{userId,title,body,severity,read:false,createdAt:serverTimestamp()}); }catch{} }
async function createSecondaryUser(email,password){ const sec=initializeApp(firebaseConfig,'Secondary'+Date.now()); const a=getAuth(sec); const cred=await createUserWithEmailAndPassword(a,email,password); await signOut(a); await deleteApp(sec); return cred.user.uid; }
async function getUser(id){ const s=await getDoc(doc(db,'users',id)); return s.exists()?{id:s.id,...s.data()}:null; }
async function myChildren(){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),where('parentId','==',state.user.uid))); return s.docs.map(d=>({id:d.id,...d.data()})); }
function isWithinTime(cfg){ if(!cfg.allowedStartTime||!cfg.allowedEndTime) return true; const now=new Date(); const cur=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'); return cur>=cfg.allowedStartTime && cur<=cfg.allowedEndTime; }
function pauseUntilText(v){ try{ const d=v?.toDate ? v.toDate() : (v ? new Date(v) : null); return d && d.getTime()>Date.now() ? d.toLocaleString('pt-BR') : ''; }catch{return ''} }
function canChildChat(){ if(state.profile.status==='blocked') return 'Conta bloqueada pelo responsável.'; const pause=pauseUntilText(state.profile.chatPausedUntil); if(pause) return `Chat pausado pelo responsável até ${pause}.`; if(state.profile.schoolMode===true) return 'Modo Escola ativo pelo responsável.'; if(state.profile.sleepMode===true) return 'Modo Sono ativo pelo responsável.'; if(!state.profile.allowPrivateChats) return 'Chat privado desativado pelo responsável.'; if(!isWithinTime(state.profile)) return `Fora do horário permitido (${state.profile.allowedStartTime || '--'}-${state.profile.allowedEndTime || '--'}).`; return ''; }

onAuthStateChanged(auth, async user=>{ cleanUnsubs(); state.user=user; state.profile=null; state.role=null; if(!user) return renderAuth(); const snap=await getDoc(doc(db,'users',user.uid)); if(!snap.exists()) return renderMissingProfile(); state.profile={id:user.uid,...snap.data()}; state.role=state.profile.role; renderDashboard(); });
function renderMissingProfile(){ appEl.innerHTML='<main class="auth-layout"><section class="auth-card"><h1>Perfil não configurado</h1><p>Esta conta ainda não foi liberada. Peça para o responsável concluir o cadastro.</p><button class="primary" id="out">Sair</button></section></main>'; $('#out').onclick=()=>signOut(auth); }
function renderAuth(){ appEl.innerHTML=''; appEl.appendChild(clone('#auth-template')); $('#login-btn').onclick=async()=>{ try{ await signInWithEmailAndPassword(auth,$('#login-email').value.trim(),$('#login-password').value); }catch(e){ toast('Erro ao entrar: '+e.message); } }; }
function renderDashboard(){ appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template')); $('#user-chip').innerHTML=`<b>${esc(state.profile.name||state.user.email)}</b><br><small>${esc(state.role)}</small><div id="mini-notify"></div>`; $('#logout-btn').onclick=()=>signOut(auth); $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open'); $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin' ? [['home','Resumo'],['parents','Pais'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['alerts','Alertas'],['badwords','Filtros'],['reports','Relatórios'],['audit','Auditoria'],['legal','Legal']] : state.role==='parent' ? [['home','Resumo'],['onboarding','Guia'],['health','Saúde'],['children','Meus filhos'],['modes','Modos'],['requests','Aprovações'],['chats','Conversas'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Notificações'],['settings','Configurações']] : [['home','Conversar'],['onboarding','Guia'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Meu perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join(''); $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view)); listenNotifications(); navigate(items[0][0]); }
function setTitle(t,s=''){ $('#page-title').textContent=t; $('#page-subtitle').textContent=s; $('#view').innerHTML=''; }
function navigate(view){ cleanUnsubs(); listenNotifications(); state.currentView=view; $$('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view)); $('#sidebar').classList.remove('open'); const fn=Views[`${state.role}_${view}`]||Views[`${state.role}_home`]; fn(); }
function listenNotifications(){ if(!state.user) return; const q=query(collection(db,'notifications'),where('userId','==',state.user.uid),where('read','==',false),limit(20)); const unsub=onSnapshot(q,s=>{ const el=$('#mini-notify'); if(el) el.innerHTML=s.size?`<span class="pill warn">${s.size} aviso(s)</span>`:''; }); state.unsub.push(unsub); }

const Views = {
  admin_home: async()=>{ setTitle('Painel Admin','Supervisão geral'); $('#view').innerHTML=`<div class="grid"><div class="panel col-3 stat"><span>Pais</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Chats</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div><section class="panel col-12"><h2>Versão atualizada</h2><p>Envio de mensagem corrigido, amigos com botão de conversa, 20 avatares estilo mascote, chat responsivo, menu recolhível, Saúde da Criança, Modos Escola/Sono/Pausa, onboarding e conquistas saudáveis.</p></section></div>`; $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts'); },
  admin_parents:()=>renderParents(), admin_children:()=>renderChildren(true), admin_health:()=>renderHealth(true), admin_chats:()=>renderChatSupervisor(true), admin_alerts:()=>renderAlerts(true), admin_badwords:()=>renderSimple('Filtros','O filtro local bloqueia palavrões, telefones, e-mails, links e endereços antes do envio.'), admin_reports:()=>renderReports(true), admin_audit:()=>renderAudit(), admin_legal:()=>renderSimple('Legal','Mantenha termos, política de privacidade e regras familiares revisados.'),
  parent_home: async()=>{ setTitle('Painel do Pai','Supervisão dos filhos'); $('#view').innerHTML=`<div class="grid"><div class="panel col-4 stat"><span>Filhos</span><b id="my-c">...</b></div><div class="panel col-4 stat"><span>Alertas</span><b id="my-a">...</b></div><div class="panel col-4 stat"><span>Conversas</span><b id="my-ch">...</b></div><section class="panel col-12"><h2>Atalhos</h2><div class="actions"><button class="secondary" data-go="children">Configurar filhos</button><button class="secondary" data-go="requests">Aprovar amizades</button><button class="secondary" data-go="chats">Ver conversas</button><button class="secondary" data-go="health">Saúde da criança</button><button class="secondary" data-go="modes">Modos rápidos</button></div></section></div>`; const children=await myChildren(); $('#my-c').textContent=children.length; $('#my-a').textContent=await count('alerts','parentIds','array-contains',state.user.uid); $('#my-ch').textContent=await count('chats','parentIds','array-contains',state.user.uid); $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go)); },
  parent_onboarding:()=>renderOnboarding('parent'), parent_health:()=>renderHealth(false), parent_modes:()=>renderModes(), parent_children:()=>renderChildren(false), parent_requests:()=>renderRequests(), parent_chats:()=>renderChatSupervisor(false), parent_alerts:()=>renderAlerts(false), parent_reports:()=>renderReports(false), parent_notifications:()=>renderNotifications(), parent_settings:()=>renderSettings(),
  child_home:()=>renderChildChat(), child_onboarding:()=>renderOnboarding('child'), child_friends:()=>renderChildFriends(), child_groups:()=>renderSimple('Grupos','Grupos ficam disponíveis quando o responsável habilitar.'), child_notifications:()=>renderNotifications(), child_profile:()=>renderChildProfile(), child_rules:()=>renderSimple('Regras','Seja educado. Não compartilhe telefone, endereço, escola, e-mail, links ou redes sociais. Avise seus pais se algo incomodar.')
};
async function count(coll, field, opOrVal, val){ let q; if(!field) q=query(collection(db,coll)); else { const ops=['array-contains','==']; const op=ops.includes(opOrVal)?opOrVal:'=='; const v=ops.includes(opOrVal)?val:opOrVal; q=query(collection(db,coll),where(field,op,v)); } const s=await getDocs(q); return s.size; }
function renderSimple(title, body){ setTitle(title); $('#view').innerHTML=`<section class="panel"><p>${esc(body)}</p></section>`; }
function avatarPicker(selected='avatar_1'){ return `<div class="avatar-grid">${avatars.map(a=>`<button type="button" class="avatar-choice ${a.id===selected?'selected':''}" data-pick="${a.id}"><img class="avatar" src="${a.src}" alt="avatar"></button>`).join('')}</div>`; }
function bindPicker(root, cb){ $$('[data-pick]',root).forEach(b=>b.onclick=()=>{ $$('[data-pick]',root).forEach(x=>x.classList.remove('selected')); b.classList.add('selected'); cb(b.dataset.pick); }); }
function presetOptions(sel='moderate'){ return Object.entries(agePresets).map(([k,p])=>`<option value="${k}" ${k===sel?'selected':''}>${p.label}</option>`).join(''); }
function applyPreset(prefix,preset){ Object.entries(agePresets[preset]||{}).forEach(([k,v])=>{ const el=$(`#${prefix}-${k}`); if(!el) return; if(el.type==='checkbox') el.checked=!!v; else el.value=String(v); }); }
function renderParents(){ setTitle('Pais','Criar e listar responsáveis'); $('#view').innerHTML=`<div class="grid"><section class="panel col-5"><h2>Criar pai</h2><label>Nome<input id="p-name"></label><label>E-mail<input id="p-email" type="email"></label><label>Senha provisória<input id="p-pass" value="Pai@123456"></label><button id="create-parent" class="primary">Criar</button></section><section class="panel col-7"><h2>Responsáveis</h2><div id="parents-list" class="list"></div></section></div>`; $('#create-parent').onclick=async()=>{ try{ const uid=await createSecondaryUser($('#p-email').value.trim(),$('#p-pass').value); await setDoc(doc(db,'users',uid),{role:'parent',name:$('#p-name').value.trim(),email:$('#p-email').value.trim(),status:'active',children:[],createdAt:serverTimestamp(),createdBy:state.user.uid}); toast('Pai criado.'); }catch(e){ toast(e.message); } }; state.unsub.push(onSnapshot(query(collection(db,'users'),where('role','==','parent')),s=>{$('#parents-list').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item"><div><b>${esc(x.name)}</b><br><small>${esc(x.email)}</small></div><span class="pill ok">${esc(x.status||'active')}</span></div>`}).join('')||'<p>Nenhum pai.</p>'; })); }
function renderChildren(isAdmin){ setTitle(isAdmin?'Crianças':'Meus filhos'); const create=isAdmin?'':`<section class="panel col-5"><h2>Criar filho</h2><div class="form-grid"><label>Nome<input id="c-name"></label><label>Usuário<input id="c-user" placeholder="pedro482"></label><label>Senha<input id="c-pass" value="Filho@123456"></label><label>Perfil<select id="c-preset">${presetOptions()}</select></label><label>Limite diário<input id="c-dailyLimitMinutes" type="number" value="75"></label><label>Início<input id="c-allowedStartTime" type="time" value="15:00"></label><label>Fim<input id="c-allowedEndTime" type="time" value="20:30"></label><label><input id="c-contactsOnly" type="checkbox" checked> Somente amigos aprovados</label><label><input id="c-allowPrivateChats" type="checkbox" checked> Permitir conversas</label><label><input id="c-allowGroups" type="checkbox" checked> Permitir grupos</label><label><input id="c-blockLinks" type="checkbox" checked> Bloquear links</label><label><input id="c-blockPersonalData" type="checkbox" checked> Bloquear dados pessoais</label></div><h3>Avatar</h3><div id="avatar-pick">${avatarPicker()}</div><button id="create-child" class="primary">Criar conta</button></section>`; $('#view').innerHTML=`<div class="grid">${create}<section class="panel ${isAdmin?'col-12':'col-7'}"><h2>Lista</h2><div id="children-list" class="list"></div></section></div>`; let selected='avatar_1'; if(!isAdmin){ bindPicker($('#avatar-pick'),id=>selected=id); $('#c-preset').onchange=e=>applyPreset('c',e.target.value); $('#create-child').onclick=async()=>{ try{ const username=$('#c-user').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,''); if(!username) return toast('Informe usuário válido.'); const uid=await createSecondaryUser(`${username}@kids.local`,$('#c-pass').value); const data={role:'child',name:$('#c-name').value.trim(),username,email:`${username}@kids.local`,avatarId:selected,parentId:state.user.uid,parentIds:[state.user.uid],friendCode:(username.slice(0,6).toUpperCase()+'-'+Math.floor(1000+Math.random()*9000)),status:'active',agePreset:$('#c-preset').value,dailyLimitMinutes:Number($('#c-dailyLimitMinutes').value||75),allowedStartTime:$('#c-allowedStartTime').value,allowedEndTime:$('#c-allowedEndTime').value,contactsOnly:$('#c-contactsOnly').checked,allowPrivateChats:$('#c-allowPrivateChats').checked,allowGroups:$('#c-allowGroups').checked,blockLinks:$('#c-blockLinks').checked,blockPersonalData:$('#c-blockPersonalData').checked,requireParentApprovalForOutgoing:agePresets[$('#c-preset').value].requireParentApprovalForOutgoing,requireParentApprovalForIncoming:true,acceptedChildRules:true,schoolMode:false,sleepMode:false,chatPausedUntil:null,achievements:[],onboardingDone:false,createdAt:serverTimestamp(),createdBy:state.user.uid}; await setDoc(doc(db,'users',uid),data); await updateDoc(doc(db,'users',state.user.uid),{children:arrayUnion(uid)}).catch(()=>{}); toast(`Filho criado. Login: ${username}@kids.local`); }catch(e){ toast(e.message); } }; }
  const q=isAdmin?query(collection(db,'users'),where('role','==','child')):query(collection(db,'users'),where('role','==','child'),where('parentId','==',state.user.uid)); state.unsub.push(onSnapshot(q,s=>{$('#children-list').innerHTML=s.docs.map(d=>childRow({id:d.id,...d.data()})).join('')||'<p>Nenhuma criança.</p>'; $$('[data-block-child]').forEach(b=>b.onclick=toggleChildBlock); })); }
function childRow(x){const mode=x.schoolMode?'Escola':x.sleepMode?'Sono':pauseUntilText(x.chatPausedUntil)?'Pausado':'Normal'; return `<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(x.avatarId)}"><div><b>${esc(x.name)}</b><br><small>@${esc(x.username)} | código ${esc(x.friendCode||'')}</small><br><small>${x.allowedStartTime||'--'}-${x.allowedEndTime||'--'} | ${x.contactsOnly?'amigos aprovados':'aberto'} | modo: ${mode}</small></div></div><button class="danger" data-block-child="${x.id}">${x.status==='blocked'?'Desbloquear':'Bloquear'}</button></div>`}
async function toggleChildBlock(e){ const id=e.currentTarget.dataset.blockChild; const ref=doc(db,'users',id); const s=await getDoc(ref); await updateDoc(ref,{status:s.data().status==='blocked'?'active':'blocked'}); }

function requestStatusLabel(st){ return ({pending:'Aguardando responsáveis',approved:'Aprovado',denied:'Recusado'}[st]||st||'pendente'); }
function renderRequests(){ setTitle('Aprovações','Fluxo visual de amizade: enviado, aguardando responsáveis e aprovado'); $('#view').innerHTML='<section class="panel"><h2>Pedidos de amizade</h2><p class="muted">Cada pedido mostra quem solicitou, para quem vai e em qual etapa está.</p><div id="requests-list" class="list"></div></section>'; const q=query(collection(db,'friendRequests'),where('parentIds','array-contains',state.user.uid)); state.unsub.push(onSnapshot(q,s=>{$('#requests-list').innerHTML=s.docs.map(d=>{const x={id:d.id,...d.data()}; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':'warn'; return `<div class="item request-card"><div><b>${esc(x.fromName)} → ${esc(x.toName)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span><div class="timeline"><span class="done">Pedido enviado</span><span class="${x.status==='pending'?'active':'done'}">Responsáveis analisando</span><span class="${x.status==='approved'?'done':x.status==='denied'?'bad':''}">${x.status==='denied'?'Recusado':'Amizade liberada'}</span></div></div>${x.status==='pending'?`<div class="actions"><button class="ok" data-approve="${x.id}">Aprovar</button><button class="danger" data-deny="${x.id}">Recusar</button></div>`:''}</div>`}).join('')||'<p>Nenhum pedido.</p>'; $$('[data-approve]').forEach(b=>b.onclick=()=>approveFriend(b.dataset.approve,true)); $$('[data-deny]').forEach(b=>b.onclick=()=>approveFriend(b.dataset.deny,false)); })); }
async function approveFriend(id, ok){ const r=await getDoc(doc(db,'friendRequests',id)); if(!r.exists()) return; const x=r.data(); await updateDoc(doc(db,'friendRequests',id),{status:ok?'approved':'denied',reviewedBy:state.user.uid,reviewedAt:serverTimestamp()}); if(ok){ const fid=[x.fromChildId,x.toChildId].sort().join('_'); await setDoc(doc(db,'friendships',fid),{children:[x.fromChildId,x.toChildId],parents:Array.from(new Set(x.parentIds||[])),status:'active',createdFrom:id,createdAt:serverTimestamp()},{merge:true}); await notifyUser(x.fromChildId,'Amizade aprovada',`Você já pode conversar com ${x.toName}.`); await notifyUser(x.toChildId,'Amizade aprovada',`Você já pode conversar com ${x.fromName}.`); } toast(ok?'Amizade aprovada.':'Pedido recusado.'); }
async function findChildByCode(code){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),where('friendCode','==',code.trim().toUpperCase()),limit(1))); return s.docs[0]?{id:s.docs[0].id,...s.docs[0].data()}:null; }
function renderChildFriends(){ setTitle('Amigos','Lista de amigos adicionados e botão para chamar em conversa'); $('#view').innerHTML=`<div class="grid"><section class="panel col-5"><h2>Adicionar amigo</h2><p class="muted">Digite o código do amigo. O pedido vai para aprovação dos responsáveis.</p><label>Código do amigo<input id="friend-code" placeholder="PEDRO4-1234"></label><button id="send-friend" class="primary">Enviar pedido</button><h3>Meu código</h3><p><span class="pill">${esc(state.profile.friendCode||'sem código')}</span></p><h3>Status dos pedidos</h3><div id="my-requests" class="list compact"></div></section><section class="panel col-7"><h2>Meus amigos</h2><div id="friends-list" class="list"></div></section></div>`; $('#send-friend').onclick=sendFriendRequest; listenFriends('#friends-list', true); listenMyFriendRequests(); }
async function sendFriendRequest(){ try{ const other=await findChildByCode($('#friend-code').value); if(!other) return toast('Código não encontrado.'); if(other.id===state.user.uid) return toast('Esse é o seu próprio código.'); const parentIds=Array.from(new Set([state.profile.parentId, other.parentId].filter(Boolean))); await addDoc(collection(db,'friendRequests'),{fromChildId:state.user.uid,toChildId:other.id,fromName:state.profile.name,toName:other.name,fromParentId:state.profile.parentId,toParentId:other.parentId,parentIds,childIds:[state.user.uid,other.id],status:'pending',createdAt:serverTimestamp()}); await Promise.all(parentIds.map(pid=>notifyUser(pid,'Pedido de amizade',`${state.profile.name} quer conversar com ${other.name}.`))); toast('Pedido enviado para aprovação.'); }catch(e){ toast(e.message); } }
function listenFriends(sel, withButtons=false, onPick=null){ const q=query(collection(db,'friendships'),where('children','array-contains',state.user.uid)); const unsub=onSnapshot(q,async s=>{ const rows=[]; for(const d of s.docs){ const x=d.data(); if(x.status&&x.status!=='active') continue; const otherId=(x.children||[]).find(id=>id!==state.user.uid); const other=await getUser(otherId); if(other) rows.push({friendshipId:d.id,...other}); } const el=$(sel); if(!el) return; el.innerHTML=rows.map(f=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(f.avatarId)}"><div><b>${esc(f.name)}</b><br><small>@${esc(f.username||'')}</small></div></div>${withButtons?`<button class="primary" data-chat-friend="${f.id}">Conversar</button>`:''}</div>`).join('')||'<p>Nenhum amigo aprovado ainda.</p>'; $$('[data-chat-friend]',el).forEach(b=>b.onclick=async()=>{ const chat=await openPrivateChat(b.dataset.chatFriend); navigate('home'); setTimeout(()=>selectChat(chat.id),80); }); if(onPick) onPick(rows); }); state.unsub.push(unsub); }
async function openPrivateChat(otherId){ const other=await getUser(otherId); if(!other) throw new Error('Amigo não encontrado.'); const ids=[state.user.uid,otherId].sort(); const parentIds=Array.from(new Set([state.profile.parentId, other.parentId].filter(Boolean))); const existing=await getDocs(query(collection(db,'chats'),where('type','==','private'),where('participants','array-contains',state.user.uid),limit(25))); const found=existing.docs.find(d=>{ const p=d.data().participants||[]; return ids.every(id=>p.includes(id))&&p.length===2; }); if(found) return {id:found.id,...found.data()}; const ref=await addDoc(collection(db,'chats'),{type:'private',title:`${state.profile.name} e ${other.name}`,participants:ids,parentIds,participantNames:{[state.user.uid]:state.profile.name,[otherId]:other.name},participantAvatars:{[state.user.uid]:state.profile.avatarId||'avatar_1',[otherId]:other.avatarId||'avatar_1'},createdBy:state.user.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''}); return {id:ref.id,participants:ids,parentIds,title:`${state.profile.name} e ${other.name}`}; }
function renderChildChat(){ setTitle('Conversar','Escolha uma conversa ou chame um amigo'); $('#view').innerHTML=`<div class="chat-layout"><aside class="chat-list"><h2>Conversas</h2><div id="chat-list" class="list"></div><hr><h3>Amigos</h3><div id="chat-friends" class="list"></div></aside><section id="chat-box" class="chat-box"><div class="empty-chat"><div><h2>Selecione uma conversa</h2><p>Use a lista de amigos para iniciar.</p></div></div></section></div>`; listenChats(false); listenFriends('#chat-friends',true); }
function listenChats(supervisor=false){ const field= state.role==='child'?'participants':'parentIds'; const q=query(collection(db,'chats'),where(field,'array-contains',state.user.uid)); const unsub=onSnapshot(q,s=>{ const el=$('#chat-list'); if(!el) return; const docs=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)); el.innerHTML=docs.map(c=>`<button class="item full" data-chat="${c.id}"><div><b>${esc(c.title||'Conversa')}</b><br><small>${esc(c.lastMessage||'Sem mensagens')}</small></div></button>`).join('')||'<p>Nenhuma conversa.</p>'; $$('[data-chat]',el).forEach(b=>b.onclick=()=>selectChat(b.dataset.chat,supervisor)); }); state.unsub.push(unsub); }
async function selectChat(chatId, supervisor=false){ state.selectedChat=chatId; const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.'); const chat={id:c.id,...c.data()}; const disabled= state.role==='child' ? canChildChat() : 'supervisor'; $('#chat-box').innerHTML=`<header class="chat-head"><b>${esc(chat.title||'Conversa')}</b><span class="pill">${chat.type||'chat'}</span></header><div id="messages" class="messages"></div>${state.role==='child'?`<footer class="composer"><div class="emoji-row">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><textarea id="msg-text" rows="2" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Escreva uma mensagem..." ${disabled?'disabled':''}></textarea><button id="send-msg" class="primary" ${disabled?'disabled':''}>Enviar</button>${disabled?`<small class="muted">${esc(disabled)}</small>`:''}</footer>`:''}`; if(state.role==='child'){ $$('[data-emoji]').forEach(b=>b.onclick=()=>{ $('#msg-text').value += b.dataset.emoji; $('#msg-text').focus(); }); $('#send-msg').onclick=()=>sendMessage(chat); $('#msg-text').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(chat); } }); }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(200)); const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="bubble ${x.senderId===state.user.uid?'me':''}"><b>${esc(x.senderName||'')}</b><br>${esc(x.text||'')}<small>${ts(x.createdAt)}</small></div>`}).join('')||'<p class="muted">Sem mensagens ainda.</p>'; m.scrollTop=m.scrollHeight; }); state.unsub.push(unsub); }
async function sendMessage(chat){ const err=canChildChat(); if(err) return toast(err); const box=$('#msg-text'); const raw=(box.value||'').trim(); if(!raw) return; if(raw.length>MAX_MESSAGE_LENGTH) return toast('Mensagem muito longa.'); const filtered=filterContent(raw); try{ await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:state.profile.name||state.profile.username,text:filtered.text,originalText:filtered.hasAlert?raw:null,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||state.profile.parentIds||[state.profile.parentId],participants:chat.participants||[],createdAt:serverTimestamp()}); await updateDoc(doc(db,'chats',chat.id),{lastMessage:filtered.text,updatedAt:serverTimestamp()}).catch(()=>{}); if(filtered.hasAlert){ await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],createdAt:serverTimestamp()}); await Promise.all((chat.parentIds||[]).map(pid=>notifyUser(pid,'Alerta de segurança',`${state.profile.name} enviou conteúdo sensível.`,'warning'))); } box.value=''; await maybeAwardKindness(filtered, raw); }catch(e){ console.error(e); toast('Não foi possível enviar. Tente novamente em instantes ou peça ajuda ao responsável.'); } }

function listenMyFriendRequests(){ const q=query(collection(db,'friendRequests'),where('childIds','array-contains',state.user.uid),limit(50)); const unsub=onSnapshot(q,s=>{ const el=$('#my-requests'); if(!el) return; el.innerHTML=s.docs.map(d=>{const x=d.data(); const other=x.fromChildId===state.user.uid?x.toName:x.fromName; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':'warn'; return `<div class="mini-card"><b>${esc(other)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span></div>`}).join('')||'<p class="muted">Nenhum pedido enviado ou recebido.</p>'; }); state.unsub.push(unsub); }
const ACHIEVEMENTS = {kind:'Palavras gentis',helper:'Pediu ajuda',safe:'Segurança primeiro',respect:'Respeitou o chat'};
function achievementHtml(list=[]){ const set=new Set(list); return Object.entries(ACHIEVEMENTS).map(([id,label])=>`<span class="badge ${set.has(id)?'earned':''}">🏅 ${label}</span>`).join(''); }
async function maybeAwardKindness(filtered, raw=''){ if(filtered.hasAlert) return; const lower=String(raw).toLowerCase(); const current=Array.isArray(state.profile.achievements)?state.profile.achievements:[]; const add=[]; if(!current.includes('respect')) add.push('respect'); if(/obrigad|por favor|desculp|bom dia|boa tarde|boa noite/.test(lower) && !current.includes('kind')) add.push('kind'); if(/ajuda|socorro|pai|mãe|mae|responsável|responsavel/.test(lower) && !current.includes('helper')) add.push('helper'); if(add.length){ const next=[...new Set([...current,...add])]; state.profile.achievements=next; await updateDoc(doc(db,'users',state.user.uid),{achievements:next}).catch(()=>{}); await notifyUser(state.user.uid,'Nova conquista!',`Você ganhou: ${add.map(a=>ACHIEVEMENTS[a]).join(', ')}.`); } }
async function childMetrics(child){
  if(state.role==='admin'){
    const [alerts, chats, friendships] = await Promise.all([count('alerts','childId',child.id), count('chats','participants','array-contains',child.id), count('friendships','children','array-contains',child.id)]);
    return {alerts,chats,friendships};
  }
  const [aSnap,cSnap,fSnap]=await Promise.all([
    getDocs(query(collection(db,'alerts'),where('parentIds','array-contains',state.user.uid),limit(200))),
    getDocs(query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(200))),
    getDocs(query(collection(db,'friendships'),where('parents','array-contains',state.user.uid),limit(200)))
  ]);
  return {alerts:aSnap.docs.filter(d=>d.data().childId===child.id).length, chats:cSnap.docs.filter(d=>(d.data().participants||[]).includes(child.id)).length, friendships:fSnap.docs.filter(d=>(d.data().children||[]).includes(child.id)).length};
}
async function renderHealth(isAdmin=false){ setTitle('Saúde da Criança','Indicadores rápidos de uso, segurança, amizades e conquistas'); $('#view').innerHTML='<section class="panel"><h2>Carregando indicadores...</h2></section>'; const children=isAdmin?(await getDocs(query(collection(db,'users'),where('role','==','child')))).docs.map(d=>({id:d.id,...d.data()})):await myChildren(); const cards=[]; for(const c of children){ const m=await childMetrics(c); const mode=c.schoolMode?'Modo Escola':c.sleepMode?'Modo Sono':pauseUntilText(c.chatPausedUntil)?'Pausado':'Normal'; cards.push(`<section class="panel health-card"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><h2>${esc(c.name||c.username)}</h2><p class="muted">@${esc(c.username||'')} · ${mode}</p></div></div><div class="health-grid"><div><b>${m.chats}</b><span>Conversas</span></div><div><b>${m.friendships}</b><span>Amigos</span></div><div><b>${m.alerts}</b><span>Alertas</span></div><div><b>${c.dailyLimitMinutes||0}</b><span>min/dia</span></div></div><h3>Conquistas</h3><div class="badge-grid">${achievementHtml(c.achievements||[])}</div></section>`); } $('#view').innerHTML=cards.length?`<div class="grid">${cards.map(c=>`<div class="col-6">${c}</div>`).join('')}</div>`:'<section class="panel"><p>Nenhuma criança encontrada.</p></section>'; }
function renderModes(){ setTitle('Modos rápidos','Ative Escola, Sono ou uma Pausa temporária sem alterar todas as regras'); $('#view').innerHTML='<section class="panel"><h2>Meus filhos</h2><div id="modes-list" class="list"></div></section>'; const q=query(collection(db,'users'),where('role','==','child'),where('parentId','==',state.user.uid)); state.unsub.push(onSnapshot(q,s=>{ const el=$('#modes-list'); el.innerHTML=s.docs.map(d=>{const c={id:d.id,...d.data()}; const p=pauseUntilText(c.chatPausedUntil); return `<div class="item mode-card"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><b>${esc(c.name)}</b><br><small>Escola: ${c.schoolMode?'ativo':'inativo'} · Sono: ${c.sleepMode?'ativo':'inativo'} ${p?'· pausado até '+esc(p):''}</small></div></div><div class="actions"><button class="secondary" data-school="${c.id}">${c.schoolMode?'Desativar Escola':'Modo Escola'}</button><button class="secondary" data-sleep="${c.id}">${c.sleepMode?'Desativar Sono':'Modo Sono'}</button><button class="secondary" data-pause="${c.id}" data-min="30">Pausar 30 min</button><button class="secondary" data-pause="${c.id}" data-min="60">Pausar 1h</button><button class="ghost" data-clear-pause="${c.id}">Limpar pausa</button></div></div>`}).join('')||'<p>Nenhum filho cadastrado.</p>'; $$('[data-school]').forEach(b=>b.onclick=()=>toggleMode(b.dataset.school,'schoolMode')); $$('[data-sleep]').forEach(b=>b.onclick=()=>toggleMode(b.dataset.sleep,'sleepMode')); $$('[data-pause]').forEach(b=>b.onclick=()=>pauseChild(b.dataset.pause,Number(b.dataset.min))); $$('[data-clear-pause]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'users',b.dataset.clearPause),{chatPausedUntil:null})); })); }
async function toggleMode(childId, field){ const u=await getUser(childId); await updateDoc(doc(db,'users',childId),{[field]:!u[field]}); }
async function pauseChild(childId, minutes){ await updateDoc(doc(db,'users',childId),{chatPausedUntil:new Date(Date.now()+minutes*60000)}); }
function renderOnboarding(kind){ setTitle('Guia inicial','Passo a passo para começar com segurança'); const parent=kind==='parent'; const steps=parent?['Crie a conta do filho e escolha um avatar.','Defina horário, limite diário e bloqueios.','Aprove apenas amizades conhecidas.','Use Saúde da Criança para acompanhar sinais.','Ative Modo Escola, Sono ou Pausa quando necessário.']:['Escolha seu avatar.','Leia as regras do chat.','Adicione amigos pelo código.','Chame um amigo para conversar.','Avise um responsável se algo incomodar.']; $('#view').innerHTML=`<section class="panel onboarding"><h2>${parent?'Para responsáveis':'Para crianças'}</h2><div class="steps">${steps.map((s,i)=>`<div class="step"><b>${i+1}</b><span>${esc(s)}</span></div>`).join('')}</div><button class="primary" id="finish-onboarding">Marcar como visto</button></section>`; $('#finish-onboarding').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{onboardingDone:true}).catch(()=>{}); toast('Guia marcado como visto.'); }; }
function renderChatSupervisor(isAdmin){ setTitle('Conversas','Visualização supervisionada'); $('#view').innerHTML=`<div class="chat-layout"><aside class="chat-list"><h2>Conversas</h2><div id="chat-list" class="list"></div></aside><section id="chat-box" class="chat-box"><div class="empty-chat"><p>Selecione uma conversa.</p></div></section></div>`; listenChats(true); }
function renderAlerts(isAdmin){ setTitle('Alertas','Conteúdos filtrados'); $('#view').innerHTML='<section class="panel"><div id="alerts-list" class="list"></div></section>'; const q=isAdmin?query(collection(db,'alerts'),orderBy('createdAt','desc'),limit(100)):query(collection(db,'alerts'),where('parentIds','array-contains',state.user.uid),limit(100)); state.unsub.push(onSnapshot(q,s=>{$('#alerts-list').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item alert-card"><div><b>${esc(x.childName||'Criança')}</b><br><small>${ts(x.createdAt)} | ${esc(x.severity||'')}</small><p>${esc(x.filteredText||x.text||'')}</p></div></div>`}).join('')||'<p>Nenhum alerta.</p>'; })); }
function renderReports(){ setTitle('Relatórios','Resumo simples'); $('#view').innerHTML='<section class="panel"><p>Use as abas Conversas e Alertas para auditoria. Esta versão mantém dados estruturados em chats, messages, alerts e auditLogs.</p></section>'; }
function renderAudit(){ setTitle('Auditoria'); $('#view').innerHTML='<section class="panel"><div id="audit-list" class="list"></div></section>'; state.unsub.push(onSnapshot(query(collection(db,'auditLogs'),orderBy('createdAt','desc'),limit(80)),s=>{$('#audit-list').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item"><div><b>${esc(x.action)}</b><br><small>${ts(x.createdAt)} | ${esc(x.actorRole||'')}</small></div></div>`}).join('')||'<p>Sem auditoria.</p>'; })); }
function renderNotifications(){ setTitle('Notificações'); $('#view').innerHTML='<section class="panel"><div id="notes" class="list"></div></section>'; state.unsub.push(onSnapshot(query(collection(db,'notifications'),where('userId','==',state.user.uid),limit(100)),s=>{$('#notes').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item"><div><b>${esc(x.title)}</b><br><small>${ts(x.createdAt)}</small><p>${esc(x.body||'')}</p></div><button class="secondary" data-read="${d.id}">Lida</button></div>`}).join('')||'<p>Nenhuma notificação.</p>'; $$('[data-read]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.read),{read:true})); })); }
function renderSettings(){ setTitle('Configurações'); $('#view').innerHTML=`<section class="panel"><h2>Meus dados</h2><label>Nome<input id="set-name" value="${esc(state.profile.name||'')}"></label><button class="primary" id="save-settings">Salvar</button></section>`; $('#save-settings').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{name:$('#set-name').value.trim()}); toast('Salvo.'); }; }
function renderChildProfile(){ setTitle('Meu perfil'); $('#view').innerHTML=`<section class="panel"><img class="big-avatar" src="${imgFor(state.profile.avatarId)}"><h2>${esc(state.profile.name||'')}</h2><p>@${esc(state.profile.username||'')}</p><p>Código de amigo: <span class="pill">${esc(state.profile.friendCode||'')}</span></p><h3>Conquistas saudáveis</h3><div class="badge-grid">${achievementHtml(state.profile.achievements||[])}</div><h3>Trocar avatar</h3><div id="avatar-pick">${avatarPicker(state.profile.avatarId||'avatar_1')}</div><button class="primary" id="save-avatar">Salvar avatar</button></section>`; let selected=state.profile.avatarId||'avatar_1'; bindPicker($('#avatar-pick'),id=>selected=id); $('#save-avatar').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{avatarId:selected}); state.profile.avatarId=selected; toast('Avatar salvo.'); }; }

/* ===== KidSafe v4: notificacoes inteligentes, seguranca, grupos, bloqueios, relatorios ===== */
const REPORT_REASONS = [
  ['offense','Mensagem ofensiva'],
  ['stranger','Pessoa estranha'],
  ['personal_data','Pedido de dados pessoais'],
  ['outside_app','Convite para sair do app'],
  ['other','Outro motivo']
];
const NOTIFICATION_TYPES = {friend_request:'Amizade', friend_approved:'Amizade aprovada', group:'Grupo', alert:'Seguranca', time:'Tempo', system:'Sistema', achievement:'Conquista', report:'Denuncia'};
function notificationKey(type, id, userId){ return `${type}:${id}:${userId}`; }
async function notifyUnique(userId,title,body,type='system',severity='info',key=''){
  const nkey = key || notificationKey(type, `${title}:${body}`.slice(0,80), userId);
  try{
    const exists = await getDocs(query(collection(db,'notifications'),where('userId','==',userId),where('notificationKey','==',nkey),limit(1)));
    if(!exists.empty) return exists.docs[0].id;
    const ref = await addDoc(collection(db,'notifications'),{userId,title,body,type,severity,notificationKey:nkey,read:false,resolved:false,archived:false,status:'unread',createdAt:serverTimestamp()});
    return ref.id;
  }catch(e){ console.warn('notifyUnique', e); return null; }
}
notifyUser = async function(userId,title,body,severity='info',type='system',key=''){
  return notifyUnique(userId,title,body,type,severity,key);
};
async function resolveNotificationsByKey(userId, key, extra={}){
  const s = await getDocs(query(collection(db,'notifications'),where('userId','==',userId),where('notificationKey','==',key),limit(20))).catch(()=>null);
  if(!s) return;
  await Promise.all(s.docs.map(d=>updateDoc(doc(db,'notifications',d.id),{read:true,resolved:true,status:'resolved',resolvedAt:serverTimestamp(),...extra}).catch(()=>{})));
}
async function resolveFriendRequestNotifications(req){
  const ids = Array.from(new Set([...(req.parentIds||[]), req.fromChildId, req.toChildId].filter(Boolean)));
  await Promise.all(ids.map(uid=>resolveNotificationsByKey(uid, notificationKey('friend_request', req.requestKey||[req.fromChildId,req.toChildId].sort().join('_'), uid))));
}
function riskLabel(score){ return score >= 70 ? ['Alto','danger'] : score >= 35 ? ['Medio','warn'] : ['Baixo','ok']; }
function calcRisk(m){ return Math.min(100, (m.alerts||0)*18 + (m.friendships||0)*3 + (m.reports||0)*22 + (m.blocked||0)*14); }
async function countWhere(coll, clauses=[]){
  const qref = clauses.length ? query(collection(db,coll), ...clauses, limit(250)) : query(collection(db,coll), limit(250));
  const s = await getDocs(qref).catch(()=>({size:0,docs:[]}));
  return s.size;
}
async function logDecision(action, targetId, beforeData={}, afterData={}){
  await audit(action,{targetId,before:beforeData,after:afterData,decisionAt:new Date().toISOString()});
}

renderDashboard = function(){ appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template')); $('#user-chip').innerHTML=`<b>${esc(state.profile.name||state.user.email)}</b><br><small>${esc(state.role)}</small><div id="mini-notify"></div>`; $('#logout-btn').onclick=()=>signOut(auth); $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open'); $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin' ? [['home','Resumo'],['parents','Pais'],['children','Criancas'],['health','Saude'],['chats','Conversas'],['groups','Grupos'],['blocked','Bloqueios'],['alerts','Alertas'],['badwords','Filtros'],['reports','Relatorios'],['audit','Auditoria'],['legal','Legal']] : state.role==='parent' ? [['home','Resumo'],['onboarding','Guia'],['health','Saude'],['children','Meus filhos'],['modes','Modos'],['requests','Aprovacoes'],['chats','Conversas'],['groups','Grupos'],['blocked','Bloqueios'],['alerts','Alertas'],['reports','Relatorios'],['notifications','Notificacoes'],['settings','Configuracoes']] : [['home','Conversar'],['onboarding','Guia'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Meu perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view)); listenNotifications(); navigate(items[0][0]);
};
const oldNavIcon = navIcon;
navIcon = function(id){ return ({groups:'🧩',blocked:'🚫',health:'💚',reports:'📦'}[id] || oldNavIcon(id)); };

Views.admin_groups = ()=>renderGroups(true);
Views.parent_groups = ()=>renderGroups(false);
Views.admin_blocked = ()=>renderBlockedContacts(true);
Views.parent_blocked = ()=>renderBlockedContacts(false);
Views.parent_reports = ()=>renderReports(false);
Views.admin_reports = ()=>renderReports(true);
Views.parent_notifications = ()=>renderNotifications();
Views.child_notifications = ()=>renderNotifications();
Views.parent_health = ()=>renderHealth(false);
Views.admin_health = ()=>renderHealth(true);
Views.parent_chats = ()=>renderChatSupervisor(false);
Views.admin_chats = ()=>renderChatSupervisor(true);
Views.child_groups = ()=>renderChildGroups();

sendFriendRequest = async function(){
  try{
    const other=await findChildByCode($('#friend-code').value);
    if(!other) return toast('Codigo nao encontrado.');
    if(other.id===state.user.uid) return toast('Esse e o seu proprio codigo.');
    const pair=[state.user.uid,other.id].sort();
    const friendshipId=pair.join('_');
    const friendship=await getDoc(doc(db,'friendships',friendshipId));
    if(friendship.exists() && friendship.data().status==='active') return toast('Essa amizade ja esta aprovada.');
    const reqId=friendshipId;
    const existing=await getDoc(doc(db,'friendRequests',reqId));
    if(existing.exists() && existing.data().status==='pending') return toast('Ja existe um pedido pendente para esse amigo.');
    const parentIds=Array.from(new Set([state.profile.parentId, other.parentId].filter(Boolean)));
    const data={requestKey:reqId,fromChildId:state.user.uid,toChildId:other.id,fromName:state.profile.name,toName:other.name,fromParentId:state.profile.parentId,toParentId:other.parentId,parentIds,childIds:[state.user.uid,other.id],status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
    await setDoc(doc(db,'friendRequests',reqId),data,{merge:false});
    await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Pedido de amizade',`${state.profile.name} quer conversar com ${other.name}.`,'friend_request','warning',notificationKey('friend_request',reqId,pid))));
    await logDecision('friend_request_created', reqId, {}, data);
    toast('Pedido enviado para aprovacao.');
  }catch(e){ console.error(e); toast(e.message || 'Nao foi possivel enviar o pedido.'); }
};

approveFriend = async function(id, ok){
  const ref=doc(db,'friendRequests',id); const r=await getDoc(ref); if(!r.exists()) return;
  const x=r.data(); if(x.status !== 'pending') return toast('Esse pedido ja foi resolvido.');
  const after={status:ok?'approved':'denied',reviewedBy:state.user.uid,reviewedAt:serverTimestamp(),resolvedAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await updateDoc(ref,after);
  await resolveFriendRequestNotifications({...x, requestKey:id});
  if(ok){
    const fid=[x.fromChildId,x.toChildId].sort().join('_');
    await setDoc(doc(db,'friendships',fid),{children:[x.fromChildId,x.toChildId],parents:Array.from(new Set(x.parentIds||[])),status:'active',blockedBy:null,blockedReason:null,createdFrom:id,createdAt:serverTimestamp(),updatedAt:serverTimestamp()},{merge:true});
    await notifyUnique(x.fromChildId,'Amizade aprovada',`Voce ja pode conversar com ${x.toName}.`,'friend_approved','success',notificationKey('friend_approved',fid,x.fromChildId));
    await notifyUnique(x.toChildId,'Amizade aprovada',`Voce ja pode conversar com ${x.fromName}.`,'friend_approved','success',notificationKey('friend_approved',fid,x.toChildId));
  }
  await logDecision(ok?'friend_request_approved':'friend_request_denied', id, x, after);
  toast(ok?'Amizade aprovada.':'Pedido recusado.');
};

listenMyFriendRequests = function(){
  const q=query(collection(db,'friendRequests'),where('childIds','array-contains',state.user.uid),limit(50));
  const unsub=onSnapshot(q,s=>{ const el=$('#my-requests'); if(!el) return; el.innerHTML=s.docs.map(d=>{const x=d.data(); const other=x.fromChildId===state.user.uid?x.toName:x.fromName; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':x.status==='pending'?'warn':'neutral'; return `<div class="mini-card"><b>${esc(other)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span>${x.resolvedAt?`<br><small>${ts(x.resolvedAt)}</small>`:''}</div>`}).join('')||'<p class="muted">Nenhum pedido enviado ou recebido.</p>'; }); state.unsub.push(unsub);
};

listenFriends = function(sel, withButtons=false, onPick=null){
  const q=query(collection(db,'friendships'),where('children','array-contains',state.user.uid));
  const unsub=onSnapshot(q,async s=>{ const rows=[]; for(const d of s.docs){ const x=d.data(); if(x.status&&x.status!=='active') continue; const otherId=(x.children||[]).find(id=>id!==state.user.uid); const other=await getUser(otherId); if(other) rows.push({friendshipId:d.id,...other}); } const el=$(sel); if(!el) return; el.innerHTML=rows.map(f=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(f.avatarId)}"><div><b>${esc(f.name)}</b><br><small>@${esc(f.username||'')}</small></div></div>${withButtons?`<div class="actions"><button class="primary" data-chat-friend="${f.id}">Conversar</button><button class="secondary" data-report-friend="${f.id}">Avisar</button></div>`:''}</div>`).join('')||'<p>Nenhum amigo aprovado ainda.</p>'; $$('[data-chat-friend]',el).forEach(b=>b.onclick=async()=>{ const chat=await openPrivateChat(b.dataset.chatFriend); navigate('home'); setTimeout(()=>selectChat(chat.id),80); }); $$('[data-report-friend]',el).forEach(b=>b.onclick=()=>quickReportFriend(b.dataset.reportFriend)); if(onPick) onPick(rows); }); state.unsub.push(unsub);
};
async function quickReportFriend(friendId){ const other=await getUser(friendId); const reason=prompt('O que incomodou? Escreva em poucas palavras.'); if(!reason) return; await addDoc(collection(db,'reports'),{type:'friend_report',childId:state.user.uid,childName:state.profile.name,reportedUserId:friendId,reportedUserName:other?.name||'',reason, parentIds:[state.profile.parentId],createdAt:serverTimestamp(),status:'open'}); await notifyUnique(state.profile.parentId,'Relato da crianca',`${state.profile.name} relatou um problema com ${other?.name||'um contato'}.`,'report','warning',notificationKey('report',`${state.user.uid}:${friendId}:${Date.now()}`,state.profile.parentId)); toast('Aviso enviado ao responsavel.'); }

selectChat = async function(chatId, supervisor=false){
  state.selectedChat=chatId; const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa nao encontrada.'); const chat={id:c.id,...c.data()}; const disabled= state.role==='child' ? canChildChat() : 'supervisor';
  $('#chat-box').innerHTML=`<header class="chat-head"><div><b>${esc(chat.title||'Conversa')}</b><br><small>${state.role==='child'?'Chat seguro':'Modo somente leitura para supervisao dos responsaveis'}</small></div><span class="pill">${esc(chat.type||'chat')}</span></header><div id="messages" class="messages"></div>${state.role==='child'?`<footer class="composer"><div class="emoji-row">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><textarea id="msg-text" rows="2" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Escreva uma mensagem..." ${disabled?'disabled':''}></textarea><div class="actions"><button id="send-msg" class="primary" ${disabled?'disabled':''}>Enviar</button><button id="report-chat" class="secondary" type="button">Algo me incomodou</button></div>${disabled?`<small class="muted">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura: pais e admin acompanham sem entrar na conversa da crianca.</footer>`}`;
  if(state.role==='child'){
    $$('[data-emoji]').forEach(b=>b.onclick=()=>{ $('#msg-text').value += b.dataset.emoji; $('#msg-text').focus(); });
    $('#send-msg').onclick=()=>sendMessage(chat);
    $('#report-chat').onclick=()=>renderReportDialog(chat);
    $('#msg-text').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(chat); } });
  }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(200)); const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="bubble ${x.senderId===state.user.uid?'me':''}"><b>${esc(x.senderName||'')}</b><br>${esc(x.text||'')}<small>${ts(x.createdAt)}</small>${state.role==='child'&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div>`}).join('')||'<p class="muted">Sem mensagens ainda.</p>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; }); state.unsub.push(unsub);
};
function renderReportDialog(chat, messageId=''){
  const reason = prompt('Por que voce quer avisar seu responsavel?\n1 ofensiva, 2 pessoa estranha, 3 dados pessoais, 4 sair do app, 5 outro');
  if(!reason) return;
  submitChatReport(chat, messageId, reason);
}
async function submitChatReport(chat,messageId,reason){
  const parentIds=chat.parentIds||[state.profile.parentId];
  const ref=await addDoc(collection(db,'reports'),{type:'chat_report',chatId:chat.id,messageId,childId:state.user.uid,childName:state.profile.name,reason,parentIds,status:'open',createdAt:serverTimestamp()});
  await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Crianca pediu ajuda',`${state.profile.name} reportou algo na conversa ${chat.title||''}.`,'report','warning',notificationKey('report',ref.id,pid))));
  const cur=Array.isArray(state.profile.achievements)?state.profile.achievements:[]; if(!cur.includes('safe')){ const next=[...cur,'safe']; state.profile.achievements=next; await updateDoc(doc(db,'users',state.user.uid),{achievements:next}).catch(()=>{}); }
  toast('Seu responsavel foi avisado.');
}
function hasHighRisk(filtered){ return filtered.findings.some(f=>['phone','email','address','link'].includes(f.type) || f.severity==='high'); }
sendMessage = async function(chat){
  const err=canChildChat(); if(err) return toast(err); const box=$('#msg-text'); const raw=(box.value||'').trim(); if(!raw) return; if(raw.length>MAX_MESSAGE_LENGTH) return toast('Mensagem muito longa.'); const filtered=filterContent(raw);
  if(hasHighRisk(filtered)){
    await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],blockedBeforeSend:true,createdAt:serverTimestamp()}).catch(()=>{});
    await Promise.all((chat.parentIds||[state.profile.parentId]).map(pid=>notifyUnique(pid,'Tentativa bloqueada',`${state.profile.name} tentou compartilhar dado sensivel. A mensagem nao foi enviada.`,'alert','danger',notificationKey('alert',`${chat.id}:${Date.now()}`,pid))));
    return toast('Por seguranca, nao compartilhe telefone, endereco, e-mail, links ou redes sociais no chat.');
  }
  try{ await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:state.profile.name||state.profile.username,text:filtered.text,originalText:filtered.hasAlert?raw:null,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||state.profile.parentIds||[state.profile.parentId],participants:chat.participants||[],createdAt:serverTimestamp()}); await updateDoc(doc(db,'chats',chat.id),{lastMessage:filtered.text,updatedAt:serverTimestamp()}).catch(()=>{}); if(filtered.hasAlert){ await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],createdAt:serverTimestamp()}); await Promise.all((chat.parentIds||[]).map(pid=>notifyUnique(pid,'Alerta de linguagem',`${state.profile.name} enviou conteudo moderado.`,'alert','warning',notificationKey('alert',`${chat.id}:${Date.now()}`,pid)))); } box.value=''; await maybeAwardKindness(filtered, raw); }catch(e){ console.error(e); toast('Nao foi possivel enviar. Tente novamente em instantes ou peça ajuda ao responsável.'); }
};

renderNotifications = function(){
  setTitle('Central de notificacoes','Filtre, resolva ou arquive avisos sem duplicidade');
  $('#view').innerHTML=`<section class="panel"><div class="actions"><button class="secondary" data-filter="all">Todas</button><button class="secondary" data-filter="friend_request">Amizade</button><button class="secondary" data-filter="alert">Seguranca</button><button class="secondary" data-filter="report">Relatos</button><button class="secondary" data-filter="achievement">Conquistas</button></div><div id="notes" class="list"></div></section>`;
  let current='all'; const render=(docs)=>{ const list=docs.filter(d=>current==='all'||d.data().type===current); $('#notes').innerHTML=list.map(d=>{const x=d.data(); const cls=x.resolved?'ok':x.severity==='danger'?'danger':x.severity==='warning'?'warn':''; return `<div class="item notification-card ${x.resolved?'resolved':''}"><div><b>${esc(x.title)}</b> <span class="pill ${cls}">${esc(NOTIFICATION_TYPES[x.type]||x.type||'Sistema')}</span><br><small>${ts(x.createdAt)} · ${esc(x.status|| (x.read?'read':'unread'))}</small><p>${esc(x.body||'')}</p></div><div class="actions"><button class="secondary" data-read="${d.id}">Lida</button><button class="ok" data-resolve="${d.id}">Resolver</button><button class="ghost" data-archive="${d.id}">Arquivar</button></div></div>`}).join('')||'<p>Nenhuma notificacao nesta categoria.</p>'; $$('[data-read]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.read),{read:true,status:'read'})); $$('[data-resolve]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.resolve),{read:true,resolved:true,status:'resolved',resolvedAt:serverTimestamp()})); $$('[data-archive]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.archive),{archived:true,read:true,status:'archived'})); };
  $$('#view [data-filter]').forEach(b=>b.onclick=()=>{ current=b.dataset.filter; render(lastDocs||[]); }); let lastDocs=[]; state.unsub.push(onSnapshot(query(collection(db,'notifications'),where('userId','==',state.user.uid),limit(120)),s=>{ lastDocs=s.docs.filter(d=>d.data().archived!==true); render(lastDocs); }));
};

renderHealth = async function(isAdmin=false){
  setTitle('Saude da Crianca','Indicadores de uso, risco, seguranca, amizades e conquistas'); $('#view').innerHTML='<section class="panel"><h2>Carregando indicadores...</h2></section>'; const children=isAdmin?(await getDocs(query(collection(db,'users'),where('role','==','child')))).docs.map(d=>({id:d.id,...d.data()})):await myChildren(); const cards=[];
  for(const c of children){ const m=await childMetrics(c); m.reports=await countWhere('reports',[where('childId','==',c.id)]).catch(()=>0); m.blocked=await countWhere('friendships',[where('children','array-contains',c.id)]).catch(()=>0); const risk=calcRisk(m); const [label,cls]=riskLabel(risk); const mode=c.schoolMode?'Modo Escola':c.sleepMode?'Modo Sono':pauseUntilText(c.chatPausedUntil)?'Pausado':'Normal'; cards.push(`<section class="panel health-card"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><h2>${esc(c.name||c.username)}</h2><p class="muted">@${esc(c.username||'')} · ${mode}</p><span class="pill ${cls}">Risco ${label} · ${risk}/100</span></div></div><div class="risk-bar"><span style="width:${risk}%"></span></div><div class="health-grid"><div><b>${m.chats}</b><span>Conversas</span></div><div><b>${m.friendships}</b><span>Amigos</span></div><div><b>${m.alerts}</b><span>Alertas</span></div><div><b>${m.reports||0}</b><span>Relatos</span></div></div><h3>Conquistas</h3><div class="badge-grid">${achievementHtml(c.achievements||[])}</div></section>`); }
  $('#view').innerHTML=cards.length?`<div class="grid">${cards.map(c=>`<div class="col-6">${c}</div>`).join('')}</div>`:'<section class="panel"><p>Nenhuma crianca encontrada.</p></section>';
};

async function renderBlockedContacts(isAdmin=false){
  setTitle('Contatos bloqueados','Remova, revise e desbloqueie contatos com historico');
  $('#view').innerHTML='<section class="panel"><h2>Carregando bloqueios...</h2><div id="blocked-list" class="list"></div></section>';
  const clauses=isAdmin?[]:[where('parents','array-contains',state.user.uid)];
  const s=await getDocs(clauses.length?query(collection(db,'friendships'),...clauses,limit(200)):query(collection(db,'friendships'),limit(200))).catch(()=>({docs:[]}));
  const rows=[]; for(const d of s.docs){ const x=d.data(); if(x.status!=='blocked') continue; const names=[]; for(const id of x.children||[]){ const u=await getUser(id); if(u) names.push(u.name||u.username); } rows.push({id:d.id,...x,names:names.join(' + ')}); }
  $('#blocked-list').innerHTML=rows.map(r=>`<div class="item"><div><b>${esc(r.names||r.id)}</b><br><small>Motivo: ${esc(r.blockedReason||'nao informado')} · ${ts(r.blockedAt)}</small></div><div class="actions"><button class="ok" data-unblock="${r.id}">Desbloquear</button><button class="danger" data-remove="${r.id}">Remover amizade</button></div></div>`).join('')||'<p>Nenhum contato bloqueado.</p>';
  $$('[data-unblock]').forEach(b=>b.onclick=()=>updateFriendshipStatus(b.dataset.unblock,'active'));
  $$('[data-remove]').forEach(b=>b.onclick=()=>updateFriendshipStatus(b.dataset.remove,'removed'));
}
async function updateFriendshipStatus(id,status){ const ref=doc(db,'friendships',id); const s=await getDoc(ref); const before=s.data(); await updateDoc(ref,{status,updatedAt:serverTimestamp(),blockedBy:status==='blocked'?state.user.uid:null}); await logDecision(`friendship_${status}`,id,before,{status}); toast('Atualizado.'); navigate('blocked'); }

async function renderGroups(isAdmin=false){
  setTitle('Grupos','Regras proprias para grupos, aprovacao e pausa temporaria');
  $('#view').innerHTML=`<section class="panel"><h2>Grupos supervisionados</h2><p class="muted">Grupos precisam de aprovacao dos responsaveis. Pais veem membros e podem pausar temporariamente.</p><div id="groups-list" class="list"></div></section>`;
  const field=state.role==='admin'?'type':'parentIds'; const qref=state.role==='admin'?query(collection(db,'chats'),where('type','==','group'),limit(100)):query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(100));
  state.unsub.push(onSnapshot(qref,s=>{ const groups=s.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.type==='group'); $('#groups-list').innerHTML=groups.map(g=>`<div class="item"><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membros · status ${esc(g.status||'active')} ${g.pausedUntil?`· pausado ate ${ts(g.pausedUntil)}`:''}</small></div><div class="actions"><button class="secondary" data-group-open="${g.id}">Ver</button><button class="secondary" data-group-pause="${g.id}" data-min="60">Pausar 1h</button><button class="ok" data-group-active="${g.id}">Ativar</button></div></div>`).join('')||'<p>Nenhum grupo encontrado.</p>'; $$('[data-group-open]').forEach(b=>b.onclick=()=>selectChat(b.dataset.groupOpen,true)); $$('[data-group-pause]').forEach(b=>b.onclick=()=>pauseGroup(b.dataset.groupPause,Number(b.dataset.min))); $$('[data-group-active]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'chats',b.dataset.groupActive),{status:'active',pausedUntil:null,updatedAt:serverTimestamp()})); }));
}
async function pauseGroup(id,minutes){ const s=await getDoc(doc(db,'chats',id)); await updateDoc(doc(db,'chats',id),{status:'paused',pausedUntil:new Date(Date.now()+minutes*60000),updatedAt:serverTimestamp()}); await logDecision('group_paused',id,s.data(),{minutes}); }
function renderChildGroups(){ setTitle('Grupos','Grupos liberados pelo responsavel'); $('#view').innerHTML=`<section class="panel"><h2>Meus grupos</h2><div id="child-groups" class="list"></div></section>`; const qref=query(collection(db,'chats'),where('participants','array-contains',state.user.uid),limit(100)); state.unsub.push(onSnapshot(qref,s=>{ const groups=s.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.type==='group'); $('#child-groups').innerHTML=groups.map(g=>`<button class="item full" data-open-group="${g.id}"><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membros · ${esc(g.status||'active')}</small></div></button>`).join('')||'<p>Voce ainda nao participa de grupos aprovados.</p>'; $$('[data-open-group]').forEach(b=>b.onclick=()=>{navigate('home'); setTimeout(()=>selectChat(b.dataset.openGroup),80);}); })); }

renderReports = async function(isAdmin=false){
  setTitle('Relatorios e backup','Exporte um resumo mensal de seguranca em TXT');
  $('#view').innerHTML=`<section class="panel"><h2>Exportacao mensal</h2><p class="muted">Inclui filhos, amigos, grupos, alertas, relatos e decisoes registradas.</p><div class="actions"><button id="export-month" class="primary">Baixar relatorio TXT</button></div><pre id="report-preview" class="report-preview">Gerando previa...</pre></section>`;
  const text=await buildMonthlyReport(isAdmin); $('#report-preview').textContent=text; $('#export-month').onclick=()=>downloadText(`kidsafe-relatorio-${new Date().toISOString().slice(0,7)}.txt`,text);
};
async function buildMonthlyReport(isAdmin=false){
  const now=new Date(); const ym=now.toISOString().slice(0,7); let lines=[`KidSafe Chat - Relatorio ${ym}`,`Gerado em ${now.toLocaleString('pt-BR')}`,''];
  const children=isAdmin?(await getDocs(query(collection(db,'users'),where('role','==','child'),limit(250)))).docs.map(d=>({id:d.id,...d.data()})):await myChildren();
  for(const c of children){ const m=await childMetrics(c); lines.push(`Crianca: ${c.name||c.username} (@${c.username||''})`); lines.push(`- amigos: ${m.friendships}`); lines.push(`- conversas: ${m.chats}`); lines.push(`- alertas: ${m.alerts}`); lines.push(`- modo: ${c.schoolMode?'Escola':c.sleepMode?'Sono':pauseUntilText(c.chatPausedUntil)?'Pausado':'Normal'}`); lines.push(`- conquistas: ${(c.achievements||[]).map(a=>ACHIEVEMENTS[a]||a).join(', ') || 'nenhuma'}`); lines.push(''); }
  const reports = await getDocs(isAdmin?query(collection(db,'reports'),limit(100)):query(collection(db,'reports'),where('parentIds','array-contains',state.user.uid),limit(100))).catch(()=>({docs:[]}));
  lines.push('Relatos e denuncias:'); reports.docs.slice(0,30).forEach(d=>{ const r=d.data(); lines.push(`- ${ts(r.createdAt)} ${r.childName||''}: ${r.reason||r.type||''} (${r.status||'open'})`); });
  lines.push(''); lines.push('As decisões importantes ficam registradas no histórico familiar.'); return lines.join('\n');
}
function downloadText(filename,text){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})); a.download=filename; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); }


/* ==========================================================
   KidSafe UX Premium - interface final para produto
   ========================================================== */
const premiumIconSvg = {
  home:'<svg viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-8.5Z"/></svg>',
  friends:'<svg viewBox="0 0 24 24"><path d="M8.5 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a5.5 5.5 0 0 1 11 0H3Zm10.7-1.8A4.9 4.9 0 0 1 21 20h-5.4a7 7 0 0 0-1.9-1.8Z"/></svg>',
  groups:'<svg viewBox="0 0 24 24"><path d="M7 5h10a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4h-3l-3.5 3v-3H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Zm2 5h6v2H9v-2Zm0 3h4v2H9v-2Z"/></svg>',
  notifications:'<svg viewBox="0 0 24 24"><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6v2H5v-2l1.6-1.6V10a5.4 5.4 0 0 1 4.1-5.25V3a1.3 1.3 0 0 1 2.6 0v1.75A5.4 5.4 0 0 1 17.4 10v4.4L19 16Z"/></svg>',
  profile:'<svg viewBox="0 0 24 24"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9a8 8 0 0 1 16 0H4Z"/></svg>',
  rules:'<svg viewBox="0 0 24 24"><path d="M6 3h10l3 3v15H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 6h8V7H8v2Zm0 4h8v-2H8v2Zm0 4h6v-2H8v2Z"/></svg>',
  children:'<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0H5Zm13.5-8.5 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4 1.2-2.4Z"/></svg>',
  requests:'<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z"/></svg>',
  chats:'<svg viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h10V7H7v2Zm0 4h7v-2H7v2Z"/></svg>',
  alerts:'<svg viewBox="0 0 24 24"><path d="M1 21h22L12 2 1 21Zm12-3h-2v-2h2v2Zm0-4h-2V9h2v5Z"/></svg>',
  reports:'<svg viewBox="0 0 24 24"><path d="M4 19h16v2H4v-2Zm2-2V9h3v8H6Zm5 0V3h3v14h-3Zm5 0v-6h3v6h-3Z"/></svg>',
  settings:'<svg viewBox="0 0 24 24"><path d="M19.4 13.5a7.8 7.8 0 0 0 .05-1.5l2-1.5-2-3.5-2.4 1a7.4 7.4 0 0 0-1.3-.75L15.5 5h-4l-.35 2.25c-.45.2-.88.45-1.28.75l-2.42-1-2 3.5 2 1.5a7.8 7.8 0 0 0 0 1.5l-2 1.5 2 3.5 2.42-1c.4.3.83.55 1.28.75L11.5 21h4l.35-2.25c.45-.2.88-.45 1.3-.75l2.4 1 2-3.5-2.15-2ZM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"/></svg>',
  parents:'<svg viewBox="0 0 24 24"><path d="M7 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm10 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20a5 5 0 0 1 10 0H2Zm10 0a5 5 0 0 1 10 0h-5.5A6.8 6.8 0 0 0 12 17.1V20Z"/></svg>',
  audit:'<svg viewBox="0 0 24 24"><path d="M7 2h10v2h3v18H4V4h3V2Zm2 4v2h6V6H9Zm-1 6h8v-2H8v2Zm0 4h8v-2H8v2Z"/></svg>',
  badwords:'<svg viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm3.7 7.7L11 14.4l-2.7-2.7-1.4 1.4L11 17.2l6.1-6.1-1.4-1.4Z"/></svg>',
  legal:'<svg viewBox="0 0 24 24"><path d="M12 3 4 7v2h16V7l-8-4ZM6 11v7H4v2h16v-2h-2v-7h-2v7h-3v-7h-2v7H8v-7H6Z"/></svg>',
  health:'<svg viewBox="0 0 24 24"><path d="M12 21s-8-4.9-8-11a4.8 4.8 0 0 1 8-3.6A4.8 4.8 0 0 1 20 10c0 6.1-8 11-8 11Zm-1-5h2v-3h3v-2h-3V8h-2v3H8v2h3v3Z"/></svg>',
  modes:'<svg viewBox="0 0 24 24"><path d="M12 22a10 10 0 1 1 10-10 10 10 0 0 1-10 10Zm1-15h-2v6l5 3 1-1.7-4-2.3V7Z"/></svg>',
  onboarding:'<svg viewBox="0 0 24 24"><path d="M12 2 3 6v6c0 5 3.8 8.8 9 10 5.2-1.2 9-5 9-10V6l-9-4Zm-1 14-4-4 1.4-1.4 2.6 2.6 5.6-5.6L18 9l-7 7Z"/></svg>'
};
navIcon = function(id){ return premiumIconSvg[id] || '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg>'; };

function premiumRoleLabel(role){ return role==='child'?'Conta infantil':role==='parent'?'Responsável':'Administração'; }
function premiumInitials(name='KS'){ return String(name).split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase() || 'KS'; }
function premiumEnhanceShell(){
  document.body.classList.add('premium-ui');
  const content = $('.content');
  if(content && !$('.mobile-bottom-nav')){
    const bottom = document.createElement('div');
    bottom.className = 'mobile-bottom-nav';
    bottom.innerHTML = '<button data-mobile="home">Início</button><button data-mobile="friends">Amigos</button><button data-mobile="chats">Conversas</button><button data-mobile="notifications">Avisos</button>';
    content.appendChild(bottom);
    $$('[data-mobile]', bottom).forEach(b=>b.onclick=()=>{
      const view = b.dataset.mobile;
      const target = view==='chats' && state.role==='child' ? 'home' : view==='chats' ? 'chats' : view;
      navigate(target);
    });
  }
}

renderMissingProfile = function(){
  appEl.innerHTML='<main class="auth-layout"><section class="auth-card friendly-empty"><div class="empty-illustration">🔐</div><h1>Acesso em configuração</h1><p>Esta conta ainda não foi liberada. Peça para o responsável concluir o cadastro.</p><button class="primary" id="out">Sair</button></section></main>';
  $('#out').onclick=()=>signOut(auth);
};

renderAuth = function(){
  appEl.innerHTML=''; appEl.appendChild(clone('#auth-template'));
  document.body.classList.add('premium-login');
  $('.auth-card h2').textContent='Bem-vindo de volta';
  $('#login-btn').textContent='Entrar no KidSafe';
  $('#login-btn').onclick=async()=>{ try{ await signInWithEmailAndPassword(auth,$('#login-email').value.trim(),$('#login-password').value); }catch(e){ toast('Não foi possível entrar. Confira e-mail e senha.'); } };
};

renderDashboard = function(){
  document.body.classList.remove('premium-login');
  appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template'));
  premiumEnhanceShell();
  const avatar = imgFor(state.profile.avatarId);
  $('#user-chip').innerHTML=`<div class="profile-chip"><div class="profile-avatar">${state.role==='child'?`<img src="${avatar}" alt="avatar">`:premiumInitials(state.profile.name||state.user.email)}</div><div><b>${esc(state.profile.name||state.user.email)}</b><small>${premiumRoleLabel(state.role)}</small><div id="mini-notify"></div></div></div>`;
  $('#logout-btn').onclick=()=>signOut(auth);
  $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open');
  $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin' ? [['home','Visão geral'],['parents','Responsáveis'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['alerts','Alertas'],['badwords','Proteção'],['reports','Relatórios'],['audit','Histórico'],['legal','Termos']] : state.role==='parent' ? [['home','Resumo'],['onboarding','Guia'],['health','Saúde'],['children','Filhos'],['modes','Rotina'],['requests','Aprovações'],['chats','Conversas'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Avisos'],['settings','Ajustes']] : [['home','Conversar'],['onboarding','Guia'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  listenNotifications();
  navigate(items[0][0]);
};

const originalSetTitle = setTitle;
setTitle = function(t,s=''){
  originalSetTitle(t,s);
  const top = $('.topbar');
  if(top && !$('.topbar-actions')){
    const actions = document.createElement('div');
    actions.className = 'topbar-actions';
    actions.innerHTML = '<button class="top-action" data-go-top="notifications">🔔</button><button class="top-action" data-go-top="profile">🙂</button>';
    top.appendChild(actions);
    $$('[data-go-top]', actions).forEach(b=>b.onclick=()=>navigate(b.dataset.goTop));
  }
};

Views.admin_home = async()=>{ setTitle('Visão geral','Tudo que precisa acompanhar em um só lugar'); $('#view').innerHTML=`<div class="premium-hero panel col-12"><div><span class="eyebrow">KidSafe</span><h2>Ambiente familiar protegido</h2><p>Supervisione crianças, amizades, alertas e conversas com uma experiência mais clara e pronta para uso.</p></div><div class="hero-orb">KS</div></div><div class="grid dashboard-cards"><div class="panel col-3 stat"><span>Responsáveis</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Conversas</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div></div>`; $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts'); };
Views.parent_home = async()=>{ setTitle('Resumo da família','Acompanhe o essencial sem complicação'); $('#view').innerHTML=`<div class="premium-hero family panel"><div><span class="eyebrow">Hoje</span><h2>Como está a segurança dos seus filhos?</h2><p>Veja alertas, conversas e atalhos de rotina rapidamente.</p><div class="quick-actions"><button class="primary" data-go="health">Ver Saúde</button><button class="secondary" data-go="requests">Aprovar amizades</button><button class="secondary" data-go="modes">Rotina</button></div></div><div class="hero-orb">💚</div></div><div class="grid dashboard-cards"><div class="panel col-4 stat"><span>Filhos</span><b id="my-c">...</b></div><div class="panel col-4 stat"><span>Alertas</span><b id="my-a">...</b></div><div class="panel col-4 stat"><span>Conversas</span><b id="my-ch">...</b></div></div>`; const children=await myChildren(); $('#my-c').textContent=children.length; $('#my-a').textContent=await count('alerts','parentIds','array-contains',state.user.uid); $('#my-ch').textContent=await count('chats','parentIds','array-contains',state.user.uid); $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go)); };
Views.child_onboarding = ()=>renderOnboarding('child');
Views.child_groups = ()=>renderSimple('Grupos','Quando um responsável liberar, seus grupos aparecem aqui.');
Views.child_rules = ()=>renderSimple('Regras','Seja gentil. Não compartilhe telefone, endereço, escola, e-mail, links ou redes sociais. Avise seus pais se algo incomodar.');
Views.admin_badwords = ()=>renderSimple('Proteção','O app ajuda a bloquear palavrões, telefones, e-mails, links e endereços antes do envio.');
Views.admin_legal = ()=>renderSimple('Termos','Mantenha termos, política de privacidade e regras familiares revisados.');

renderChildChat = function(){
  setTitle('Conversar','Mensagens seguras com amigos aprovados');
  $('#view').innerHTML=`<div class="chat-layout premium-chat-layout"><aside class="chat-list premium-chat-list"><div class="chat-list-head"><h2>Conversas</h2><button class="round-action" data-open-friends="1">+</button></div><div class="search-wrap"><input id="chat-search" placeholder="Buscar conversa ou amigo..."></div><div id="chat-list" class="list chat-thread-list"></div><div class="section-divider"><span>Amigos</span></div><div id="chat-friends" class="list friend-thread-list"></div></aside><section id="chat-box" class="chat-box premium-chat-box"><div class="empty-chat premium-empty"><div class="empty-mascot">💬</div><h2>Escolha uma conversa</h2><p>Toque em um amigo para começar com segurança.</p></div></section></div>`;
  $('[data-open-friends]').onclick=()=>navigate('friends');
  listenChats(false); listenFriends('#chat-friends',true);
  $('#chat-search').addEventListener('input',e=>{
    const term=e.target.value.toLowerCase();
    $$('.chat-list .item').forEach(el=>el.style.display=el.textContent.toLowerCase().includes(term)?'':'none');
  });
};

selectChat = async function(chatId, supervisor=false){
  state.selectedChat=chatId;
  const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.');
  const chat={id:c.id,...c.data()};
  const disabled = state.role==='child' ? canChildChat() : 'supervisor';
  const title = chat.title || 'Conversa';
  $('#chat-box').innerHTML=`<header class="chat-head premium-chat-head"><div class="chat-person"><div class="chat-avatar-mini">${esc(title[0]||'C')}</div><div><b>${esc(title)}</b><small>${state.role==='child'?'Online no KidSafe':'Acompanhamento familiar'}</small></div></div><div class="chat-head-actions"><button class="round-action" id="chat-more" type="button">⋯</button></div></header><div id="messages" class="messages premium-messages"></div>${state.role==='child'?`<footer class="composer premium-composer"><div id="emoji-panel" class="emoji-popover hidden">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><button id="emoji-toggle" class="composer-icon" type="button" ${disabled?'disabled':''}>☺</button><textarea id="msg-text" rows="1" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Mensagem" ${disabled?'disabled':''}></textarea><button id="report-chat" class="composer-icon warn" type="button" title="Pedir ajuda">!</button><button id="send-msg" class="send-fab" ${disabled?'disabled':''} title="Enviar">➤</button>${disabled?`<small class="muted composer-note">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura: acompanhamento sem participar da conversa.</footer>`}`;
  if(state.role==='child'){
    $('#emoji-toggle').onclick=()=>$('#emoji-panel').classList.toggle('hidden');
    $$('[data-emoji]').forEach(b=>b.onclick=()=>{ const input=$('#msg-text'); input.value += b.dataset.emoji; input.focus(); $('#emoji-panel').classList.add('hidden'); autoGrow(input); });
    const input = $('#msg-text');
    input.addEventListener('input',()=>autoGrow(input));
    input.addEventListener('focus',()=>$('#emoji-panel').classList.add('hidden'));
    $('#send-msg').onclick=()=>sendMessage(chat);
    $('#report-chat').onclick=()=>renderReportDialog(chat);
    input.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(chat); } });
  }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(200));
  const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map((d,idx)=>{ const x=d.data(); const mine=x.senderId===state.user.uid; return `<div class="message-row ${mine?'mine':'theirs'}"><div class="bubble ${mine?'me':''}"><span class="bubble-sender">${esc(x.senderName||'')}</span><span class="bubble-text">${esc(x.text||'')}</span><small>${ts(x.createdAt)}</small>${state.role==='child'&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div></div>` }).join('')||'<div class="empty-chat"><div><div class="empty-mascot">✨</div><p>Envie a primeira mensagem.</p></div></div>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; });
  state.unsub.push(unsub);
};
function autoGrow(el){ el.style.height='auto'; el.style.height=Math.min(el.scrollHeight,130)+'px'; }

const originalListenNotifications = listenNotifications;
listenNotifications = function(){
  if(!state.user) return;
  const q=query(collection(db,'notifications'),where('userId','==',state.user.uid),where('read','==',false),limit(20));
  const unsub=onSnapshot(q,s=>{ const el=$('#mini-notify'); if(el) el.innerHTML=s.size?`<span class="mini-badge">${s.size}</span>`:''; });
  state.unsub.push(unsub);
};

sendMessage = async function(chat){
  const err=canChildChat(); if(err) return toast(err);
  const box=$('#msg-text'); const raw=(box.value||'').trim(); if(!raw) return; if(raw.length>MAX_MESSAGE_LENGTH) return toast('Mensagem muito longa.');
  const filtered=filterContent(raw);
  if(hasHighRisk(filtered)){
    await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],blockedBeforeSend:true,createdAt:serverTimestamp()}).catch(()=>{});
    await Promise.all((chat.parentIds||[state.profile.parentId]).map(pid=>notifyUnique(pid,'Mensagem protegida',`${state.profile.name} tentou compartilhar uma informação sensível. A mensagem não foi enviada.`,'alert','danger',notificationKey('alert',`${chat.id}:${Date.now()}`,pid))));
    return toast('Por segurança, não compartilhe telefone, endereço, e-mail, links ou redes sociais no chat.');
  }
  try{
    await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:state.profile.name||state.profile.username,text:filtered.text,originalText:filtered.hasAlert?raw:null,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||state.profile.parentIds||[state.profile.parentId],participants:chat.participants||[],createdAt:serverTimestamp()});
    await updateDoc(doc(db,'chats',chat.id),{lastMessage:filtered.text,updatedAt:serverTimestamp()}).catch(()=>{});
    if(filtered.hasAlert){ await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],createdAt:serverTimestamp()}); await Promise.all((chat.parentIds||[]).map(pid=>notifyUnique(pid,'Atenção na conversa',`${state.profile.name} enviou uma mensagem moderada.`,'alert','warning',notificationKey('alert',`${chat.id}:${Date.now()}`,pid)))); }
    box.value=''; autoGrow(box); await maybeAwardKindness(filtered, raw);
  }catch(e){ console.error(e); toast('Não foi possível enviar agora. Tente novamente em instantes.'); }
};

const originalRenderChildFriends = renderChildFriends;
renderChildFriends = function(){
  setTitle('Amigos','Adicione amigos e comece conversas aprovadas');
  $('#view').innerHTML=`<div class="grid friends-page"><section class="panel col-5 friend-add-card"><div class="panel-icon">👥</div><h2>Adicionar amigo</h2><p class="muted">Digite o código do amigo. O responsável recebe o pedido para aprovar.</p><label>Código do amigo<input id="friend-code" placeholder="Ex.: PEDRO4-1234"></label><button id="send-friend" class="primary full-width">Enviar pedido</button><div class="my-code-card"><span>Meu código</span><b>${esc(state.profile.friendCode||'sem código')}</b></div><h3>Pedidos</h3><div id="my-requests" class="list compact"></div></section><section class="panel col-7"><div class="section-title-row"><h2>Meus amigos</h2><span class="pill ok">Aprovados</span></div><div id="friends-list" class="list premium-friends-list"></div></section></div>`;
  $('#send-friend').onclick=sendFriendRequest; listenFriends('#friends-list', true); listenMyFriendRequests();
};

const originalRenderNotifications = renderNotifications;
renderNotifications = function(){
  setTitle('Central de avisos','Tudo organizado por prioridade');
  $('#view').innerHTML=`<section class="panel notifications-page"><div class="notification-tabs"><button class="secondary active" data-filter="all">Todas</button><button class="secondary" data-filter="friend_request">Amizades</button><button class="secondary" data-filter="alert">Segurança</button><button class="secondary" data-filter="report">Pedidos de ajuda</button><button class="secondary" data-filter="achievement">Conquistas</button></div><div id="notes" class="list notification-list"></div></section>`;
  let current='all';
  const render=(docs)=>{ const list=docs.filter(d=>current==='all'||d.data().type===current); $('#notes').innerHTML=list.map(d=>{const x=d.data(); const cls=x.resolved?'ok':x.severity==='danger'?'danger':x.severity==='warning'?'warn':''; return `<div class="item notification-card premium-note ${x.resolved?'resolved':''}"><div class="note-icon">${x.type==='friend_request'?'👥':x.type==='alert'?'🛡️':x.type==='report'?'🙋':'🔔'}</div><div><b>${esc(x.title)}</b> <span class="pill ${cls}">${esc(NOTIFICATION_TYPES[x.type]||x.type||'Aviso')}</span><br><small>${ts(x.createdAt)}</small><p>${esc(x.body||'')}</p></div><div class="actions"><button class="secondary" data-read="${d.id}">Lida</button><button class="ok" data-resolve="${d.id}">Resolver</button><button class="ghost" data-archive="${d.id}">Arquivar</button></div></div>`}).join('')||'<div class="friendly-empty"><div class="empty-illustration">🔕</div><h2>Nenhum aviso aqui</h2><p>Quando algo precisar de atenção, vai aparecer nesta tela.</p></div>'; $$('[data-read]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.read),{read:true,status:'read'})); $$('[data-resolve]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.resolve),{read:true,resolved:true,status:'resolved',resolvedAt:serverTimestamp()})); $$('[data-archive]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.archive),{archived:true,read:true,status:'archived'})); };
  $$('#view [data-filter]').forEach(b=>b.onclick=()=>{ $$('#view [data-filter]').forEach(x=>x.classList.remove('active')); b.classList.add('active'); current=b.dataset.filter; render(lastDocs||[]); });
  let lastDocs=[]; state.unsub.push(onSnapshot(query(collection(db,'notifications'),where('userId','==',state.user.uid),limit(120)),s=>{ lastDocs=s.docs.filter(d=>d.data().archived!==true); render(lastDocs); }));
};

/* ===== KidSafe v6: revisão de permissões, UX, grupos e supervisão familiar ===== */
function uniqueArray(arr){ return Array.from(new Set((arr||[]).filter(Boolean))); }
function safeName(u){ return esc(u?.name || u?.username || 'Criança'); }
async function getChildFriends(){
  const snap = await getDocs(query(collection(db,'friendships'),where('children','array-contains',state.user.uid),limit(100)));
  const rows=[];
  for(const d of snap.docs){
    const f=d.data();
    if(f.status && f.status !== 'active') continue;
    const id=(f.children||[]).find(x=>x!==state.user.uid);
    const u=await getUser(id);
    if(u) rows.push({friendshipId:d.id,id,...u});
  }
  return rows;
}
async function getChildrenForCurrentUser(){
  if(state.role==='admin'){
    const s=await getDocs(query(collection(db,'users'),where('role','==','child'),limit(250)));
    return s.docs.map(d=>({id:d.id,...d.data()}));
  }
  return myChildren();
}
function showModal(html){
  let old=$('#modal-root'); if(old) old.remove();
  const wrap=document.createElement('div'); wrap.id='modal-root'; wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal-card"><button class="modal-close" type="button" aria-label="Fechar">×</button>${html}</div>`;
  document.body.appendChild(wrap);
  $('.modal-close',wrap).onclick=()=>wrap.remove();
  wrap.addEventListener('click',e=>{ if(e.target===wrap) wrap.remove(); });
  return wrap;
}
function currentChatTitle(chat, childId=''){
  if(chat.title) return chat.title;
  const names=chat.participantNames || {};
  if(childId && names[childId]) return `Conversa de ${names[childId]}`;
  return chat.type === 'group' ? 'Grupo' : 'Conversa';
}
async function chatDocsForChild(childId){
  const s=await getDocs(query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(250)));
  return s.docs.map(d=>({id:d.id,...d.data()})).filter(c=>(c.participants||[]).includes(childId) && c.status!=='deleted').sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
}
async function softDeleteChat(chatId){
  const before=await getDoc(doc(db,'chats',chatId));
  await updateDoc(doc(db,'chats',chatId),{status:'deleted',deletedBy:state.user.uid,deletedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  await logDecision('chat_deleted_by_supervisor', chatId, before.data(), {status:'deleted'}).catch(()=>{});
  toast('Conversa removida da lista.');
}
async function sendParentMessage(chat){
  const box=$('#msg-text'); const raw=(box?.value||'').trim(); if(!raw) return;
  const childId = ($('#parent-child-context')?.value || (chat.participants||[]).find(id=>id!==state.user.uid) || '');
  const child = childId ? await getUser(childId) : null;
  const name = child ? `Responsável de ${child.name || child.username}: ${state.profile.name || 'Pai/Mãe'}` : `Responsável: ${state.profile.name || 'Pai/Mãe'}`;
  try{
    await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:name,senderRole:'parent',speakingAsChildId:childId||null,text:raw,parentIds:chat.parentIds||[state.user.uid],participants:chat.participants||[],createdAt:serverTimestamp()});
    await updateDoc(doc(db,'chats',chat.id),{lastMessage:raw,updatedAt:serverTimestamp()}).catch(()=>{});
    box.value=''; autoGrow(box);
  }catch(e){ console.error(e); toast('Não foi possível enviar a mensagem.'); }
}
async function sendAdminMessage(chat){
  const box=$('#msg-text'); const raw=(box?.value||'').trim(); if(!raw) return;
  try{
    await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:`Admin: ${state.profile.name || 'KidSafe'}`,senderRole:'admin',text:raw,parentIds:chat.parentIds||[],participants:chat.participants||[],createdAt:serverTimestamp()});
    await updateDoc(doc(db,'chats',chat.id),{lastMessage:raw,updatedAt:serverTimestamp()}).catch(()=>{});
    box.value=''; autoGrow(box);
  }catch(e){ console.error(e); toast('Não foi possível enviar como administrador.'); }
}

sendFriendRequest = async function(){
  try{
    const code=($('#friend-code').value||'').trim();
    const other=await findChildByCode(code);
    if(!other) return toast('Código não encontrado.');
    if(other.id===state.user.uid) return toast('Esse é o seu próprio código.');
    const pair=[state.user.uid,other.id].sort();
    const friendshipId=pair.join('_');
    const friendship=await getDoc(doc(db,'friendships',friendshipId));
    if(friendship.exists() && friendship.data().status==='active') return toast('Essa amizade já está aprovada.');
    const pending=await getDocs(query(collection(db,'friendRequests'),where('requestKey','==',friendshipId),where('status','==','pending'),limit(1))).catch(()=>null);
    if(pending && !pending.empty) return toast('Já existe um pedido aguardando aprovação.');
    const parentIds=uniqueArray([state.profile.parentId, ...(state.profile.parentIds||[]), other.parentId, ...(other.parentIds||[])]);
    const data={requestKey:friendshipId,fromChildId:state.user.uid,toChildId:other.id,fromName:state.profile.name||state.profile.username,toName:other.name||other.username,fromParentId:state.profile.parentId,toParentId:other.parentId,parentIds,childIds:[state.user.uid,other.id],status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
    const ref=await addDoc(collection(db,'friendRequests'),data);
    await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Pedido de amizade',`${state.profile.name||state.profile.username} quer conversar com ${other.name||other.username}.`,'friend_request','warning',notificationKey('friend_request',ref.id,pid))));
    await logDecision('friend_request_created', ref.id, {}, data).catch(()=>{});
    toast('Pedido enviado para aprovação.');
  }catch(e){ console.error(e); toast('Não foi possível enviar o pedido. Verifique as permissões publicadas.'); }
};

renderDashboard = function(){
  document.body.classList.remove('premium-login');
  appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template'));
  premiumEnhanceShell();
  const avatar = imgFor(state.profile.avatarId);
  $('#user-chip').innerHTML=`<div class="profile-chip clean"><div class="profile-avatar">${state.role==='child'?`<img src="${avatar}" alt="avatar">`:premiumInitials(state.profile.name||state.user.email)}</div><div class="profile-meta"><b>${esc(state.profile.name||state.user.email)}</b><small>${premiumRoleLabel(state.role)}</small></div><div id="mini-notify"></div></div>`;
  $('#logout-btn').onclick=()=>signOut(auth);
  $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open');
  $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin'
    ? [['home','Visão geral'],['tools','Ferramentas'],['parents','Responsáveis'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['groups','Grupos'],['blocked','Bloqueios'],['alerts','Alertas'],['badwords','Proteção'],['reports','Relatórios'],['audit','Histórico'],['legal','Termos']]
    : state.role==='parent'
      ? [['home','Resumo'],['health','Saúde'],['children','Filhos'],['chats','Conversas'],['groups','Grupos'],['requests','Aprovações'],['modes','Rotina'],['blocked','Bloqueios'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Avisos'],['settings','Ajustes']]
      : [['home','Conversar'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  listenNotifications();
  navigate(items[0][0]);
};

function renderRulesExperience(){
  setTitle('Regras do chat','Um guia divertido para conversar com segurança');
  const rules=[['💬','Fale com carinho','Use palavras gentis e trate seus amigos com respeito.'],['🔒','Guarde seus dados','Não envie telefone, endereço, escola, e-mail, links ou redes sociais.'],['👪','Peça ajuda','Se algo parecer estranho, toque em “Algo me incomodou”.'],['🌙','Respeite os horários','Quando o modo Sono, Escola ou Pausa estiver ativo, descanse um pouco.'],['⭐','Ganhe conquistas','Boas atitudes liberam medalhas de segurança e gentileza.']];
  $('#view').innerHTML=`<section class="rules-hero"><div><span class="eyebrow">KidSafe</span><h2>Combinados para um chat feliz</h2><p>Essas regras ajudam você a brincar, conversar e se proteger.</p></div><div class="rules-orb">🦊</div></section><section class="rules-grid">${rules.map(([icon,title,text])=>`<article class="rule-card"><div class="rule-icon">${icon}</div><h3>${title}</h3><p>${text}</p></article>`).join('')}</section><section class="panel promise-card"><h2>Meu combinado</h2><p>Eu vou conversar com respeito, proteger meus dados e chamar um responsável quando precisar.</p><button class="primary" id="rules-ok">Entendi</button></section>`;
  $('#rules-ok').onclick=()=>toast('Combinado! 💚');
}
Views.child_rules = renderRulesExperience;

renderChildGroups = function(){
  setTitle('Grupos','Crie grupos com amigos aprovados. Seus responsáveis também acompanham.');
  $('#view').innerHTML=`<div class="grid groups-page"><section class="panel col-5"><div class="panel-icon">🧩</div><h2>Criar grupo</h2><p class="muted">Escolha um nome e selecione amigos aprovados.</p><label>Nome do grupo<input id="group-name" maxlength="48" placeholder="Ex.: Time dos Games"></label><div id="group-friends" class="list choose-list"></div><button id="create-group" class="primary full-width">Criar grupo</button></section><section class="panel col-7"><h2>Meus grupos</h2><div id="child-groups" class="list"></div></section></div>`;
  getChildFriends().then(friends=>{
    $('#group-friends').innerHTML=friends.map(f=>`<label class="choose-row"><input type="checkbox" value="${f.id}" data-friend-name="${esc(f.name||f.username)}" data-friend-parent="${esc(f.parentId||'')}" data-friend-avatar="${esc(f.avatarId||'avatar_1')}"><img class="avatar" src="${imgFor(f.avatarId)}"><span>${esc(f.name||f.username)}</span></label>`).join('')||'<p class="muted">Você precisa ter amigos aprovados para criar grupos.</p>';
  });
  $('#create-group').onclick=async()=>{
    const name=($('#group-name').value||'').trim(); if(!name) return toast('Dê um nome para o grupo.');
    const selected=$$('#group-friends input[type=checkbox]:checked'); if(!selected.length) return toast('Escolha pelo menos um amigo.');
    const ids=uniqueArray([state.user.uid,...selected.map(i=>i.value)]);
    const parentIds=uniqueArray([state.profile.parentId,...(state.profile.parentIds||[]),...selected.map(i=>i.dataset.friendParent)]);
    const participantNames={[state.user.uid]:state.profile.name||state.profile.username};
    const participantAvatars={[state.user.uid]:state.profile.avatarId||'avatar_1'};
    selected.forEach(i=>{ participantNames[i.value]=i.dataset.friendName; participantAvatars[i.value]=i.dataset.friendAvatar; });
    try{
      const ref=await addDoc(collection(db,'chats'),{type:'group',title:name,participants:ids,parentIds,participantNames,participantAvatars,createdBy:state.user.uid,createdByRole:'child',status:'active',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:'Grupo criado'});
      await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Novo grupo criado',`${state.profile.name||state.profile.username} criou o grupo ${name}.`,'group','info',notificationKey('group',ref.id,pid))));
      toast('Grupo criado.'); navigate('groups');
    }catch(e){ console.error(e); toast('Não foi possível criar o grupo.'); }
  };
  const qref=query(collection(db,'chats'),where('participants','array-contains',state.user.uid),limit(100));
  state.unsub.push(onSnapshot(qref,s=>{ const groups=s.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.type==='group' && g.status!=='deleted'); $('#child-groups').innerHTML=groups.map(g=>`<button class="item full group-card" data-open-group="${g.id}"><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membros · ${esc(g.status||'ativo')}</small></div><span class="pill">Abrir</span></button>`).join('')||'<p>Você ainda não participa de grupos.</p>'; $$('[data-open-group]').forEach(b=>b.onclick=()=>{navigate('home'); setTimeout(()=>selectChat(b.dataset.openGroup),80);}); }));
};
Views.child_groups = renderChildGroups;

selectChat = async function(chatId, supervisor=false, options={}){
  state.selectedChat=chatId;
  const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.');
  const chat={id:c.id,...c.data()};
  const isChild=state.role==='child'; const isParent=state.role==='parent'; const isAdmin=state.role==='admin';
  const disabled = isChild ? canChildChat() : '';
  const title = currentChatTitle(chat, options.childId||'');
  const canWrite = isChild || options.allowParentSpeak || options.allowAdminSpeak;
  const contextSelect = isParent && canWrite ? `<select id="parent-child-context" class="context-select">${(chat.participants||[]).map(pid=>`<option value="${pid}" ${pid===options.childId?'selected':''}>Como responsável de ${esc((chat.participantNames||{})[pid]||'filho')}</option>`).join('')}</select>` : '';
  $('#chat-box').innerHTML=`<header class="chat-head premium-chat-head"><div class="chat-person"><div class="chat-avatar-mini">${esc((title||'C')[0])}</div><div><b>${esc(title)}</b><small>${chat.type==='group'?'Grupo supervisionado':isChild?'Conversa segura':'Supervisão familiar'}</small></div></div><div class="chat-head-actions">${isParent||isAdmin?`<button class="danger small" id="delete-chat" type="button">Remover</button>`:''}</div></header><div id="messages" class="messages premium-messages"></div>${canWrite?`<footer class="composer premium-composer">${contextSelect}<div id="emoji-panel" class="emoji-popover hidden">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><button id="emoji-toggle" class="composer-icon" type="button" ${disabled?'disabled':''}>☺</button><textarea id="msg-text" rows="1" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Mensagem" ${disabled?'disabled':''}></textarea>${isChild?`<button id="report-chat" class="composer-icon warn" type="button" title="Pedir ajuda">!</button>`:''}<button id="send-msg" class="send-fab" ${disabled?'disabled':''} title="Enviar">➤</button>${disabled?`<small class="muted composer-note">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura. Use “Falar como responsável” para participar identificado.</footer>`}`;
  if($('#delete-chat')) $('#delete-chat').onclick=async()=>{ if(confirm('Remover esta conversa da lista?')){ await softDeleteChat(chat.id); const box=$('#chat-box'); if(box) box.innerHTML='<div class="empty-chat"><p>Conversa removida.</p></div>'; } };
  if(canWrite){
    const panel=$('#emoji-panel'); const toggle=$('#emoji-toggle'); const input=$('#msg-text');
    toggle.onclick=(e)=>{ e.stopPropagation(); panel.classList.toggle('hidden'); };
    panel.addEventListener('click',e=>e.stopPropagation());
    document.addEventListener('click',()=>{ const p=$('#emoji-panel'); if(p) p.classList.add('hidden'); },{once:true});
    $$('[data-emoji]').forEach(b=>b.onclick=()=>{ input.value += b.dataset.emoji; input.focus(); panel.classList.add('hidden'); autoGrow(input); });
    input.addEventListener('input',()=>autoGrow(input));
    input.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); if(isChild) sendMessage(chat); else if(isParent) sendParentMessage(chat); else sendAdminMessage(chat); } });
    $('#send-msg').onclick=()=>{ if(isChild) sendMessage(chat); else if(isParent) sendParentMessage(chat); else sendAdminMessage(chat); };
    if($('#report-chat')) $('#report-chat').onclick=()=>renderReportDialog(chat);
  }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(250));
  const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{ const x=d.data(); const mine=x.senderId===state.user.uid; const role=x.senderRole==='parent'?'responsavel':x.senderRole==='admin'?'admin':''; return `<div class="message-row ${mine?'mine':'theirs'} ${role}"><div class="bubble ${mine?'me':''}"><span class="bubble-sender">${esc(x.senderName||'')}</span><span class="bubble-text">${esc(x.text||'')}</span><small>${ts(x.createdAt)}</small>${isChild&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div></div>`; }).join('')||'<div class="empty-chat"><div><div class="empty-mascot">✨</div><p>Envie a primeira mensagem.</p></div></div>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; });
  state.unsub.push(unsub);
};

renderChatSupervisor = function(isAdmin){
  setTitle(isAdmin?'Central de conversas':'Conversas dos filhos', isAdmin?'Veja, filtre e intervenha quando necessário.':'Selecione o filho e acompanhe as conversas.');
  $('#view').innerHTML=`<div class="supervisor-toolbar panel"><label>${isAdmin?'Filtrar por criança':'Filho selecionado'}<select id="child-filter"><option value="">Todos</option></select></label><span id="selected-child-pill" class="pill">Todos</span></div><div class="chat-layout supervisor-chat"><aside class="chat-list premium-chat-list"><div class="chat-list-head"><h2>Conversas</h2></div><div id="chat-list" class="list chat-thread-list"></div></aside><section id="chat-box" class="chat-box premium-chat-box"><div class="empty-chat premium-empty"><div class="empty-mascot">💬</div><h2>Selecione uma conversa</h2><p>Você pode visualizar, remover ou falar identificado como responsável.</p></div></section></div>`;
  getChildrenForCurrentUser().then(children=>{
    $('#child-filter').innerHTML='<option value="">Todos</option>'+children.map(c=>`<option value="${c.id}">${esc(c.name||c.username)}</option>`).join('');
    const render=async()=>{
      const childId=$('#child-filter').value; const child=children.find(c=>c.id===childId);
      $('#selected-child-pill').textContent=child?`Selecionado: ${child.name||child.username}`:'Todos';
      const snap=isAdmin?await getDocs(query(collection(db,'chats'),limit(250))):await getDocs(query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(250)));
      const docs=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.status!=='deleted' && (!childId || (c.participants||[]).includes(childId))).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
      $('#chat-list').innerHTML=docs.map(c=>`<button class="item full" data-chat="${c.id}"><div><b>${esc(currentChatTitle(c,childId))}</b><br><small>${esc(c.lastMessage||'Sem mensagens')} · ${(c.participants||[]).length} participante(s)</small></div></button>`).join('')||'<p>Nenhuma conversa para o filtro selecionado.</p>';
      $$('[data-chat]').forEach(b=>b.onclick=()=>selectChat(b.dataset.chat,true,{childId,allowParentSpeak:!isAdmin,allowAdminSpeak:isAdmin}));
    };
    $('#child-filter').onchange=render; render();
  });
};
Views.parent_chats=()=>renderChatSupervisor(false);
Views.admin_chats=()=>renderChatSupervisor(true);

async function openChildModal(childId){
  const child=await getUser(childId); if(!child) return toast('Filho não encontrado.');
  const modal=showModal(`<div class="child-modal-head"><img class="big-avatar" src="${imgFor(child.avatarId)}"><div><h2>${safeName(child)}</h2><p>@${esc(child.username||'')} · código ${esc(child.friendCode||'')}</p></div></div><div class="modal-tabs"><button class="secondary active" data-tab="data">Dados</button><button class="secondary" data-tab="chats">Conversas</button></div><div id="child-modal-body"></div>`);
  const body=$('#child-modal-body',modal);
  const renderData=()=>{
    body.innerHTML=`<div class="form-grid"><label>Nome<input id="modal-child-name" value="${esc(child.name||'')}"></label><label>Usuário<input id="modal-child-username" value="${esc(child.username||'')}"></label><label>Limite diário<input id="modal-child-limit" type="number" value="${child.dailyLimitMinutes||60}"></label><label>Início permitido<input id="modal-child-start" type="time" value="${child.allowedStartTime||'08:00'}"></label><label>Fim permitido<input id="modal-child-end" type="time" value="${child.allowedEndTime||'20:00'}"></label><label>Status<select id="modal-child-status"><option value="active">Ativo</option><option value="blocked">Bloqueado</option></select></label><label><input id="modal-contacts" type="checkbox"> Somente contatos aprovados</label><label><input id="modal-groups" type="checkbox"> Permitir grupos</label><label><input id="modal-private" type="checkbox"> Permitir conversas privadas</label><label><input id="modal-links" type="checkbox"> Bloquear links</label></div><button class="primary" id="save-child-modal">Salvar alterações</button>`;
    $('#modal-child-status').value=child.status||'active'; $('#modal-contacts').checked=child.contactsOnly!==false; $('#modal-groups').checked=child.allowGroups!==false; $('#modal-private').checked=child.allowPrivateChats!==false; $('#modal-links').checked=child.blockLinks!==false;
    $('#save-child-modal').onclick=async()=>{ const upd={name:$('#modal-child-name').value.trim(),username:$('#modal-child-username').value.trim(),dailyLimitMinutes:Number($('#modal-child-limit').value||60),allowedStartTime:$('#modal-child-start').value,allowedEndTime:$('#modal-child-end').value,status:$('#modal-child-status').value,contactsOnly:$('#modal-contacts').checked,allowGroups:$('#modal-groups').checked,allowPrivateChats:$('#modal-private').checked,blockLinks:$('#modal-links').checked,updatedAt:serverTimestamp()}; await updateDoc(doc(db,'users',childId),upd); Object.assign(child,upd); toast('Cadastro atualizado.'); };
  };
  const renderChats=async()=>{
    body.innerHTML='<p class="muted">Carregando conversas...</p>';
    const chats=await chatDocsForChild(childId);
    body.innerHTML=chats.map(c=>`<div class="item"><div><b>${esc(currentChatTitle(c,childId))}</b><br><small>${esc(c.lastMessage||'Sem mensagens')}</small></div><div class="actions"><button class="secondary" data-view-chat="${c.id}">Ver</button><button class="primary" data-talk-chat="${c.id}">Falar como responsável</button><button class="danger" data-delete-chat="${c.id}">Deletar</button></div></div>`).join('')||'<p>Nenhuma conversa encontrada.</p>';
    $$('[data-view-chat]',body).forEach(b=>b.onclick=()=>{ modal.remove(); navigate('chats'); setTimeout(()=>selectChat(b.dataset.viewChat,true,{childId}),150); });
    $$('[data-talk-chat]',body).forEach(b=>b.onclick=()=>{ modal.remove(); navigate('chats'); setTimeout(()=>selectChat(b.dataset.talkChat,true,{childId,allowParentSpeak:true}),150); });
    $$('[data-delete-chat]',body).forEach(b=>b.onclick=async()=>{ if(confirm('Deletar/remover esta conversa?')){ await softDeleteChat(b.dataset.deleteChat); renderChats(); } });
  };
  $$('[data-tab]',modal).forEach(b=>b.onclick=()=>{ $$('[data-tab]',modal).forEach(x=>x.classList.remove('active')); b.classList.add('active'); b.dataset.tab==='data'?renderData():renderChats(); });
  renderData();
}

const oldRenderChildrenListV6 = (typeof renderChildrenList !== 'undefined') ? renderChildrenList : renderChildren;
renderChildrenList = function(isAdmin){
  oldRenderChildrenListV6(isAdmin);
  setTimeout(()=>{
    const list=$('#children-list'); if(!list) return;
    list.addEventListener('click',e=>{
      const item=e.target.closest('[data-child-card]');
      if(item && !e.target.closest('button')) openChildModal(item.dataset.childCard);
    });
  },200);
};
const oldToggleChildBlockV6 = (typeof toggleChildBlock !== 'undefined') ? toggleChildBlock : null;
// reforça os cards clicáveis sem trocar toda a lógica original
const _childrenObserver = new MutationObserver(()=>{
  const list=$('#children-list'); if(!list) return;
  $$('.item',list).forEach(el=>{
    const id=el.querySelector('[data-edit-child]')?.dataset.editChild || el.querySelector('[data-block-child]')?.dataset.blockChild;
    if(id){ el.dataset.childCard=id; el.classList.add('clickable-child'); }
  });
});
_childrenObserver.observe(document.body,{childList:true,subtree:true});

function renderAdminTools(){
  setTitle('Ferramentas administrativas','Recursos para operação, suporte e segurança');
  $('#view').innerHTML=`<div class="grid admin-tools"><section class="panel col-4"><h2>Operação</h2><div class="stack"><button class="secondary" data-tool="refresh">Atualizar painel</button><button class="secondary" data-tool="export-users">Exportar usuários</button><button class="secondary" data-tool="export-alerts">Exportar alertas</button></div></section><section class="panel col-4"><h2>Segurança</h2><div class="stack"><button class="secondary" data-tool="open-alerts">Ver alertas</button><button class="secondary" data-tool="open-blocked">Bloqueios</button><button class="secondary" data-tool="open-audit">Histórico</button></div></section><section class="panel col-4"><h2>Conversas</h2><div class="stack"><button class="secondary" data-tool="open-chats">Monitorar conversas</button><button class="secondary" data-tool="open-groups">Gerenciar grupos</button><button class="secondary" data-tool="open-reports">Relatórios</button></div></section><section class="panel col-12"><h2>Busca rápida</h2><input id="admin-search" placeholder="Buscar por nome, usuário ou e-mail"><div id="admin-search-results" class="list"></div></section></div>`;
  $('[data-tool="refresh"]').onclick=()=>navigate('home'); $('[data-tool="open-alerts"]').onclick=()=>navigate('alerts'); $('[data-tool="open-blocked"]').onclick=()=>navigate('blocked'); $('[data-tool="open-audit"]').onclick=()=>navigate('audit'); $('[data-tool="open-chats"]').onclick=()=>navigate('chats'); $('[data-tool="open-groups"]').onclick=()=>navigate('groups'); $('[data-tool="open-reports"]').onclick=()=>navigate('reports');
  $('[data-tool="export-users"]').onclick=async()=>{ const s=await getDocs(query(collection(db,'users'),limit(500))); downloadText('usuarios-kidsafe.txt',s.docs.map(d=>JSON.stringify({id:d.id,...d.data()},null,2)).join('\n\n')); };
  $('[data-tool="export-alerts"]').onclick=async()=>{ const s=await getDocs(query(collection(db,'alerts'),limit(500))); downloadText('alertas-kidsafe.txt',s.docs.map(d=>JSON.stringify({id:d.id,...d.data()},null,2)).join('\n\n')); };
  $('#admin-search').addEventListener('input',async e=>{ const term=e.target.value.toLowerCase().trim(); if(term.length<2){ $('#admin-search-results').innerHTML=''; return; } const s=await getDocs(query(collection(db,'users'),limit(200))); const rows=s.docs.map(d=>({id:d.id,...d.data()})).filter(u=>`${u.name||''} ${u.username||''} ${u.email||''}`.toLowerCase().includes(term)); $('#admin-search-results').innerHTML=rows.map(u=>`<div class="item"><div><b>${esc(u.name||u.username||u.email)}</b><br><small>${esc(u.role||'')} · ${esc(u.email||u.username||'')}</small></div>${u.role==='child'?`<button class="secondary" data-admin-child="${u.id}">Abrir</button>`:''}</div>`).join('')||'<p>Nada encontrado.</p>'; $$('[data-admin-child]').forEach(b=>b.onclick=()=>openChildModal(b.dataset.adminChild)); });
}
Views.admin_tools=renderAdminTools;

const oldAdminHomeV6 = Views.admin_home;
Views.admin_home = async()=>{
  setTitle('Visão geral','Central completa de operação do KidSafe');
  $('#view').innerHTML=`<div class="premium-hero panel col-12"><div><span class="eyebrow">Admin</span><h2>Controle total da plataforma</h2><p>Usuários, conversas, grupos, alertas, relatórios e histórico em uma única área.</p><div class="quick-actions"><button class="primary" data-go="tools">Abrir ferramentas</button><button class="secondary" data-go="chats">Conversas</button><button class="secondary" data-go="alerts">Alertas</button></div></div><div class="hero-orb">🛡️</div></div><div class="grid dashboard-cards"><div class="panel col-3 stat"><span>Responsáveis</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Conversas</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div></div><section class="panel"><h2>Ações rápidas</h2><div class="actions"><button class="secondary" data-go="parents">Responsáveis</button><button class="secondary" data-go="children">Crianças</button><button class="secondary" data-go="groups">Grupos</button><button class="secondary" data-go="audit">Histórico</button></div></section>`;
  $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts'); $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));
};

/* ===== KidSafe v9: acabamento final UX, admin refinado, grupos WhatsApp-like e logo nova ===== */
function roleLabel(role){ return role==='admin'?'Administrador':role==='parent'?'Responsável':'Criança'; }
function statusLabel(v){ return v==='blocked'?'Bloqueado':v==='deleted'?'Excluído':'Ativo'; }
async function allParents(){ const s=await getDocs(query(collection(db,'users'),where('role','==','parent'),limit(300))); return s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||'')); }
async function childrenOfParent(parentId){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),where('parentId','==',parentId),limit(100))); return s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||'')); }
async function allChildren(){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),limit(300))); return s.docs.map(d=>({id:d.id,...d.data()})); }
function childCard(c){ return `<button class="item full child-pick-card" data-child-pick="${c.id}"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><b>${esc(c.name||c.username)}</b><br><small>@${esc(c.username||'')} · ${statusLabel(c.status)}</small></div></div><span class="pill">Abrir</span></button>`; }
function parentCard(p){ return `<div class="item parent-card"><div><b>${esc(p.name||p.email||'Responsável')}</b><br><small>${esc(p.email||'')} · ${statusLabel(p.status)}</small></div><div class="actions"><button class="secondary" data-parent-children="${p.id}">Filhos</button><button class="secondary" data-edit-parent="${p.id}">Editar</button><button class="danger" data-toggle-parent="${p.id}">${p.status==='blocked'?'Desbloquear':'Bloquear'}</button><button class="danger" data-delete-parent="${p.id}">Excluir</button></div></div>`; }

renderDashboard = function(){
  appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template'));
  const chip=$('#user-chip');
  if(chip) chip.innerHTML=`<div class="mini-profile"><div class="mini-avatar">${esc((state.profile.name||state.user.email||'K')[0])}</div><div><b>${esc(state.profile.name||state.user.email)}</b><small>${roleLabel(state.role)} <span id="mini-notify"></span></small></div></div>`;
  $('#logout-btn').onclick=()=>signOut(auth);
  $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open');
  $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin'
    ? [['home','Visão geral'],['parents','Responsáveis'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['groups','Grupos'],['alerts','Alertas'],['badwords','Proteção'],['reports','Relatórios'],['audit','Histórico'],['legal','Termos']]
    : state.role==='parent'
      ? [['home','Resumo'],['health','Saúde'],['children','Filhos'],['chats','Conversas'],['groups','Grupos'],['requests','Aprovações'],['modes','Rotina'],['blocked','Bloqueios'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Avisos'],['settings','Ajustes']]
      : [['home','Conversar'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  listenNotifications(); navigate(items[0][0]);
};

Views.admin_home = async()=>{
  setTitle('Visão geral','Resumo operacional, atalhos e sinais importantes');
  $('#view').innerHTML=`<div class="premium-hero panel"><div><span class="eyebrow">Visão geral</span><h2>Central de acompanhamento familiar</h2><p>Veja o panorama do app e acesse rapidamente responsáveis, crianças, conversas e grupos.</p><div class="quick-actions"><button class="primary" data-go="parents">Responsáveis</button><button class="secondary" data-go="health">Saúde</button><button class="secondary" data-go="groups">Grupos</button></div></div><div class="hero-logo"><img src="assets/brand/logo-192.png" alt="KidSafe"></div></div><div class="grid dashboard-cards"><div class="panel col-3 stat"><span>Responsáveis</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Conversas</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div></div><section class="panel"><h2>Ferramentas rápidas</h2><div class="actions"><button class="secondary" data-go="parents">Gerenciar responsáveis</button><button class="secondary" data-go="children">Gerenciar crianças</button><button class="secondary" data-go="chats">Filtrar conversas</button><button class="secondary" data-go="reports">Exportações</button></div></section>`;
  $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts');
  $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));
};

function bindParentListActions(){
  $$('[data-parent-children]').forEach(b=>b.onclick=()=>openParentChildrenModal(b.dataset.parentChildren));
  $$('[data-edit-parent]').forEach(b=>b.onclick=()=>openParentEditModal(b.dataset.editParent));
  $$('[data-toggle-parent]').forEach(b=>b.onclick=async()=>{ const u=await getUser(b.dataset.toggleParent); const next=u.status==='blocked'?'active':'blocked'; await updateDoc(doc(db,'users',u.id),{status:next,updatedAt:serverTimestamp()}); toast(next==='blocked'?'Responsável bloqueado.':'Responsável desbloqueado.'); navigate('parents'); });
  $$('[data-delete-parent]').forEach(b=>b.onclick=async()=>{ if(!confirm('Excluir este responsável da lista?')) return; await updateDoc(doc(db,'users',b.dataset.deleteParent),{status:'deleted',deletedAt:serverTimestamp(),updatedAt:serverTimestamp()}); toast('Responsável removido da lista.'); navigate('parents'); });
}
Views.admin_parents = async()=>{
  setTitle('Responsáveis','Pesquise, edite, bloqueie ou veja filhos vinculados');
  const parents=await allParents();
  $('#view').innerHTML=`<section class="panel admin-filter"><div class="section-title-row"><h2>Responsáveis</h2><button class="primary" id="new-parent-btn">Novo responsável</button></div><input id="parent-search" placeholder="Pesquisar por nome ou e-mail"><div id="parents-list" class="list"></div></section>`;
  const render=()=>{ const term=($('#parent-search').value||'').toLowerCase().trim(); const rows=parents.filter(p=>`${p.name||''} ${p.email||''}`.toLowerCase().includes(term) && p.status!=='deleted'); $('#parents-list').innerHTML=rows.map(parentCard).join('')||'<p>Nenhum responsável encontrado.</p>'; bindParentListActions(); };
  $('#parent-search').oninput=render; $('#new-parent-btn').onclick=()=>openParentCreateModal(); render();
};
async function openParentCreateModal(){
  const modal=showModal(`<h2>Novo responsável</h2><div class="form-grid"><label>Nome<input id="p-new-name"></label><label>E-mail<input id="p-new-email" type="email"></label><label>Senha inicial<input id="p-new-pass" value="Pai@123456"></label></div><button class="primary" id="create-parent-modal">Criar responsável</button>`);
  $('#create-parent-modal',modal).onclick=async()=>{ try{ const uid=await createSecondaryUser($('#p-new-email',modal).value.trim(),$('#p-new-pass',modal).value); await setDoc(doc(db,'users',uid),{role:'parent',name:$('#p-new-name',modal).value.trim(),email:$('#p-new-email',modal).value.trim(),status:'active',children:[],createdAt:serverTimestamp(),createdBy:state.user.uid}); modal.remove(); toast('Responsável criado.'); navigate('parents'); }catch(e){ toast(e.message); } };
}
async function openParentEditModal(parentId){
  const p=await getUser(parentId); const modal=showModal(`<h2>Editar responsável</h2><div class="form-grid"><label>Nome<input id="parent-edit-name" value="${esc(p.name||'')}"></label><label>E-mail<input id="parent-edit-email" value="${esc(p.email||'')}"></label><label>Status<select id="parent-edit-status"><option value="active">Ativo</option><option value="blocked">Bloqueado</option><option value="deleted">Excluído</option></select></label></div><button class="primary" id="save-parent-edit">Salvar</button>`);
  $('#parent-edit-status',modal).value=p.status||'active';
  $('#save-parent-edit',modal).onclick=async()=>{ await updateDoc(doc(db,'users',parentId),{name:$('#parent-edit-name',modal).value.trim(),email:$('#parent-edit-email',modal).value.trim(),status:$('#parent-edit-status',modal).value,updatedAt:serverTimestamp()}); modal.remove(); toast('Responsável atualizado.'); navigate('parents'); };
}
async function openParentChildrenModal(parentId, mode='children'){
  const p=await getUser(parentId); const children=await childrenOfParent(parentId);
  const modal=showModal(`<div class="section-title-row"><div><h2>${esc(p.name||p.email||'Responsável')}</h2><p class="muted">Selecione uma criança para abrir os recursos.</p></div></div><div class="list">${children.map(childCard).join('')||'<p>Nenhuma criança vinculada.</p>'}</div>`);
  $$('[data-child-pick]',modal).forEach(b=>b.onclick=()=>{ const childId=b.dataset.childPick; modal.remove(); if(mode==='health') openChildHealthModal(childId); else openChildModal(childId); });
}

Views.admin_children = async()=>{
  setTitle('Crianças','Escolha primeiro o responsável para gerenciar seus filhos');
  const parents=await allParents();
  $('#view').innerHTML=`<section class="panel admin-filter"><h2>Selecionar responsável</h2><input id="child-parent-search" placeholder="Pesquisar responsável"><div id="parent-child-list" class="list"></div></section>`;
  const render=()=>{ const term=($('#child-parent-search').value||'').toLowerCase().trim(); const rows=parents.filter(p=>`${p.name||''} ${p.email||''}`.toLowerCase().includes(term) && p.status!=='deleted'); $('#parent-child-list').innerHTML=rows.map(p=>`<button class="item full" data-open-parent-children="${p.id}"><div><b>${esc(p.name||p.email)}</b><br><small>${esc(p.email||'')}</small></div><span class="pill">Ver filhos</span></button>`).join('')||'<p>Nenhum responsável encontrado.</p>'; $$('[data-open-parent-children]').forEach(b=>b.onclick=()=>openParentChildrenModal(b.dataset.openParentChildren)); };
  $('#child-parent-search').oninput=render; render();
};

Views.admin_health = async()=>{
  setTitle('Saúde','Selecione um responsável e depois a criança');
  const parents=await allParents();
  $('#view').innerHTML=`<section class="panel admin-filter"><h2>Responsáveis</h2><input id="health-parent-search" placeholder="Pesquisar responsável"><div id="health-parent-list" class="list"></div></section>`;
  const render=()=>{ const term=($('#health-parent-search').value||'').toLowerCase().trim(); const rows=parents.filter(p=>`${p.name||''} ${p.email||''}`.toLowerCase().includes(term) && p.status!=='deleted'); $('#health-parent-list').innerHTML=rows.map(p=>`<button class="item full" data-health-parent="${p.id}"><div><b>${esc(p.name||p.email)}</b><br><small>${esc(p.email||'')}</small></div><span class="pill">Selecionar</span></button>`).join('')||'<p>Nenhum responsável encontrado.</p>'; $$('[data-health-parent]').forEach(b=>b.onclick=()=>openParentChildrenModal(b.dataset.healthParent,'health')); };
  $('#health-parent-search').oninput=render; render();
};
async function openChildHealthModal(childId){
  const c=await getUser(childId); const m=await childMetrics(c); const risk=calcRisk({...m,reports:await countWhere('reports',[where('childId','==',c.id)]).catch(()=>0)}); const [label,cls]=riskLabel(risk);
  showModal(`<div class="child-modal-head"><img class="big-avatar" src="${imgFor(c.avatarId)}"><div><h2>${esc(c.name||c.username)}</h2><p class="muted">@${esc(c.username||'')} · ${statusLabel(c.status)}</p><span class="pill ${cls}">Risco ${label} · ${risk}/100</span></div></div><div class="risk-bar"><span style="width:${risk}%"></span></div><div class="health-grid"><div><b>${m.chats}</b><span>Conversas</span></div><div><b>${m.friendships}</b><span>Amigos</span></div><div><b>${m.alerts}</b><span>Alertas</span></div><div><b>${c.dailyLimitMinutes||0}</b><span>min/dia</span></div></div><div class="actions"><button class="primary" data-open-child="${c.id}">Abrir cadastro</button></div>`);
  const btn=$('[data-open-child]'); if(btn) btn.onclick=()=>{ $('#modal-root')?.remove(); openChildModal(c.id); };
}

async function renderAdminFilteredChats(kind='chats'){
  setTitle(kind==='groups'?'Grupos':'Conversas', kind==='groups'?'Filtre por responsável e criança para gerenciar grupos.':'Filtre por responsável e criança para ver conversas.');
  const parents=await allParents();
  $('#view').innerHTML=`<div class="supervisor-toolbar panel"><label>Responsável<select id="adm-parent"><option value="">Selecione</option>${parents.filter(p=>p.status!=='deleted').map(p=>`<option value="${p.id}">${esc(p.name||p.email)}</option>`).join('')}</select></label><label>Criança<select id="adm-child"><option value="">Todas</option></select></label><span id="adm-filter-pill" class="pill">Selecione um responsável</span></div><div class="chat-layout supervisor-chat"><aside class="chat-list premium-chat-list"><div class="chat-list-head"><h2>${kind==='groups'?'Grupos':'Conversas'}</h2></div><div id="chat-list" class="list chat-thread-list"></div></aside><section id="chat-box" class="chat-box premium-chat-box"><div class="empty-chat premium-empty"><div class="empty-mascot">💬</div><h2>Selecione um item</h2><p>Use os filtros para reduzir a lista.</p></div></section></div>`;
  async function loadChildren(){ const pid=$('#adm-parent').value; const kids=pid?await childrenOfParent(pid):[]; $('#adm-child').innerHTML='<option value="">Todas</option>'+kids.map(c=>`<option value="${c.id}">${esc(c.name||c.username)}</option>`).join(''); await renderList(); }
  async function renderList(){ const pid=$('#adm-parent').value; const childId=$('#adm-child').value; if(!pid){ $('#chat-list').innerHTML='<p>Selecione um responsável.</p>'; return; } const snap=await getDocs(query(collection(db,'chats'),where('parentIds','array-contains',pid),limit(250))); let docs=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.status!=='deleted'); if(kind==='groups') docs=docs.filter(c=>c.type==='group'); else docs=docs.filter(c=>c.type!=='group'); if(childId) docs=docs.filter(c=>(c.participants||[]).includes(childId)); $('#adm-filter-pill').textContent=childId?'Criança selecionada':'Todas as crianças do responsável'; $('#chat-list').innerHTML=docs.map(c=>`<button class="item full" data-chat="${c.id}"><div><b>${esc(currentChatTitle(c,childId))}</b><br><small>${esc(c.lastMessage||c.description||'Sem mensagens')} · ${(c.participants||[]).length} membro(s)</small></div></button>`).join('')||'<p>Nada encontrado neste filtro.</p>'; $$('[data-chat]').forEach(b=>b.onclick=()=>selectChat(b.dataset.chat,true,{childId,allowAdminSpeak:true})); }
  $('#adm-parent').onchange=loadChildren; $('#adm-child').onchange=renderList; renderList();
}
Views.admin_chats=()=>renderAdminFilteredChats('chats');
Views.admin_groups=()=>renderAdminFilteredChats('groups');

async function openGroupProfileModal(chat){
  const isGroup=chat.type==='group'; if(!isGroup) return;
  const members=[]; for(const id of (chat.participants||[])){ const u=await getUser(id); if(u) members.push(u); }
  const friends=state.role==='child'?await getChildFriends():[];
  const modal=showModal(`<div class="group-profile"><div class="group-photo"><img src="${chat.imageUrl||'assets/brand/logo-192.png'}" alt="Grupo"></div><h2>Perfil do grupo</h2><div class="form-grid"><label>Nome do grupo<input id="group-name" value="${esc(chat.title||'Grupo')}"></label><label>Imagem do grupo<select id="group-image"><option value="assets/brand/logo-192.png">Balões KidSafe</option>${avatars.map(a=>`<option value="${a.src}">${a.id.replace('avatar_','Mascote ')}</option>`).join('')}</select></label><label class="full-field">Descrição<textarea id="group-desc" rows="3">${esc(chat.description||'')}</textarea></label></div><button class="primary" id="save-group-profile">Salvar grupo</button><h3>Membros</h3><div class="list compact">${members.map(m=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(m.avatarId)}"><div><b>${esc(m.name||m.username)}</b><br><small>@${esc(m.username||'')}</small></div></div></div>`).join('')||'<p>Nenhum membro.</p>'}</div>${state.role==='child'?`<h3>Adicionar membro</h3><p class="muted">Escolha um amigo aprovado. O grupo continuará supervisionado pelos responsáveis.</p><div class="list compact">${friends.filter(f=>!(chat.participants||[]).includes(f.id)).map(f=>`<button class="item full" data-add-member="${f.id}"><div class="item-main"><img class="avatar" src="${imgFor(f.avatarId)}"><div><b>${esc(f.name||f.username)}</b><br><small>@${esc(f.username||'')}</small></div></div><span class="pill">Adicionar</span></button>`).join('')||'<p>Nenhum amigo disponível para adicionar.</p>'}</div>`:''}</div>`);
  const imageSel=$('#group-image',modal); if(chat.imageUrl) imageSel.value=chat.imageUrl;
  $('#save-group-profile',modal).onclick=async()=>{ await updateDoc(doc(db,'chats',chat.id),{title:$('#group-name',modal).value.trim()||'Grupo',description:$('#group-desc',modal).value.trim(),imageUrl:$('#group-image',modal).value,updatedAt:serverTimestamp()}); toast('Grupo atualizado.'); modal.remove(); selectChat(chat.id); };
  $$('[data-add-member]',modal).forEach(b=>b.onclick=async()=>{ const u=await getUser(b.dataset.addMember); const parentIds=uniqueArray([...(chat.parentIds||[]), u.parentId, ...(u.parentIds||[])]); await updateDoc(doc(db,'chats',chat.id),{participants:arrayUnion(u.id),parentIds,updatedAt:serverTimestamp()}); toast('Membro adicionado.'); modal.remove(); selectChat(chat.id); });
}

selectChat = async function(chatId, supervisor=false, options={}){
  state.selectedChat=chatId;
  const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.');
  const chat={id:c.id,...c.data()};
  const isChild=state.role==='child'; const isParent=state.role==='parent'; const isAdmin=state.role==='admin'; const isGroup=chat.type==='group';
  const disabled = isChild ? canChildChat() : '';
  const title = currentChatTitle(chat, options.childId||'');
  const canWrite = isChild || options.allowParentSpeak || options.allowAdminSpeak;
  const contextSelect = isParent && canWrite ? `<select id="parent-child-context" class="context-select">${(chat.participants||[]).map(pid=>`<option value="${pid}" ${pid===options.childId?'selected':''}>Como responsável de ${esc((chat.participantNames||{})[pid]||'filho')}</option>`).join('')}</select>` : '';
  $('#chat-box').innerHTML=`<header class="chat-head premium-chat-head ${isGroup?'clickable-head':''}" id="chat-profile-head"><div class="chat-person"><div class="chat-avatar-mini">${isGroup?`<img src="${chat.imageUrl||'assets/brand/logo-192.png'}" alt="">`:esc((title||'C')[0])}</div><div><b>${esc(title)}</b><small>${isGroup?'Toque para ver perfil do grupo':isChild?'Conversa segura':'Supervisão familiar'}</small></div></div><div class="chat-head-actions">${isGroup?'<button class="secondary small" id="group-info-btn" type="button">Perfil</button>':''}${(isParent||isAdmin)?`<button class="danger small" id="delete-chat" type="button">Remover</button>`:''}</div></header><div id="messages" class="messages premium-messages"></div>${canWrite?`<footer class="composer premium-composer">${contextSelect}<div id="emoji-panel" class="emoji-popover hidden">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><button id="emoji-toggle" class="composer-icon" type="button" ${disabled?'disabled':''}>☺</button><textarea id="msg-text" rows="1" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Mensagem" ${disabled?'disabled':''}></textarea>${isChild?`<button id="report-chat" class="composer-icon warn" type="button" title="Pedir ajuda">!</button>`:''}<button id="send-msg" class="send-fab" ${disabled?'disabled':''} title="Enviar">➤</button>${disabled?`<small class="muted composer-note">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura. Use “Falar como responsável” para participar identificado.</footer>`}`;
  if(isGroup){ $('#chat-profile-head').onclick=(e)=>{ if(!e.target.closest('#delete-chat')) openGroupProfileModal(chat); }; $('#group-info-btn')?.addEventListener('click',e=>{ e.stopPropagation(); openGroupProfileModal(chat); }); }
  if($('#delete-chat')) $('#delete-chat').onclick=async(e)=>{ e.stopPropagation(); if(confirm('Remover esta conversa da lista?')){ await softDeleteChat(chat.id); $('#chat-box').innerHTML='<div class="empty-chat"><p>Conversa removida.</p></div>'; } };
  if(canWrite){ const panel=$('#emoji-panel'); const toggle=$('#emoji-toggle'); const input=$('#msg-text');
    const closeEmoji=(ev)=>{ if(panel && !panel.classList.contains('hidden') && !ev.target.closest('#emoji-panel') && !ev.target.closest('#emoji-toggle')) panel.classList.add('hidden'); };
    toggle.onclick=(e)=>{ e.stopPropagation(); panel.classList.toggle('hidden'); };
    document.addEventListener('click',closeEmoji);
    state.unsub.push(()=>document.removeEventListener('click',closeEmoji));
    $$('[data-emoji]').forEach(b=>b.onclick=()=>{ input.value += b.dataset.emoji; input.focus(); panel.classList.add('hidden'); autoGrow(input); });
    input.addEventListener('input',()=>autoGrow(input));
    input.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); if(isChild) sendMessage(chat); else if(isParent) sendParentMessage(chat); else sendAdminMessage(chat); } });
    $('#send-msg').onclick=()=>{ if(isChild) sendMessage(chat); else if(isParent) sendParentMessage(chat); else sendAdminMessage(chat); };
    if($('#report-chat')) $('#report-chat').onclick=()=>renderReportDialog(chat);
  }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(250));
  const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{ const x=d.data(); const mine=x.senderId===state.user.uid; const role=x.senderRole==='parent'?'responsavel':x.senderRole==='admin'?'admin':''; return `<div class="message-row ${mine?'mine':'theirs'} ${role}"><div class="bubble ${mine?'me':''}"><span class="bubble-sender">${esc(x.senderName||'')}</span><span class="bubble-text">${esc(x.text||'')}</span><small>${ts(x.createdAt)}</small>${isChild&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div></div>`; }).join('')||'<div class="empty-chat"><div><div class="empty-mascot">✨</div><p>Envie a primeira mensagem.</p></div></div>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; });
  state.unsub.push(unsub);
};

renderChildGroups = function(){
  setTitle('Grupos','Crie grupos, abra conversas e gerencie membros');
  $('#view').innerHTML=`<div class="grid"><section class="panel col-5"><h2>Novo grupo</h2><label>Nome<input id="new-group-name" placeholder="Ex.: Turma do jogo"></label><label>Descrição<textarea id="new-group-desc" rows="3" placeholder="Sobre o que é esse grupo?"></textarea></label><button id="create-group" class="primary">Criar grupo</button><p class="muted">Você poderá adicionar membros pelo perfil do grupo depois de abrir o chat.</p></section><section class="panel col-7"><h2>Meus grupos</h2><div id="child-groups" class="list"></div></section></div>`;
  $('#create-group').onclick=async()=>{ const name=($('#new-group-name').value||'').trim(); if(!name) return toast('Digite um nome para o grupo.'); const data={type:'group',title:name,description:($('#new-group-desc').value||'').trim(),imageUrl:'assets/brand/logo-192.png',participants:[state.user.uid],participantNames:{[state.user.uid]:state.profile.name||state.profile.username},parentIds:uniqueArray([state.profile.parentId,...(state.profile.parentIds||[])]),admins:[state.user.uid],createdBy:state.user.uid,status:'active',createdAt:serverTimestamp(),updatedAt:serverTimestamp()}; const ref=await addDoc(collection(db,'chats'),data); toast('Grupo criado.'); navigate('home'); setTimeout(()=>selectChat(ref.id),120); };
  const qref=query(collection(db,'chats'),where('participants','array-contains',state.user.uid),limit(100));
  state.unsub.push(onSnapshot(qref,s=>{ const groups=s.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.type==='group' && g.status!=='deleted'); $('#child-groups').innerHTML=groups.map(g=>`<button class="item full group-card" data-open-group="${g.id}"><div class="item-main"><div class="avatar group-mini"><img src="${g.imageUrl||'assets/brand/logo-192.png'}"></div><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membros · ${esc(g.status||'ativo')}</small></div></div><span class="pill">Abrir</span></button>`).join('')||'<p>Você ainda não participa de grupos.</p>'; $$('[data-open-group]').forEach(b=>b.onclick=()=>{navigate('home'); setTimeout(()=>selectChat(b.dataset.openGroup),80);}); }));
};
Views.child_groups=renderChildGroups;

Views.child_rules = ()=>{
  setTitle('Regras do Chat','Combinados simples para conversar com segurança');
  const rules=[['💬','Fale com respeito','Use palavras gentis e trate todos como você gostaria de ser tratado.'],['🛡️','Proteja seus dados','Não envie telefone, endereço, escola, e-mail, links ou redes sociais.'],['👨‍👩‍👧','Peça ajuda','Se algo parecer estranho ou incomodar, toque em “!” no chat.'],['✅','Converse com amigos aprovados','Só fale com pessoas que sua família liberou.'],['🌙','Respeite os horários','Quando o modo escola, sono ou pausa estiver ativo, volte depois.']];
  $('#view').innerHTML=`<section class="rules-hero panel"><div><span class="eyebrow">Segurança divertida</span><h2>Antes de conversar, lembre destes combinados</h2><p>O KidSafe foi feito para você falar com amigos em um espaço protegido.</p></div><img src="assets/brand/logo-192.png" alt="KidSafe"></section><div class="rules-grid">${rules.map(r=>`<article class="rule-card"><div class="rule-icon">${r[0]}</div><h3>${r[1]}</h3><p>${r[2]}</p></article>`).join('')}</div>`;
};

Views.parent_settings = ()=>{
  setTitle('Ajustes','Dados da conta e senha');
  $('#view').innerHTML=`<div class="grid"><section class="panel col-6"><h2>Meus dados</h2><label>Nome<input id="set-name" value="${esc(state.profile.name||'')}"></label><button class="primary" id="save-settings">Salvar dados</button></section><section class="panel col-6"><h2>Alterar senha</h2><p class="muted">A nova senha será aplicada na sua conta atual.</p><label>Nova senha<input id="new-password" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres"></label><label>Confirmar senha<input id="new-password-2" type="password" autocomplete="new-password"></label><button class="primary" id="change-password">Atualizar senha</button></section></div>`;
  $('#save-settings').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{name:$('#set-name').value.trim(),updatedAt:serverTimestamp()}); state.profile.name=$('#set-name').value.trim(); toast('Dados salvos.'); };
  $('#change-password').onclick=async()=>{ const a=$('#new-password').value, b=$('#new-password-2').value; if(a.length<6) return toast('A senha precisa ter pelo menos 6 caracteres.'); if(a!==b) return toast('As senhas não conferem.'); try{ await updatePassword(auth.currentUser,a); toast('Senha atualizada.'); $('#new-password').value=''; $('#new-password-2').value=''; }catch(e){ toast('Entre novamente e tente alterar a senha.'); } };
};


/* ==========================================================
   KidSafe v10 - revisão de convites, QR Code e estabilidade
   ========================================================== */
const KIDSAFE_VERSION = 'v10-final-qr';
function makeInviteUrl(kind, value){
  const url = new URL(window.location.href);
  url.hash = `${kind}=${encodeURIComponent(value || '')}`;
  return url.toString();
}
function canShare(){ return !!navigator.share; }
async function copyToClipboard(text){
  try{ await navigator.clipboard.writeText(text); toast('Copiado.'); }
  catch{ const t=document.createElement('textarea'); t.value=text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); toast('Copiado.'); }
}
function qrFallbackImage(text, size=220){
  const img=document.createElement('img');
  img.alt='QR Code do convite';
  img.className='qr-img';
  img.width=size; img.height=size;
  img.src='https://api.qrserver.com/v1/create-qr-code/?size='+size+'x'+size+'&margin=12&data='+encodeURIComponent(text);
  img.onerror=()=>{ const box=document.createElement('div'); box.className='qr-fallback-text'; box.textContent=text; img.replaceWith(box); };
  return img;
}
function renderQR(target, text, size=220){
  const el = typeof target === 'string' ? $(target) : target;
  if(!el) return;
  el.innerHTML='';
  const card=document.createElement('div'); card.className='qr-card-inner';
  const holder=document.createElement('div'); holder.className='qr-holder';
  card.appendChild(holder); el.appendChild(card);
  try{
    if(window.QRCode){
      new window.QRCode(holder,{text,width:size,height:size,colorDark:'#071127',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel?.M ?? 0});
    }else{
      holder.appendChild(qrFallbackImage(text,size));
    }
  }catch(e){ holder.innerHTML=''; holder.appendChild(qrFallbackImage(text,size)); }
}
function inviteCardHtml(kind, code, title, subtitle){
  const link=makeInviteUrl(kind, code);
  return `<div class="invite-card">
    <div class="invite-copy"><span class="eyebrow">Convite</span><h3>${esc(title)}</h3><p>${esc(subtitle)}</p><div class="invite-code">${esc(code||'')}</div></div>
    <div class="qr-card" data-qr-kind="${esc(kind)}" data-qr-value="${esc(code||'')}"></div>
    <div class="actions invite-actions"><button class="secondary" data-copy-text="${esc(code||'')}">Copiar código</button><button class="secondary" data-copy-text="${esc(link)}">Copiar link</button><button class="primary" data-share-invite="${esc(link)}" data-share-title="${esc(title)}">Compartilhar</button></div>
  </div>`;
}
function hydrateInviteCards(root=document){
  $$('[data-qr-kind]',root).forEach(el=>renderQR(el,makeInviteUrl(el.dataset.qrKind,el.dataset.qrValue),220));
  $$('[data-copy-text]',root).forEach(b=>b.onclick=()=>copyToClipboard(b.dataset.copyText||''));
  $$('[data-share-invite]',root).forEach(b=>b.onclick=async()=>{
    const url=b.dataset.shareInvite; const title=b.dataset.shareTitle||'Convite KidSafe';
    if(canShare()) { try{ await navigator.share({title,text:title,url}); }catch{} }
    else copyToClipboard(url);
  });
}
async function processInviteFromHash(){
  if(!state.user || state.role!=='child') return;
  const hash=decodeURIComponent((window.location.hash||'').replace(/^#/,''));
  if(!hash) return;
  const params=new URLSearchParams(hash);
  const friend=params.get('friend');
  const group=params.get('group');
  try{
    if(friend){
      const input=$('#friend-code');
      if(state.currentView!=='friends') navigate('friends');
      setTimeout(()=>{ const i=$('#friend-code'); if(i){ i.value=friend; i.focus(); toast('Código de amigo preenchido. Toque em enviar pedido.'); } },250);
      history.replaceState(null,'',location.pathname+location.search);
    }
    if(group){
      await requestGroupJoinFromInvite(group);
      history.replaceState(null,'',location.pathname+location.search);
    }
  }catch(e){ console.error(e); }
}
async function requestGroupJoinFromInvite(chatId){
  const c=await getDoc(doc(db,'chats',chatId));
  if(!c.exists()) return toast('Convite de grupo não encontrado.');
  const chat={id:c.id,...c.data()};
  if((chat.participants||[]).includes(state.user.uid)) { navigate('home'); setTimeout(()=>selectChat(chat.id),120); return; }
  const reqId=`${chat.id}_${state.user.uid}`;
  const data={chatId:chat.id,groupTitle:chat.title||'Grupo',childId:state.user.uid,childName:state.profile.name||state.profile.username,childParentId:state.profile.parentId,parentIds:uniqueArray([...(chat.parentIds||[]), state.profile.parentId]),status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await setDoc(doc(db,'groupJoinRequests',reqId),data,{merge:true});
  await Promise.all((chat.parentIds||[]).map(pid=>notifyUnique(pid,'Pedido para entrar no grupo',`${state.profile.name||state.profile.username} quer participar de ${chat.title||'um grupo'}.`,'group','warning',notificationKey('group_join',reqId,pid))));
  toast('Pedido enviado aos responsáveis do grupo.');
}
async function approveGroupJoin(id, ok){
  const ref=doc(db,'groupJoinRequests',id); const s=await getDoc(ref); if(!s.exists()) return;
  const req=s.data();
  await updateDoc(ref,{status:ok?'approved':'denied',reviewedBy:state.user.uid,reviewedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  if(ok){
    const child=await getUser(req.childId);
    const chatRef=doc(db,'chats',req.chatId);
    const chatSnap=await getDoc(chatRef);
    if(chatSnap.exists()){
      const chat=chatSnap.data();
      const names={...(chat.participantNames||{}), [req.childId]: child?.name||child?.username||req.childName||'Participante'};
      await updateDoc(chatRef,{participants:arrayUnion(req.childId),parentIds:arrayUnion(req.childParentId),participantNames:names,updatedAt:serverTimestamp()});
      await notifyUnique(req.childId,'Grupo aprovado',`Você já pode conversar em ${req.groupTitle||'grupo'}.`,'group','success',notificationKey('group_approved',req.chatId,req.childId));
    }
  }
  toast(ok?'Participante adicionado ao grupo.':'Pedido recusado.');
}

// Pedido de amizade refeito com chave estável, QR e sem notificações repetidas.
sendFriendRequest = async function(){
  try{
    const code=($('#friend-code')?.value||'').trim().toUpperCase();
    if(!code) return toast('Informe o código do amigo.');
    const other=await findChildByCode(code);
    if(!other) return toast('Código não encontrado.');
    if(other.id===state.user.uid) return toast('Esse é o seu próprio código.');
    const pair=[state.user.uid,other.id].sort();
    const reqId=pair.join('_');
    const friendship=await getDoc(doc(db,'friendships',reqId));
    if(friendship.exists() && friendship.data().status==='active') return toast('Essa amizade já está aprovada.');
    const existing=await getDoc(doc(db,'friendRequests',reqId));
    if(existing.exists() && existing.data().status==='pending') return toast('Já existe um pedido aguardando aprovação.');
    const parentIds=uniqueArray([state.profile.parentId, ...(state.profile.parentIds||[]), other.parentId, ...(other.parentIds||[])]);
    const data={requestKey:reqId,fromChildId:state.user.uid,toChildId:other.id,fromName:state.profile.name||state.profile.username,toName:other.name||other.username,fromParentId:state.profile.parentId,toParentId:other.parentId,parentIds,childIds:[state.user.uid,other.id],status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
    await setDoc(doc(db,'friendRequests',reqId),data,{merge:false});
    await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Pedido de amizade',`${data.fromName} quer conversar com ${data.toName}.`,'friend_request','warning',notificationKey('friend_request',reqId,pid))));
    await logDecision('friend_request_created', reqId, {}, data).catch(()=>{});
    toast('Pedido enviado para aprovação.');
  }catch(e){ console.error(e); toast('Não foi possível enviar o pedido. Verifique se as regras foram publicadas.'); }
};

renderChildFriends = function(){
  setTitle('Amigos','Convites por QR Code, pedidos e conversas com amigos aprovados');
  const code=state.profile.friendCode||'';
  $('#view').innerHTML=`<div class="grid friends-page">
    <section class="panel col-5">
      <h2>Adicionar amigo</h2>
      <p class="muted">Digite o código ou compartilhe seu convite por QR Code.</p>
      <label>Código do amigo<input id="friend-code" placeholder="PEDRO4-1234" autocomplete="off"></label>
      <button id="send-friend" class="primary full-width">Enviar pedido</button>
      ${inviteCardHtml('friend', code, 'Meu convite de amizade', 'Mostre este QR Code ou compartilhe o link com um amigo aprovado pela família.')}
      <h3>Status dos pedidos</h3><div id="my-requests" class="list compact"></div>
    </section>
    <section class="panel col-7"><div class="section-title-row"><h2>Meus amigos</h2><span class="pill">Aprovados</span></div><div id="friends-list" class="list"></div></section>
  </div>`;
  hydrateInviteCards($('#view'));
  $('#send-friend').onclick=sendFriendRequest;
  listenFriends('#friends-list', true);
  listenMyFriendRequests();
};
Views.child_friends = renderChildFriends;

openGroupProfileModal = async function(chat){
  if(chat.type!=='group') return;
  const members=[];
  for(const id of (chat.participants||[])){ const u=await getUser(id); if(u) members.push(u); }
  const friends=state.role==='child'?await getChildFriends():[];
  const modal=showModal(`<div class="group-profile">
    <div class="group-photo"><img src="${chat.imageUrl||'assets/brand/logo-192.png'}" alt="Grupo"></div>
    <h2>Perfil do grupo</h2>
    <div class="form-grid"><label>Nome do grupo<input id="group-name" maxlength="48" value="${esc(chat.title||'Grupo')}"></label><label>Imagem do grupo<select id="group-image"><option value="assets/brand/logo-192.png">Logo KidSafe</option>${avatars.map(a=>`<option value="${a.src}">${a.id.replace('avatar_','Mascote ')}</option>`).join('')}</select></label><label class="full-field">Descrição<textarea id="group-desc" rows="3" maxlength="220">${esc(chat.description||'')}</textarea></label></div>
    <div class="actions"><button class="primary" id="save-group-profile">Salvar alterações</button></div>
    ${inviteCardHtml('group', chat.id, 'Convite do grupo', 'Compartilhe este QR Code com amigos aprovados. O pedido fica aguardando liberação.')}
    <h3>Membros</h3><div class="list compact">${members.map(m=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(m.avatarId)}"><div><b>${esc(m.name||m.username)}</b><br><small>@${esc(m.username||'')}</small></div></div></div>`).join('')||'<p>Nenhum membro.</p>'}</div>
    ${state.role==='child'?`<h3>Adicionar membro</h3><p class="muted">Escolha um amigo aprovado para entrar no grupo.</p><div class="list compact">${friends.filter(f=>!(chat.participants||[]).includes(f.id)).map(f=>`<button class="item full" data-add-member="${f.id}"><div class="item-main"><img class="avatar" src="${imgFor(f.avatarId)}"><div><b>${esc(f.name||f.username)}</b><br><small>@${esc(f.username||'')}</small></div></div><span class="pill">Adicionar</span></button>`).join('')||'<p>Nenhum amigo disponível para adicionar.</p>'}</div>`:''}
  </div>`);
  const sel=$('#group-image',modal); if(chat.imageUrl) sel.value=chat.imageUrl;
  hydrateInviteCards(modal);
  $('#save-group-profile',modal).onclick=async()=>{ await updateDoc(doc(db,'chats',chat.id),{title:$('#group-name',modal).value.trim()||'Grupo',description:$('#group-desc',modal).value.trim(),imageUrl:$('#group-image',modal).value,updatedAt:serverTimestamp()}); toast('Grupo atualizado.'); modal.remove(); selectChat(chat.id); };
  $$('[data-add-member]',modal).forEach(b=>b.onclick=async()=>{ const u=await getUser(b.dataset.addMember); if(!u) return; const names={...(chat.participantNames||{}),[u.id]:u.name||u.username}; const parentIds=uniqueArray([...(chat.parentIds||[]), u.parentId, ...(u.parentIds||[])]); await updateDoc(doc(db,'chats',chat.id),{participants:arrayUnion(u.id),parentIds,participantNames:names,updatedAt:serverTimestamp()}); await notifyUnique(u.id,'Você entrou em um grupo',`Você foi adicionado ao grupo ${chat.title||'Grupo'}.`,'group','info',notificationKey('group_added',chat.id,u.id)); toast('Membro adicionado.'); modal.remove(); selectChat(chat.id); });
};

// Aprovações: amizade e entrada em grupo no mesmo lugar.
renderRequests = function(){
  setTitle('Aprovações','Pedidos de amizade e de entrada em grupos');
  $('#view').innerHTML='<div class="grid"><section class="panel col-6"><h2>Pedidos de amizade</h2><div id="requests-list" class="list"></div></section><section class="panel col-6"><h2>Pedidos de grupo</h2><div id="group-requests-list" class="list"></div></section></div>';
  const q1=query(collection(db,'friendRequests'),where('parentIds','array-contains',state.user.uid),limit(100));
  state.unsub.push(onSnapshot(q1,s=>{$('#requests-list').innerHTML=s.docs.map(d=>{const x={id:d.id,...d.data()}; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':'warn'; return `<div class="item request-card"><div><b>${esc(x.fromName)} → ${esc(x.toName)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span></div>${x.status==='pending'?`<div class="actions"><button class="ok" data-approve="${x.id}">Aprovar</button><button class="danger" data-deny="${x.id}">Recusar</button></div>`:''}</div>`}).join('')||'<p>Nenhum pedido de amizade.</p>'; $$('[data-approve]').forEach(b=>b.onclick=()=>approveFriend(b.dataset.approve,true)); $$('[data-deny]').forEach(b=>b.onclick=()=>approveFriend(b.dataset.deny,false)); }));
  const q2=query(collection(db,'groupJoinRequests'),where('parentIds','array-contains',state.user.uid),limit(100));
  state.unsub.push(onSnapshot(q2,s=>{$('#group-requests-list').innerHTML=s.docs.map(d=>{const x={id:d.id,...d.data()}; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':'warn'; return `<div class="item request-card"><div><b>${esc(x.childName)} → ${esc(x.groupTitle)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span></div>${x.status==='pending'?`<div class="actions"><button class="ok" data-group-approve="${x.id}">Aprovar</button><button class="danger" data-group-deny="${x.id}">Recusar</button></div>`:''}</div>`}).join('')||'<p>Nenhum pedido de grupo.</p>'; $$('[data-group-approve]').forEach(b=>b.onclick=()=>approveGroupJoin(b.dataset.groupApprove,true)); $$('[data-group-deny]').forEach(b=>b.onclick=()=>approveGroupJoin(b.dataset.groupDeny,false)); }));
};
Views.parent_requests = renderRequests;

// RenderDashboard wrapper para processar convites recebidos por link/QR depois do login.
const renderDashboardBeforeV10 = renderDashboard;
renderDashboard = function(){
  renderDashboardBeforeV10();
  setTimeout(processInviteFromHash,700);
};
window.addEventListener('hashchange',()=>setTimeout(processInviteFromHash,100));

// Ajustes finais de layout para não precisar usar zoom negativo.
function applyViewportFix(){ document.documentElement.classList.add('kidsafe-stable-viewport'); }
applyViewportFix();

/* ==========================================================
   KidSafe v11 FINAL - UX, admin filters, group profile, logo
   ========================================================== */
const KIDSAFE_FINAL_VERSION = 'v11-final-revisado';

function appLogo(){ return 'assets/brand/logo-192.png'; }
function statusPillClass(status){ return status==='blocked'?'danger':status==='deleted'?'danger':'ok'; }
function statusLabelFinal(status){ return status==='blocked'?'Bloqueado':status==='deleted'?'Removido':'Ativo'; }
async function allChildren(){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),limit(500))); return s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||'')); }
async function childrenForParentOrAll(parentId){ return parentId ? childrenOfParent(parentId) : allChildren(); }
function finalEmpty(icon,title,text){ return `<div class="friendly-empty"><div class="empty-mascot">${icon}</div><h3>${esc(title)}</h3><p class="muted">${esc(text)}</p></div>`; }

function enhanceBrandImages(){
  $$('.brand-mark').forEach(el=>{ el.classList.add('brand-logo-img'); el.innerHTML=`<img src="${appLogo()}" alt="KidSafe">`; });
}

renderAuth = function(){
  document.body.classList.add('premium-login');
  appEl.innerHTML=''; appEl.appendChild(clone('#auth-template')); enhanceBrandImages();
  $('#login-btn').onclick=async()=>{ try{ await signInWithEmailAndPassword(auth,$('#login-email').value.trim(),$('#login-password').value); }catch(e){ toast('Não foi possível entrar. Confira e-mail e senha.'); } };
};

renderDashboard = function(){
  document.body.classList.remove('premium-login');
  appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template')); enhanceBrandImages();
  const avatar = state.role==='child' ? imgFor(state.profile.avatarId) : appLogo();
  $('#user-chip').innerHTML=`<div class="profile-chip clean"><div class="profile-avatar"><img src="${avatar}" alt="perfil"></div><div class="profile-meta"><b>${esc(state.profile.name||state.user.email)}</b><small>${premiumRoleLabel(state.role)}</small></div><div id="mini-notify"></div></div>`;
  $('#logout-btn').innerHTML='<span>Sair</span>';
  $('#logout-btn').onclick=()=>signOut(auth);
  $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open');
  $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin'
    ? [['home','Visão geral'],['parents','Responsáveis'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['groups','Grupos'],['alerts','Alertas'],['tools','Ferramentas'],['audit','Histórico']]
    : state.role==='parent'
      ? [['home','Resumo'],['health','Saúde'],['children','Filhos'],['chats','Conversas'],['groups','Grupos'],['requests','Aprovações'],['modes','Rotina'],['blocked','Bloqueios'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Avisos'],['settings','Ajustes']]
      : [['home','Conversar'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  listenNotifications(); navigate(items[0][0]);
  setTimeout(processInviteFromHash,700);
};

Views.admin_home = async()=>{
  setTitle('Visão geral','Resumo operacional do KidSafe');
  $('#view').innerHTML=`<section class="premium-hero panel"><div><span class="eyebrow">Central KidSafe</span><h2>Supervisão familiar em um só lugar</h2><p>Acompanhe responsáveis, crianças, conversas, grupos e alertas sem telas repetidas.</p><div class="actions"><button class="primary" data-go="parents">Gerenciar responsáveis</button><button class="secondary" data-go="health">Abrir saúde</button><button class="secondary" data-go="tools">Ferramentas</button></div></div><img class="hero-logo" src="${appLogo()}" alt="KidSafe"></section><div class="grid dashboard-cards"><div class="panel col-3 stat"><span>Responsáveis</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Conversas</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div></div>`;
  $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts');
  $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));
};

Views.admin_tools = async()=>{
  setTitle('Ferramentas','Ações rápidas para operação e suporte');
  $('#view').innerHTML=`<div class="grid"><section class="panel col-4 tool-card"><div class="panel-icon">👪</div><h2>Responsáveis</h2><p>Pesquisar, editar, bloquear ou abrir filhos.</p><button class="secondary" data-go="parents">Abrir responsáveis</button></section><section class="panel col-4 tool-card"><div class="panel-icon">🧒</div><h2>Crianças</h2><p>Selecionar responsável, editar criança, bloquear ou remover.</p><button class="secondary" data-go="children">Abrir crianças</button></section><section class="panel col-4 tool-card"><div class="panel-icon">💬</div><h2>Conversas</h2><p>Filtrar por responsável e criança antes de visualizar.</p><button class="secondary" data-go="chats">Abrir conversas</button></section><section class="panel col-4 tool-card"><div class="panel-icon">🎮</div><h2>Grupos</h2><p>Ver grupos por família, abrir perfil e gerenciar membros.</p><button class="secondary" data-go="groups">Abrir grupos</button></section><section class="panel col-4 tool-card"><div class="panel-icon">💚</div><h2>Saúde</h2><p>Acessar indicadores por responsável e filho.</p><button class="secondary" data-go="health">Abrir saúde</button></section><section class="panel col-4 tool-card"><div class="panel-icon">⚠️</div><h2>Alertas</h2><p>Revisar alertas recentes de segurança.</p><button class="secondary" data-go="alerts">Abrir alertas</button></section></div>`;
  $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));
};

async function renderParentDirectory({title='Responsáveis', subtitle='Selecione um responsável', action='children'}={}){
  setTitle(title,subtitle);
  const parents=await allParents();
  $('#view').innerHTML=`<section class="panel admin-filter full-panel"><div class="section-title-row"><h2>${esc(title)}</h2>${action==='parents'?'<button class="primary" id="new-parent-btn">Novo responsável</button>':''}</div><input id="parent-search-final" placeholder="Pesquisar por nome ou e-mail"><div id="parents-list-final" class="list"></div></section>`;
  const render=()=>{ const term=($('#parent-search-final').value||'').toLowerCase().trim(); const rows=parents.filter(p=>`${p.name||''} ${p.email||''}`.toLowerCase().includes(term) && p.status!=='deleted'); $('#parents-list-final').innerHTML=rows.map(p=>`<div class="item parent-card"><button class="item-main as-link" data-parent-action="${p.id}"><div class="profile-avatar"><img src="${appLogo()}" alt="perfil"></div><div><b>${esc(p.name||p.email)}</b><br><small>${esc(p.email||'')} · ${statusLabelFinal(p.status)}</small></div></button><div class="actions"><button class="secondary small" data-parent-children="${p.id}">Filhos</button><button class="secondary small" data-edit-parent="${p.id}">Editar</button><button class="danger small" data-toggle-parent="${p.id}">${p.status==='blocked'?'Desbloquear':'Bloquear'}</button><button class="danger small" data-delete-parent="${p.id}">Excluir</button></div></div>`).join('')||finalEmpty('🔎','Nenhum responsável encontrado','Tente outro nome ou e-mail.');
    $$('[data-parent-action]').forEach(b=>b.onclick=()=>handleParentAction(b.dataset.parentAction, action)); bindParentFinalActions(); };
  $('#parent-search-final').oninput=render; if($('#new-parent-btn')) $('#new-parent-btn').onclick=()=>openParentCreateModal(); render();
}
function bindParentFinalActions(){
  $$('[data-parent-children]').forEach(b=>b.onclick=()=>openParentChildrenModalFinal(b.dataset.parentChildren,'children'));
  $$('[data-edit-parent]').forEach(b=>b.onclick=()=>openParentEditModal(b.dataset.editParent));
  $$('[data-toggle-parent]').forEach(b=>b.onclick=async()=>{ const p=await getUser(b.dataset.toggleParent); const next=p.status==='blocked'?'active':'blocked'; await updateDoc(doc(db,'users',p.id),{status:next,updatedAt:serverTimestamp()}); toast(next==='blocked'?'Responsável bloqueado.':'Responsável desbloqueado.'); navigate('parents'); });
  $$('[data-delete-parent]').forEach(b=>b.onclick=async()=>{ if(confirm('Remover este responsável da lista?')){ await updateDoc(doc(db,'users',b.dataset.deleteParent),{status:'deleted',deletedAt:serverTimestamp(),updatedAt:serverTimestamp()}); toast('Responsável removido.'); navigate('parents'); } });
}
function handleParentAction(parentId, action){
  if(action==='health') return openParentChildrenModalFinal(parentId,'health');
  if(action==='chats') return openParentChildrenModalFinal(parentId,'chats');
  if(action==='groups') return openParentChildrenModalFinal(parentId,'groups');
  return openParentChildrenModalFinal(parentId,'children');
}
Views.admin_parents=()=>renderParentDirectory({title:'Responsáveis',subtitle:'Pesquise, edite, bloqueie, exclua ou veja filhos',action:'parents'});
Views.admin_children=()=>renderParentDirectory({title:'Crianças',subtitle:'Escolha primeiro um responsável para gerenciar os filhos',action:'children'});
Views.admin_health=()=>renderParentDirectory({title:'Saúde',subtitle:'Escolha um responsável e depois uma criança',action:'health'});
Views.admin_chats=()=>renderParentDirectory({title:'Conversas',subtitle:'Escolha um responsável e depois a criança para filtrar conversas',action:'chats'});
Views.admin_groups=()=>renderParentDirectory({title:'Grupos',subtitle:'Escolha um responsável e depois a criança para filtrar grupos',action:'groups'});

async function openParentChildrenModalFinal(parentId, mode='children'){
  const p=await getUser(parentId); const children=await childrenOfParent(parentId);
  const modal=showModal(`<div class="section-title-row"><div><h2>${esc(p?.name||p?.email||'Responsável')}</h2><p class="muted">${mode==='health'?'Selecione uma criança para ver indicadores.':mode==='chats'?'Selecione uma criança para ver conversas.':mode==='groups'?'Selecione uma criança para ver grupos.':'Selecione uma criança para editar, bloquear ou remover.'}</p></div></div><div class="list">${children.map(c=>`<div class="item"><button class="item-main as-link" data-child-select="${c.id}"><img class="avatar" src="${imgFor(c.avatarId)}"><div><b>${esc(c.name||c.username)}</b><br><small>@${esc(c.username||'')} · ${statusLabelFinal(c.status)}</small></div></button><div class="actions"><button class="secondary small" data-edit-child-final="${c.id}">Editar</button><button class="danger small" data-block-child-final="${c.id}">${c.status==='blocked'?'Desbloquear':'Bloquear'}</button><button class="danger small" data-delete-child-final="${c.id}">Excluir</button></div></div>`).join('')||finalEmpty('🧒','Nenhum filho cadastrado','Este responsável ainda não possui crianças vinculadas.')}</div>`);
  $$('[data-child-select]',modal).forEach(b=>b.onclick=()=>{ const id=b.dataset.childSelect; modal.remove(); if(mode==='health') openChildHealthModal(id); else if(mode==='chats') openChildChatsExplorer(id,false); else if(mode==='groups') openChildChatsExplorer(id,true); else openChildModalFinal(id); });
  $$('[data-edit-child-final]',modal).forEach(b=>b.onclick=()=>{ const id=b.dataset.editChildFinal; modal.remove(); openChildModalFinal(id); });
  $$('[data-block-child-final]',modal).forEach(b=>b.onclick=async()=>{ const c=await getUser(b.dataset.blockChildFinal); await updateDoc(doc(db,'users',c.id),{status:c.status==='blocked'?'active':'blocked',updatedAt:serverTimestamp()}); toast('Status atualizado.'); modal.remove(); openParentChildrenModalFinal(parentId,mode); });
  $$('[data-delete-child-final]',modal).forEach(b=>b.onclick=async()=>{ if(confirm('Remover esta criança da lista?')){ await updateDoc(doc(db,'users',b.dataset.deleteChildFinal),{status:'deleted',deletedAt:serverTimestamp(),updatedAt:serverTimestamp()}); toast('Criança removida.'); modal.remove(); openParentChildrenModalFinal(parentId,mode); } });
}

async function openChildModalFinal(childId){
  const child=await getUser(childId); if(!child) return toast('Criança não encontrada.');
  const modal=showModal(`<div class="child-modal-head"><img class="big-avatar" src="${imgFor(child.avatarId)}"><div><h2>${esc(child.name||child.username)}</h2><p class="muted">@${esc(child.username||'')} · ${statusLabelFinal(child.status)}</p></div></div><div class="modal-tabs"><button class="secondary active" data-tab="dados">Dados</button><button class="secondary" data-tab="chats">Conversas</button><button class="secondary" data-tab="groups">Grupos</button></div><div id="child-modal-body"></div>`);
  const body=$('#child-modal-body',modal);
  const renderData=()=>{ body.innerHTML=`<div class="form-grid"><label>Nome<input id="child-edit-name" value="${esc(child.name||'')}"></label><label>Usuário<input id="child-edit-user" value="${esc(child.username||'')}"></label><label>Status<select id="child-edit-status"><option value="active">Ativo</option><option value="blocked">Bloqueado</option><option value="deleted">Removido</option></select></label><label>Limite diário<input id="child-edit-limit" type="number" value="${child.dailyLimitMinutes||60}"></label><label>Início<input id="child-edit-start" type="time" value="${child.allowedStartTime||'08:00'}"></label><label>Fim<input id="child-edit-end" type="time" value="${child.allowedEndTime||'20:00'}"></label><label><input id="child-edit-private" type="checkbox"> Permitir conversas</label><label><input id="child-edit-groups" type="checkbox"> Permitir grupos</label><label><input id="child-edit-links" type="checkbox"> Bloquear links</label><label><input id="child-edit-data" type="checkbox"> Bloquear dados pessoais</label></div><div class="actions"><button class="primary" id="save-child-final">Salvar alterações</button><button class="danger" id="delete-child-final">Excluir criança</button></div>`; $('#child-edit-status').value=child.status||'active'; $('#child-edit-private').checked=child.allowPrivateChats!==false; $('#child-edit-groups').checked=child.allowGroups!==false; $('#child-edit-links').checked=child.blockLinks!==false; $('#child-edit-data').checked=child.blockPersonalData!==false; $('#save-child-final').onclick=async()=>{ const upd={name:$('#child-edit-name').value.trim(),username:$('#child-edit-user').value.trim(),status:$('#child-edit-status').value,dailyLimitMinutes:Number($('#child-edit-limit').value||60),allowedStartTime:$('#child-edit-start').value,allowedEndTime:$('#child-edit-end').value,allowPrivateChats:$('#child-edit-private').checked,allowGroups:$('#child-edit-groups').checked,blockLinks:$('#child-edit-links').checked,blockPersonalData:$('#child-edit-data').checked,updatedAt:serverTimestamp()}; await updateDoc(doc(db,'users',childId),upd); Object.assign(child,upd); toast('Cadastro salvo.'); }; $('#delete-child-final').onclick=async()=>{ if(confirm('Remover esta criança da lista?')){ await updateDoc(doc(db,'users',childId),{status:'deleted',deletedAt:serverTimestamp(),updatedAt:serverTimestamp()}); toast('Criança removida.'); modal.remove(); } }; };
  const renderChats=(groups=false)=>openChildChatsExplorer(childId,groups,body,modal);
  $$('[data-tab]',modal).forEach(b=>b.onclick=()=>{ $$('[data-tab]',modal).forEach(x=>x.classList.remove('active')); b.classList.add('active'); if(b.dataset.tab==='dados') renderData(); if(b.dataset.tab==='chats') renderChats(false); if(b.dataset.tab==='groups') renderChats(true); });
  renderData();
}
openChildModal = openChildModalFinal;

async function openChildChatsExplorer(childId, groupsOnly=false, body=null, modal=null){
  const child=await getUser(childId); const container=body || $('#view');
  if(!body){ setTitle(groupsOnly?'Grupos da criança':'Conversas da criança', `${child?.name||child?.username||''}`); container.innerHTML=`<div class="chat-layout supervisor-chat"><aside class="chat-list"><h2>${groupsOnly?'Grupos':'Conversas'}</h2><div id="child-chat-list" class="list"></div></aside><section id="chat-box" class="chat-box"><div class="empty-chat"><p>Selecione um item.</p></div></section></div>`; }
  else { container.innerHTML=`<div class="list" id="child-chat-list"></div>`; }
  const snap=await getDocs(query(collection(db,'chats'),limit(400)));
  const docs=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.status!=='deleted' && (c.participants||[]).includes(childId) && (groupsOnly ? c.type==='group' : c.type!=='group')).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
  const list=$('#child-chat-list', body?body:document) || $('#child-chat-list');
  list.innerHTML=docs.map(c=>`<div class="item"><button class="item-main as-link" data-open-chat-final="${c.id}"><div class="profile-avatar"><img src="${c.type==='group'?(c.imageUrl||appLogo()):imgFor(child.avatarId)}" alt="chat"></div><div><b>${esc(currentChatTitle(c,childId))}</b><br><small>${esc(c.lastMessage||'Sem mensagens')}</small></div></button><div class="actions"><button class="secondary small" data-open-chat-final="${c.id}">Ver</button>${c.type==='group'?`<button class="secondary small" data-group-profile-final="${c.id}">Perfil</button>`:''}<button class="primary small" data-speak-chat-final="${c.id}">Falar identificado</button><button class="danger small" data-remove-chat-final="${c.id}">Deletar</button></div></div>`).join('')||finalEmpty(groupsOnly?'🎮':'💬',groupsOnly?'Nenhum grupo encontrado':'Nenhuma conversa encontrada','O filtro não retornou itens para esta criança.');
  $$('[data-open-chat-final]',list).forEach(b=>b.onclick=()=>{ if(modal) modal.remove(); if(body) navigate('chats'); setTimeout(()=>selectChat(b.dataset.openChatFinal,true,{childId,allowParentSpeak:state.role==='parent',allowAdminSpeak:state.role==='admin'}),150); });
  $$('[data-speak-chat-final]',list).forEach(b=>b.onclick=()=>{ if(modal) modal.remove(); if(body) navigate('chats'); setTimeout(()=>selectChat(b.dataset.speakChatFinal,true,{childId,allowParentSpeak:state.role==='parent',allowAdminSpeak:state.role==='admin'}),150); });
  $$('[data-group-profile-final]',list).forEach(b=>b.onclick=async()=>{ const s=await getDoc(doc(db,'chats',b.dataset.groupProfileFinal)); if(s.exists()) openGroupProfileModal({id:s.id,...s.data()}); });
  $$('[data-remove-chat-final]',list).forEach(b=>b.onclick=async()=>{ if(confirm('Remover este item?')){ await softDeleteChat(b.dataset.removeChatFinal); openChildChatsExplorer(childId,groupsOnly,body,modal); } });
}

async function getChildrenForCurrentUser(){ return state.role==='admin' ? allChildren() : myChildren(); }
renderChatSupervisor = function(isAdmin){
  setTitle(isAdmin?'Conversas':'Conversas dos filhos', isAdmin?'Filtre por criança antes de abrir a conversa.':'Escolha o filho para organizar as conversas.');
  $('#view').innerHTML=`<div class="supervisor-toolbar panel"><label>${isAdmin?'Criança':'Filho'}<select id="child-filter"><option value="">Todos</option></select></label><span id="selected-child-pill" class="pill">Todos</span></div><div class="chat-layout supervisor-chat"><aside class="chat-list premium-chat-list"><div class="chat-list-head"><h2>Conversas</h2></div><div id="chat-list" class="list chat-thread-list"></div></aside><section id="chat-box" class="chat-box premium-chat-box"><div class="empty-chat premium-empty"><div class="empty-mascot">💬</div><h2>Selecione uma conversa</h2><p>Você pode visualizar, remover ou falar identificado.</p></div></section></div>`;
  getChildrenForCurrentUser().then(children=>{ $('#child-filter').innerHTML='<option value="">Todos</option>'+children.filter(c=>c.status!=='deleted').map(c=>`<option value="${c.id}">${esc(c.name||c.username)}</option>`).join(''); const render=async()=>{ const childId=$('#child-filter').value; const child=children.find(c=>c.id===childId); $('#selected-child-pill').textContent=child?`Selecionado: ${child.name||child.username}`:'Todos'; const snap=isAdmin?await getDocs(query(collection(db,'chats'),limit(400))):await getDocs(query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(300))); const docs=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.status!=='deleted' && c.type!=='group' && (!childId || (c.participants||[]).includes(childId))).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)); $('#chat-list').innerHTML=docs.map(c=>`<button class="item full" data-chat="${c.id}"><div><b>${esc(currentChatTitle(c,childId))}</b><br><small>${esc(c.lastMessage||'Sem mensagens')}</small></div></button>`).join('')||finalEmpty('💬','Nenhuma conversa','Escolha outro filho ou aguarde novas conversas.'); $$('[data-chat]').forEach(b=>b.onclick=()=>selectChat(b.dataset.chat,true,{childId,allowParentSpeak:!isAdmin,allowAdminSpeak:isAdmin})); }; $('#child-filter').onchange=render; render(); });
};
Views.parent_chats=()=>renderChatSupervisor(false); Views.admin_chats=()=>renderChatSupervisor(true);

Views.parent_groups = async()=>{
  setTitle('Grupos dos filhos','Filtre por filho e abra o perfil do grupo para gerenciar.');
  $('#view').innerHTML=`<div class="supervisor-toolbar panel"><label>Filho<select id="group-child-filter"><option value="">Todos</option></select></label><span id="selected-group-child" class="pill">Todos</span></div><section class="panel"><div id="parent-groups-list" class="list"></div></section>`;
  const children=await myChildren(); $('#group-child-filter').innerHTML='<option value="">Todos</option>'+children.map(c=>`<option value="${c.id}">${esc(c.name||c.username)}</option>`).join('');
  const render=async()=>{ const childId=$('#group-child-filter').value; const child=children.find(c=>c.id===childId); $('#selected-group-child').textContent=child?`Selecionado: ${child.name||child.username}`:'Todos'; const snap=await getDocs(query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(300))); const docs=snap.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.status!=='deleted' && g.type==='group' && (!childId || (g.participants||[]).includes(childId))).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)); $('#parent-groups-list').innerHTML=docs.map(g=>`<div class="item"><button class="item-main as-link" data-open-group-chat="${g.id}"><div class="profile-avatar"><img src="${g.imageUrl||appLogo()}" alt="grupo"></div><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membro(s) · ${esc(g.description||'Sem descrição')}</small></div></button><div class="actions"><button class="secondary small" data-profile-group="${g.id}">Perfil</button><button class="primary small" data-open-group-chat="${g.id}">Abrir chat</button></div></div>`).join('')||finalEmpty('🎮','Nenhum grupo','Nenhum grupo encontrado para o filtro.'); $$('[data-open-group-chat]').forEach(b=>b.onclick=()=>{ navigate('chats'); setTimeout(()=>selectChat(b.dataset.openGroupChat,true,{childId,allowParentSpeak:true}),160); }); $$('[data-profile-group]').forEach(b=>b.onclick=async()=>{ const s=await getDoc(doc(db,'chats',b.dataset.profileGroup)); if(s.exists()) openGroupProfileModal({id:s.id,...s.data()}); }); };
  $('#group-child-filter').onchange=render; render();
};

selectChat = async function(chatId, supervisor=false, options={}){
  state.selectedChat=chatId;
  const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.');
  const chat={id:c.id,...c.data()}; const isChild=state.role==='child'; const isParent=state.role==='parent'; const isAdmin=state.role==='admin'; const isGroup=chat.type==='group';
  const disabled=isChild?canChildChat():''; const canWrite=(isChild&&!disabled) || (isParent&&options.allowParentSpeak) || (isAdmin&&options.allowAdminSpeak);
  const title=currentChatTitle(chat,options.childId||'');
  const contextSelect=(isParent&&canWrite)?`<select id="parent-child-context" class="context-select">${(chat.participants||[]).map(pid=>`<option value="${pid}" ${pid===options.childId?'selected':''}>Como responsável de ${esc((chat.participantNames||{})[pid]||'filho')}</option>`).join('')}</select>`:'';
  $('#chat-box').innerHTML=`<header class="chat-head premium-chat-head ${isGroup?'clickable-head':''}" id="chat-profile-head"><div class="chat-person"><div class="chat-avatar-mini"><img src="${isGroup?(chat.imageUrl||appLogo()):appLogo()}" alt="chat"></div><div><b>${esc(title)}</b><small>${isGroup?'Toque para abrir o perfil do grupo':isChild?'Conversa segura':'Supervisão familiar'}</small></div></div><div class="chat-head-actions">${isGroup?'<button class="secondary small" id="group-info-btn" type="button">Perfil</button>':''}${(isParent||isAdmin)?`<button class="danger small" id="delete-chat" type="button">Remover</button>`:''}</div></header><div id="messages" class="messages premium-messages"></div>${canWrite?`<footer class="composer premium-composer">${contextSelect}<div id="emoji-panel" class="emoji-popover hidden">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><button id="emoji-toggle" class="composer-icon" type="button" ${disabled?'disabled':''}>☺</button><textarea id="msg-text" rows="1" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Mensagem" ${disabled?'disabled':''}></textarea>${isChild?`<button id="report-chat" class="composer-icon warn" type="button" title="Pedir ajuda">!</button>`:''}<button id="send-msg" class="send-fab" ${disabled?'disabled':''} title="Enviar">➤</button>${disabled?`<small class="muted composer-note">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura. Abra pelo botão “Falar identificado” para participar.</footer>`}`;
  if(isGroup){ $('#chat-profile-head').onclick=(e)=>{ if(!e.target.closest('#delete-chat')) openGroupProfileModal(chat); }; $('#group-info-btn')?.addEventListener('click',e=>{ e.stopPropagation(); openGroupProfileModal(chat); }); }
  if($('#delete-chat')) $('#delete-chat').onclick=async(e)=>{ e.stopPropagation(); if(confirm('Remover esta conversa da lista?')){ await softDeleteChat(chat.id); $('#chat-box').innerHTML='<div class="empty-chat"><p>Conversa removida.</p></div>'; } };
  if(canWrite){ const panel=$('#emoji-panel'); const toggle=$('#emoji-toggle'); const input=$('#msg-text'); const outside=(ev)=>{ if(panel&&!panel.classList.contains('hidden')&&!ev.target.closest('#emoji-panel')&&!ev.target.closest('#emoji-toggle')) panel.classList.add('hidden'); }; toggle.onclick=(e)=>{ e.stopPropagation(); panel.classList.toggle('hidden'); }; document.addEventListener('click',outside); state.unsub.push(()=>document.removeEventListener('click',outside)); panel.addEventListener('click',e=>e.stopPropagation()); $$('[data-emoji]').forEach(b=>b.onclick=()=>{ input.value+=b.dataset.emoji; input.focus(); panel.classList.add('hidden'); autoGrow(input); }); input.addEventListener('input',()=>autoGrow(input)); input.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); if(isChild) sendMessage(chat); else if(isParent) sendParentMessage(chat); else sendAdminMessage(chat); } }); $('#send-msg').onclick=()=>{ if(isChild) sendMessage(chat); else if(isParent) sendParentMessage(chat); else sendAdminMessage(chat); }; if($('#report-chat')) $('#report-chat').onclick=()=>renderReportDialog(chat); }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(250));
  const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{ const x=d.data(); const mine=x.senderId===state.user.uid; const role=x.senderRole==='parent'?'responsavel':x.senderRole==='admin'?'admin':''; return `<div class="message-row ${mine?'mine':'theirs'} ${role}"><div class="bubble ${mine?'me':''}"><span class="bubble-sender">${esc(x.senderName||'')}</span><span class="bubble-text">${esc(x.text||'')}</span><small>${ts(x.createdAt)}</small>${isChild&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div></div>`; }).join('')||'<div class="empty-chat"><div><div class="empty-mascot">✨</div><p>Envie a primeira mensagem.</p></div></div>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; }); state.unsub.push(unsub);
};

openGroupProfileModal = async function(chat){
  if(chat.type!=='group') return;
  const members=[]; for(const id of (chat.participants||[])){ const u=await getUser(id); if(u) members.push(u); }
  let candidates=[];
  if(state.role==='child') candidates=await getChildFriends();
  else if(state.role==='parent') candidates=await myChildren();
  else candidates=await allChildren();
  candidates=candidates.filter(u=>u && !(chat.participants||[]).includes(u.id) && u.status!=='deleted');
  const modal=showModal(`<div class="group-profile whatsapp-group-profile"><div class="group-photo"><img src="${chat.imageUrl||appLogo()}" alt="Grupo"></div><h2>Perfil do grupo</h2><p class="muted">Atualize nome, imagem, descrição e membros.</p><div class="form-grid"><label>Nome do grupo<input id="group-name" maxlength="48" value="${esc(chat.title||'Grupo')}"></label><label>Imagem do grupo<select id="group-image"><option value="assets/brand/logo-192.png">Logo KidSafe</option>${avatars.map(a=>`<option value="${a.src}">Mascote ${a.id.replace('avatar_','')}</option>`).join('')}</select></label><label class="full-field">Descrição<textarea id="group-desc" rows="3" maxlength="220" placeholder="Descrição do grupo">${esc(chat.description||'')}</textarea></label></div><div class="actions"><button class="primary" id="save-group-profile">Salvar perfil</button></div>${inviteCardHtml('group',chat.id,'Convite do grupo','Compartilhe o QR Code; a entrada fica aguardando aprovação.')}<h3>Membros</h3><div class="list compact">${members.map(m=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(m.avatarId)}"><div><b>${esc(m.name||m.username)}</b><br><small>@${esc(m.username||'')} · ${m.role==='child'?'criança':'responsável'}</small></div></div></div>`).join('')||'<p>Nenhum membro.</p>'}</div><h3>Adicionar membro</h3><div class="list compact add-member-list">${candidates.map(u=>`<button class="item full" data-add-member="${u.id}"><div class="item-main"><img class="avatar" src="${imgFor(u.avatarId)}"><div><b>${esc(u.name||u.username)}</b><br><small>@${esc(u.username||'')} ${u.parentId?'· filho vinculado':''}</small></div></div><span class="pill">Adicionar</span></button>`).join('')||'<p class="muted">Nenhum membro disponível para adicionar.</p>'}</div></div>`);
  const sel=$('#group-image',modal); if(chat.imageUrl) sel.value=chat.imageUrl; hydrateInviteCards(modal);
  $('#save-group-profile',modal).onclick=async()=>{ await updateDoc(doc(db,'chats',chat.id),{title:$('#group-name',modal).value.trim()||'Grupo',description:$('#group-desc',modal).value.trim(),imageUrl:$('#group-image',modal).value,updatedAt:serverTimestamp()}); toast('Grupo atualizado.'); modal.remove(); selectChat(chat.id,true,{allowParentSpeak:state.role==='parent',allowAdminSpeak:state.role==='admin'}); };
  $$('[data-add-member]',modal).forEach(b=>b.onclick=async()=>{ const u=await getUser(b.dataset.addMember); if(!u) return; const names={...(chat.participantNames||{}),[u.id]:u.name||u.username}; const parentIds=uniqueArray([...(chat.parentIds||[]), u.parentId, ...(u.parentIds||[])]); await updateDoc(doc(db,'chats',chat.id),{participants:arrayUnion(u.id),parentIds,participantNames:names,updatedAt:serverTimestamp()}); await notifyUnique(u.id,'Você entrou em um grupo',`Você foi adicionado ao grupo ${chat.title||'Grupo'}.`,'group','info',notificationKey('group_added',chat.id,u.id)); toast('Membro adicionado.'); modal.remove(); const s=await getDoc(doc(db,'chats',chat.id)); if(s.exists()) openGroupProfileModal({id:s.id,...s.data()}); });
};

Views.parent_settings = ()=>{
  setTitle('Ajustes','Dados da conta e senha');
  $('#view').innerHTML=`<div class="grid"><section class="panel col-6"><h2>Meus dados</h2><label>Nome<input id="set-name" value="${esc(state.profile.name||'')}"></label><button class="primary" id="save-settings">Salvar dados</button></section><section class="panel col-6"><h2>Alterar senha</h2><p class="muted">Use uma senha com pelo menos 6 caracteres.</p><label>Nova senha<input id="new-password" type="password" autocomplete="new-password" placeholder="Nova senha"></label><label>Confirmar senha<input id="new-password-2" type="password" autocomplete="new-password" placeholder="Repita a nova senha"></label><button class="primary" id="change-password">Atualizar senha</button></section></div>`;
  $('#save-settings').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{name:$('#set-name').value.trim(),updatedAt:serverTimestamp()}); state.profile.name=$('#set-name').value.trim(); toast('Dados salvos.'); };
  $('#change-password').onclick=async()=>{ const a=$('#new-password').value,b=$('#new-password-2').value; if(a.length<6) return toast('A senha precisa ter pelo menos 6 caracteres.'); if(a!==b) return toast('As senhas não conferem.'); try{ await updatePassword(auth.currentUser,a); $('#new-password').value=''; $('#new-password-2').value=''; toast('Senha atualizada.'); }catch(e){ toast('Por segurança, entre novamente e tente alterar a senha.'); } };
};

Views.child_rules = ()=>{
  setTitle('Regras do chat','Combinados bonitos e simples para conversar melhor');
  const rules=[['💬','Gentileza sempre','Fale com respeito e use palavras que deixem o amigo feliz.'],['🔐','Dados ficam em segredo','Não envie telefone, endereço, escola, e-mail, links ou redes sociais.'],['👨‍👩‍👧','Chame um responsável','Se algo incomodar, toque no botão de ajuda no chat.'],['✅','Só amigos aprovados','Converse apenas com pessoas liberadas pela família.'],['🎮','Grupos seguros','Entre em grupos aprovados e mantenha o papo legal.'],['⭐','Boas atitudes','Respeito e segurança ajudam você a ganhar conquistas.']];
  $('#view').innerHTML=`<section class="rules-hero panel"><div><span class="eyebrow">Manual do Super Chat</span><h2>Regras para conversar com segurança</h2><p>Leia rapidinho antes de falar com seus amigos.</p></div><img src="${appLogo()}" alt="KidSafe"></section><section class="rules-grid">${rules.map(r=>`<article class="rule-card"><div class="rule-icon">${r[0]}</div><h3>${r[1]}</h3><p>${r[2]}</p></article>`).join('')}</section><section class="panel promise-card"><h2>Combinado KidSafe</h2><p>Eu vou ser gentil, proteger meus dados e pedir ajuda quando precisar.</p><button class="primary" id="rules-ok">Entendi</button></section>`; $('#rules-ok').onclick=()=>toast('Combinado! 💚');
};

// Fecha o menu no clique fora em telas pequenas.
document.addEventListener('click',e=>{ const side=$('#sidebar'); if(!side) return; if(side.classList.contains('open') && !e.target.closest('#sidebar') && !e.target.closest('#menu-btn')) side.classList.remove('open'); });

applyViewportFix();
