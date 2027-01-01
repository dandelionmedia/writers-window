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
// 다른 사이트가 로그인 화면을 몰래 끼워 넣어 누르게 하지 못하도록 막음
if (window.top !== window.self && document.querySelector('[data-member], [data-admin]')) document.documentElement.style.display = 'none';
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
    const hl = document.querySelector('.head-login'); hl.href = who.dataset.in; hl.textContent = '내 정보'; hl.nextElementSibling.hidden = true;
    document.querySelector('.nav-join').hidden = true; out.hidden = false;
    who.replaceChildren(...(me ? [wwFace(me, 'mface-s')] : []), '내 정보'); who.classList.toggle('with-face', !!me); who.classList.add('is-in');
    const on = localStorage.getItem('ww-admin') === '1'; nav.classList.toggle('is-admin', on);
    if (!on) boss.remove(); else if (!boss.isConnected) { boss.href = who.dataset.in.replace('account/', 'admin/'); if (!boss.textContent) boss.textContent = '관리자'; who.before(boss); }
  } catch { /* 저장소를 막아 둔 브라우저 */ }
};
wwHeader();
// 관리자가 다른 페이지를 볼 때도 승인 대기 수를 알려 줌. 관리자가 아닌 방문자는 이 프로그램을 내려받지 않음
// 로그인한 회원이 쓰는 기능에서만 로그인 프로그램을 내려받음. 로그인하지 않았으면 null
let dbOnce;
window.wwDb = () => (dbOnce ||= (async () => {
  if (!out || location.protocol === 'file:' || !localStorage.getItem('ww-auth')) return null;
  if (!window.supabase) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = out.dataset.lib; s.integrity = out.dataset.sri; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const db = supabase.createClient(out.dataset.url, out.dataset.key, { auth: { flowType: 'pkce', storageKey: 'ww-auth', detectSessionInUrl: false } });
  return (await db.auth.getSession()).data.session ? db : null;
})().catch(() => null));
if (boss.isConnected && !document.querySelector('[data-member], [data-admin]')) wwDb().then((db) => db && wwAdmin(db)).catch(() => {});

// 로그인과 회원가입을 누르면 지금 보던 페이지 위에 창으로 띄움. 안 되면 로그인 페이지로 이동
let loginBox;
const openLogin = async (href) => {
  const join = new URL(href).searchParams.has('join');
  if (!loginBox) {
    const base = href.split(/[?#]/)[0], res = await fetch(base, { signal: AbortSignal.timeout(8000) }); if (!res.ok) throw 0;
    const page = new DOMParser().parseFromString(await res.text(), 'text/html'), card = page.querySelector('.login-card'), h1 = card.querySelector('h1'), h2 = document.createElement('h2');
    h2.id = h1.id; h2.textContent = h1.textContent; h1.replaceWith(h2);
    card.querySelectorAll('a[href]').forEach((a) => { a.href = new URL(a.getAttribute('href'), base).href; });
    card.dataset.base = base; if (join) card.dataset.join = '';
    const dlg = document.createElement('dialog'), x = document.createElement('button'); dlg.className = 'login-box'; dlg.setAttribute('aria-labelledby', h2.id);
    x.type = 'button'; x.className = 'login-x'; x.setAttribute('aria-label', '닫기'); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>'; x.addEventListener('click', () => dlg.close());
    dlg.addEventListener('mousedown', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.append(x, document.adoptNode(card)); document.body.append(dlg); loginBox = dlg;
    try {
      for (const s of page.querySelectorAll('script[src]')) {
        const src = new URL(s.getAttribute('src'), base).href; if ([...document.scripts].some((d) => d.src === src)) continue;
        await new Promise((ok, no) => { const n = document.createElement('script'); n.src = src; if (s.integrity) { n.integrity = s.integrity; n.crossOrigin = 'anonymous'; } n.onload = ok; n.onerror = no; document.head.append(n); });
      }
    } catch (e) { dlg.remove(); loginBox = null; throw e; }
  } else { const card = loginBox.querySelector('.login-card'); if (join) card.dataset.join = ''; else delete card.dataset.join; card.dispatchEvent(new Event('again')); }
  loginBox.showModal();
};
let opening = false;
document.addEventListener('click', async (e) => {
  const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === '_blank') return;
  if (!/\/login\/$/.test(a.pathname) || a.origin !== location.origin || location.protocol === 'file:' || window.top !== window.self || !window.HTMLDialogElement || document.querySelector('.login-stage, [data-member="account"], [data-admin]')) return;
  e.preventDefault(); if (opening) return; opening = true;
  try { await openLogin(a.href); } catch { location.href = a.href; } finally { opening = false; }
});

// 관리자가 쓴 글을 화면에 넣음. '## 소제목'과 '- 목록'만 알아듣고 나머지는 글자 그대로 보여 줌
window.wwRich = (text) => {
  const out = document.createDocumentFragment(); let ul = null;
  for (const line of String(text).split(/\n/)) {
    const t = line.trim(); if (!t) { ul = null; continue; }
    const li = t.startsWith('- '), x = document.createElement(li ? 'li' : t.startsWith('## ') ? 'h3' : 'p'); x.textContent = t.replace(/^(- |## )/, '');
    if (!li) { ul = null; out.append(x); } else { if (!ul) { ul = document.createElement('ul'); ul.className = 'ticks'; out.append(ul); } ul.append(x); }
  }
  return out;
};

// 방문 통계: 페이지 주소와 숫자만 보냄. 쿠키와 IP 주소를 쓰지 않으며, 관리자와 검색 로봇은 세지 않음
const hit = (p) => { try { fetch(`${out.dataset.url}/rest/v1/rpc/hit`, { method: 'POST', keepalive: true, headers: { apikey: out.dataset.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_path: p }) }).catch(() => {}); } catch { /* 세지 않음 */ } };
// 지금 보고 있는 사람 수와 기기, 들어온 곳: 이름과 IP 주소는 저장하지 않음. 번호는 이 탭을 닫으면 사라짐
const device = () => {
  const u = navigator.userAgent, ipad = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1), has = (list) => list.find(([r]) => r.test(u))?.[1] || '기타';
  return { p_device: ipad || /Tablet/i.test(u) || (/Android/.test(u) && !/Mobile/.test(u)) ? '태블릿' : /Mobi|iPhone|Android/.test(u) ? '스마트폰' : 'PC',
    p_os: ipad ? '아이폰·아이패드' : has([[/iPhone|iPod/, '아이폰·아이패드'], [/Android/, '안드로이드'], [/Windows/, '윈도우'], [/Macintosh/, '맥'], [/Linux|CrOS/, '리눅스']]),
    p_browser: has([[/KAKAOTALK/i, '카카오톡'], [/NAVER\(/, '네이버 앱'], [/Instagram/, '인스타그램'], [/FBAN|FBAV/, '페이스북'], [/Whale/, '웨일'], [/SamsungBrowser/, '삼성 인터넷'], [/Edg/, '엣지'], [/Firefox|FxiOS/, '파이어폭스'], [/Chrome|CriOS/, '크롬'], [/Safari/, '사파리']]), p_screen: `${screen.width}x${screen.height}` };
};
const cameFrom = (h) => !h || h === location.hostname ? '직접 방문' : [[/(^|\.)naver\.com$|naver\.me$/, '네이버'], [/(chatgpt|openai|perplexity|claude)\.(com|ai)$|gemini\.google\.com$|copilot\.microsoft\.com$/, 'AI 검색'], [/(^|\.)google\./, '구글'], [/(^|\.)daum\.net$/, '다음'], [/kakao\.com$/, '카카오톡'], [/instagram\.com$/, '인스타그램'], [/facebook\.com$/, '페이스북'], [/youtube\.com$|youtu\.be$/, '유튜브'], [/yussamclass\.(com|tistory\.com)$|yuseongkim\.com$/, '유쌤클래스']].find(([r]) => r.test(h))?.[1] || '다른 사이트';
const beat = (here) => {
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); let v = null, token = ''; try { v = JSON.parse(sessionStorage.getItem('ww-visit')); } catch { /* 새로 만듦 */ }
  const fresh = () => { let host = '', again = false; try { host = new URL(document.referrer).hostname; } catch { /* 바로 들어옴 */ } try { again = !!localStorage.getItem('ww-been'); localStorage.setItem('ww-been', '1'); } catch { /* 모름 */ } v = { id: crypto.randomUUID(), day: today(), came: cameFrom(host), again }; try { sessionStorage.setItem('ww-visit', JSON.stringify(v)); } catch { /* 이 화면에서만 씀 */ } };
  const send = (isNew) => {
    if (!v?.id || v.day !== today()) { fresh(); isNew = true; } // 날이 바뀌면 새 방문
    try { const s = JSON.parse(localStorage.getItem('ww-auth')); token = s?.expires_at > Date.now() / 1000 + 30 ? s.access_token : ''; } catch { token = ''; }
    fetch(`${out.dataset.url}/rest/v1/rpc/visit_ping`, { method: 'POST', keepalive: true, headers: { apikey: out.dataset.key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ p_id: v.id, p_path: here, p_new: isNew, p_came: v.came, p_again: v.again, ...device() }) }).then((r) => { if (r.status === 404) clearInterval(timer); }).catch(() => {});
  };
  let timer = 0; timer = setInterval(() => { if (document.visibilityState === 'visible') send(false); }, 45000); send(true); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') send(false); });
};
if (out && location.hostname === out.dataset.host && !navigator.webdriver && !/bot|crawl|spider|lighthouse/i.test(navigator.userAgent)) {
  let boss1 = false, seen = true; try { boss1 = localStorage.getItem('ww-admin') === '1'; seen = !!sessionStorage.getItem('ww-seen'); sessionStorage.setItem('ww-seen', '1'); } catch { /* 저장소를 막아 둔 브라우저 */ }
  if (!boss1) {
    const here = location.pathname.replace(/index\.html$/, ''); if (!/^\/admin\//.test(here)) beat(here); if (!/^\/(admin|account)\//.test(here)) hit(here); if (!seen) hit('visit');
    // 신청까지의 흐름: 한 번 방문하는 동안 단계마다 한 번만 셈
    window.wwGo = (form, step) => { const k = `ww-go-${form}-${step}`; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* 셀 때마다 보냄 */ } hit(`go:${form}:${step}`); };
    const goal = { '/contact/': 'contact', '/submit/': 'submit', '/academy/apply/': 'apply', '/publishing/check/': 'check' }[here]; if (goal) wwGo(goal, 'open');
    document.querySelectorAll('[data-buy]').forEach((a) => a.addEventListener('click', () => hit(`buy:${a.dataset.buy}`)));
  }
}

// 누구나 보는 글에 적으면 안 되는 개인정보: 휴대전화 번호, 주민등록번호, 이메일
window.wwPrivate = /(^|\D)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)|(^|\D)\d{6}-[1-4]\d{6}(?!\d)|[\w.%+-]+@[\w-]+\.[a-z]{2,}/i;

// 관심 도서
const heart = document.querySelector('.heart');
if (heart) (async () => {
  const b = heart.querySelector('button'), msg = heart.querySelector('span'), slug = heart.dataset.slug, db = await wwDb(); let on = false;
  const draw = () => { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '관심 도서에 담았습니다' : '관심 도서에 담기'; };
  if (!db) { b.addEventListener('click', () => { location.href = heart.dataset.login; }); return; }
  on = !!(await db.from('favorites').select('slug').eq('slug', slug).maybeSingle()).data; draw();
  b.addEventListener('click', async () => { b.disabled = true; const { error } = await (on ? db.from('favorites').delete().eq('slug', slug) : db.from('favorites').insert({ slug })); b.disabled = false; if (error) msg.textContent = '저장하지 못했습니다. 내 정보에서 가입을 마쳤는지 확인해 주세요.'; else { on = !on; msg.textContent = on ? '내 정보에서 모아 볼 수 있습니다.' : ''; draw(); } });
})().catch(() => {});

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

// 카카오톡 상담 위젯: 바깥을 누르거나 Esc 를 누르면 닫힘
const talkBox = document.querySelector('.talk-box');
if (talkBox) {
  document.addEventListener('click', (e) => { if (talkBox.open && !talkBox.contains(e.target)) talkBox.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && talkBox.open) { talkBox.open = false; talkBox.querySelector('summary').focus(); } });
  talkBox.querySelector('a').addEventListener('click', () => { talkBox.open = false; });
  // 첫 화면의 슬라이드 단추를 가리면 그 위로 비켜섬. 내려가면 제자리로 돌아옴
  const nav = document.querySelector('.slide-nav');
  if (nav) {
    const dodge = () => { const n = nav.getBoundingClientRect(), w = talkBox.querySelector('summary').offsetWidth, gap = parseFloat(getComputedStyle(talkBox).right), hit = scrollY < 60 && n.right > innerWidth - gap - w && n.bottom > innerHeight - 90 && n.top < innerHeight; talkBox.style.setProperty('--up', hit ? `${Math.round(innerHeight - n.top - gap + 8)}px` : '0px'); };
    addEventListener('scroll', dodge, { passive: true }); addEventListener('resize', dodge); addEventListener('load', dodge); dodge();
  }
}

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
  const btns = [...document.querySelectorAll('[data-filter]')], count = document.querySelector('.count'), none = document.querySelector('[data-empty]');
  const pick = () => {
    const now = btns.find((b) => b.dataset.filter === location.hash.slice(1)) || btns[0]; let n = 0;
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b === now)));
    [...books.children].forEach((c) => { const on = now.dataset.filter === 'all' || c.dataset.tags.split(' ').includes(now.dataset.filter); c.hidden = !on; n += on; });
    count.textContent = `${now.textContent} ${n}권`; none.hidden = n > 0; books.hidden = n === 0;
  };
  document.querySelector('.filters').hidden = false;
  btns.forEach((b) => b.addEventListener('click', () => { history.replaceState(null, '', `#${b.dataset.filter}`); pick(); }));
  addEventListener('hashchange', pick); books.addEventListener('live', pick); pick();
}
