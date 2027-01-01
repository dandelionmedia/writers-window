// 파일을 더블 클릭해 열었을 때: 폴더 주소에 index.html 을 붙여 링크가 열리게 함
if (location.protocol === 'file:') {
  document.querySelectorAll('a[href]').forEach((a) => {
    const v = a.getAttribute('href');
    if (/^(#|[a-z]+:)/i.test(v)) return;
    a.setAttribute('href', v.replace(/^([^?#]*\/)(?=$|[?#])/, '$1index.html'));
  });
}

// 메뉴
const root = document.documentElement, menuBtn = document.querySelector('.menu-btn'), nav = document.querySelector('.site-nav'), menu = nav.querySelector('.menu');
function setMenu(open) {
  nav.classList.toggle('open', open); root.classList.toggle('menu-open', open);
  menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.querySelector('.sr').textContent = open ? '메뉴 닫기' : '메뉴 열기';
}
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.querySelectorAll('.sub-btn').forEach((b) => b.addEventListener('click', () => b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true'))));
nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); } else menu.classList.add('shut'); // PC: 펼친 하위 메뉴를 닫음
});
['pointerover', 'focusin'].forEach((t) => menu.addEventListener(t, () => menu.classList.remove('shut')));
matchMedia('(min-width: 1240px)').addEventListener('change', () => setMenu(false));

// 로그인한 브라우저에서는 '로그인'을 '내 정보'로 바꿈
const who = document.querySelector('.nav-login');
try { if (who && localStorage.getItem('ww-auth')) { who.textContent = '내 정보'; who.href = who.dataset.in; } } catch { /* 저장소를 막아 둔 브라우저 */ }

// 맨 위로
const topBtn = document.querySelector('.to-top');
// 글을 가리지 않도록 위로 올릴 때와 맨 아래에서만 보임
let lastY = scrollY;
const showTop = () => {
  const y = scrollY, end = innerHeight + y > root.scrollHeight - 80;
  if (y < 700) topBtn.classList.remove('on'); else if (end || y < lastY - 4) topBtn.classList.add('on'); else if (y > lastY + 4) topBtn.classList.remove('on');
  lastY = y;
};
addEventListener('scroll', showTop, { passive: true }); showTop();
topBtn.addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: 0 }); document.getElementById('main').focus({ preventScroll: true }); });

// 도서 분류: 주소의 #new, #ebook, #paper 와 함께 움직임
const books = document.querySelector('[data-list]');
if (books) {
  const btns = [...document.querySelectorAll('[data-filter]')], cards = [...books.children], count = document.querySelector('.count'), none = document.querySelector('[data-empty]');
  const pick = () => {
    const now = btns.find((b) => b.dataset.filter === location.hash.slice(1)) || btns[0]; let n = 0;
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b === now)));
    cards.forEach((c) => { const on = now.dataset.filter === 'all' || c.dataset.tags.split(' ').includes(now.dataset.filter); c.hidden = !on; n += on; });
    count.textContent = `${now.textContent} ${n}권`; none.hidden = n > 0; books.hidden = n === 0;
  };
  document.querySelector('.filters').hidden = false;
  btns.forEach((b) => b.addEventListener('click', () => { history.replaceState(null, '', `#${b.dataset.filter}`); pick(); }));
  addEventListener('hashchange', pick); pick();
}
