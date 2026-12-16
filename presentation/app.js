// ===== 飄雪 =====
(function makeSnow() {
  const box = document.getElementById('snow');
  const glyphs = ['❄', '❅', '✻', '•'];
  for (let i = 0; i < 42; i++) {
    const f = document.createElement('span');
    f.className = 'flake';
    f.textContent = glyphs[i % glyphs.length];
    f.style.left = Math.random() * 100 + 'vw';
    f.style.fontSize = 8 + Math.random() * 14 + 'px';
    f.style.opacity = .3 + Math.random() * .6;
    f.style.animationDuration = 7 + Math.random() * 10 + 's';
    f.style.animationDelay = -Math.random() * 12 + 's';
    box.appendChild(f);
  }
})();

// ===== 簡報導覽 =====
const slides = Array.from(document.querySelectorAll('.slide'));
let cur = 0;
const countEl = document.getElementById('count');
const barEl = document.getElementById('bar');

function show(i) {
  cur = Math.max(0, Math.min(slides.length - 1, i));
  slides.forEach((s, k) => s.classList.toggle('active', k === cur));
  countEl.textContent = (cur + 1) + ' / ' + slides.length;
  barEl.style.width = ((cur + 1) / slides.length * 100) + '%';
}
function next() { show(cur + 1); }
function prev() { show(cur - 1); }

document.getElementById('btnNext').addEventListener('click', next);
document.getElementById('btnPrev').addEventListener('click', prev);
document.addEventListener('keydown', (e) => {
  if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); next(); }
  if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); prev(); }
  if (e.key === 'Home') show(0);
  if (e.key === 'End') show(slides.length - 1);
});
// 點擊右/左半屏翻頁
document.querySelector('.deck').addEventListener('click', (e) => {
  if (e.target.closest('a,button')) return;
  (e.clientX > window.innerWidth / 2) ? next() : prev();
});
show(0);