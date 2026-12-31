const pano = document.querySelector('#pano');
const engine = new Marzipano.Viewer(pano, { controls: { mouseViewMode: 'drag' } });
const zoomIn = document.querySelector('#zoomIn');
const zoomOut = document.querySelector('#zoomOut');
const rotation = document.querySelector('#rotation');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let rotating = !reducedMotion.matches;
let zoomed = false;
let current = 0;
const room = document.querySelector('#room');
const previousRoom = document.querySelector('#scenePrev');
const nextRoom = document.querySelector('#sceneNext');
const picker = document.querySelector('.room-picker');
const panel = document.querySelector('#rooms');
const list = document.querySelector('#roomList');
const roomCount = document.querySelector('#roomCount');
const progress = document.querySelector('#progress');
const roomName = document.querySelector('#roomName');
const roomNumber = document.querySelector('#roomNumber');
const zoomLevel = document.querySelector('#zoomLevel');
roomCount.textContent = APP_DATA.scenes.length + ' viewpoints';
list.style.setProperty('--columns', APP_DATA.scenes.length === 4 ? 4 : 3);
const choices = APP_DATA.scenes.map((scene, index) => {
  progress.append(document.createElement('span'));
  const choice = document.createElement('button');
  const preview = new Image();
  preview.alt = '';
  preview.loading = 'lazy';
  preview.src = `tiles/${scene.id}/preview.jpg`;
  choice.append(preview, scene.name);
  choice.onclick = () => {
    if (index !== current) showScene(index);
    closeRooms();
  };
  list.append(choice);
  return choice;
});

function closeRooms(restoreFocus = true) {
  panel.hidden = true;
  room.setAttribute('aria-expanded', 'false');
  if (restoreFocus) room.focus({ preventScroll: true });
}

function openRooms() {
  panel.hidden = false;
  room.setAttribute('aria-expanded', 'true');
  choices[current].focus({ preventScroll: true });
  choices[current].scrollIntoView({ block: 'nearest' });
}

room.onclick = () => panel.hidden ? openRooms() : closeRooms();
document.addEventListener('pointerdown', event => {
  if (!panel.hidden && !picker.contains(event.target)) closeRooms(false);
});
picker.addEventListener('focusout', event => {
  if (!panel.hidden && event.relatedTarget && !picker.contains(event.relatedTarget)) closeRooms(false);
});
picker.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
    event.stopPropagation();
    closeRooms();
    return;
  }
  const index = choices.indexOf(event.target);
  if (panel.hidden && !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
  const destinations = {
    ArrowDown: index + columns, ArrowUp: index - columns,
    ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: choices.length - 1
  };
  if (!Object.hasOwn(destinations, event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (panel.hidden) openRooms();
  else choices[destinations[event.key]]?.focus();
});
const maxHalfSpan = Math.tan(Math.PI / 3);

// Use two absolute fields of view, independent of screen pixel density.
// Cap horizontal coverage on wide displays and keep the same center on zoom.
function limitView(params) {
  const aspect = params.width && params.height ? params.width / params.height : 1;
  const halfSpan = Math.min(1, maxHalfSpan / aspect);
  params.fov = 2 * Math.atan(halfSpan / (zoomed ? 1.5 : 1));
  params.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, params.pitch));
  return params;
}

// Build each panorama on its first visit and keep its view for return visits.
const levels = [
  { tileSize: 256, size: 256, fallbackOnly: true },
  { tileSize: 512, size: 512 },
  { tileSize: 512, size: 1024 },
  { tileSize: 512, size: 2048 }
];
const scenes = new Array(APP_DATA.scenes.length);
function createScene(data) {
  const base = 'tiles/' + data.id;
  const source = Marzipano.ImageUrlSource.fromString(base + '/{z}/{f}/{y}/{x}.jpg', {
    cubeMapPreviewUrl: base + '/preview.jpg'
  });
  return engine.createScene({
    source,
    geometry: new Marzipano.CubeGeometry(levels),
    view: new Marzipano.RectilinearView({ yaw: 0, pitch: 0, fov: Math.PI / 2 }, limitView),
    pinFirstLevel: true
  });
}

const turn = Marzipano.autorotate({
  yawSpeed: 0.035, yawAccel: 0.035, targetPitch: null, targetFov: null
});

// Keep the visitor's pause choice separate from tab visibility.
function syncMovement() {
  const active = rotating && !document.hidden;
  engine.stopMovement();
  engine.setIdleMovement(active ? 4500 : Infinity, active ? turn : null);
  if (active) engine.startMovement(turn);
}
function syncVisibility() {
  if (document.hidden) {
    syncMovement();
    engine.renderLoop().stop();
  } else {
    engine.renderLoop().start();
    syncMovement();
  }
}
document.addEventListener('visibilitychange', syncVisibility);

function updateRotation() {
  syncMovement();
  rotation.textContent = rotating ? 'Ⅱ' : '▶';
  rotation.title = rotating ? 'Pause rotation' : 'Start rotation';
  rotation.setAttribute('aria-label', rotation.title);
}

function setZoom(enabled) {
  zoomed = enabled;
  // Reapply the limiter immediately, even when rotation is paused.
  scenes[current].view().setFov(Math.PI / 2);
  zoomIn.disabled = zoomed;
  zoomOut.disabled = !zoomed;
  zoomLevel.textContent = zoomed ? '1.5×' : '1×';
}

function showScene(index) {
  if (index < 0 || index >= scenes.length) return;
  current = index;
  scenes[current] ??= createScene(APP_DATA.scenes[current]);
  setZoom(false);
  scenes[current].switchTo({ transitionDuration: reducedMotion.matches ? 0 : 350 });
  updateRotation();
  roomName.textContent = APP_DATA.scenes[current].name;
  roomNumber.textContent = String(current + 1).padStart(2, '0');
  choices.forEach((choice, i) => {
    choice.setAttribute('aria-current', String(i === current));
    progress.children[i].classList.toggle('active', i === current);
  });
  previousRoom.disabled = current === 0;
  nextRoom.disabled = current === scenes.length - 1;
}

rotation.onclick = () => {
  rotating = !rotating;
  updateRotation();
};
previousRoom.onclick = () => showScene(current - 1);
nextRoom.onclick = () => showScene(current + 1);
zoomIn.onclick = () => setZoom(true);
zoomOut.onclick = () => setZoom(false);
document.addEventListener('keydown', event => {
  if (!panel.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
  const view = scenes[current].view();
  if (event.key === 'Escape') document.querySelector('#leave').click();
  if (event.key === '+' || event.key === '=') setZoom(true);
  if (event.key === '-') setZoom(false);
  if (event.key === 'ArrowLeft') view.setYaw(view.yaw() - 0.12);
  if (event.key === 'ArrowRight') view.setYaw(view.yaw() + 0.12);
  if (event.key === 'ArrowUp') view.setPitch(view.pitch() - 0.1);
  if (event.key === 'ArrowDown') view.setPitch(view.pitch() + 0.1);
});
showScene(0);
if (document.hidden) syncVisibility();
