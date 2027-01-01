// 관리자 페이지. 이 파일에는 비밀이 없음: 회원, 신청, 게시판 내용은 서버가 관리자인지 확인한 뒤에만 보내 줌
(() => {
  const box = document.querySelector('[data-admin]'), { url, key, sheet } = box.dataset;
  if (!url) return;
  const $ = (s) => box.querySelector(s), all = (s) => [...box.querySelectorAll(s)];
  const show = (name) => all('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== name; });
  if (location.protocol === 'file:' || !window.supabase) { show('fail'); return; }
  const db = supabase.createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'ww-auth' } });
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const state = $('.board-state'), list = $('.board-list'), more = $('.board-more'), search = $('.find'), write = $('.write'), say = (t) => { state.textContent = t; state.hidden = !t; };
  const WAYS = { google: '구글', 'custom:kakao': '카카오', email: '이메일', 'custom:naver': '네이버' };
  const INFO = [['kind', '회원 구분'], ['phone', '연락처'], ['region', '활동 지역'], ['interest', '관심 있는 일'], ['genre', '쓰는 분야'], ['stage', '원고 상태'], ['intro', '소개']];
  const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }) : '없음');
  let tab = 'members', from = 0, turn = 0;
  // 자리를 비운 사이 다른 사람이 보지 못하도록 30분 동안 쓰지 않으면 로그아웃
  let last = Date.now(); ['pointerdown', 'keydown', 'scroll'].forEach((t) => addEventListener(t, () => { last = Date.now(); }, { passive: true, capture: true }));
  const idle = () => { if (Date.now() - last > 18e5 && localStorage.getItem('ww-auth')) { $('[data-view=main]').hidden = true; document.querySelector('.nav-out').click(); } };
  setInterval(idle, 30000); document.addEventListener('visibilitychange', idle);
  const ask = async (body) => {
    const { data } = await db.auth.getSession(); if (!data.session) throw new Error('auth');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 30000);
    try {
      const r = await (await fetch(sheet, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kind: 'admin', token: data.session.access_token, ...body }), signal: stop.signal })).json();
      if (!r.ok) throw new Error(r.why || 'rejected'); return r;
    } finally { clearTimeout(timer); }
  };
  // 한 줄: 누르면 자세한 내용이 펼쳐짐
  const row = (title, by, pairs, ...extra) => {
    const face = extra[0]?.classList?.contains('mface') ? extra.shift() : null;
    const li = el('li'), d = el('details'), s = el('summary'), body = el('div', 'board-body'), dl = el('dl', 'rows');
    s.append(el('strong', '', title), el('span', 'board-by', by)); if (face) { s.prepend(face); s.className = 'has-face'; }
    pairs.forEach(([k, v]) => { const x = el('div'); const dd = el('dd'); dd.append(v || '적지 않음'); x.append(el('dt', '', k), dd); dl.append(x); });
    body.append(dl, ...extra); d.append(s, body); li.append(d); return li;
  };
  // 두 번 눌러야 실행되는 버튼
  const twice = (label, sure, job) => {
    const wrap = el('p', 'act'), b = el('button', 'btn', label), msg = el('span', 'err'); b.type = 'button'; msg.setAttribute('role', 'alert'); let armed = !sure;
    b.addEventListener('click', async () => {
      if (!armed) { armed = true; b.textContent = sure; setTimeout(() => { armed = false; b.textContent = label; }, 6000); return; }
      b.disabled = true; msg.textContent = ''; try { await job(); } catch { msg.textContent = '처리하지 못했습니다. 잠시 뒤 다시 해 주세요.'; b.disabled = false; }
    });
    wrap.append(b, msg); return wrap;
  };
  // 작가 신청: 책 정보와 서점에서 찾아보는 링크, 승인과 돌려보내기
  const KIND = { wait: '출간 작가 (승인 대기)', ok: '출간 작가 (승인됨)', no: '출간 작가 (승인되지 않음)' };
  const bookInfo = (b) => {
    const x = document.createDocumentFragment(), a = el('a', 'more', '교보문고에서 ISBN 찾아보기'); a.href = `https://search.kyobobook.co.kr/search?keyword=${encodeURIComponent(b.isbn)}`; a.target = '_blank'; a.rel = 'noopener';
    x.append(el('strong', '', `『${b.title}』`), el('br'), `저자 ${b.by}${b.publisher ? `, ${b.publisher}` : ''}`, el('br'), `ISBN ${b.isbn} `, el('br'), a); return x;
  };
  const review = (m) => {
    if (!m.author_state) return [];
    const go = (ok, reason = '') => async () => { const r = await db.rpc('admin_review', { p_id: m.id, p_ok: ok, p_books: m.books, p_note: reason }); if (r.error) throw r.error; await load(true); waiting(); tellAdmin('처리했습니다. 작가에게 알림을 보내는 중입니다.'); ask({ act: 'author-mail', id: m.id }).then((x) => tellAdmin(x.sent ? '처리했습니다. 작가에게 메일을 보냈습니다.' : '처리했습니다. 이 회원은 이메일이 없어 메일을 보내지 않았습니다. 내 정보에서 결과를 볼 수 있습니다.'), () => tellAdmin('처리했습니다. 알림 메일은 보내지 못했습니다.')); };
    if (m.author_state === 'ok') return [twice('작가 승인 취소', '한 번 더 누르면 작가 뱃지가 사라집니다', go(false, '승인이 취소되었습니다. 출판사에 문의해 주세요.'))];
    const why = el('p', 'why'), lab = el('label', '', '돌려보내는 이유 (회원에게 보임)'), box = el('input'); box.type = 'text'; box.maxLength = 200; box.value = m.author_note || ''; lab.append(box); why.append(lab);
    return [twice('작가로 승인', '', go(true)), ...(m.author_state === 'wait' ? [why, twice('돌려보내기', '', () => go(false, box.value.trim())())] : [])];
  };
  const tellAdmin = (t) => { $('.admin-note').textContent = t; };
  const waiting = async () => { const n = await wwAdmin(db); $('[data-tab=authors]').textContent = n ? `작가 승인 (${n})` : '작가 승인'; };
  async function members(start) {
    const { data, error } = await db.rpc('admin_members', { p_search: search.elements.q.value.trim(), p_from: start, p_wait: tab === 'authors' }); if (error) throw error;
    return { total: data[0]?.total ?? 0, next: start + data.length, items: data.map((m) => row(m.name || '이름 없음', `${KIND[m.author_state] || m.info?.kind || '회원 구분 없음'} · ${m.email || '이메일 없음'} · ${when(m.joined)} 가입`, [...(m.books || []).map((b, i) => [`책 ${i + 1}`, bookInfo(b)]), ...INFO.map(([k, t]) => [t, m.info?.[k]]), ['이메일', m.email || '받지 않음'], ['가입 방법', (m.ways || '').split(',').map((w) => WAYS[w] || w).join(', ')], ['가입일', when(m.joined)], ['최근 로그인', when(m.last_login)], ['가입 동의', m.agreed ? '동의함' : '아직 안 함']],
      wwFace({ name: m.name || '', photo: m.photo || '', author: m.author_state === 'ok' }, 'mface-m'), ...review(m), twice('탈퇴 처리', '한 번 더 누르면 완전히 삭제됩니다', async () => { const r = await db.rpc('admin_remove_member', { p_id: m.id }); if (r.error) throw r.error; await load(true); }))) };
  }
  // 회원 신청의 진행 상황: 바꾸면 회원의 내 정보에 바로 보임
  const progress = (q) => {
    const f = el('form', 'progress'), a = el('label', '', '진행 상황'), sel = el('select'), b = el('label', '', '회원에게 보일 안내 (선택)'), t = el('textarea'), btn = el('button', 'btn', '저장하기'), m = el('p', 'form-msg'), mail = el('input'), ml = el('label'), mb = el('div', 'field agree'); mail.type = 'checkbox'; ml.append(mail, el('span', '', '회원에게 메일로도 알리기')); mb.append(ml);
    ['접수', '검토 중', '답변 완료', '보류'].forEach((s) => sel.append(new Option(s, s, false, s === q.status))); t.rows = 2; t.maxLength = 500; t.value = q.note; btn.type = 'submit'; m.setAttribute('role', 'status'); a.append(sel); b.append(t); f.append(a, b, mb, btn, m);
    f.addEventListener('submit', async (e) => { e.preventDefault(); btn.disabled = true; const r = await db.rpc('admin_request_set', { p_id: q.id, p_status: sel.value, p_note: t.value }); m.textContent = r.error ? '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.' : '저장했습니다. 회원의 내 정보에 보입니다.'; if (!r.error && mail.checked) { m.textContent = '저장했습니다. 메일을 보내는 중입니다.'; try { const x = await ask({ act: 'request-mail', id: q.id }); m.textContent = x.sent ? '저장하고 회원에게 메일을 보냈습니다.' : '저장했습니다. 이 회원은 이메일이 없어 메일을 보내지 않았습니다.'; mail.checked = false; } catch { m.textContent = '저장했습니다. 메일은 보내지 못했습니다.'; } } btn.disabled = false; }); return f;
  };
  // ---------- 공지, 새 책, 교육 일정 올리기 ----------
  const NAMES = { notice: '공지사항', book: '새 책', course: '교육 일정' }, pf = $('.site-post form'), pmsg = pf.querySelector('.form-msg'); let editing = null, cover = '';
  const ptell = (t, bad = false) => { pmsg.textContent = t; pmsg.classList.toggle('bad', bad); };
  const kindOf = () => pf.elements.kind.value, shape = () => pf.querySelectorAll('[data-for]').forEach((x) => { x.hidden = !x.dataset.for.split(' ').includes(kindOf()); });
  const clearPost = () => { editing = null; cover = ''; pf.reset(); pf.elements.kind.disabled = false; pf.querySelector('.cover-now').replaceChildren(); pf.querySelector('[type=submit]').textContent = '홈페이지에 올리기'; shape(); };
  const showCover = () => { const i = new Image(); i.src = cover; i.alt = '올릴 표지'; i.width = 120; pf.querySelector('.cover-now').replaceChildren(...(cover ? [i] : [])); };
  pf.elements.kind.addEventListener('change', shape);
  pf.elements.file.addEventListener('change', async () => {
    const f = pf.elements.file.files[0]; if (!f) return;
    try { const src = await createImageBitmap(f), k = Math.min(1, 480 / src.width), c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); cover = ''; for (const q of [0.86, 0.7, 0.5]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 180000) { cover = u; break; } } if (!cover) throw 0; ptell(''); } catch { cover = ''; ptell('이 그림은 쓸 수 없습니다. JPG나 PNG 표지를 골라 주세요.', true); }
    showCover();
  });
  pf.addEventListener('submit', async (e) => {
    e.preventDefault(); const kind = kindOf(), v = (n) => pf.elements[n].value.trim(), title = v('title'), need = (n, t) => { ptell(t, true); pf.elements[n].focus(); }, keys = { notice: ['text', 'url'], book: ['text', 'url', 'by', 'publisher', 'format', 'isbn'], course: ['text', 'start', 'until', 'seats', 'taken', 'weeks', 'target', 'schedule', 'teacher', 'price'] }[kind];
    if (title.length < 2) { need('title', '제목을 두 글자 이상 적어 주세요.'); return; } if (v('text').length < 5) { need('text', '내용을 다섯 글자 이상 적어 주세요.'); return; }
    if (kind === 'book' && !v('by')) { need('by', '저자 이름을 적어 주세요.'); return; } if (kind !== 'course' && v('url') && !/^https:\/\//.test(v('url'))) { need('url', '주소는 https:// 로 시작해야 합니다.'); return; }
    if (kind === 'course') { for (const k of ['seats', 'taken']) if (v(k) && !/^\d{1,3}$/.test(v(k))) { need(k, '사람 수를 숫자로 적어 주세요.'); return; } if (v('start') && v('until') && v('until') > v('start')) { need('until', '신청 마감일은 개강일보다 늦을 수 없습니다.'); return; } }
    const data = Object.fromEntries(keys.map((k) => [k, v(k)]).filter(([, x]) => x)); if (kind === 'book' && cover) data.cover = cover;
    const btn = pf.querySelector('[type=submit]'); btn.disabled = true; ptell('올리는 중입니다.'); const was = editing;
    const { error } = await db.rpc('admin_post_save', { p_id: was?.id ?? null, p_kind: kind, p_title: title, p_data: data, p_shown: was ? was.shown : true }); btn.disabled = false;
    if (error) { ptell('올리지 못했습니다. 잠시 뒤 다시 해 주세요.', true); return; } clearPost(); ptell(was ? '고쳤습니다.' : '홈페이지에 올렸습니다.'); await load(true);
  });
  async function posts() {
    const { data, error } = await db.rpc('admin_posts'); if (error) throw error;
    return { total: data.length, next: data.length, items: data.map((p) => {
      const LABEL = { text: '내용', url: '주소', by: '저자', publisher: '출판사', format: '형식', isbn: 'ISBN', start: '개강일', until: '신청 마감일', seats: '정원', taken: '신청 확정', weeks: '기간', target: '대상', schedule: '일정', teacher: '강사', price: '수강료' };
      const save = async (shown) => { const r = await db.rpc('admin_post_save', { p_id: p.id, p_kind: p.kind, p_title: p.title, p_data: p.data, p_shown: shown }); if (r.error) throw r.error; await load(true); };
      return row(`${p.shown ? '' : '[숨김] '}${p.title}`, `${NAMES[p.kind]} · ${when(p.created_at)}`, Object.entries(LABEL).filter(([k]) => p.data[k]).map(([k, t]) => [t, p.data[k]]),
        twice('고치기', '', async () => { clearPost(); editing = p; cover = p.data.cover || ''; pf.elements.kind.value = p.kind; pf.elements.kind.disabled = true; pf.elements.title.value = p.title; Object.keys(LABEL).forEach((k) => { if (pf.elements[k] && p.data[k]) pf.elements[k].value = p.data[k]; }); shape(); showCover(); pf.querySelector('[type=submit]').textContent = '고친 내용 저장하기'; ptell(''); $('.site-post').open = true; pf.elements.title.focus(); await load(true); }),
        ...(p.kind === 'course' && Number(p.data.seats) ? [twice('신청 확정 1명 더하기', '', async () => { if (Number(p.data.taken || 0) < Number(p.data.seats)) p.data.taken = String(Number(p.data.taken || 0) + 1); await save(p.shown); }), twice('신청 확정 1명 빼기', '', async () => { p.data.taken = String(Math.max(0, Number(p.data.taken || 0) - 1)); await save(p.shown); })] : []),
        twice(p.shown ? '홈페이지에서 숨기기' : '다시 보이기', '', () => save(!p.shown)), twice('삭제', '한 번 더 누르면 완전히 삭제됩니다', async () => { const r = await db.rpc('admin_post_remove', { p_id: p.id }); if (r.error) throw r.error; await load(true); }));
    }) };
  }
  // ---------- 방문 통계 ----------
  async function stats() {
    const { data, error } = await db.rpc('admin_stats', { p_days: 30 }); if (error) throw error;
    const n = (x) => Number(x || 0).toLocaleString('ko-KR'), sum = (k, d = data.days) => d.reduce((a, x) => a + Number(x[k] || 0), 0), STORE = { kyobo: '교보문고', yes24: '예스24', aladin: '알라딘', ridi: '리디북스', google: '구글북스' };
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), now = data.days.find((d) => d.day === today) || {}, names = JSON.parse(box.dataset.pages), box1 = $('.stats'), max = Math.max(1, ...data.days.map((d) => Number(d.visit || 0)));
    const nums = el('dl', 'nums'); [['오늘 방문', now.visit], ['최근 30일 방문', sum('visit')], ['최근 30일 본 페이지', sum('view')], ['회원', data.members]].forEach(([t, v]) => { const d = el('div'); d.append(el('dt', '', t), el('dd', '', n(v))); nums.append(d); });
    const bars = el('ol', 'day-bars'); for (let i = 29; i >= 0; i--) { const d = new Date(Date.parse(today) - i * 864e5).toISOString().slice(0, 10), v = Number(data.days.find((x) => x.day === d)?.visit || 0), li = el('li'), b = el('span', 'day-bar'); b.style.height = `${v / max * 100}%`; li.title = `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 ${n(v)}명`; li.append(b, el('span', 'sr', li.title), el('i', '', (29 - i) % 7 === 1 || i === 0 ? `${Number(d.slice(5, 7))}.${Number(d.slice(8))}` : '')); bars.append(li); }
    const table = (title, list, none) => { const s = el('section'), ol = el('ol', 'rank'); s.append(el('h3', '', title)); list.forEach(([t, v]) => { const li = el('li'); li.append(el('span', '', t), el('b', '', n(v))); ol.append(li); }); s.append(list.length ? ol : el('p', '', none)); return s; };
    const two = el('div', 'rank-two'); two.append(table('많이 본 페이지', data.pages.map(([p, v]) => [names[p] || p, v]), '아직 기록이 없습니다.'), table('서점으로 이동', data.buys.map(([p, v]) => { const [, slug, s] = p.split(':'); return [`『${names[`/books/${slug}/`] || slug}』 ${STORE[s] || s}`, v]; }), '아직 기록이 없습니다.'));
    box1.replaceChildren(nums, el('h3', '', '날짜별 방문'), bars, two, el('p', 'small', '같은 사람이 브라우저를 닫았다가 다시 오면 새 방문으로 셉니다. 이름이나 IP 주소는 저장하지 않으며, 관리자의 방문은 세지 않습니다.')); return { total: 0, next: 0, items: [] };
  }
  async function rows(start) {
    const here = tab, r = await ask({ act: 'rows', tab, from: start, q: search.elements.q.value.trim() }), board = tab === '자유게시판';
    const ids = r.rows.map((x) => x[x.length - 1]), found = board || !ids.length ? {} : await db.rpc('admin_requests', { p_ids: ids }), byId = new Map((found.data || []).map((q) => [q.id, q]));
    return { total: r.total, next: start + r.rows.length, items: r.rows.map((x) => {
      const mark = (as) => async () => { await ask({ act: 'mark', tab: here, id, as }); await load(true); };
      const pairs = r.head.map((k, i) => [k, x[i]]).filter(([k]) => !/번호$/.test(k)), id = x[x.length - 1], pin = board && x[4] === '공지', off = board && !!x[4] && !pin;
      const q = byId.get(id);
      return row(board ? `${off ? '[숨김] ' : pin ? '[공지] ' : ''}${x[2]}` : tab === '원고투고' ? `${x[3]} (${x[1]})` : x[1], `${board ? `${x[1]} · ` : ''}${x[0]}${q ? ` · 회원 · ${q.status}` : ''}`, pairs, ...(!board && Date.now() - Date.parse(x[0].slice(0, 10)) > 365 * 864e5 ? [el('p', 'notice', '접수한 지 1년이 지났습니다. 상담이나 검토가 끝난 지 1년이 되었다면 아래에서 삭제해 주세요.')] : []), ...(q ? [progress(q)] : []), ...(board ? [twice(off ? '다시 보이기' : '홈페이지에서 숨기기', '', mark(off ? '' : '숨김')), ...(off ? [] : [twice(pin ? '고정 풀기' : '공지로 맨 위에 고정', '', mark(pin ? '' : '공지'))])] : []),
        twice(board ? '글 삭제' : '신청 내용 삭제', '한 번 더 누르면 완전히 삭제됩니다', async () => { await ask({ act: 'remove', tab: here, id }); await db.rpc('admin_forget', { p_id: id }); await load(true); }));
    }) };
  }
  const extra = wwManage({ db, ask, el, row, twice, when, box, again: () => load(true) }), EXTRA = ['reviews', 'previews', 'news', 'backup'];
  async function load(fresh) {
    const me = ++turn; more.disabled = true; if (fresh) { from = 0; list.replaceChildren(); list.hidden = true; more.hidden = true; say('불러오는 중입니다.'); }
    try {
      tellAdmin(''); const r = await ({ members, authors: members, posts, stats, ...extra }[tab] || rows)(from); if (me !== turn) return;
      list.append(...r.items); from = r.next; list.hidden = !list.children.length; more.hidden = from >= r.total; more.textContent = '더 보기';
      $('.stats').hidden = tab !== 'stats'; if (tab === 'stats') { $('.count').textContent = ''; say(''); more.disabled = false; return; }
      if (tab === 'previews' || tab === 'backup') { $('.count').textContent = ''; say(''); more.disabled = false; return; }
      $('.count').textContent = `모두 ${Number(r.total).toLocaleString('ko-KR')}건`; say(list.children.length ? '' : tab === 'authors' ? '승인을 기다리는 작가가 없습니다.' : '아직 내용이 없습니다.');
    } catch (e) { if (me !== turn) return; $('.count').textContent = ''; say(e.message === 'auth' ? '관리자 확인을 하지 못했습니다. 다시 로그인하거나, 구글 시트 연결 설정을 확인해 주세요.' : '불러오지 못했습니다. 잠시 뒤 다시 해 주세요.'); more.hidden = false; more.textContent = '다시 불러오기'; }
    more.disabled = false;
  }
  const dash = wwDash({ box, db, ask, el, when, pick: (name) => { pick(name); scrollTo(0, 0); } });
  const pick = (name) => {
    tab = name; $('.admin-work').hidden = name === 'dash'; all('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === name))); search.reset(); search.hidden = ['posts', 'stats', ...EXTRA].includes(name); $('.admin-extra').replaceChildren(); $('.admin-extra').hidden = !EXTRA.includes(name); $('.stats').hidden = true; $('.site-post').hidden = $('.site-links').hidden = name !== 'posts'; write.hidden = name !== '자유게시판'; $('.find span').textContent = name === 'members' || name === 'authors' ? '이름, 이메일, 회원 구분, ISBN 등' : '찾을 말';
    $('.admin-title').textContent = $(`[data-tab="${name}"]`).dataset.name; if (name === 'dash') { turn++; dash.open(); } else { dash.close(); load(true); }
  };
  (async () => {
    $('[data-with]').addEventListener('click', async (e) => { e.target.disabled = true; const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split(/[?#]/)[0], queryParams: { prompt: 'select_account' } } }); if (error) show('fail'); });
    all('[data-out]').forEach((b) => b.addEventListener('click', async () => { await db.auth.signOut({ scope: 'local' }); location.replace(location.pathname); }));
    const { data } = await db.auth.getSession(); if (location.search) history.replaceState(null, '', location.pathname);
    if (!data.session) { show('out'); return; }
    const { data: ok, error } = await db.rpc('is_admin'); if (error) throw error;
    if (ok !== true) { wwAdmin(); show('no'); return; }
    all('[data-tab]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.tab))); more.addEventListener('click', () => load(!from)); search.addEventListener('submit', (e) => { e.preventDefault(); load(true); });
    const wf = write.querySelector('form'), note = wf.querySelector('.form-msg'); let wid = '';
    wf.addEventListener('submit', async (e) => {
      e.preventDefault(); const btn = wf.querySelector('.btn'), title = wf.elements.title.value.trim(), story = wf.elements.story.value.trim(), tell = (t, bad) => { note.textContent = t; note.classList.toggle('bad', bad); };
      if (btn.disabled) return; if (title.length < 2 || story.length < 5) { tell('제목은 2자, 내용은 5자 이상 적어 주세요.', true); return; }
      btn.disabled = true; tell('올리는 중입니다.', false); wid ||= [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
      try { await ask({ act: 'post', id: wid, title, story, pin: wf.elements.pin.checked }); wid = ''; wf.reset(); tell('올렸습니다.', false); search.reset(); await load(true); } catch { tell('올리지 못했습니다. 잠시 뒤 다시 해 주세요.', true); }
      btn.disabled = false;
    });
    clearPost(); show('main'); pick('dash'); waiting();
  })().catch(() => show('fail'));
})();
