// 마우스를 따라 서재의 시점이 부드럽게 움직입니다.
const study = document.querySelector('.study');
const room = document.querySelector('.room');
const canTilt = window.matchMedia(
  '(min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
);
const MAX_Y = 4;   // 좌우 최대 각도
const MAX_X = 2.5; // 상하 최대 각도

let target = { x: 0, y: 0 };
let now = { x: 0, y: 0 };
let frame = 0;

function draw() {
  now.x += (target.x - now.x) * 0.08;
  now.y += (target.y - now.y) * 0.08;
  room.style.transform = `rotateX(${now.x.toFixed(3)}deg) rotateY(${now.y.toFixed(3)}deg)`;
  const moving = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > 0.01;
  frame = moving ? requestAnimationFrame(draw) : 0;
}
function moveTo(x, y) {
  target = { x, y };
  if (!frame) frame = requestAnimationFrame(draw);
}

study.addEventListener('pointermove', (e) => {
  if (!canTilt.matches) return;
  const box = study.getBoundingClientRect();
  const px = ((e.clientX - box.left) / box.width) * 2 - 1;
  const py = ((e.clientY - box.top) / box.height) * 2 - 1;
  moveTo(-py * MAX_X, px * MAX_Y);
});
study.addEventListener('pointerleave', () => moveTo(0, 0));
canTilt.addEventListener('change', () => moveTo(0, 0));

// 3D 게임 불러오기: PC는 화면이 뜬 뒤 미리, 태블릿과 휴대폰은 버튼을 누를 때만 받습니다.
const startBtn = document.querySelector('[data-start]');
let gameLoad = null;

function hasWebGL() {
  try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; }
}
function loadGame() {
  gameLoad ||= new Promise((resolve, reject) => {
    window.addEventListener('study-ready', resolve, { once: true });
    const s = document.createElement('script');
    s.src = 'js/game.js';
    s.onerror = reject;
    document.head.append(s);
    setTimeout(reject, 20000);
  });
  return gameLoad;
}
if (!hasWebGL()) {
  study.classList.add('no-webgl');
} else {
  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    startBtn.textContent = '서재 여는 중';
    try {
      await loadGame();
      window.studyGame.start();
      startBtn.textContent = '서재 탐험 시작';
    } catch {
      gameLoad = null;
      startBtn.textContent = '다시 시도하기';
    }
    startBtn.disabled = false;
  });
  if (window.matchMedia('(min-width: 1101px)').matches) {
    window.addEventListener('load', () => loadGame().catch(() => { gameLoad = null; }));
  }
}
