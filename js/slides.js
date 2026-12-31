// 메인 슬라이드: 5초마다 넘어감. 멈춤 버튼을 누르거나 키보드로 고르는 동안에는 멈춤
const box = document.querySelector('.slides');
const slides = [...box.querySelectorAll('.slide')];
const bar = box.querySelector('.slide-nav'), tabs = [...box.querySelectorAll('[data-to]')], stopBtn = box.querySelector('.slide-stop');
let now = 0, timer = 0, off = false, held = false;

function show(i) {
  if (i !== now) box.classList.add('moving');
  now = (i + slides.length) % slides.length;
  slides.forEach((s, k) => s.classList.toggle('on', k === now));
  box.dataset.now = now + 1; tabs.forEach((t, k) => (k === now ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current'))); plan();
}
function plan() { clearTimeout(timer); box.classList.toggle('still', off || held); if (!off && !held && !document.hidden) timer = setTimeout(() => show(now + 1), 5000); }
function setOff(v) { off = v; stopBtn.classList.toggle('off', off); stopBtn.setAttribute('aria-label', off ? '자동 넘김 시작' : '자동 넘김 멈추기'); plan(); }

bar.hidden = false; setOff(off); show(0);
tabs.forEach((t, k) => t.addEventListener('click', () => show(k)));
stopBtn.addEventListener('click', () => setOff(!off));
box.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { held = true; plan(); } });
box.addEventListener('focusout', () => { held = false; plan(); });
box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(now - 1); if (e.key === 'ArrowRight') show(now + 1); });
document.addEventListener('visibilitychange', plan);

// 휴대폰: 옆으로 밀어서 넘기기
let from = null;
box.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
box.addEventListener('touchend', (e) => {
  if (!from) return; const t = e.changedTouches[0], dx = t.clientX - from.clientX, dy = t.clientY - from.clientY; from = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) show(now + (dx < 0 ? 1 : -1));
});
