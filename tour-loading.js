// Use the viewer's projection and level selection for speculative requests too.
const tourLoading = (() => {
  const levels = [
    { tileSize: 256, size: 256, fallbackOnly: true },
    { tileSize: 512, size: 512 },
    { tileSize: 512, size: 1024 },
    { tileSize: 512, size: 2048 }
  ];
  function allowed() {
    const net = navigator.connection;
    return !document.hidden && !net?.saveData && !/2g|3g/.test(net?.effectiveType);
  }
  function compact() {
    return innerWidth <= 700 || navigator.deviceMemory <= 4 || navigator.connection?.downlink < 2;
  }
  function fov(width, height) {
    return 2 * Math.atan(Math.min(1, Math.tan(Math.PI / 3) * height / width));
  }
  function tiles(geometry, size, params = {}) {
    const view = new Marzipano.RectilinearView({
      fov: fov(size.width, size.height), ...params
    });
    view.setSize(size);
    return geometry.visibleTiles(view, view.selectLevel(geometry.selectableLevelList), []);
  }

  // Load the engine on the category page only after project intent.
  let library, timer, target;
  function loadLibrary() {
    if (!library) library = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'VR-Apartment/vendor/marzipano.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    return library;
  }
  function warm(url) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.fetchPriority = 'low';
    image.src = url;
    return image.decode().catch(() => {});
  }
  async function prepare(card) {
    if (!allowed() || card === target) return;
    target = card;
    const base = new URL('tiles/' + card.dataset.opening + '/', card.href);
    warm(base + 'preview.jpg');
    if (navigator.deviceMemory <= 2) return;
    try {
      await loadLibrary();
      if (!allowed() || target !== card) return;
      const geometry = new Marzipano.CubeGeometry(levels);
      const queue = tiles(geometry, { width: innerWidth, height: innerHeight })
        .sort((a, b) => Number(b.face === 'f') - Number(a.face === 'f'))
        .slice(0, compact() ? 6 : 24);
      while (queue.length && target === card && allowed()) {
        await Promise.all(queue.splice(0, 4).map(t =>
          warm(base + [t.z, t.face, t.y, t.x].join('/') + '.jpg')));
      }
    } catch {
      // Navigation still loads everything normally if speculation fails.
      target = library = null;
    }
  }
  for (const card of document.querySelectorAll('.tours [data-opening]')) {
    const cancel = () => {
      clearTimeout(timer);
      if (card === target) target = null;
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => prepare(card), 160);
    };
    card.addEventListener('pointerenter', schedule);
    card.addEventListener('pointerleave', cancel);
    card.addEventListener('focus', schedule);
    card.addEventListener('blur', cancel);
    card.addEventListener('pointerdown', () => prepare(card));
  }
  return { allowed, compact, levels, tiles, fov };
})();
