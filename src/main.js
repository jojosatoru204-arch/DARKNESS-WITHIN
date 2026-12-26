import * as THREE from 'three';

const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111b23);
scene.fog = new THREE.FogExp2(0x17232b, 0.017);
const camera = new THREE.PerspectiveCamera(76, innerWidth/innerHeight, 0.08, 100);
const player = new THREE.Group();
player.position.set(0,1.65,8);
scene.add(player); player.add(camera);
const solids=[];
const interactables=[];
let keyGroup;
const inventory=new Map();
const evidence=[];
const state={yaw:0,pitch:0,moveX:0,moveY:0,running:false,crouched:false,light:true,started:false,doorOpen:false,keyFound:false,documentRead:false,near:null};
const keys=new Set();
let lastTime=performance.now(),toastTimer=0;

const hemi=new THREE.HemisphereLight(0x8197aa,0x252b27,0.72); scene.add(hemi);
const moon=new THREE.DirectionalLight(0x9aafc5,1.0);
moon.position.set(-12,20,8); moon.castShadow=true; moon.shadow.mapSize.set(1024,1024);
moon.shadow.camera.left=-28; moon.shadow.camera.right=28; moon.shadow.camera.top=28; moon.shadow.camera.bottom=-28; scene.add(moon);
const flashlight=new THREE.SpotLight(0xd8e9f4,78,23,Math.PI/8,0.58,1.35);
flashlight.position.set(0,0,0); flashlight.target.position.set(0,0,-1); camera.add(flashlight); camera.add(flashlight.target);

const mat=(color,roughness=.94,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
const groundMat=mat(0x29332e),roadMat=mat(0x20272a),houseMat=mat(0x454a45),roofMat=mat(0x242d32),woodMat=mat(0x30271f),windowMat=mat(0x17242a,.32,{metalness:.12});
function box(name,x,y,z,sx,sy,sz,material,collide=true,parent=scene){
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);mesh.name=name;mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
 if(collide) solids.push(new THREE.Box3().setFromObject(mesh)); return mesh;
}
function addInteractable(mesh,kind,data={}){mesh.userData={interactable:true,kind,...data};interactables.push(mesh);return mesh;}
function toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1900);}
function setObjective(text){document.querySelector('#objectiveText').textContent=text;}
function buildWorld(){
 box('Ground',0,-.28,-12,70,.5,85,groundMat,false);
 box('Road',0,-.015,-12,7.5,.06,75,roadMat,false);
 for(let i=0;i<13;i++)box('Road dash',0,.022,15-i*5,.1,.015,2,mat(0x68706b),false);
 // Build the house shell as separate walls so the doorway remains traversable.
 box('House back wall',-4,2.05,-27.42,9,4.1,.16,houseMat,true);
 box('House left wall',-8.42,2.05,-24, .16,4.1,7,houseMat,true);
 box('House right wall',.42,2.05,-24, .16,4.1,7,houseMat,true);
 box('House front left',-6.83,2.05,-20.50,3.65,4.1,.16,houseMat,true);
 box('House front right',-1.17,2.05,-20.50,3.65,4.1,.16,houseMat,true);
 box('House front lintel',-4,3.72,-20.50,1.75,.76,.16,houseMat,true);
 box('House interior floor',-4,-.02,-24,8.8,.12,6.8,mat(0x292b28),false);
 const roof=new THREE.Mesh(new THREE.ConeGeometry(6.8,2.4,4),roofMat);roof.position.set(-4,5.1,-24);roof.rotation.y=Math.PI/4;roof.castShadow=true;scene.add(roof);
 // Hinged front door: geometry is offset from the hinge pivot.
 const hinge=new THREE.Group();hinge.name='FrontDoorHinge';hinge.position.set(-4.67,0,-20.42);scene.add(hinge);
 const door=new THREE.Mesh(new THREE.BoxGeometry(1.35,2.2,.13),woodMat);door.position.set(.675,1.1,0);door.castShadow=true;door.receiveShadow=true;hinge.add(door);
 const knob=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),mat(0x9b8054,.42,{metalness:.55}));knob.position.set(1.19,1.08,-.1);hinge.add(knob);
 addInteractable(door,'door',{hinge,locked:true});
 for(const x of [-6.7,-1.3])box('Dark window',x,2.35,-20.40,1.45,1.35,.08,windowMat,false);
 const porch=new THREE.PointLight(0xffbd78,2.4,7);porch.position.set(-4,3,-20.1);scene.add(porch);
 const trunkMat=mat(0x332b24),leafMat=mat(0x1c302b);
 for(let i=0;i<18;i++){const z=12-i*4.4,side=i%2===0?-1:1,x=side*(8+(i%3)*1.7);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.22,.38,3.5,6),trunkMat);trunk.position.set(x,1.7,z);trunk.castShadow=true;scene.add(trunk);const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(2.1,1),leafMat);crown.position.set(x,4.2,z);crown.scale.set(1,1.25,.95);crown.castShadow=true;scene.add(crown);}
 for(const [x,z] of [[-10,-5],[10,-16],[7,-34]]){const lamp=new THREE.PointLight(0x718a9b,.65,8);lamp.position.set(x,2.5,z);scene.add(lamp);}
 // Key lies on a roadside stone. It is clearly visible in the flashlight cone.
 box('Roadside stone',-2.2,.28,-7.5,1.0,.55,.75,mat(0x454c4b),true);
 keyGroup=new THREE.Group();keyGroup.position.set(-2.2,.64,-7.5);scene.add(keyGroup);
 const gold=mat(0xb99a58,.35,{metalness:.72});
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.12,.035,8,18),gold);ring.rotation.x=Math.PI/2;keyGroup.add(ring);
 const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.38,8),gold);shaft.rotation.z=Math.PI/2;shaft.position.x=.22;keyGroup.add(shaft);
 const tooth=new THREE.Mesh(new THREE.BoxGeometry(.09,.06,.06),gold);tooth.position.set(.36,-.12,0);keyGroup.add(tooth);
 addInteractable(keyGroup,'pickup',{itemId:'hollow_key',label:'Old brass key',description:'A worn brass key. A small tag reads: HOUSE 17.',itemType:'key'});
 // Document near the front step.
 const paperMat=mat(0xc4bda7,1);
 const paper=box('Folded note',-2.9,.18,-18.1,.42,.035,.30,paperMat,false);
 paper.rotation.y=.18;
 addInteractable(paper,'document',{evidenceId:'arrival_note',title:'A note left at the house',body:'“If you found the key, then someone has started remembering. Do not enter the ward after the bell.”',description:'A folded note, stained by rain.'});
 // Small environmental landmark.
 box('Hollow Creek sign post',7,1.2,-9,.16,2.4,.16,mat(0x332a22),true);
 const signBoard=box('Hollow Creek sign',7,2.2,-9,2.4,.8,.12,mat(0x303a39),false);
 const signText=document.createElement('canvas');signText.width=512;signText.height=160;
 const ctx=signText.getContext('2d');ctx.fillStyle='#263230';ctx.fillRect(0,0,512,160);ctx.strokeStyle='#9da99d';ctx.lineWidth=5;ctx.strokeRect(8,8,496,144);
 ctx.fillStyle='#d1d4c7';ctx.font='bold 42px Georgia';ctx.textAlign='center';ctx.fillText('HOLLOW CREEK',256,70);ctx.font='24px Georgia';ctx.fillText('POP. 1,204',256,112);
 const tex=new THREE.CanvasTexture(signText);tex.colorSpace=THREE.SRGBColorSpace;signBoard.material=new THREE.MeshStandardMaterial({map:tex,roughness:1});
}
buildWorld();

function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function rotateLook(dx,dy){state.yaw-=dx*.003;state.pitch=clamp(state.pitch-dy*.003,-1.35,1.35);player.rotation.y=state.yaw;camera.rotation.x=state.pitch;}
function collides(pos){const r=.34;for(const b of solids){if(pos.x+r>b.min.x&&pos.x-r<b.max.x&&pos.z+r>b.min.z&&pos.z-r<b.max.z&&pos.y<b.max.y+.8&&pos.y>b.min.y-1.7)return true;}return false;}
function update(dt){
 const forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-state.moveY;
 const strafe=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+state.moveX;
 const v=new THREE.Vector3(strafe,0,-forward);if(v.lengthSq()>1)v.normalize();
 const speed=state.crouched?1.55:(state.running?4.6:2.8);v.applyAxisAngle(new THREE.Vector3(0,1,0),state.yaw).multiplyScalar(speed*dt);
 const next=player.position.clone();next.x+=v.x;if(!collides(next))player.position.x=next.x;next.copy(player.position);next.z+=v.z;if(!collides(next))player.position.z=next.z;
 camera.position.y=THREE.MathUtils.damp(camera.position.y,state.crouched?1.12:1.65,10,dt);
 const now=performance.now()*.001;keyGroup.rotation.y=Math.sin(now*1.6)*.18;keyGroup.position.y=.64+Math.sin(now*2)*.045;
 updateTarget();
}
const raycaster=new THREE.Raycaster();raycaster.far=3.2;
function updateTarget(){
 raycaster.setFromCamera(new THREE.Vector2(0,0),camera);
 const hits=raycaster.intersectObjects(interactables,true);
 let target=null;
 for(const hit of hits){let o=hit.object;while(o&&!o.userData.interactable)o=o.parent;if(o){target=o;break;}}
 state.near=target;
 const prompt=document.querySelector('#interactionPrompt');
 if(target){const d=target.userData;let label='INSPECT';if(d.kind==='door')label=d.locked&&!state.keyFound?'LOCKED — NEED KEY':(state.doorOpen?'CLOSE DOOR':'OPEN DOOR');if(d.kind==='pickup')label=`PICK UP · ${d.label}`;if(d.kind==='document')label='READ NOTE';prompt.textContent=`[ TAP INTERACT ]  ${label}`;prompt.classList.add('visible');}
 else prompt.classList.remove('visible');
}
function interact(){
 const target=state.near;if(!target){toast('Nothing within reach.');return;}
 const d=target.userData;
 if(d.kind==='door'){
  if(d.locked&&!state.keyFound){toast('The lock needs an old brass key.');return;}
  state.doorOpen=!state.doorOpen;d.hinge.rotation.y=state.doorOpen?-Math.PI*.43:0;
  toast(state.doorOpen?'The door creaks open.':'The door closes.');
  if(state.doorOpen)setObjective('Enter the house and search for the missing residents.');
 }else if(d.kind==='pickup'){
  if(d.itemId==='hollow_key'&&!state.keyFound){state.keyFound=true;inventory.set(d.itemId,{name:d.label,description:d.description,type:d.itemType});scene.remove(target);interactables.splice(interactables.indexOf(target),1);document.querySelector('#inventoryCount').textContent=String(inventory.size);toast('Collected: Old brass key');setObjective('Find the locked house at the end of the road.');}
 }else if(d.kind==='document'){
  if(!state.documentRead){state.documentRead=true;evidence.push({id:d.evidenceId,title:d.title,body:d.body});document.querySelector('#evidenceCount').textContent=String(evidence.length);setObjective('Use the brass key to enter the house.');}
  openNote(d.title,d.body);
 }
}
function openNote(title,body){document.querySelector('#noteTitle').textContent=title;document.querySelector('#noteBody').textContent=body;document.querySelector('#noteModal').classList.add('open');}
function closeNote(){document.querySelector('#noteModal').classList.remove('open');}
function toggleLight(){state.light=!state.light;flashlight.visible=state.light;document.querySelector('#light').classList.toggle('active',state.light);toast(state.light?'Flashlight on':'Flashlight off');}
function toggleCrouch(){state.crouched=!state.crouched;document.querySelector('#crouch').classList.toggle('active',state.crouched);}
function animate(now){
 requestAnimationFrame(animate);
 const dt=Math.min((now-lastTime)/1000,.04);lastTime=now;
 if(state.started){try{update(dt);}catch(err){console.error('Game update error:',err);state.started=false;toast('Game error — reload the page.');}}
 renderer.render(scene,camera);
}
requestAnimationFrame(animate);

// Keyboard and desktop pointer.
addEventListener('keydown',e=>{keys.add(e.code);if(e.code==='KeyF')toggleLight();if(e.code==='KeyE'||e.code==='Enter')interact();if(e.code==='Escape')closeNote();if(e.code==='ControlLeft'||e.code==='ControlRight')toggleCrouch();if(e.code==='ShiftLeft'||e.code==='ShiftRight')state.running=true;});
addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='ShiftLeft'||e.code==='ShiftRight')state.running=false;});
let mouseDown=false,lastMouse={x:0,y:0};
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){mouseDown=true;lastMouse={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}});
canvas.addEventListener('pointermove',e=>{if(mouseDown&&e.pointerType==='mouse'){rotateLook(e.clientX-lastMouse.x,e.clientY-lastMouse.y);lastMouse={x:e.clientX,y:e.clientY};}});
canvas.addEventListener('pointerup',()=>mouseDown=false);
const joy=document.querySelector('#joystick'),stick=document.querySelector('#stick');let joyId=null,lookId=null,joyCenter={x:0,y:0},lookLast={x:0,y:0};
joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(joyId);const r=joy.getBoundingClientRect();joyCenter={x:r.left+r.width/2,y:r.top+r.height/2};moveJoy(e);});
function moveJoy(e){const dx=e.clientX-joyCenter.x,dy=e.clientY-joyCenter.y,len=Math.hypot(dx,dy),max=34,k=len>max?max/len:1;stick.style.transform=`translate(${dx*k}px,${dy*k}px)`;state.moveX=dx*k/max;state.moveY=dy*k/max;}
joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)moveJoy(e);});
function releaseJoy(e){if(e.pointerId===joyId){joyId=null;state.moveX=state.moveY=0;stick.style.transform='translate(0,0)';}}
joy.addEventListener('pointerup',releaseJoy);joy.addEventListener('pointercancel',releaseJoy);
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&e.clientX>innerWidth*.38){lookId=e.pointerId;lookLast={x:e.clientX,y:e.clientY};canvas.setPointerCapture(lookId);}});
canvas.addEventListener('pointermove',e=>{if(e.pointerId===lookId){rotateLook(e.clientX-lookLast.x,e.clientY-lookLast.y);lookLast={x:e.clientX,y:e.clientY};}});
function releaseLook(e){if(e.pointerId===lookId)lookId=null;}
canvas.addEventListener('pointerup',releaseLook);canvas.addEventListener('pointercancel',releaseLook);

document.querySelector('#light').addEventListener('click',toggleLight);
document.querySelector('#crouch').addEventListener('click',toggleCrouch);
const run=document.querySelector('#run');
run.addEventListener('pointerdown',e=>{e.preventDefault();state.running=true;run.classList.add('active');});
for(const ev of ['pointerup','pointercancel','pointerleave'])run.addEventListener(ev,()=>{state.running=false;run.classList.remove('active');});
document.querySelector('#interact').addEventListener('click',interact);
document.querySelector('#closeNote').addEventListener('click',closeNote);
const orientationHint=document.createElement('div');
orientationHint.id='orientationHint';
orientationHint.innerHTML='<div><strong>ROTATE YOUR DEVICE</strong><span>Turn your phone sideways for the full-screen experience.</span></div>';
document.querySelector('#game').appendChild(orientationHint);
function resizeGame(){
 const w=window.innerWidth,h=window.innerHeight;
 camera.aspect=w/h;camera.updateProjectionMatrix();
 renderer.setSize(w,h,false);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
 orientationHint.classList.toggle('show',h>w);
}
document.querySelector('#start').addEventListener('click',async()=>{
 state.started=true;
 document.querySelector('#startScreen').classList.add('hidden');
 try{
  if(!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
 }catch(err){console.info('Fullscreen request unavailable:',err);}
 try{
  if(screen.orientation?.lock) await screen.orientation.lock('landscape');
 }catch(err){console.info('Landscape lock unavailable; rotate device manually:',err);}
 resizeGame();
 toast('Chapter 01 — The Arrival');
});
document.querySelector('#inventoryButton').addEventListener('click',()=>{const list=[...inventory.values()];openNote('INVENTORY',list.length?list.map(x=>`${x.name}\n${x.description}`).join('\n\n'):'Your inventory is empty.');});
document.querySelector('#evidenceButton').addEventListener('click',()=>{openNote('EVIDENCE FILE',evidence.length?evidence.map(x=>`${x.title}\n${x.body}`).join('\n\n'):'No evidence collected yet.');});
addEventListener('resize',resizeGame);
