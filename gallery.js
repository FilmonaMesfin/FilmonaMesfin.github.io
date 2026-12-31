const grid = document.querySelector('.gallery');
const gallery = [...grid.querySelectorAll('button')];
const viewer = document.querySelector('.viewer');
const photo = viewer.querySelector('img');
const position = viewer.querySelector('.position');
const caption = viewer.querySelector('.caption');
let current = 0;

function show(index) {
  current = (index + gallery.length) % gallery.length;
  const source = gallery[current].querySelector('img');
  photo.src = source.src;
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
viewer.querySelector('.prev').onclick = () => show(current - 1);
viewer.querySelector('.forward').onclick = () => show(current + 1);
viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') show(current - 1);
  if (event.key === 'ArrowRight') show(current + 1);
});
