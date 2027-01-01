const grid = document.querySelector('.gallery');
const gallery = [...grid.querySelectorAll('button')];
const viewer = document.querySelector('.viewer');
const photo = viewer.querySelector('img');
const position = viewer.querySelector('.position');
const caption = viewer.querySelector('.caption');
const previous = viewer.querySelector('.prev');
const next = viewer.querySelector('.forward');
let current = 0;
let warmTimer;
let request = 0;
let intentTimer;
const cache = new Map();
const compact = navigator.deviceMemory <= 4 || matchMedia('(max-width: 700px)').matches;
const limit = compact ? 2 : 4;

function loadTile(img) {
  if (!img.dataset.src) return;
  observer?.unobserve(img);
  if (img.dataset.srcset) img.srcset = img.dataset.srcset;
  img.src = img.dataset.src;
  delete img.dataset.src;
}

// Keep roughly one row ready ahead of the scroll position.
const observer = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) loadTile(entry.target);
    }, { rootMargin: '400px 0px' })
  : null;
for (const img of grid.querySelectorAll('img[data-src]')) {
  if (observer) observer.observe(img);
  else loadTile(img);
}

function canPrepare() {
  const connection = navigator.connection;
  return !document.hidden && !connection?.saveData &&
    !/2g|3g/.test(connection?.effectiveType) && !(connection?.downlink < 2);
}

// Share pending downloads and decoded originals between previews and the dialog.
function original(index, active = false) {
  const cached = cache.get(index);
  if (cached) {
    cache.delete(index);
    cache.set(index, cached);
    return cached;
  }
  const image = new Image();
  image.fetchPriority = active ? 'high' : 'low';
  image.src = gallery[index].querySelector('img').dataset.full;
  const entry = { image, decoded: false };
  cache.set(index, entry);
  if (cache.size > limit) cache.delete(cache.keys().next().value);
  entry.ready = image.decode().then(() => {
    entry.decoded = true;
    return true;
  }).catch(() => {
    if (cache.get(index) === entry) cache.delete(index);
    return false;
  });
  return entry;
}

for (const [index, tile] of gallery.entries()) {
  const prepare = () => {
    if (!viewer.open && canPrepare()) original(index);
  };
  tile.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    clearTimeout(intentTimer);
    intentTimer = setTimeout(prepare, 180);
  });
  tile.addEventListener('pointerleave', () => clearTimeout(intentTimer));
  tile.addEventListener('pointerdown', prepare);
  tile.addEventListener('focus', () => {
    if (tile.matches(':focus-visible')) prepare();
  });
}

// Let initial page resources finish before spending bandwidth on originals.
window.addEventListener('load', () => setTimeout(async () => {
  let budget = compact ? 1 : 2;
  for (const [index, tile] of gallery.entries()) {
    if (!budget || request || !canPrepare()) break;
    const rect = tile.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight || !tile.querySelector('img').naturalWidth) continue;
    budget--;
    await original(index).ready;
  }
}, 900), { once: true });

async function prepareNearby(token, direction) {
  const offsets = compact ? [direction] : [direction, -direction, 2 * direction];
  for (const offset of offsets) {
    if (token !== request || !viewer.open || !canPrepare()) return;
    const index = current + offset;
    if (gallery[index] && !cache.has(index)) await original(index).ready;
  }
}

viewer.addEventListener('close', () => {
  request++;
  clearTimeout(warmTimer);
});

function show(index) {
  if (index < 0 || index >= gallery.length) return;
  const direction = viewer.open && index < current ? -1 : 1;
  current = index;
  previous.setAttribute('aria-disabled', String(current === 0));
  next.setAttribute('aria-disabled', String(current === gallery.length - 1));
  const source = gallery[current].querySelector('img');
  loadTile(source);
  clearTimeout(warmTimer);
  const token = ++request;
  const full = original(index, true);
  photo.src = full.decoded ? full.image.src : source.currentSrc || source.src;
  full.ready.then(ok => {
    if (token !== request || !viewer.open) return;
    if (!ok) {
      photo.src = source.src;
      return;
    }
    if (photo.src !== full.image.src) photo.src = full.image.src;
    warmTimer = setTimeout(() => prepareNearby(token, direction), 240);
  });
  photo.alt = source.alt;
  position.textContent =
    [current + 1, gallery.length].map(n => String(n).padStart(2, '0')).join(' / ');
  caption.textContent = source.alt;
}

let start;
photo.addEventListener('touchstart', event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
});
photo.addEventListener('touchend', event => {
  if (!start) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)) {
    show(current - Math.sign(dx));
  }
  start = null;
});

grid.addEventListener('click', event => {
  const index = gallery.indexOf(event.target.closest('button'));
  if (index < 0) return;
  show(index);
  viewer.showModal();
});
viewer.querySelector('.close').onclick = () => viewer.close();
previous.onclick = () => show(current - 1);
next.onclick = () => show(current + 1);
viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') show(current - 1);
  if (event.key === 'ArrowRight') show(current + 1);
});
