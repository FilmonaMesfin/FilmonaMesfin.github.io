const pano = document.querySelector('#pano');
const engine = new Marzipano.Viewer(pano, { controls: { mouseViewMode: 'drag' } });
const zoomIn = document.querySelector('#zoomIn');
const zoomOut = document.querySelector('#zoomOut');
const rotation = document.querySelector('#rotation');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let rotating = !reducedMotion.matches;
let zoomed = false;
let current = 0;

// Use two absolute fields of view, independent of screen pixel density.
// Cap horizontal coverage on wide displays and keep the same center on zoom.
function limitView(params) {
  const aspect = params.width && params.height ? params.width / params.height : 1;
  const halfSpan = Math.min(1, Math.tan(Math.PI / 3) / aspect);
  params.fov = 2 * Math.atan(halfSpan / (zoomed ? 1.5 : 1));
  params.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, params.pitch));
  return params;
}

const scenes = APP_DATA.scenes.map(data => {
  const base = 'tiles/' + data.id;
  const source = Marzipano.ImageUrlSource.fromString(base + '/{z}/{f}/{y}/{x}.jpg', {
    cubeMapPreviewUrl: base + '/preview.jpg'
  });
  return engine.createScene({
    source,
    geometry: new Marzipano.CubeGeometry(data.levels),
    view: new Marzipano.RectilinearView(data.initialViewParameters, limitView),
    pinFirstLevel: true
  });
});

const turn = Marzipano.autorotate({
  yawSpeed: 0.035, yawAccel: 0.035, targetPitch: null, targetFov: null
});

function updateRotation() {
  engine.stopMovement();
  engine.setIdleMovement(rotating ? 4500 : Infinity, rotating ? turn : null);
  if (rotating) engine.startMovement(turn);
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
}

function showScene(index) {
  current = (index + scenes.length) % scenes.length;
  setZoom(false);
  scenes[current].switchTo({ transitionDuration: reducedMotion.matches ? 0 : 350 });
  updateRotation();
  document.querySelector('#sceneNumber').textContent =
    [current + 1, scenes.length].map(n => String(n).padStart(2, '0')).join(' / ');
}

rotation.onclick = () => {
  rotating = !rotating;
  updateRotation();
};
document.querySelector('#scenePrev').onclick = () => showScene(current - 1);
document.querySelector('#sceneNext').onclick = () => showScene(current + 1);
zoomIn.onclick = () => setZoom(true);
zoomOut.onclick = () => setZoom(false);
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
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
