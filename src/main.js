import * as THREE from 'three';

const $ = (s) => document.querySelector(s);
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111a20);
scene.fog = new THREE.Fog(0x17232a, 18, 58);
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.1, 85);
const player = new THREE.Group();
player.position.set(0, 0, 8);
scene.add(player);
player.add(camera);
camera.position.set(0, 1.62, 0);

const state = {
  yaw: 0, pitch: 0, moveX: 0, moveY: 0,
  running: false, crouched: false, light: true,
  started: false, paused: false, doorOpen: false,
  keyFound: false, documentRead: false, radioInspected: false, photoInspected: false, near: null
};
const keys = new Set();
const colliders = [];
const interactables = [];
const inventory = new Map();
const evidence = [];
let keyGroup = null;
let doorHinge = null;
let interiorLamp = null;
let doorCollider = { minX: -4.72, maxX: -3.28, minZ: -20.62, maxZ: -20.28 };
let lastTime = performance.now();
let targetTimer = 0;
let toastTimer = 0;
let joyPointer = null, lookPointer = null, runPointer = null;
let joyCenter = { x: 0, y: 0 }, lookLast = { x: 0, y: 0 };

const hemi = new THREE.HemisphereLight(0x9aafbd, 0x30332d, 1.05);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xa9bdcb, 1.15);
moon.position.set(-9, 15, 7);
scene.add(moon);
const flashlight = new THREE.SpotLight(0xd8e9f4, 65, 20, Math.PI / 7, 0.6, 1.5);
camera.add(flashlight);
flashlight.position.set(0, -0.05, 0);
flashlight.target.position.set(0, -0.08, -1);
camera.add(flashlight.target);

const material = (color, roughness = 0.95) => new THREE.MeshStandardMaterial({ color, roughness });
const mats = {
  ground: material(0x303a34), road: material(0x252c30),
  house: material(0x55574f), roof: material(0x303a40),
  wood: material(0x392d25), window: material(0x18252b),
  tree: material(0x26372f), trunk: material(0x40352a),
  stone: material(0x535b58), gold: new THREE.MeshStandardMaterial({ color: 0xb99a58, roughness: 0.42, metalness: 0.55 })
};

function addBox(name, x, y, z, sx, sy, sz, mat, solid = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.name = name;
  mesh.position.set(x, y, z);
  scene.add(mesh);
  if (solid) {
    colliders.push({ minX: x - sx / 2, maxX: x + sx / 2, minZ: z - sz / 2, maxZ: z + sz / 2 });
  }
  return mesh;
}
function addInteractable(object, kind, data = {}) {
  object.userData = { interactable: true, kind, ...data };
  interactables.push(object);
  return object;
}
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}
function setObjective(message) { $('#objectiveText').textContent = message; }

function buildWorld() {
  addBox('Ground', 0, -0.3, -12, 70, 0.5, 85, mats.ground);
  addBox('Road', 0, -0.015, -12, 7.5, 0.06, 75, mats.road);
  for (let i = 0; i < 11; i++) addBox('Road marking', 0, 0.02, 14 - i * 5.5, 0.09, 0.015, 1.7, material(0x6b716d));

  // Simple low-poly house; the central doorway is intentionally left open.
  addBox('Back wall', -4, 2.05, -27.42, 9, 4.1, 0.16, mats.house, true);
  addBox('Left wall', -8.42, 2.05, -24, 0.16, 4.1, 7, mats.house, true);
  addBox('Right wall', 0.42, 2.05, -24, 0.16, 4.1, 7, mats.house, true);
  addBox('Front left wall', -6.83, 2.05, -20.5, 3.65, 4.1, 0.16, mats.house, true);
  addBox('Front right wall', -1.17, 2.05, -20.5, 3.65, 4.1, 0.16, mats.house, true);
  addBox('Door lintel', -4, 3.72, -20.5, 1.75, 0.76, 0.16, mats.house, true);
  addBox('Interior floor', -4, -0.02, -24, 8.8, 0.12, 6.8, material(0x292d2a));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 2.4, 4), mats.roof);
  roof.position.set(-4, 5.1, -24); roof.rotation.y = Math.PI / 4; scene.add(roof);

  doorHinge = new THREE.Group();
  doorHinge.position.set(-4.67, 0, -20.42);
  scene.add(doorHinge);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.2, 0.13), mats.wood);
  door.position.set(0.675, 1.1, 0);
  doorHinge.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.gold);
  knob.position.set(1.19, 1.08, -0.1);
  doorHinge.add(knob);
  addInteractable(door, 'door', { hinge: doorHinge });

  for (const x of [-6.7, -1.3]) addBox('Window', x, 2.35, -20.4, 1.45, 1.35, 0.08, mats.window);
  const porch = new THREE.PointLight(0xffc17e, 2.0, 7);
  porch.position.set(-4, 3, -20.1); scene.add(porch);

  // Fewer, cheaper trees: enough silhouettes without heavy geometry or real-time shadows.
  for (let i = 0; i < 10; i++) {
    const z = 10 - i * 5.4, side = i % 2 ? 1 : -1, x = side * (8.5 + (i % 3) * 1.2);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 3.4, 5), mats.trunk);
    trunk.position.set(x, 1.7, z); scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 0), mats.tree);
    crown.position.set(x, 4, z); crown.scale.set(1, 1.2, 0.95); scene.add(crown);
  }
  for (const [x, z] of [[-10, -5], [10, -16], [7, -34]]) {
    const lamp = new THREE.PointLight(0x7894a5, 0.8, 8);
    lamp.position.set(x, 2.5, z); scene.add(lamp);
  }

  addBox('Roadside stone', -2.2, 0.28, -7.5, 1, 0.55, 0.75, mats.stone, true);
  keyGroup = new THREE.Group();
  keyGroup.position.set(-2.2, 0.68, -7.5);
  scene.add(keyGroup);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 7, 14), mats.gold);
  ring.rotation.x = Math.PI / 2; keyGroup.add(ring);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 7), mats.gold);
  shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.22; keyGroup.add(shaft);
  const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.06), mats.gold);
  tooth.position.set(0.36, -0.12, 0); keyGroup.add(tooth);
  addInteractable(keyGroup, 'pickup', {
    itemId: 'hollow_key', label: 'Old brass key',
    description: 'A worn brass key. A small tag reads: HOUSE 17.'
  });

  const paper = addBox('Folded note', -2.9, 0.18, -18.1, 0.42, 0.035, 0.3, material(0xc9c1a9));
  paper.rotation.y = 0.18;
  addInteractable(paper, 'document', {
    evidenceId: 'arrival_note', title: 'A note left at the house',
    body: '“If you found the key, then someone has started remembering. Do not enter the ward after the bell.”'
  });
  // New interior exploration area with lightweight low-poly props.
  addBox('Old rug', -4.2, 0.055, -24.0, 4.4, 0.035, 3.0, material(0x343b39));
  addBox('Dining table', -6.1, 0.88, -24.5, 1.65, 0.13, 0.92, mats.wood);
  for (const [x,z] of [[-6.78,-24.85],[-5.42,-24.85],[-6.78,-24.15],[-5.42,-24.15]]) {
    addBox('Table leg', x, 0.43, z, 0.1, 0.82, 0.1, mats.wood);
  }
  const radio = addBox('Old radio', -6.08, 1.13, -24.5, 0.74, 0.36, 0.42, material(0x252b2a));
  addBox('Radio speaker', -6.08, 1.13, -24.275, 0.38, 0.22, 0.025, material(0x77766a));
  addInteractable(radio, 'radio', { title:'A voice in the static', body:'The radio crackles. A voice whispers: “Room 03. The patient was never discharged. Check the photograph.”' });
  addBox('Cabinet', -1.15, 0.8, -26.0, 1.15, 1.6, 0.72, mats.wood, true);
  addBox('Back wall picture frame', -4.0, 2.25, -27.28, 1.15, 0.88, 0.08, mats.gold);
  const portrait = addBox('Family photograph', -4.0, 2.25, -27.22, 0.96, 0.69, 0.035, material(0x68716e));
  addInteractable(portrait, 'photograph', { title:'The family photograph', body:'Three people stand outside Hollow Creek Clinic. Someone has scratched out the face of the child. On the back, a handwritten label reads: “WARD 03 — 1998”.' });
  interiorLamp = new THREE.PointLight(0xffbd78, 1.15, 9);
  interiorLamp.position.set(-3.9,3.15,-24.1);
  scene.add(interiorLamp);

}
buildWorld();

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function rotateLook(dx, dy) {
  state.yaw -= dx * 0.0032;
  state.pitch = clamp(state.pitch - dy * 0.0027, -1.25, 1.25);
  player.rotation.y = state.yaw;
  camera.rotation.x = state.pitch;
}
function blocked(x, z) {
  const radius = 0.34;
  for (const b of colliders) {
    if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) return true;
  }
  if (!state.doorOpen && x + radius > doorCollider.minX && x - radius < doorCollider.maxX &&
      z + radius > doorCollider.minZ && z - radius < doorCollider.maxZ) return true;
  return false;
}
function movePlayer(dt) {
  const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - state.moveY;
  const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
    (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + state.moveX;
  const input = new THREE.Vector2(strafe, forward);
  if (input.lengthSq() > 1) input.normalize();
  const speed = state.crouched ? 1.45 : (state.running ? 4.1 : 2.55);
  const dx = (input.x * Math.cos(state.yaw) - input.y * Math.sin(state.yaw)) * speed * dt;
  const dz = (-input.x * Math.sin(state.yaw) - input.y * Math.cos(state.yaw)) * speed * dt;
  const nx = player.position.x + dx;
  if (!blocked(nx, player.position.z)) player.position.x = nx;
  const nz = player.position.z + dz;
  if (!blocked(player.position.x, nz)) player.position.z = nz;
  camera.position.y = THREE.MathUtils.damp(camera.position.y, state.crouched ? 1.12 : 1.62, 12, dt);
}
const raycaster = new THREE.Raycaster();
raycaster.far = 3.1;
function updateTarget() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = raycaster.intersectObjects(interactables, true);
  let found = null;
  for (const hit of hits) {
    let root = hit.object;
    while (root && !root.userData.interactable) root = root.parent;
    if (root) { found = root; break; }
  }
  state.near = found;
  const prompt = $('#interactionPrompt');
  if (!found) { prompt.classList.remove('visible'); return; }
  const d = found.userData;
  let label = 'INSPECT';
  if (d.kind === 'door') label = !state.keyFound ? 'LOCKED — NEED KEY' : (state.doorOpen ? 'CLOSE DOOR' : 'OPEN DOOR');
  if (d.kind === 'pickup') label = 'PICK UP · ' + d.label;
  if (d.kind === 'document') label = 'READ NOTE';
  if (d.kind === 'radio') label = 'LISTEN TO RADIO';
  if (d.kind === 'photograph') label = 'INSPECT PHOTOGRAPH';
  prompt.textContent = '[ INTERACT ]  ' + label;
  prompt.classList.add('visible');
}
function openNote(title, body) {
  $('#noteTitle').textContent = title;
  $('#noteBody').textContent = body;
  $('#noteModal').classList.add('open');
}
function closeNote() { $('#noteModal').classList.remove('open'); }
function interact() {
  if (!state.started || state.paused || $('#noteModal').classList.contains('open')) return;
  const target = state.near;
  if (!target) { toast('Move closer and look at the object.'); return; }
  const d = target.userData;
  if (d.kind === 'door') {
    if (!state.keyFound) { toast('The lock needs the old brass key.'); return; }
    state.doorOpen = !state.doorOpen;
    doorHinge.rotation.y = state.doorOpen ? -Math.PI * 0.43 : 0;
    toast(state.doorOpen ? 'The door creaks open.' : 'The door closes.');
    if (state.doorOpen) setObjective('Enter the house and inspect the radio on the table.');
  } else if (d.kind === 'pickup' && !state.keyFound) {
    state.keyFound = true;
    inventory.set(d.itemId, { name: d.label, description: d.description });
    scene.remove(target);
    const index = interactables.indexOf(target);
    if (index >= 0) interactables.splice(index, 1);
    $('#inventoryCount').textContent = String(inventory.size);
    toast('Collected: Old brass key');
    setObjective('Find the locked house at the end of the road.');
  } else if (d.kind === 'document') {
    if (!state.documentRead) {
      state.documentRead = true;
      evidence.push({ title: d.title, body: d.body });
      $('#evidenceCount').textContent = String(evidence.length);
      setObjective('Use the brass key to enter the house.');
    }
    openNote(d.title, d.body);
  } else if (d.kind === 'radio') {
    if (!state.radioInspected) {
      state.radioInspected = true;
      evidence.push({ title:d.title, body:d.body });
      $('#evidenceCount').textContent = String(evidence.length);
      setObjective('Find and inspect the family photograph on the back wall.');
      toast('New evidence added.');
    }
    openNote(d.title, d.body);
  } else if (d.kind === 'photograph') {
    if (!state.photoInspected) {
      state.photoInspected = true;
      evidence.push({ title:d.title, body:d.body });
      $('#evidenceCount').textContent = String(evidence.length);
      setObjective('Chapter 01 complete — the clinic is your next lead.');
      toast('CHAPTER 01 COMPLETE · NEW LEAD FOUND');
    }
    openNote(d.title, d.body);
  }
}
function toggleLight() {
  state.light = !state.light;
  flashlight.visible = state.light;
  $('#light').classList.toggle('active', state.light);
}
function toggleCrouch() {
  state.crouched = !state.crouched;
  $('#crouch').classList.toggle('active', state.crouched);
}
function pauseGame() {
  if (!state.started) return;
  state.paused = true;
  state.running = false;
  $('#pauseScreen').classList.add('open');
}
function resumeGame() {
  state.paused = false;
  $('#pauseScreen').classList.remove('open');
}
function showInventory() {
  const items = [...inventory.values()];
  openNote('INVENTORY', items.length ? items.map(v => v.name + '\n' + v.description).join('\n\n') : 'Your inventory is empty.');
}
function showEvidence() {
  openNote('EVIDENCE FILE', evidence.length ? evidence.map(v => v.title + '\n' + v.body).join('\n\n') : 'No evidence collected yet.');
}

function resizeGame() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  $('#orientationHint').classList.toggle('show', h > w);
}
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;
  if (state.started && !state.paused && !$('#noteModal').classList.contains('open')) {
    movePlayer(dt);
    targetTimer += dt;
    if (targetTimer >= 0.09) { targetTimer = 0; updateTarget(); }
    if (interiorLamp) interiorLamp.intensity = 0.92 + Math.sin(now * 0.006) * 0.12 + Math.sin(now * 0.021) * 0.07;
    if (keyGroup && !state.keyFound) {
      const t = now * 0.001;
      keyGroup.rotation.y = Math.sin(t * 1.5) * 0.15;
      keyGroup.position.y = 0.68 + Math.sin(t * 2) * 0.035;
    }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

// Keyboard controls.
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyF' && !e.repeat) toggleLight();
  if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) interact();
  if (e.code === 'Escape') {
    if ($('#noteModal').classList.contains('open')) closeNote();
    else if (state.paused) resumeGame();
    else pauseGame();
  }
  if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && !e.repeat) toggleCrouch();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.running = true;
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.running = false;
});
window.addEventListener('blur', () => {
  keys.clear(); state.running = false; state.moveX = state.moveY = 0;
});

// Desktop mouse look.
let mouseDown = false, mouseLast = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && state.started && !state.paused) {
    mouseDown = true; mouseLast = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (mouseDown && e.pointerType === 'mouse') {
    rotateLook(e.clientX - mouseLast.x, e.clientY - mouseLast.y);
    mouseLast = { x: e.clientX, y: e.clientY };
  }
});
canvas.addEventListener('pointerup', () => { mouseDown = false; });
canvas.addEventListener('pointercancel', () => { mouseDown = false; });

// Mobile movement joystick.
const joystick = $('#joystick'), stick = $('#stick');
function updateJoystick(e) {
  const dx = e.clientX - joyCenter.x, dy = e.clientY - joyCenter.y;
  const max = 34, length = Math.hypot(dx, dy), scale = length > max ? max / length : 1;
  const x = dx * scale, y = dy * scale;
  stick.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  state.moveX = x / max;
  state.moveY = y / max;
}
function resetJoystick() {
  joyPointer = null; state.moveX = 0; state.moveY = 0;
  stick.style.transform = 'translate(0,0)';
}
joystick.addEventListener('pointerdown', (e) => {
  if (!state.started || state.paused) return;
  e.preventDefault(); e.stopPropagation();
  joyPointer = e.pointerId;
  const r = joystick.getBoundingClientRect();
  joyCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  try { joystick.setPointerCapture(joyPointer); } catch {}
  updateJoystick(e);
});
joystick.addEventListener('pointermove', (e) => {
  if (e.pointerId === joyPointer) { e.preventDefault(); updateJoystick(e); }
});
joystick.addEventListener('pointerup', (e) => { if (e.pointerId === joyPointer) resetJoystick(); });
joystick.addEventListener('pointercancel', resetJoystick);
joystick.addEventListener('lostpointercapture', resetJoystick);

// Right half of the scene is reserved for camera rotation.
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || !state.started || state.paused || e.clientX < innerWidth * 0.42) return;
  lookPointer = e.pointerId;
  lookLast = { x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(lookPointer); } catch {}
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === lookPointer) {
    e.preventDefault();
    rotateLook(e.clientX - lookLast.x, e.clientY - lookLast.y);
    lookLast = { x: e.clientX, y: e.clientY };
  }
});
function releaseLook(e) { if (e.pointerId === lookPointer) lookPointer = null; }
canvas.addEventListener('pointerup', releaseLook);
canvas.addEventListener('pointercancel', releaseLook);

// Buttons use pointer capture so RUN never sticks when a finger slides away.
const runButton = $('#run');
runButton.addEventListener('pointerdown', (e) => {
  e.preventDefault(); runPointer = e.pointerId; state.running = true;
  runButton.classList.add('active');
  try { runButton.setPointerCapture(runPointer); } catch {}
});
function stopRun(e) {
  if (runPointer === null || !e || e.pointerId === runPointer) {
    runPointer = null; state.running = false; runButton.classList.remove('active');
  }
}
runButton.addEventListener('pointerup', stopRun);
runButton.addEventListener('pointercancel', stopRun);
runButton.addEventListener('lostpointercapture', stopRun);

$('#light').addEventListener('click', toggleLight);
$('#crouch').addEventListener('click', toggleCrouch);
$('#interact').addEventListener('click', interact);
$('#closeNote').addEventListener('click', closeNote);
$('#inventoryButton').addEventListener('click', showInventory);
$('#evidenceButton').addEventListener('click', showEvidence);
$('#pauseButton').addEventListener('click', pauseGame);
$('#resumeButton').addEventListener('click', resumeGame);
$('#restartButton').addEventListener('click', () => window.location.reload());

$('#start').addEventListener('click', async () => {
  state.started = true;
  $('#startScreen').classList.add('hidden');
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch (err) { console.info('Fullscreen is not available in this browser.', err); }
  try {
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch (err) { console.info('Rotate the device to landscape if it remains portrait.', err); }
  resizeGame();
  toast('Chapter 01 — The Arrival');
});
window.addEventListener('resize', resizeGame);
window.addEventListener('orientationchange', () => setTimeout(resizeGame, 180));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { keys.clear(); state.running = false; resetJoystick(); }
});
resizeGame();
