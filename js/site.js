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

// 회원 얼굴: 사진이 없으면 이름 첫 글자. 출간 작가는 금테와 금박 '작가' 뱃지를 붙임
const LAUREL = '<svg viewBox="0 0 20 30" aria-hidden="true"><path d="M17 29C8 25 4 17 6 3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6 4C2 3 1 0 2-1c3 0 5 2 4 5zM5 11C1 11-1 8 0 6c3 0 6 2 5 5zM6 18c-4 1-6-2-6-4 3-1 6 1 6 4zM10 24c-4 2-7 0-8-2 3-2 7-1 8 2zM7 9c0-4 2-6 5-6 0 3-2 6-5 6zM7 16c0-4 3-6 6-5 0 3-3 5-6 5zM10 22c1-4 4-5 7-4-1 3-4 5-7 4z" fill="currentColor"/></svg>';
window.wwFace = ({ name = '', photo = '', author = false }, size = '') => {
  const box = document.createElement('span'), pic = document.createElement('span');
  box.className = `mface ${size} ${author ? 'mface-author' : ''}`; pic.className = 'mface-pic';
  if (/^data:image\/jpeg;base64,/.test(photo)) { const img = new Image(); img.src = photo; img.alt = size === 'mface-s' ? '' : `${name} 프로필 사진`; pic.append(img); } else { pic.textContent = [...name][0] || '·'; pic.setAttribute('aria-hidden', 'true'); }
  box.append(pic);
  if (author && size !== 'mface-s') { const b = document.createElement('span'); b.className = 'mface-badge'; b.innerHTML = `${LAUREL}<b>작가</b>${LAUREL}`; box.append(b); }
  return box;
};
// 로그인한 브라우저에서는 '로그인'을 얼굴과 '내 정보'로 바꿈. 얼굴은 내 정보를 열 때 이 브라우저에 적어 둔 것(ww-face)
const who = document.querySelector('.nav-login'), out = document.querySelector('.nav-out');
// 관리자에게만 '관리자' 메뉴를 보임. ww-admin은 이 브라우저에서 메뉴를 보일지만 정하는 표시이고, 관리자 권한은 늘 서버가 따로 확인함
const boss = document.createElement('a'); boss.className = 'nav-submit nav-admin';
window.wwAdmin = async (db) => { // db가 없으면 관리자가 아님
  try { if (db) localStorage.setItem('ww-admin', '1'); else localStorage.removeItem('ww-admin'); } catch { /* 저장소를 막아 둔 브라우저 */ }
  wwHeader(); if (!db) return 0;
  const { data, error } = await db.rpc('admin_members', { p_wait: true }).select('total').limit(1), n = (!error && data[0]?.total) || 0;
  boss.replaceChildren('관리자');
  if (n) { const b = document.createElement('b'), s = document.createElement('span'); b.textContent = n; s.className = 'sr'; s.textContent = '건 작가 승인 대기'; boss.append(' ', b, s); }
  return n;
};
window.wwHeader = () => {
  try {
    if (!who) return;
    if (!localStorage.getItem('ww-auth')) { localStorage.removeItem('ww-face'); localStorage.removeItem('ww-admin'); return; }
    who.href = who.dataset.in; const me = JSON.parse(localStorage.getItem('ww-face') || 'null');
    document.querySelector('.nav-join').hidden = true; out.hidden = false;
    who.replaceChildren(...(me ? [wwFace(me, 'mface-s')] : []), '내 정보'); who.classList.toggle('with-face', !!me);
    const on = localStorage.getItem('ww-admin') === '1'; nav.classList.toggle('is-admin', on);
    if (!on) boss.remove(); else if (!boss.isConnected) { boss.href = who.dataset.in.replace('account/', 'admin/'); if (!boss.textContent) boss.textContent = '관리자'; who.before(boss); }
  } catch { /* 저장소를 막아 둔 브라우저 */ }
};
wwHeader();
// 관리자가 다른 페이지를 볼 때도 승인 대기 수를 알려 줌. 관리자가 아닌 방문자는 이 프로그램을 내려받지 않음
if (boss.isConnected && !window.supabase && location.protocol !== 'file:') {
  const s = document.createElement('script'); s.src = out.dataset.lib; s.integrity = out.dataset.sri; s.crossOrigin = 'anonymous';
  s.onload = async () => { try { const db = supabase.createClient(out.dataset.url, out.dataset.key, { auth: { flowType: 'pkce', storageKey: 'ww-auth', detectSessionInUrl: false } }); if ((await db.auth.getSession()).data.session) await wwAdmin(db); } catch { /* 숫자만 보이지 않음 */ } };
  document.head.append(s);
}
out?.addEventListener('click', (e) => {
  const { url, key, to } = e.currentTarget.dataset;
  try { // 서버에서도 이 로그인을 끝냄. 실패해도 이 브라우저에서는 로그아웃됨
    const { access_token: t } = JSON.parse(localStorage.getItem('ww-auth'));
    fetch(`${url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${t}` }, keepalive: true }).catch(() => {});
  } catch { /* 이미 로그아웃됨 */ }
  ['ww-auth', 'ww-auth-code-verifier', 'ww-face', 'ww-admin'].forEach((k) => localStorage.removeItem(k)); location.href = to;
});

// ISBN 복사
document.querySelectorAll('[data-copy]').forEach((b) => {
  if (!navigator.clipboard) return; b.hidden = false; b.setAttribute('aria-live', 'polite');
  b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = '복사했습니다'; } catch { b.textContent = '복사하지 못했습니다'; } setTimeout(() => { b.textContent = '번호 복사'; }, 2000); });
});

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
