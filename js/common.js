// 휴대폰 메뉴
const menuBtn = document.querySelector('.menu-btn');
const nav = document.querySelector('.site-nav');

function setMenu(open) {
  nav.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.textContent = open ? '닫기' : '메뉴';
}
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
});

// 화면 안 이동: 휴대폰 메뉴를 닫음
document.addEventListener('click', (e) => {
  const link = e.target.closest('a');
  if (!link || !link.getAttribute('href').startsWith('#')) return;
  if (nav.classList.contains('open')) setMenu(false);
});
