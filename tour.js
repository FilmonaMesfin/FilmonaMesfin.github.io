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
  // Match the panorama loader's CORS mode so the same preview can be reused.
  preview.crossOrigin = 'anonymous';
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

// Use two absolute fields of view, independent of screen pixel density.
// Cap horizontal coverage on wide displays and keep the same center on zoom.
function limitView(params) {
  const normal = tourLoading.fov(params.width || 1, params.height || 1);
  params.fov = zoomed ? 2 * Math.atan(Math.tan(normal / 2) / 1.5) : normal;
  params.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, params.pitch));
  return params;
}

// Reuse the same scene and texture store when a prepared room opens.
const scenes = new Array(APP_DATA.scenes.length);
function createScene(data) {
  const base = 'tiles/' + data.id;
  const source = Marzipano.ImageUrlSource.fromString(base + '/{z}/{f}/{y}/{x}.jpg', {
    cubeMapPreviewUrl: base + '/preview.jpg'
  });
  return engine.createScene({
    source,
    geometry: new Marzipano.CubeGeometry(tourLoading.levels),
    view: new Marzipano.RectilinearView({ yaw: 0, pitch: 0, fov: Math.PI / 2 }, limitView),
    pinFirstLevel: true
  });
}

// Pinning uses Marzipano's existing download, decode and GPU upload pipeline.
// Keep just one candidate room and a narrow strip ahead of the active view.
const candidate = new Map();
const ahead = new Map();
let prepared = -1, roomTimer, intentTimer, directionTimer, lastView;
function retain(group, layer, tiles = []) {
  const wanted = new Set(tiles.map(t => [t.z, t.face, t.x, t.y].join('/')));
  for (const [key, release] of group) {
    if (!wanted.has(key)) {
      release();
      group.delete(key);
    }
  }
  for (const tile of tiles) {
    const key = [tile.z, tile.face, tile.x, tile.y].join('/');
    if (group.has(key)) continue;
    const store = layer.textureStore();
    store.pin(tile);
    group.set(key, () => store.unpin(tile));
  }
}
function ready() {
  const layer = scenes[current].layer();
  const visible = layer.visibleTiles([]);
  return visible.length && visible.every(tile => layer.textureStore().texture(tile));
}
function prepareRoom(index, explicit = false) {
  if (!choices[index] || index === current || !tourLoading.allowed()) return;
  if (!explicit && (!panel.hidden || !ready())) return;
  choices[index].querySelector('img').loading = 'eager';
  if (navigator.deviceMemory <= 2 || (!explicit && tourLoading.compact())) return;
  if (prepared !== index) retain(candidate);
  prepared = index;
  const scene = scenes[index] ??= createScene(APP_DATA.scenes[index]);
  const layer = scene.layer();
  const { yaw, pitch } = scene.view().parameters();
  const tiles = tourLoading.tiles(layer.geometry(), scenes[current].view().size(), { yaw, pitch });
  tiles.sort((a, b) => Number(b.face === 'f') - Number(a.face === 'f'));
  retain(candidate, layer, tiles.slice(0, tourLoading.compact() ? 6 : 24));
}
function onIntent(button, destination) {
  const prepare = () => {
    clearTimeout(roomTimer);
    clearTimeout(intentTimer);
    intentTimer = setTimeout(() => prepareRoom(destination(), true), 130);
  };
  button.addEventListener('pointerenter', prepare);
  button.addEventListener('focus', prepare);
  button.addEventListener('pointerleave', () => clearTimeout(intentTimer));
  button.addEventListener('blur', () => clearTimeout(intentTimer));
  button.addEventListener('pointerdown', () => prepareRoom(destination(), true));
}
onIntent(previousRoom, () => current - 1);
onIntent(nextRoom, () => current + 1);
choices.forEach((choice, index) => onIntent(choice, () => index));

function predictDirection() {
  directionTimer = null;
  const view = scenes[current].view();
  const now = view.parameters();
  const previous = lastView;
  lastView = now;
  if (!previous || !tourLoading.allowed() || navigator.deviceMemory <= 2 || !ready()) return;
  const delta = now.yaw - previous.yaw;
  const dx = Math.atan2(Math.sin(delta), Math.cos(delta));
  const dy = now.pitch - previous.pitch;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) return;
  const step = Math.min(0.24, Math.max(0.08, distance * 2));
  const layer = scenes[current].layer();
  const future = tourLoading.tiles(layer.geometry(), view.size(), {
    yaw: now.yaw + step * dx / distance,
    pitch: Math.min(Math.PI / 2, Math.max(-Math.PI / 2, now.pitch + step * dy / distance)),
    fov: now.fov
  });
  const store = layer.textureStore();
  retain(ahead, layer, future.filter(t => !store.query(t).visible).slice(0, tourLoading.compact() ? 2 : 4));
}
function moved() {
  if (!directionTimer && tourLoading.allowed()) directionTimer = setTimeout(predictDirection, 160);
}
function resetPreparation() {
  clearTimeout(roomTimer);
  clearTimeout(intentTimer);
  clearTimeout(directionTimer);
  directionTimer = lastView = null;
  retain(ahead);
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
    resetPreparation();
    retain(candidate);
    prepared = -1;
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
  const direction = index < current ? -1 : 1;
  scenes[current]?.view().removeEventListener('change', moved);
  resetPreparation();
  // Hand pins off only after the incoming layer has rendered its first frames.
  const incoming = new Map(candidate);
  candidate.clear();
  if (index === prepared) setTimeout(() => retain(incoming), 500);
  else retain(incoming);
  prepared = -1;
  current = index;
  scenes[current] ??= createScene(APP_DATA.scenes[current]);
  setZoom(false);
  scenes[current].switchTo({ transitionDuration: reducedMotion.matches ? 0 : 350 });
  updateRotation();
  lastView = scenes[current].view().parameters();
  scenes[current].view().addEventListener('change', moved);
  roomTimer = setTimeout(() => prepareRoom(current + direction), 850);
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
