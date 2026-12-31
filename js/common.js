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

// 시안 전용: 아직 만들지 않은 페이지는 이동하지 않고 안내만 표시합니다.
// 페이지를 모두 만들면 이 아래와 index.html 의 .notice 를 지우세요.
const notice = document.querySelector('.notice');
let noticeTimer;
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-page]');
  if (!link) return;
  e.preventDefault();
  setMenu(false);
  notice.textContent = `"${link.dataset.page}" 페이지는 다음 단계에서 만듭니다.`;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 2800);
});
