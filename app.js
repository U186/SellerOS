'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const host='http://127.0.0.1:5179', pages=['Dashboard','New listing','Product catalogue','AI Image Studio','Brand management','Keyword research','Excel Export Centre','Activity history','Settings & integrations','Master prompt']
const paths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M12 4v16M4 12h16','M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 5l10 5','M3 3h18v18H3z M3 17l6-6 5 5 3-3 4 4 M15 8h1','M3 3h9l10 10-9 9L3 12z M8 8h1','M17 17l5 5 M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0','M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5','M3 12a9 9 0 1 0 9-9L5 6M3 2v5h5M12 6v6l5 3','M3 7h6m4 0h8M3 17h11m4 0h3M9 5h4v4H9zM14 15h4v4h-4z','M5 2h14v20H5zM9 7h6M9 12h6M9 17h3','M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12']
const icon=i=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${paths[i]}"/></svg>`
const logo=`<div class="logo"><b>${icon(2)}</b><div>SellerOS<small>AI Catalogue Studio</small></div></div>`
const btn=(s,fn,cl='',i)=>`<button class="${cl}" onclick="${esc(fn)}">${i==null?'':icon(i)}${esc(s)}</button>`
const options=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')
const tag=(v,w=false)=>`<span class="tag ${w?'warn':''}">${esc(v)}</span>`, empty=(s,i=2)=>`<div class="empty">${icon(i)}${esc(s)}</div>`
let token=location.hash.slice(1)||sessionStorage.sellerToken||'',S,P,page=0,current='',selected=new Set(),timer,dirty=false,saving,toastTimer,brand='',cols,template,headers=[],filterBrand='',historyData=[],mapping=[]
history.replaceState(null,'',location.pathname)
document.body.classList.toggle('dark',localStorage.theme==='dark')
function theme(){document.body.classList.toggle('dark');localStorage.theme=document.body.className}
function tell(s){$('#toast').hidden=false;$('#toast').textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,5400)}
window.onunhandledrejection=e=>tell(e.reason.message||e.reason)
async function api(op,d={},files=[],binary=false){
 let data=JSON.stringify({op,...d}),headers={Authorization:'Bearer '+token},body=data
 if(files.length){body=new FormData();body.append('data',data);for(let f of files)body.append('file',f)}
 else headers['Content-Type']='application/json'
 let r=await fetch(host+'/api',{method:'POST',headers,body}).catch(()=>{throw Error('Start SellerOS.cmd on this PC and allow local network access.')})
 if(r.status===401)throw Error('Enter the pairing code from the SellerOS window.')
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Request failed · '+r.status)
 return binary?r.blob():r.json()
}
function login(msg=''){
 $('aside').innerHTML=''
 $('main').innerHTML=`<article class="login">${logo}<h1>Connect your workspace</h1><p>Your catalogue stays on your PC. Open <b>Start SellerOS.cmd</b> in the extracted SellerOS folder. Paste the code shown in its window here.</p><input type="password" id="code" placeholder="Pairing code" autocomplete="off" onkeydown="if(event.key==='Enter') connect()"><div class="bar">${btn('Connect workspace','connect()','primary')}<a class="btn" href="https://github.com/U186/SellerOS/archive/refs/heads/main.zip">Download SellerOS</a></div><p class="row">${esc(msg)}</p><small>Windows · Python 3.11+ · <a href="https://github.com/U186/SellerOS#readme">Setup guide</a></small></article>`
}
async function connect(){token=$('#code')?.value||token;try{await go(0);sessionStorage.sellerToken=token}catch(e){login(e.message)}}
function download(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
async function loadPhotos(){for(let el of $$('img[data-id]')){let r=await fetch(host+'/photo?id='+el.dataset.id,{headers:{Authorization:'Bearer '+token}});if(r.ok)el.src=URL.createObjectURL(await r.blob())}}
const img=(id,cl='thumb')=>`<img class="${cl}" data-id="${esc(id)}" alt="Product photograph">`
const active=()=>S.products.filter(x=>!x.archived),label=p=>[p.facts.Brand,p.facts.SKU,p.facts['Product name']].filter(Boolean).join(' · ')||'Untitled draft'
const ref=(p=P)=>({id:p.id,rev:p.rev})
async function go(n=page,id=current){
 await flush()
 S=await api('state')
 page=n;current=id;P=S.products.find(a=>a.id===id)
 if([3,5].includes(n)&&!P)P=active()[0]
 current=P?.id||''
 cols??=S.columns.slice()
 $$('img[data-id]').forEach(el=>URL.revokeObjectURL(el.src))
 $('aside').innerHTML=logo+pages.map((s,i)=>([0,3,7].includes(i)?`<h5>${i===0?'Workspace':i===3?'Studio':'Administration'}</h5>`:'')+btn(s,i===1?'create()':`go(${i})`,n===i?'active':'',i)).join('')
 let jobs=S.jobs.filter(j=>['Running','Queued'].includes(j.state))
 $('main').innerHTML=`<header><div class="bar">${icon(0)} Workspace &nbsp; / &nbsp; <b>${pages[n]}</b></div><div class="bar">${tag(S.settings.market)}<span id="sync" class="dim">● Connected</span>${btn(jobs.length?jobs.length+' tasks':'Refresh','go()','micro',7)}${btn('Theme','theme()','micro',10)}</div></header>
 <div class="line"><h1>${n===1&&P?esc(label(P)):pages[n]}</h1>${n===1?btn('Save & close','go(2)','primary'):btn('New listing','create()','primary',1)}</div><div id="view"></div>`
 $('#view').innerHTML=[dashboard,editor,catalog,studio,manage,research,centre,activity,settings,prompts][n]()
 if(n===2||n===6)list()
 if(n===1)counts()
 loadPhotos()
}
function activityRows(limit){return S.activity.slice(0,limit).map(([t,s])=>`<div class="row">${esc(s)}<br><small>${new Date(t).toLocaleString()}</small></div>`).join('')||empty('Your activity will appear here.',7)}
function dashboard(){
 let a=active(),count=s=>a.filter(p=>p.status===s).length,draft=a.find(p=>!p.approved),images=a.flatMap(p=>p.images)
 let m=[['Products',a.length,2],['Distinct SKUs',a.filter(p=>p.facts.SKU).length,9],['Brands',new Set([...S.brands.map(x=>x.Brand),...a.map(x=>x.facts.Brand).filter(Boolean)]).size,4],['Ready for export',count('Ready for export'),6]]
 return `<p>Catalogue overview &nbsp; · &nbsp; ${new Date().toLocaleDateString('en-IN',{dateStyle:'long'})}</p><div class="stats">${m.map(([s,v,i])=>`<article><div class="line dim">${s}${icon(i)}</div><strong>${v}</strong></article>`).join('')}</div>
 <div class="hero"><svg class="art" viewBox="0 0 320 185"><g stroke="#8ccabb" fill="none" opacity=".35"><circle cx="164" cy="95" r="85"/><circle cx="164" cy="95" r="115"/><path d="M0 150L300 10M0 180L320 30M40 0L320 140"/></g><path fill="#102e29" d="M65 135l103-48 102 49-102 47z"/><path fill="#bff19c" d="M90 55l74-34 74 34-74 36z"/><path fill="#65b68f" d="M90 55l74 36v76l-74-37z"/><path fill="#378267" d="M164 91l74-36v75l-74 37z"/><path fill="#edffd8" d="M119 42l15-7 75 34v28l-16 8V76zM109 93l29 14v20l-29-14zM255 18l5 14 14 5-14 5-5 14-5-14-14-5 14-5zM62 72l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/></svg>
 <h5>Listing studio</h5><h2>${draft?'Continue your catalogue':'Start with a product photo'}</h2><p>${draft?esc(label(draft)):'Add verified details, review AI suggestions and prepare your first Amazon.in listing.'}</p>${btn(draft?'Continue draft':'Upload product photos',draft?`go(1,'${draft.id}')`:'create()','',3)}</div>
 <div class="bar">${btn('View catalogue','go(2)','',2)}${btn('Generate images','go(3)','',3)}${btn('Export Excel','go(6)','',6)}${btn('Upload photos','create()','',1)}</div>
 <div class="split"><div><article><h2>Recent products</h2>${a.slice(0,5).map(p=>`<div class="line row">${btn(label(p),`go(1,'${p.id}')`,'soft')}${tag(p.status)}</div>`).join('')||empty('No products yet. Create a listing to begin.')}</article><article><h2>Recent activity</h2>${activityRows(4)}</article></div>
 <div><article><h2>Workflow</h2>${Object.entries({'Drafts':count('Draft'),'Awaiting information':count('Awaiting information'),'Ready for generation':count('Ready for generation'),'Awaiting review':count('Awaiting review'),'Completed listings':a.filter(p=>p.approved).length,'Generated images':images.length,'Pending uploads':images.filter(i=>i.status==='Approved'&&!i.url).length,'Failed tasks':S.jobs.filter(j=>j.state==='Failed').length}).map(([s,v])=>`<div class="line row">${s}<b>${v}</b></div>`).join('')}</article><article><h2>Integrations</h2>${connections()}${btn('Manage connections','go(8)','soft')}</article></div></div>`
}
function connections(){return ['text','vision','image','refresh'].map((k,i)=>`<div class="line row">${['AI writing','Vision','Image generation','Dropbox'][i]}${tag(S.connected.includes(k)?'Configured':'Not connected',!S.connected.includes(k))}</div>`).join('')}
function field(k,v='',group='fact',type='text'){let attr=`data-${group}="${esc(k)}" value="${esc(v)}"`;return `<label>${esc(k)}${type==='area'?`<textarea ${attr}>${esc(v)}</textarea>`:`<input ${attr} type="${type}" ${k==='Brand'?'list="names"':''}>`}</label>`}
function values(g){return Object.fromEntries($$('[data-'+g+']').map(e=>[e.getAttribute('data-'+g),e.value]))}
async function create(copy){await flush();let p=await api('new',{copy});await go(1,p.id)}
function changed(){dirty=true;$('#sync').textContent='Saving…';counts();clearTimeout(timer);timer=setTimeout(flush,850)}
async function flush(){
 clearTimeout(timer)
 if(saving)await saving
 if(!dirty)return
 dirty=false
 let payload={...ref(),facts:values('fact'),listing:values('listing'),answers:values('answer'),report:$('#report')?.value??P.report}
 if(page===5)Object.assign(payload,{facts:P.facts,listing:P.listing,answers:P.answers||{}})
 saving=api('save',payload).then(p=>{Object.assign(P,p);$('#sync').textContent='✓ Saved'}).catch(e=>{dirty=true;$('#sync').textContent='Unsaved';throw e}).finally(()=>saving=null)
 await saving
}
window.onbeforeunload=e=>{if(dirty||saving){e.preventDefault();e.returnValue=true}}
async function act(op,data={},files=[]){await flush();await api(op,{...ref(),...data},files);await go()}
function counts(){for(let el of $$('[data-listing]'))el.parentNode.nextElementSibling.textContent=Array.from(el.value).length+' characters · '+new TextEncoder().encode(el.value).length+' bytes'}
function fillBrand(){let b=S.brands.find(x=>x.Brand===values('fact').Brand);if(!b)return tell('Select a saved brand');if(confirm('Apply verified brand defaults to empty fields?')){for(let el of $$('[data-fact]'))if(!el.value&&['Manufacturer','Country of origin','Target audience'].includes(el.dataset.fact))el.value=b[el.dataset.fact]||'';changed()}}
function issues(p){return `<article><h2>Quality review</h2>${p.missing.length?`<p>Required · ${esc(p.missing.join(', '))}</p>`:''}${p.errors.map(s=>`<div class="row">${tag('Required',true)} ${esc(s)}</div>`).join('')}${p.warnings.map(s=>`<div class="row">${tag('Review')} ${esc(s)}</div>`).join('')}<small>Checks reflect the last refresh. Verify all claims, product details and current category policies before approval.</small></article>`}
function editor(){
 if(!P)return empty('Choose a product.')
 let p=P
 return `<div class="bar">${tag(p.status)}${btn('Refresh checks','go()')}${btn('Images','go(3)')}${btn('Keywords','go(5)')}${p.approved?btn('Unlock listing',`if(confirm('Reopen this approved listing?'))act('unlock')`):btn('Approve listing',`approve()`,'primary')}</div>
 <article><h2>Reference photos</h2><div class="bar">${p.refs.map(id=>img(id)).join('')}</div>
 <label class="drop" ondragover="event.preventDefault()" ondrop="event.preventDefault();upload(event.dataTransfer.files)">${icon(3)} Drop photos here or browse <input hidden type=file accept="image/jpeg,image/png,image/webp" multiple onchange="upload(this.files)"></label>
 ${S.connected.includes('vision')?btn('Analyse photos',`task('Analyse')`):tag('Connect Vision in Settings for automatic analysis',true)}
 ${p.analysis?`<h3>Visually observed</h3><pre>${esc(p.analysis.observed)}</pre><h3>Unverified</h3><pre>${esc(p.analysis.unverified)}</pre>`:''}</article>
 <fieldset style="border:0;margin:0;padding:0;min-width:0" ${p.approved?'disabled':''} oninput="changed()"><article><div class="line"><h2>Confirmed product information</h2>${btn('Apply brand defaults','fillBrand()','soft')}</div><datalist id="names">${options(S.brands.map(x=>x.Brand))}</datalist>
 <div class="grid">${S.fields.map(k=>field(k,p.facts[k])).join('')}</div>
 ${(p.questions||[]).map(q=>field(q,p.answers?.[q],'answer')).join('')}
 <p>Only enter verified facts. For certifications, specify “None verified” where appropriate.</p>${btn('Save & check requirements','go()','primary')}</article>
 <article><div class="line"><h2>Listing copy</h2>${btn('Generate listing',`task('Generate')`,'primary',9)}</div><p>${p.version?'Master prompt v'+p.version:'Manual draft'} · ${p.signed.length}/9 sections approved</p>
 ${S.sections.map((s,i)=>`<div class="row">${field(s,p.listing[s],'listing','area')}<small></small><div class="bar">${btn('Copy',`navigator.clipboard.writeText(values('listing')[S.sections[${i}]])`,'micro')}${['Regenerate','Improve SEO','Improve conversion','Shorten'].map(a=>btn(a,`task('Generate',{section:S.sections[${i}],instruction:'${a} '+S.sections[${i}]})`,'micro')).join('')}${btn(p.signed.includes(s)?'✓ Approved':'Approve',`act('sign',{section:S.sections[${i}]})`,'micro soft')}</div></div>`).join('')}
 ${btn('Previous versions','versions()')}<div id="versions"></div></article></fieldset>${issues(p)}`
}
async function versions(){await flush();historyData=await api('history',ref());$('#versions').innerHTML=historyData.map((h,i)=>`<div class="row">${btn('Restore '+h.date,`restore(${i})`)} ${esc(h.listing.Title)}</div>`).join('')||'No earlier versions'}
function restore(i){if(confirm('Restore all sections from this revision?')){$$('[data-listing]').forEach(e=>e.value=historyData[i].listing[e.dataset.listing]||'');changed()}}
async function upload(files){if(files.length)await act('reference',{},files)}
async function approve(){if(confirm('I checked the facts, keywords, claims and category rules. Lock this listing?'))await act('approve')}
async function task(kind,extra={}){await flush();if(kind==='Generate'&&Object.keys(P.listing).length&&!confirm('Save the previous copy and regenerate the selected content?'))return;await act('queue',{tasks:[{kind,...extra}]});tell('Queued · Follow progress in Activity history')}
function picker(){return `<select onchange="go(page,this.value)">${active().map(p=>`<option value="${p.id}" ${p===P?'selected':''}>${esc(label(p))}</option>`).join('')}</select>`}
function research(){return picker()+(P?`<article><h2>Seller research</h2><p>Paste relevant advertising report rows or verified competitor observations for this SKU. Remove private data before sending to the AI provider.</p><textarea id="report" oninput="changed()" ${P.approved?'disabled':''}>${esc(P.report)}</textarea>${btn('Research keywords',`task('Research')`,'primary')}</article><article><h2>AI-estimated recommendations</h2><p>No live Amazon data. No official ranking or search volumes.</p><pre>${esc(JSON.stringify(P.research||{},null,2))}</pre><h2>SEO audit</h2><pre>${esc(typeof P.audit==='string'?P.audit:JSON.stringify(P.audit,null,2))}</pre></article>`:empty('Create a listing first.'))}
function studio(){return picker()+(P?`<article><div class="line"><h2>Photography plan</h2>${btn('Plan portfolio',`task('Plan')`,'primary')}</div>
 <p>${S.settings.count} concepts · ${esc(S.settings.resolution)} · ${esc(S.settings.quality)} quality</p>${P.refs.map(id=>img(id)).join('')}
 ${(P.plan||[]).map((v,i)=>`<div class="row">${field('Shot '+(i+1),v,'shot','area')}${btn('Generate image',`generateShots(${i})`)}</div>`).join('')}
 ${P.plan?btn('Generate portfolio','generateShots()','primary'):''}</article>
 <div class="line"><h2>Image review</h2>${btn('Approve reviewed images','approveImages()')}</div>
 <p>Compare each photo with the original before approval. Edit the prompt to change the background or composition.</p>
 <div class="gallery">${P.images.map((im,i)=>`<article>${img(im.id,'large')}<h3>Shot ${im.slot+1} · ${esc(im.status)}</h3>${tag(im.review.consistent?'Visual check passed':'Flagged',!im.review.consistent)} <p>${esc(im.review.notes)}</p>
 <textarea id="edit${i}">${esc(im.prompt)}</textarea><div class="bar">${btn('Regenerate',`redraw(${i})`)}${btn('Download',`fetch($$('.large')[${i}].src).then(r=>r.blob()).then(b=>download(b,'shot-${im.slot+1}.jpg'))`)}
 ${im.status!=='Approved'?btn('Approve',`approveImages(${i})`,'soft'):im.url?btn('Copy URL',`navigator.clipboard.writeText(P.images[${i}].url)`):btn('Pending · Upload',`task('Upload',{image:'${im.id}'})`)}
 ${btn('Reject',`if(confirm('Reject this version?')) act('image',{ids:['${im.id}'],status:'Rejected'})`)}</div></article>`).join('')||empty('Generated images will appear here.',3)}</div>`:empty('Add a product and its reference photos first.',3))}
function confirmCost(n){let c=S.settings;return confirm(`${n} image edits plus visual checks. ${c.imageCost&&c.visionCost?'Estimated cost ₹'+(n*(c.imageCost+c.visionCost)).toFixed(2):'Cost unknown. Set estimated prices in Settings first if needed.'} Provider charges may apply. Continue?`)}
function generateShots(i){let tasks=$$('[data-shot]').map((e,slot)=>({kind:'Photo',slot,prompt:e.value})).filter(x=>i==null||i===x.slot);if(confirmCost(tasks.length))return act('queue',{tasks})}
function redraw(i){if(confirmCost(1))return task('Photo',{slot:P.images[i].slot,prompt:$('#edit'+i).value})}
function approveImages(i){let ids=P.images.filter((a,j)=>i==null?a.status==='Review'&&a.review.consistent:i===j).map(a=>a.id);if(ids.length&&confirm('I verified these '+ids.length+' images against the product. Approve?'))return act('image',{ids,status:'Approved'})}
function manage(){
 let b=S.brands.find(x=>x.Brand===brand)||{}
 return `<div class="bar">${btn('Add brand',`brand='';go()`)}${S.brands.map((x,i)=>btn(x.Brand,`brand=S.brands[${i}].Brand;go()`,brand===x.Brand?'soft':'')).join('')}</div><article>${b.logo?img(b.logo):''}<div class="grid">${S.brandFields.map(k=>field(k,b[k],'profile')).join('')}</div><label>Brand logo<input type=file id="logo" accept="image/*"></label>${btn('Save brand','saveBrand()','primary')} ${brand?btn('View products','filterBrand=brand;go(2)'):''}</article>`
}
async function saveBrand(){let b=values('profile');if(S.brands.some(a=>a.Brand===b.Brand)&&!confirm('Update this brand profile?'))return;await api('brand',b,$('#logo').files);brand=b.Brand;await go()}
function filters(){return `<article><div class="bar"><input id="query" type=search placeholder="Search name, SKU or brand" oninput="list()"><select id="filter" onchange="list()">${options(['All statuses',...new Set(S.products.map(x=>x.status)),'Approved only','Never exported'])}</select><select id="sort" onchange="list()">${options(['Latest','SKU','Product name'])}</select></div><div class="grid"><label>Brands · Ctrl for multiple<select id="brands" multiple size="3" onchange="list()">${options([...new Set(S.products.map(x=>x.facts.Brand).filter(Boolean))],filterBrand)}</select></label><label>Category<select id="category" onchange="list()">${options(['All categories',...new Set(S.products.map(x=>x.facts.Category).filter(Boolean))])}</select></label><label>Created from<input id="from" type=date onchange="list()"></label><label>Through<input id="to" type=date onchange="list()"></label></div>${btn('Select filtered','selected=new Set(filtered().map(p=>p.id));list()','soft')} ${btn('Clear selection','selected.clear();list()')} <b id="total"></b><div id="table" class="scroll"></div></article>`}
function filtered(){
 let q=$('#query').value.toLowerCase(),f=$('#filter').value,b=[...$('#brands').selectedOptions].map(x=>x.value),k=$('#category').value,s=$('#sort').value
 return S.products.filter(p=>label(p).toLowerCase().includes(q)&&(!b.length||b.includes(p.facts.Brand))&&(k==='All categories'||k===p.facts.Category)&&(p.created.slice(0,10)>=$('#from').value)&&(!$('#to').value||p.created.slice(0,10)<=$('#to').value)&&(f==='All statuses'?!p.archived:f==='Approved only'?p.approved&&!p.archived:f==='Never exported'?!p.exports&&!p.archived:p.status===f)).sort((a,b)=>s==='Latest'?0:(a.facts[s]||'').localeCompare(b.facts[s]||''))
}
function chosen(){return filtered().filter(x=>selected.has(x.id))}
function list(){
 let rows=filtered()
 $('#total').textContent=chosen().length+' selected of '+rows.length
 $('#table').innerHTML=rows.length?`<table><tr><th></th><th>Product</th><th>Brand</th><th>SKU</th><th>Status</th><th>Images</th><th>Exports</th><th></th></tr>${rows.map(p=>`<tr><td><input type=checkbox ${selected.has(p.id)?'checked':''} onchange="selected[this.checked?'add':'delete']('${p.id}');list()"></td><td>${btn(p.facts['Product name']||'Untitled',`go(1,'${p.id}')`,'micro')}</td><td>${esc(p.facts.Brand)}</td><td>${esc(p.facts.SKU)}</td><td>${tag(p.status)}</td><td>${p.images.length}</td><td>${p.exports?.length||0}</td><td>${btn('Duplicate',`if(confirm('Copy confirmed facts into a new draft without SKU?'))create('${p.id}')`,'micro')} ${btn(p.archived?'Restore':'Archive',`archive('${p.id}')`,'micro')}</td></tr>`).join('')}</table>`:empty('No matching products.')
 if(page===6)preview()
}
async function archive(id){await api('archive',ref(S.products.find(p=>p.id===id)));await go()}
function catalog(){return filters()+`<div class="bar">${['Generate','Plan','Photo','Upload','Approve'].map((k,i)=>btn(['Generate listings','Plan portfolios','Generate photos','Upload approved','Approve listings'][i],`bulk('${k}')`)).join('')}${btn('Export selected','go(6)','primary')}</div>
 <details><summary>Bulk import reference photos</summary><p>Name files SKU__01.jpg, SKU__02.jpg, etc. Each distinct SKU creates a draft. Existing SKUs are skipped.</p>${field('Brand','','batch')}<input type=file id="batch" multiple accept="image/*">${btn('Import by SKU','batch()')}</details>`}
async function batch(){
 let b=values('batch').Brand.trim();if(!b)return tell('Enter brand')
 let groups=Map.groupBy([...$('#batch').files],f=>f.name.split('.')[0].split('__')[0])
 let count=0
 for(let [sku,files] of groups){
 if(S.products.some(p=>p.facts.Brand?.toLowerCase()===b.toLowerCase()&&p.facts.SKU?.toLowerCase()===sku.toLowerCase()))continue
 let p=await api('new');p=await api('save',{...ref(p),facts:{Brand:b,SKU:sku},listing:{}})
 await api('reference',ref(p),files);count++
 }
 await go();tell(count+' SKU groups imported')
}
async function bulk(kind){
 let pp=chosen();if(!pp.length)return tell('Select products')
 if(kind==='Photo'?!confirmCost(pp.reduce((a,p)=>a+(p.plan?.length||0),0)):!confirm(kind+' for '+pp.length+' reviewed products? Existing listing versions are retained.'))return
 let errors=[]
 for(let p of pp)try{
 let tasks=kind==='Photo'?p.plan?.map((prompt,slot)=>({kind,prompt,slot})):kind==='Upload'?p.images.filter(i=>i.status==='Approved'&&!i.url).map(i=>({kind,image:i.id})):[{kind}]
 if(kind==='Approve')await api('approve',ref(p))
 else if(tasks?.length)await api('queue',{...ref(p),tasks})
 else errors.push(label(p)+' · No eligible tasks')
 }catch(e){errors.push(label(p)+' · '+e.message)}
 await go();if(errors.length)alert(errors.join('\n'))
}
function centre(){return filters()+`<details><summary>Columns & presets</summary><div class="bar"><select id="preset">${options(Object.keys(S.settings.presets))}</select>${btn('Load','cols=S.settings.presets[$("#preset").value]||cols;columnUI()')}${btn('Save preset','presetSave()')}${btn('Reset','cols=S.columns.slice();columnUI()')}</div><div id="columns"></div></details>
 <article><h2>Export preview</h2><div class="bar"><select id="format" onchange="formatChange()"><option value=xlsx>Excel workbook</option><option value=csv>CSV</option><option value=template>Amazon template (.xlsx)</option></select></div><div id="custom" hidden><p>Use a blank XLSX. Confirm the header row, first data row and mandatory columns. Review formulas, validation and advanced Excel features after export.</p><input type=file accept=".xlsx" onchange="readTemplate(this.files)"><div id="map"></div></div>
 <div class="scroll" id="preview"></div><br>${btn('Generate Excel','generateExcel()','primary',6)}</article>`}
function columnUI(){
 $('#columns').innerHTML=[...cols,...S.columns.filter(k=>!cols.includes(k))].map((k,i)=>`<div class="row"><input type=checkbox ${cols.includes(k)?'checked':''} onchange="toggleCol(${S.columns.indexOf(k)},this.checked)"> ${esc(k)} ${i&&i<cols.length?btn('↑',`cols.splice(${i-1},0,cols.splice(${i},1)[0]);columnUI()`,'micro'):''}</div>`).join('')
 preview()
}
function toggleCol(i,b){let k=S.columns[i];cols=b?[...cols,k]:cols.filter(x=>x!==k);columnUI()}
async function presetSave(){let n=prompt('Preset name');if(n){await api('settings',{presets:{...S.settings.presets,[n]:cols}});await go()}}
function formatChange(){$('#custom').hidden=$('#format').value!=='template';preview()}
function preview(){
 if(!$('#columns').innerHTML)return columnUI()
 let pp=chosen(),cc=$('#format').value==='template'?$$('[data-map]').map(e=>e.value).filter(Boolean):cols
 $('#preview').innerHTML=pp.length?`<p>${pp.length} records · ${pp.filter(p=>p.errors.length).length} with readiness issues · First 10 shown</p><table><tr>${cc.map(k=>`<th>${k}</th>`).join('')}</tr>${pp.slice(0,10).map(p=>{
 let row=[...['Brand','Product name','SKU','Parent SKU','Category'].map(k=>p.facts[k]),...S.sections.map(k=>p.listing[k]),...['Material','Colour','Size','Dimensions','Weight','Quantity','Package contents','MRP','Selling price'].map(k=>p.facts[k]),...Array.from({length:10},(_,i)=>p.images.find(x=>x.slot===i&&x.status==='Approved')?.url),p.folder,p.status,p.created,p.updated]
 return `<tr>${cc.map(k=>`<td>${esc(row[S.columns.indexOf(k)])}</td>`).join('')}</tr>`}).join('')}</table>`:empty('Select products to preview the export.',6)
}
async function readTemplate(files){template=await api('template',{},files);$('#map').innerHTML=`<label>Sheet<select id="sheet" onchange="$('#mapping').innerHTML=''">${options(template.sheets)}</select></label><label>Header row<input id="head" type=number value=3 onchange="$('#mapping').innerHTML=''"></label><label>First data row<input id="start" type=number value=4></label>${btn('Load columns','mapTemplate()')}<div id="mapping"></div>`}
function opts(){return {format:$('#format').value,cols,code:template?.code,sheet:$('#sheet')?.value,header:$('#head')?.value,start:$('#start')?.value,mapping:$$('[data-map]').map(e=>e.value),required:$$('[data-required]').flatMap((e,i)=>e.checked?[i]:[])}}
async function mapTemplate(){headers=await api('headers',opts());$('#mapping').innerHTML=headers.map((s,i)=>`<div class="bar">${esc(s)} <select data-map onchange="preview()">${options(['',...S.columns],s)}</select><label><input data-required type=checkbox ${s.includes('*')?'checked':''}>Mandatory</label></div>`).join('');preview()}
async function generateExcel(){let pp=chosen(),d=opts();if(!pp.length||d.format==='template'&&!d.mapping.length)return tell('Check selection and mapping');let b=await api('export',{...d,ids:pp.map(x=>x.id),revs:Object.fromEntries(pp.map(p=>[p.id,p.rev]))},[],true);download(b,'SellerOS.'+(d.format==='csv'?'csv':'xlsx'));await go();tell('Export generated')}
function activity(){
 let jobs=S.jobs,n=jobs.filter(j=>j.state==='Done').length
 return `<article><h2>Processing queue · ${n}/${jobs.length} completed</h2><progress max="${jobs.length||1}" value="${n}"></progress><p>Cancelling discards pending results. A provider request or upload already sent may still finish and incur charges.</p>${jobs.map((j,i)=>`<div class="row line"><b>${esc(j.label)} · ${esc(j.kind)}</b>${tag(j.state,j.state==='Failed')} ${esc(j.error)}${['Queued','Running'].includes(j.state)?btn('Cancel',`cancelJob(${i})`):j.state==='Failed'?btn('Retry',`retry(${i})`):''}</div>`).join('')||empty('No tasks yet.',7)}</article><article>${activityRows(300)}</article>`
}
async function cancelJob(i){await api('cancel',{id:S.jobs[i].id});await go()}
async function retry(i){let j=S.jobs[i],p=S.products.find(p=>p.id===j.pid);if(j.kind==='Photo'&&!confirmCost(1))return;if(confirm('Retry with current product details?')){await api('queue',{...ref(p),tasks:[j]});await go()}}
function settings(){
 let c=S.settings,u=S.usage
 return `<div class="split"><div><article><h2>Provider configuration</h2><p>OpenAI-compatible HTTPS endpoints. Enter keys only for providers you trust. Saved keys stay encrypted on this PC. Changing an endpoint clears its key.</p>
 ${['text','vision','image'].map(r=>`<h3 class="row">${r.toUpperCase()}</h3>${field(r+'Base',c[r+'Base'],'config')}${field(r+'Model',c[r+'Model'],'config')}${field(r+'Cost',c[r+'Cost'],'number','number')}<small>Estimated ₹ per request</small>${field(r,'','key','password')}`).join('')}
 <h2>Dropbox</h2><p>OAuth redirect · ${host}/callback</p>${field('app','','key','password')}${field('secret','','key','password')}<label><input id="auto" type=checkbox ${c.auto?'checked':''}> Automatically upload approved images and create share links</label>
 <h2 class="row">Catalogue defaults</h2>${field('market',c.market,'config')}${field('count',c.count,'number','number')}${field('resolution',c.resolution,'config')}${field('quality',c.quality,'config')}${field('limit',c.limit,'number','number')}<small>Monthly AI request cap · 0 for unlimited</small>
 <label>Category limits and required facts<textarea id="rules">${esc(JSON.stringify(c.rules,null,2))}</textarea></label><small>Example {"Decor":{"title":180,"bytes":240,"bullet":250,"required":["Dimensions"]}}</small><br>${btn('Save settings','saveSettings()','primary')}</article></div><div><article><h2>Service status</h2>${connections()}${btn('Connect Dropbox','oauth()')} ${btn('Disconnect',`api('settings',{disconnect:true}).then(()=>go())`)}<p>Amazon data · manual reports only</p></article><article><h2>This month</h2><p>${u.calls||0} AI requests attempted · ₹${(u.estimate||0).toFixed(2)} estimated from your rates. Zero rates exclude costs.</p>${btn('Master prompt','go(9)')}${btn('Export presets','go(6)')}</article><article><h2>Private data</h2><p>Keep backups private. Save the vault key separately for recovery. See the setup guide.</p>${btn('Download backup',`api('backup',{},[],true).then(b=>download(b,'SellerOS-backup.zip'))`)} ${btn('Lock tab',`sessionStorage.removeItem('sellerToken');location.reload()`)}</article></div></div>`
}
async function saveSettings(){let d=values('config');for(let [k,v] of Object.entries(values('number')))d[k]=Number(v);await api('settings',{...d,keys:values('key'),auto:$('#auto').checked,rules:JSON.parse($('#rules').value)});await go();tell('Settings saved')}
async function oauth(){let r=await api('oauth');window.open(r.url,'_blank','noopener')}
function prompts(){let a=S.settings.prompts;return `<article><h2>Amazon SEO · Version ${a.length}</h2><select onchange="$('#prompt').value=S.settings.prompts[this.selectedIndex]">${options(a.map((_,i)=>'Version '+(i+1)),'Version '+a.length)}</select><textarea id="prompt" style="height:56vh">${esc(a.at(-1))}</textarea>${btn('Save new version',`api('settings',{prompt:$('#prompt').value}).then(()=>go())`,'primary')} ${btn('Load original',`$('#prompt').value=S.master`)}</article>`}
setInterval(async()=>{if(!S||dirty||saving||document.hidden||![0,7].includes(page))return;let n=page;try{let r=await api('state');if(page===n&&JSON.stringify([r.activity,r.jobs])!==JSON.stringify([S.activity,S.jobs]))await go()}catch{$('#sync').textContent='Disconnected'}},6500)
token?connect():login()
