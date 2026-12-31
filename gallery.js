const gallery = [...document.querySelectorAll('.gallery button')];
const viewer = document.querySelector('dialog');
const photo = viewer.querySelector('img');
let current = 0;

function show(index) {
  current = (index + gallery.length) % gallery.length;
  const source = gallery[current].querySelector('img');
  photo.src = source.src;
  photo.alt = source.alt;
  viewer.querySelector('span').textContent = `${current + 1} / ${gallery.length} · ${source.alt}`;
}

gallery.forEach((button, index) => {
  button.addEventListener('click', () => {
    show(index);
    viewer.showModal();
  });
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
