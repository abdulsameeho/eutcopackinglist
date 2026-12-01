(() => {
'use strict';
// 1) Paste your Firebase web-app configuration here (see README).
const firebaseConfig = {
  apiKey: "AIzaSyC9qEE7Qm8jT1O5bTwbwJwMtkDs_1wIZ3Q",
  authDomain: "eutco-packing-list.firebaseapp.com",
  projectId: "eutco-packing-list",
  storageBucket: "eutco-packing-list.firebasestorage.app",
  messagingSenderId: "341169043167",
  appId: "1:341169043167:web:01c7dcd7be2f2ce3555b6a",
  measurementId: "G-BVE3YVDXZD"
};
const $ = id => document.getElementById(id);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
const today = () => new Date().toLocaleDateString('en-CA');
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notify = m => { $('toast').textContent=m; $('toast').classList.add('show'); setTimeout(()=>$('toast').classList.remove('show'),2600); };
let auth, db, user=null, current=null, customers=[], lists=[];
const configured = firebaseConfig.apiKey !== 'PASTE_API_KEY' && firebaseConfig.projectId !== 'PASTE_PROJECT_ID';
function blank(){return {number:'',date:today(),customer:'',preparedBy:'',notes:'',boes:[],items:[],packages:[],createdAt:null,updatedAt:null};}
function nextNo(){const max=lists.reduce((m,x)=>{const n=Number((x.number||'').match(/EUT-PL-(\d+)/i)?.[1]||0);return Math.max(m,n)},0);return 'EUT-PL-'+String(max+1).padStart(4,'0');}
function vol(p){const l=+p.length||0,w=+p.width||0,h=+p.height||0;return l*w*h/6000;}
function cbm(p){return ((+p.length||0)*(+p.width||0)*(+p.height||0))/1000000;}
function qtyTotal(){return current.items.reduce((s,i)=>s+(+i.qty||0),0);}
function packageQty(){return current.packages.reduce((s,p)=>s+p.lines.reduce((a,l)=>a+(+l.qty||0),0),0);}
function packageLabel(p){return `${p.type} ${p.number}`;}
function setSync(t,detail=''){
 $('syncState').textContent=t;
 $('syncState').title=detail||'Cloud connection status. Connected means saved lists can sync across devices.';
}
function showEditor(){ $('listView').hidden=true;$('editorView').hidden=false;$('viewTitle').textContent='Packing list editor';$('viewSub').textContent='Edit shipment, models and handling units';}
function showList(){ $('editorView').hidden=true;$('listView').hidden=false;$('viewTitle').textContent='Packing lists';$('viewSub').textContent='Saved records in your cloud workspace';renderList();}
function newList(){current=blank();current.number=nextNo();renderEditor();showEditor();}
function renderList(){
 const q=$('listSearch').value.toLowerCase();
 const rows=lists.filter(x=>[x.number,x.customer,...(x.boes||[])].join(' ').toLowerCase().includes(q)).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
 $('listRows').innerHTML=rows.length?rows.map(x=>`<article class="listrow"><div><b>${esc(x.number)}</b><strong>${esc(x.customer||'No customer selected')}</strong><small>${esc(x.date||'')} · ${(x.boes||[]).length} BOE · ${(x.packages||[]).length} packages</small></div><div class="actions"><button class="secondary" data-open="${x.id}">Open / Edit</button><button class="danger" data-delete="${x.id}">Delete</button></div></article>`).join(''):'<p class="empty">No saved packing lists. Select “New packing list” to create one.</p>';
}
function allocatedFor(itemId){
 return current.packages.reduce((sum,p)=>sum+p.lines.filter(l=>l.itemId===itemId).reduce((n,l)=>n+(+l.qty||0),0),0);
}
function renderModels(){
 $('modelRows').innerHTML=current.items.map(i=>{
  const allocated=allocatedFor(i.id), remaining=(+i.qty||0)-allocated;
  const status=remaining===0?'Matched':remaining>0?'Missing '+remaining+' pcs':'Over by '+Math.abs(remaining)+' pcs';
  const cls=remaining===0?'match':remaining>0?'missing':'over';
  return `<tr><td><input data-model="${i.id}" data-field="name" value="${esc(i.name)}" placeholder="e.g. ThinkPad T14"></td><td><input data-model="${i.id}" data-field="part" value="${esc(i.part)}"></td><td><input data-model="${i.id}" data-field="origin" value="${esc(i.origin)}" placeholder="Country"></td><td><input data-model="${i.id}" data-field="description" value="${esc(i.description)}"></td><td><input class="qty" type="number" min="0" step="1" data-model="${i.id}" data-field="qty" value="${esc(i.qty)}"></td><td data-allocated="${i.id}" class="alloc">${allocated}</td><td data-remaining="${i.id}" class="alloc ${cls}">${remaining}</td><td data-check="${i.id}"><span class="allocation-status ${cls}">${status}</span></td><td><button class="danger mini" data-remove-model="${i.id}">Remove</button></td></tr>`;
 }).join('');
}
function updateAllocationSummary(){
 current.items.forEach(i=>{
  const allocated=allocatedFor(i.id), remaining=(+i.qty||0)-allocated;
  const status=remaining===0?'Matched':remaining>0?'Missing '+remaining+' pcs':'Over by '+Math.abs(remaining)+' pcs';
  const cls=remaining===0?'match':remaining>0?'missing':'over';
  const a=document.querySelector(`[data-allocated="${i.id}"]`),r=document.querySelector(`[data-remaining="${i.id}"]`),c=document.querySelector(`[data-check="${i.id}"]`);
  if(a)a.textContent=allocated;
  if(r){r.textContent=remaining;r.className='alloc '+cls;}
  if(c)c.innerHTML=`<span class="allocation-status ${cls}">${status}</span>`;
 });
}
function renderPackages(){
 $('packageRows').innerHTML=current.packages.length?current.packages.map(p=>`<article class="package" data-package="${p.id}">
 <div class="packagehead"><div><b>${esc(packageLabel(p))}</b><small>${esc(p.type)} details · ${p.lines.reduce((s,l)=>s+(+l.qty||0),0)} pcs assigned</small></div><div class="actions"><button class="secondary mini" data-duplicate="${p.id}">Duplicate</button><button class="danger mini" data-remove-package="${p.id}">Delete</button></div></div>
 <div class="subhead"><b>Models / quantities in this ${esc(p.type.toLowerCase())}</b><button class="mini secondary" data-add-line="${p.id}">＋ Add model</button></div>
 <div class="tablewrap"><table class="compact"><thead><tr><th>Model</th><th>Part number</th><th>Qty in this package</th><th></th></tr></thead><tbody>${p.lines.map(l=>{const it=current.items.find(i=>i.id===l.itemId);return `<tr><td><select data-line="${p.id}:${l.id}" data-field="itemId"><option value="">Select model</option>${current.items.map(i=>`<option value="${i.id}" ${i.id===l.itemId?'selected':''}>${esc(i.name||'Unnamed')} — ${esc(i.part)}</option>`).join('')}</select></td><td>${esc(it?.part||'—')}</td><td><input class="qty" type="number" min="0" step="1" data-line="${p.id}:${l.id}" data-field="qty" value="${esc(l.qty)}"></td><td><button class="danger mini" data-remove-line="${p.id}:${l.id}">×</button></td></tr>`}).join('')}</tbody></table></div>
 <div class="dimensions-title">Dimensions and weight</div>
 <div class="grid six packagefields"><label>Package name / no.<input data-pkg="${p.id}" data-field="name" value="${esc(p.name||'')}"></label><label>Length (cm)<input type="number" min="0" step="0.1" data-pkg="${p.id}" data-field="length" value="${esc(p.length)}"></label><label>Width (cm)<input type="number" min="0" step="0.1" data-pkg="${p.id}" data-field="width" value="${esc(p.width)}"></label><label>Height (cm)<input type="number" min="0" step="0.1" data-pkg="${p.id}" data-field="height" value="${esc(p.height)}"></label><label>Weight (kg)<input type="number" min="0" step="0.01" data-pkg="${p.id}" data-field="weight" value="${esc(p.weight)}"></label><label>Volume weight (kg)<input readonly value="${vol(p).toFixed(2)}"></label><label>CBM<input readonly value="${cbm(p).toFixed(4)}"></label></div></article>`).join(''):'<p class="empty">No handling units yet. Add a pallet, package, crate or loose item.</p>';
}
function renderTotals(){
 const n=current.items.length, q=qtyTotal(), p=current.packages;
 $('statNo').textContent=current.number;$('statModels').textContent=n;$('statPackages').textContent=p.length;$('statQty').textContent=q.toLocaleString();
 $('totalModels').value=n;$('totalQty').value=q;$('totalPackages').value=p.length;
 $('totalWeight').value=p.reduce((s,x)=>s+(+x.weight||0),0).toFixed(2);
 $('totalVolWeight').value=p.reduce((s,x)=>s+vol(x),0).toFixed(2);
 $('totalCbm').value=p.reduce((s,x)=>s+cbm(x),0).toFixed(4);$('totalBoe').value=current.boes.length;
}
function renderBoes(){$('boeChips').innerHTML=current.boes.map((b,i)=>`<span class="chip">${esc(b)} <button data-remove-boe="${i}">×</button></span>`).join('');}
function renderEditor(){
 $('editorHeading').textContent=current.id?'Edit '+current.number:'New '+current.number;
 $('listNo').value=current.number;$('listDate').value=current.date||today();$('customerSelect').value=current.customer||'';
 $('preparedBy').value=current.preparedBy||'';$('notes').value=current.notes||'';
 $('customerSelect').innerHTML='<option value="">Select saved company…</option>'+customers.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
 $('customerSelect').value=current.customer||'';
 renderBoes();renderModels();renderPackages();renderTotals();
}
async function loadCustomers(){
 const snap=await db.collection('users').doc(user.uid).collection('customers').orderBy('name').get();
 customers=snap.docs.map(d=>d.data().name);
 $('customerSelect').innerHTML='<option value="">Select saved company…</option>'+customers.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
}
async function loadLists(){
 const snap=await db.collection('users').doc(user.uid).collection('packingLists').get();
 lists=snap.docs.map(d=>({id:d.id,...d.data()}));renderList();
}
async function saveList(){
 if(!current)return;
 current.date=$('listDate').value||today();current.customer=$('customerSelect').value;current.preparedBy=$('preparedBy').value.trim();current.notes=$('notes').value;
 current.updatedAt=new Date().toISOString();if(!current.createdAt)current.createdAt=current.updatedAt;
 setSync('Saving…');
 try{
  const ref=db.collection('users').doc(user.uid).collection('packingLists').doc(current.id||uid());
  current.id=ref.id;await ref.set(JSON.parse(JSON.stringify(current)));
  const idx=lists.findIndex(x=>x.id===current.id);if(idx>=0)lists[idx]={...current};else lists.push({...current});
  setSync('Cloud saved');renderTotals();notify('Packing list saved to cloud');
 }catch(e){setSync('Save failed');notify('Save failed: '+e.message);}
}
async function openList(id){
 const x=lists.find(v=>v.id===id);if(!x)return;
 current=JSON.parse(JSON.stringify(x));current.items||=[];current.packages||=[];current.boes||=[];
 renderEditor();showEditor();
}
async function deleteList(id){
 if(!confirm('Permanently delete this packing list?'))return;
 await db.collection('users').doc(user.uid).collection('packingLists').doc(id).delete();
 lists=lists.filter(x=>x.id!==id);renderList();notify('Packing list deleted');
}
async function addCustomer(){
 const name=$('newCustomer').value.trim();if(!name)return notify('Enter a company name first');
 try{const ref=db.collection('users').doc(user.uid).collection('customers').doc(name.toLowerCase().replace(/[^a-z0-9]+/g,'-'));
 await ref.set({name},{merge:true});if(!customers.some(x=>x.toLowerCase()===name.toLowerCase()))customers.push(name);
 customers.sort();$('newCustomer').value='';current.customer=name;renderEditor();$('customerSelect').value=name;notify('Company saved to dropdown');}catch(e){notify('Could not save company: '+e.message);}
}
async function deleteCustomer(){
 const name=$('customerSelect').value;
 if(!name)return notify('Select a company to delete first');
 if(!confirm(`Remove "${name}" from the saved company dropdown? Existing packing lists will keep this customer name.`))return;
 try{
  const key=name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  await db.collection('users').doc(user.uid).collection('customers').doc(key).delete();
  customers=customers.filter(c=>c.toLowerCase()!==name.toLowerCase());
  if(current&&current.customer===name)current.customer='';
  renderEditor();notify('Company removed from dropdown');
 }catch(e){notify('Could not delete company: '+e.message);}
}
function addModel(){current.items.push({id:uid(),name:'',part:'',origin:'',description:'',qty:0});renderModels();renderTotals();}
function addPackage(){
 const type=$('packageType').value;const num=current.packages.filter(p=>p.type===type).length+1;
 current.packages.push({id:uid(),type,number:num,name:'',length:'',width:'',height:'',weight:'',lines:[]});renderPackages();renderTotals();
}
function addLine(id){const p=current.packages.find(x=>x.id===id);if(!p)return;p.lines.push({id:uid(),itemId:current.items[0]?.id||'',qty:0});renderPackages();}
function removeModel(id){if(current.packages.some(p=>p.lines.some(l=>l.itemId===id))&&!confirm('This model is assigned to a package. Remove it anyway?'))return;current.items=current.items.filter(x=>x.id!==id);current.packages.forEach(p=>p.lines=p.lines.filter(l=>l.itemId!==id));renderEditor();}
function printList(){
 const p=current;const modelRows=p.items.map(i=>`<tr><td>${esc(i.name)}</td><td>${esc(i.part)}</td><td>${esc(i.origin)}</td><td>${esc(i.description)}</td><td>${i.qty}</td></tr>`).join('');
 const pkgRows=p.packages.map(x=>`<tr><td>${esc(packageLabel(x))}</td><td>${x.length} × ${x.width} × ${x.height} cm</td><td>${x.weight} kg</td><td>${vol(x).toFixed(2)} kg</td><td>${cbm(x).toFixed(4)}</td><td>${x.lines.map(l=>{const i=p.items.find(z=>z.id===l.itemId);return `${esc(i?.name||'')} (${l.qty})`}).join(', ')}</td></tr>`).join('');
 $('printArea').innerHTML=`<h1>EUTCO Logistics — Warehouse Packing List</h1><p><b>${esc(p.number)}</b> · ${esc(p.date)} · ${esc(p.customer)} · Prepared by: ${esc(p.preparedBy)}</p><p>BOE: ${esc(p.boes.join(', '))}</p><h3>Model summary</h3><table><tr><th>Model</th><th>Part no.</th><th>Origin</th><th>Description</th><th>Total qty</th></tr>${modelRows}</table><h3>Package details</h3><table><tr><th>Handling unit</th><th>Dimensions</th><th>Weight</th><th>Vol. weight</th><th>CBM</th><th>Contents</th></tr>${pkgRows}</table><p>Models: ${p.items.length} · Total qty: ${qtyTotal()} · Handling units: ${p.packages.length} · Weight: ${$('totalWeight').value} kg · Volume weight: ${$('totalVolWeight').value} kg · CBM: ${$('totalCbm').value}</p><p>${esc(p.notes)}</p>`;
 window.print();
}
async function importBackup(file){
 try{
  const old=JSON.parse(await file.text());
  if(!old||!old.number||!Array.isArray(old.items))throw new Error('This is not a recognized packing list JSON backup.');
  const existing=lists.some(x=>x.number===old.number);
  if(existing&&!confirm('A list with this number already exists. Import as a new packing list number?'))return;
  const converted={...old,id:uid(),number:existing?nextNo():old.number,items:old.items.map(i=>({...i,origin:i.origin||'',qty:i.qty??(old.pallets||[]).reduce((n,p)=>n+(p.lines||[]).filter(l=>l.itemId===i.id).reduce((a,l)=>a+(+l.qty||0),0),0)})),
   packages:(old.packages||old.pallets||[]).map((p,index)=>({id:uid(),type:p.type||'Pallet',number:p.number||index+1,name:p.name||'',length:p.length||'',width:p.width||'',height:p.height||'',weight:p.weight||'',lines:(p.lines||[]).map(l=>({...l,id:uid()}))})),
   boes:old.boes||[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  current=converted;await saveList();showList();notify('Backup imported into cloud workspace');
 }catch(e){notify('Import failed: '+e.message);}
}
function exportJSON(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)],{type:'application/json'}));a.download=current.number+'.json';a.click();URL.revokeObjectURL(a.href);}

function exportCSV() {
  // Calculate shipment totals
  const totalPackages = current.packages.length;
  const totalModels = current.items.length;

  const totalVolumeWeight = current.packages.reduce(
    (sum, p) => sum + vol(p),
    0
  );

  const totalCbm = current.packages.reduce(
    (sum, p) => sum + cbm(p),
    0
  );

  // CSV summary section
  const rows = [
    ['PACKING LIST SUMMARY'],
    ['Packing List No.', current.number],
    ['Date', current.date],
    ['Customer', current.customer],
    ['BOE Number(s)', (current.boes || []).join(', ')],
    ['Total Package Count', totalPackages],
    ['Total Models', totalModels],
    ['Total Volume Weight (kg)', totalVolumeWeight.toFixed(2)],
    ['Total CBM', totalCbm.toFixed(4)],
    [],
    ['PACKAGE DETAILS'],
    [
      'Pallet / Package',
      'Model Name',
      'Model Qty',
      'Weight (kg)',
      'Length (cm)',
      'Width (cm)',
      'Height (cm)',
      'Volume Weight (kg)',
      'CBM'
    ]
  ];

  // Add package and model details
  current.packages.forEach(p => {
    const packageName = packageLabel(p);

    const details = [
      packageName,
      p.weight ?? '',
      p.length ?? '',
      p.width ?? '',
      p.height ?? '',
      vol(p).toFixed(2),
      cbm(p).toFixed(4)
    ];

    const lines = (p.lines || []).filter(
      l => l.itemId || (l.qty !== '' && l.qty !== undefined)
    );

    // Include packages without assigned models
    if (!lines.length) {
      rows.push([
        details[0],
        '',
        '',
        ...details.slice(1)
      ]);
      return;
    }

    // One row per model inside the package
    lines.forEach(l => {
      const item = current.items.find(
        i => i.id === l.itemId
      );

      rows.push([
        packageName,
        item?.name || '',
        l.qty ?? '',
        p.weight ?? '',
        p.length ?? '',
        p.width ?? '',
        p.height ?? '',
        vol(p).toFixed(2),
        cbm(p).toFixed(4)
      ]);
    });
  });

  // Convert rows into Excel-compatible CSV
  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value ?? '').replace(/"/g, '""') + '"'
    ).join(',')
  ).join('\r\n');

  // Download CSV with UTF-8 BOM for Excel compatibility
  const blob = new Blob(
    ['\ufeff' + csv],
    { type: 'text/csv;charset=utf-8;' }
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  a.href = url;
  a.download = (current.number || 'packing-list') + '.csv';
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bind(){
 $('loginBtn').onclick=()=>auth.signInWithEmailAndPassword($('email').value,$('password').value).catch(e=>$('authMessage').textContent=e.message);
 $('registerBtn').onclick=()=>auth.createUserWithEmailAndPassword($('email').value,$('password').value).catch(e=>$('authMessage').textContent=e.message);
 $('logoutBtn').onclick=()=>auth.signOut();$('newBtn').onclick=newList;$('listBtn').onclick=showList;
 $('saveBtn3').onclick=saveList;$('printBtn').onclick=printList;
 $('addCustomer').onclick=addCustomer;$('deleteCustomer').onclick=deleteCustomer;$('addModel').onclick=addModel;$('addPackage').onclick=addPackage;
 $('addBoe').onclick=()=>{const v=$('boeInput').value.trim();if(v&&!current.boes.some(x=>x.toLowerCase()===v.toLowerCase()))current.boes.push(v);$('boeInput').value='';renderBoes();renderTotals();};
 $('boeInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('addBoe').click();}};
 $('listSearch').oninput=renderList;$('exportBtn').onclick=exportJSON;
 $('importBtn').onclick=()=>$('importFile').click();
 $('importFile').onchange=e=>{const f=e.target.files?.[0];if(f)importBackup(f);e.target.value='';};$('csvBtn').onclick=exportCSV;
 $('listRows').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.open)openList(b.dataset.open);if(b.dataset.delete)deleteList(b.dataset.delete);};
 document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!current)return;
  if(b.dataset.removeBoe!==undefined){current.boes.splice(+b.dataset.removeBoe,1);renderBoes();renderTotals();}
  if(b.dataset.removeModel)removeModel(b.dataset.removeModel);
  if(b.dataset.removePackage){current.packages=current.packages.filter(p=>p.id!==b.dataset.removePackage);renderPackages();renderTotals();renderModels();}
  if(b.dataset.addLine)addLine(b.dataset.addLine);
  if(b.dataset.removeLine){const [pid,lid]=b.dataset.removeLine.split(':');const p=current.packages.find(x=>x.id===pid);p.lines=p.lines.filter(l=>l.id!==lid);renderPackages();updateAllocationSummary();}
  if(b.dataset.duplicate){const p=current.packages.find(x=>x.id===b.dataset.duplicate);const copy=JSON.parse(JSON.stringify(p));copy.id=uid();copy.number=current.packages.filter(x=>x.type===p.type).length+1;copy.lines=copy.lines.map(l=>({...l,id:uid()}));current.packages.push(copy);renderPackages();renderTotals();}
 });
 document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.model){const i=current?.items.find(x=>x.id===t.dataset.model);if(i){i[t.dataset.field]=t.dataset.field==='qty'?Math.max(0,+t.value||0):t.value;renderTotals();updateAllocationSummary();}}
  if(t.dataset.pkg){const p=current?.packages.find(x=>x.id===t.dataset.pkg);if(p){p[t.dataset.field]=t.value;const card=t.closest('.package');if(card){const vals=card.querySelectorAll('input[readonly]');if(vals[0])vals[0].value=vol(p).toFixed(2);if(vals[1])vals[1].value=cbm(p).toFixed(4);}renderTotals();}}
  if(t.dataset.line){const [pid,lid]=t.dataset.line.split(':');const p=current?.packages.find(x=>x.id===pid),l=p?.lines.find(x=>x.id===lid);if(l){l[t.dataset.field]=t.dataset.field==='qty'?Math.max(0,+t.value||0):t.value;renderTotals();updateAllocationSummary();}}
 });
 document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset.line){const [pid,lid]=t.dataset.line.split(':');const p=current?.packages.find(x=>x.id===pid),l=p?.lines.find(x=>x.id===lid);if(l){l[t.dataset.field]=t.value;renderPackages();updateAllocationSummary();}}
  if(t.id==='customerSelect'&&current)current.customer=t.value;
  if(['listDate','preparedBy','notes'].includes(t.id)&&current){if(t.id==='listDate')current.date=t.value;else if(t.id==='preparedBy')current.preparedBy=t.value;else current.notes=t.value;}
 });
}
function init(){
 if(!configured){$('authPanel').hidden=false;$('workspace').hidden=true;$('authMessage').textContent='Firebase is not configured yet. Follow README.md and paste your Firebase web config into app.js.';return;}
 firebase.initializeApp(firebaseConfig);auth=firebase.auth();db=firebase.firestore();bind();
 auth.onAuthStateChanged(async u=>{
  user=u;$('authPanel').hidden=!!u;$('workspace').hidden=!u;
  if(u){setSync('Cloud: connecting…');try{await loadCustomers();await loadLists();showList();setSync('Cloud: connected');}catch(e){setSync('Cloud: unavailable',e.message);$('authMessage').textContent='Cloud connection error: '+e.message;notify('Cloud connection failed: '+e.message);}}
  else setSync('Cloud: signed out','Sign in to load and save your packing lists.');
 });
}
init();
})();