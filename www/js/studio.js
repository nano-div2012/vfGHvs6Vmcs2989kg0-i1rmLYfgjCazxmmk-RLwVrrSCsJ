const $ = (selector) => document.querySelector(selector);
const canvas = $('#scene');
const ctx = canvas.getContext('2d');
const token = localStorage.getItem('rbx-app-session');
if (!token) location.replace('index.html?flow=join&next=studio.html');
let account = {};
try { account = JSON.parse(localStorage.getItem('rbx-app-account') || '{}'); } catch {}
$('#studio-username').textContent = account.username?.toUpperCase() === 'ROBLOX' ? 'ROBLOX' : (account.username || 'username');
let gameId = new URLSearchParams(location.search).get('id') || localStorage.getItem('rbx-studio-current') || `studio-${crypto.randomUUID()}`;
localStorage.setItem('rbx-studio-current', gameId);
let game = { id: gameId, name: 'Untitled Game', description: '', parts: [], file_url: '', file_name: '', published: 0 };
let selected = '', tool = 'select', importedFile = null, camera = { x: 0, y: 0 }, drag = null;
const palette = ['#6e7784','#4d8bc2','#d9a84f','#74a56a','#bc635b','#9b7bb7'];

function setStatus(text) { $('#save-status').textContent = text; }
function showSourceFile() {
  if (!game.file_url) return;
  const note = $('#import-note');
  note.hidden = false;
  note.innerHTML = `${escapeHTML(game.file_name || 'Imported model')} saved · <a href="${escapeHTML(game.file_url)}" target="_blank" rel="noopener">Download original</a>`;
}
function api(path, body) {
  return fetch(path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-app-session': token }, body: body ? JSON.stringify(body) : undefined });
}
function saveLocal() { localStorage.setItem(`rbx-studio-${game.id}`, JSON.stringify(game)); }
function projectBody() { return { id: game.id, name: game.name, description: game.description, scene_json: { parts: game.parts }, file_url: game.file_url, file_name: game.file_name }; }
function addPart(name = 'Part', x = 0, z = 0, color = palette[game.parts.length % palette.length]) {
  const part = { id: `part-${crypto.randomUUID().slice(0,8)}`, name, x, z, w: 1.8, d: 1.4, h: .65, rotation: 0, color, anchored: true, shape: 'Block' };
  game.parts.push(part); selected = part.id; render();
}
function resize() { const rect = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1; canvas.width = rect.width * dpr; canvas.height = rect.height * dpr; ctx.setTransform(dpr,0,0,dpr,0,0); draw(); }
function project(part) {
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(w/30,h/20,30);
  return { x:w/2 + (part.x-part.z)*scale*.62 + camera.x, y:h*.56 + (part.x+part.z)*scale*.32 + camera.y, scale };
}
function diamond(x,y,rx,ry,color) { ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(x,y-ry);ctx.lineTo(x+rx,y);ctx.lineTo(x,y+ry);ctx.lineTo(x-rx,y);ctx.closePath();ctx.fill(); }
function drawPart(part) {
  const p=project(part), rx=p.scale*part.w*.31, ry=p.scale*part.d*.19, height=p.scale*part.h*.56;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate((Number(part.rotation)||0)*Math.PI/180);
  ctx.fillStyle='rgba(25,62,75,.15)'; diamond(3,height+5,rx,ry,'rgba(25,62,75,.15)');
  ctx.fillStyle=part.color; ctx.beginPath();ctx.moveTo(-rx,0);ctx.lineTo(0,-ry);ctx.lineTo(rx,0);ctx.lineTo(0,ry);ctx.closePath();ctx.fill();
  ctx.fillStyle=shade(part.color,-22);ctx.beginPath();ctx.moveTo(-rx,0);ctx.lineTo(0,ry);ctx.lineTo(0,ry+height);ctx.lineTo(-rx,height);ctx.closePath();ctx.fill();
  ctx.fillStyle=shade(part.color,-10);ctx.beginPath();ctx.moveTo(rx,0);ctx.lineTo(0,ry);ctx.lineTo(0,ry+height);ctx.lineTo(rx,height);ctx.closePath();ctx.fill();
  if(part.id===selected){ctx.strokeStyle='#137fc0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-rx,0);ctx.lineTo(0,-ry);ctx.lineTo(rx,0);ctx.lineTo(0,ry);ctx.closePath();ctx.stroke();ctx.strokeRect(-rx,-height-ry-7,rx*2,height+ry+7);}
  ctx.restore();
}
function shade(hex, amount) { const n=parseInt(hex.slice(1),16), r=Math.max(0,Math.min(255,(n>>16)+amount)),g=Math.max(0,Math.min(255,((n>>8)&255)+amount)),b=Math.max(0,Math.min(255,(n&255)+amount));return `rgb(${r},${g},${b})`; }
function draw() {
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#b8e0ed');grad.addColorStop(1,'#77bcd2');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  const scale=Math.min(w/30,h/20,30), ox=w/2+camera.x, oy=h*.56+camera.y;
  ctx.strokeStyle='rgba(255,255,255,.22)';ctx.lineWidth=1;
  for(let i=-20;i<=20;i++){ctx.beginPath();ctx.moveTo(ox+i*scale*.62,oy+i*scale*.32-1600);ctx.lineTo(ox+i*scale*.62,oy+i*scale*.32+1600);ctx.stroke();ctx.beginPath();ctx.moveTo(ox-i*scale*.62,oy+i*scale*.32-1600);ctx.lineTo(ox-i*scale*.62,oy+i*scale*.32+1600);ctx.stroke();}
  [...game.parts].sort((a,b)=>(a.x+a.z)-(b.x+b.z)).forEach(drawPart);
}
function renderTree() {
  const query=$('#tree-filter').value.toLowerCase();
  const rows=[['Workspace','⌄',false],['Camera','◉',true],['Terrain','▧',true],...game.parts.map(p=>[p.name,'◩',true,p.id]),['Players','♙',false],['Lighting','☼',false],['ReplicatedFirst','▣',false],['ReplicatedStorage','▣',false],['ServerScriptService','▣',false],['ServerStorage','▣',false],['StarterGui','▣',false],['StarterPack','▣',false],['StarterPlayer','♙',false],['Soundscape','♫',false],['Chat','▤',false],['HttpService','▤',false],['InsertService','▤',false]];
  $('#tree').innerHTML=rows.filter(r=>r[0].toLowerCase().includes(query)).map(r=>`<div class="tree-row ${r[2]?'indent':''} ${r[3]===selected?'selected':''}" ${r[3]?`data-id="${r[3]}"`:''}><span class="tree-icon">${r[1]}</span>${escapeHTML(r[0])}</div>`).join('');
}
function renderProperties() {
  const p=game.parts.find(item=>item.id===selected), root=$('#properties-content');
  if(!p){root.innerHTML='<div class="empty-hint">Select an object to view its properties.</div>';return;}
  root.innerHTML=`<div class="prop-group">Data</div>${prop('ClassName',p.shape,'text',true)}${prop('Name',p.name,'name')}<div class="prop-row"><label>Parent</label><span>Workspace</span></div><div class="prop-group">Transform</div>${prop('Position X',p.x,'x')}${prop('Position Z',p.z,'z')}${prop('Position Y',0,'y','readonly')}${prop('Rotation Y',p.rotation||0,'rotation')}<div class="prop-group">Size</div>${prop('Size X',p.w,'w')}${prop('Size Z',p.d,'d')}${prop('Size Y',p.h,'h')}<div class="prop-group">Appearance</div>${prop('Color',p.color,'color')}<div class="prop-group">Behavior</div><div class="prop-row"><label>Anchored</label><input data-key="anchored" type="checkbox" ${p.anchored?'checked':''}></div>`;
}
function prop(label,value,key,readonly=false){return `<div class="prop-row"><label>${label}</label><input data-key="${key}" value="${escapeHTML(value)}" ${readonly?'readonly':''} ${key==='color'?'type="color"':''}></div>`;}
function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function render(){ $('#place-name').textContent=game.name;$('#game-name').value=game.name;renderTree();renderProperties();draw();saveLocal(); }
function hitTest(x,y){return [...game.parts].reverse().find(p=>{const pt=project(p),rx=pt.scale*p.w*.42,ry=pt.scale*p.d*.32+p.h*pt.scale*.56;return Math.abs(x-pt.x)<rx&&y>pt.y-ry&&y<pt.y+ry;});}
canvas.addEventListener('pointerdown',e=>{const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,p=hitTest(x,y);if(p){selected=p.id;drag=tool==='select'?null:{x:e.clientX,z:e.clientY,px:p.x,pz:p.z,w:p.w,d:p.d,rotation:p.rotation||0,mode:tool};if(drag)canvas.setPointerCapture(e.pointerId);renderProperties();renderTree();draw();}else{selected='';drag=null;renderProperties();renderTree();draw();}});
canvas.addEventListener('pointermove',e=>{if(!drag)return;const p=game.parts.find(x=>x.id===selected);if(!p)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.z,scale=project(p).scale;if(drag.mode==='move'){p.x=Math.round((drag.px+(dx/scale/1.24+dy/scale/.64)/2)*10)/10;p.z=Math.round((drag.pz+(dy/scale/.64-dx/scale/1.24)/2)*10)/10;}else if(drag.mode==='scale'){p.w=Math.max(.2,Math.round((drag.w+dx/scale/8)*10)/10);p.d=Math.max(.2,Math.round((drag.d-dy/scale/7)*10)/10);}else if(drag.mode==='rotate'){p.rotation=Math.round(drag.rotation+dx);}draw();renderProperties();});
canvas.addEventListener('pointerup',()=>{if(drag){drag=null;renderTree();saveLocal();}});
$('#tree').addEventListener('click',e=>{const row=e.target.closest('[data-id]');if(row){selected=row.dataset.id;render();}});
$('#tree-filter').addEventListener('input',renderTree);
$('#properties-content').addEventListener('input',e=>{const p=game.parts.find(item=>item.id===selected),el=e.target;if(!p||!el.dataset.key)return;const k=el.dataset.key;p[k]=k==='name'||k==='color'?el.value:k==='anchored'?el.checked:Number(el.value);renderTree();draw();saveLocal();});
$('#add-part').onclick=()=>addPart();
$('#delete-part').onclick=()=>{game.parts=game.parts.filter(p=>p.id!==selected);selected='';render();};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{tool=b.dataset.tool;document.querySelectorAll('[data-tool]').forEach(x=>x.classList.toggle('selected',x===b));});
$('#import-button').onclick=()=>$('#file-input').click();
$('#file-input').addEventListener('change',async e=>{
  const file=e.target.files[0];if(!file)return;
  if(!/\.(rbxl|rbxlx|rbxm|rbxmx)$/i.test(file.name)){setStatus('Choose an RBXL or RBXM file.');return;}
  importedFile=file;game.file_name=file.name;
  const isXml=/\.(rbxlx|rbxmx)$/i.test(file.name);
  if(isXml){try{const doc=new DOMParser().parseFromString(await file.text(),'text/xml');const items=[...doc.querySelectorAll('Item[class="Part"], Item[class="MeshPart"], Item[class="UnionOperation"]')];if(items.length){game.parts=[];items.slice(0,150).forEach((item,i)=>{const n=item.querySelector('Properties > string[name="Name"]')?.textContent||`Part ${i+1}`;addPart(n,(i%7)-3,Math.floor(i/7)-3,palette[i%palette.length]);});}}catch{}}
  $('#import-note').hidden=false;$('#import-note').textContent=`${file.name} ready to save · ${isXml?'Editable XML parts shown in the workspace.':'Binary model loaded as a saved source file; editable preview is unavailable for binary RBXL/RBXM.'}`;
  game.name=file.name.replace(/\.(rbxlx?|rbxmx?)$/i,'');render();setStatus(`${file.name} imported`);e.target.value='';
});
async function saveProject(){
  setStatus('Saving…');
  try{
    if(importedFile){if(!window.websim?.upload)throw new Error('File upload is unavailable in this preview.');game.file_url=await window.websim.upload(importedFile);importedFile=null;showSourceFile();}
    const response=await api('/api/studio/games',projectBody()),data=await response.json();if(!response.ok)throw new Error(data.error||'Could not save project.');
    saveLocal();setStatus('Saved to Studio');return true;
  }catch(error){saveLocal();setStatus(error.message||'Saved on this device only');$('#publish-status').textContent=error.message||'Could not save to your Studio account.';return false;}
}
$('#save-button').onclick=saveProject;
$('#new-project').onclick=()=>{gameId=`studio-${crypto.randomUUID()}`;localStorage.setItem('rbx-studio-current',gameId);game={id:gameId,name:'Untitled Game',description:'',parts:[],file_url:'',file_name:'',published:0};selected='';importedFile=null;$('#import-note').hidden=true;render();setStatus('New place');};
$('#play-test').onclick=()=>{saveLocal();location.href=`client.html?id=${encodeURIComponent(game.id)}&studioPreview=1`;};
$('#publish-button').onclick=()=>{$('#publish-dialog').hidden=false;$('#publish-status').textContent='';};
$('#close-publish').onclick=()=>$('#publish-dialog').hidden=true;
$('#confirm-publish').onclick=async()=>{game.name=$('#game-name').value.trim()||'Untitled Game';game.description=$('#game-description').value.trim();render();const button=$('#confirm-publish');button.disabled=true;const saved=await saveProject();if(saved){try{const r=await api(`/api/studio/games/${encodeURIComponent(game.id)}/publish`,{}),d=await r.json();if(!r.ok)throw new Error(d.error||'Could not publish.');game.published=1;saveLocal();$('#publish-status').innerHTML=`Published. <a href="game.html?id=${encodeURIComponent(game.id)}">Open your game</a>`;setStatus('Published to Games');}catch(err){$('#publish-status').textContent=err.message;}}button.disabled=false;};
async function load(){
  const local=localStorage.getItem(`rbx-studio-${gameId}`);if(local){try{game={...game,...JSON.parse(local)};}catch{}}
  try{const r=await api('/api/studio/games');if(!r.ok)throw new Error();const data=await r.json();const remote=data.games.find(g=>g.id===gameId);if(remote){let scene={};try{scene=JSON.parse(remote.scene_json||'{}');}catch{}game={...game,...remote,parts:scene.parts||game.parts};}}catch{}
  if(!game.parts.length)addPart('Baseplate');render();showSourceFile();$('#game-description').value=game.description||'';resize();
}
new ResizeObserver(resize).observe(canvas);load();
