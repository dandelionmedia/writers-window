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
  const WAYS = { google: '구글', kakao: '카카오', email: '이메일', 'custom:naver': '네이버' };
  const INFO = [['kind', '회원 구분'], ['phone', '연락처'], ['region', '활동 지역'], ['interest', '관심 있는 일'], ['genre', '쓰는 분야'], ['stage', '원고 상태'], ['intro', '소개']];
  const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }) : '없음');
  let tab = 'members', from = 0, turn = 0;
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
    const go = (ok, note = '') => async () => { const r = await db.rpc('admin_review', { p_id: m.id, p_ok: ok, p_books: m.books, p_note: note }); if (r.error) throw r.error; await load(true); waiting(); };
    if (m.author_state === 'ok') return [twice('작가 승인 취소', '한 번 더 누르면 작가 뱃지가 사라집니다', go(false, '승인이 취소되었습니다. 출판사에 문의해 주세요.'))];
    const why = el('p', 'why'), lab = el('label', '', '돌려보내는 이유 (회원에게 보임)'), box = el('input'); box.type = 'text'; box.maxLength = 200; box.value = m.author_note || ''; lab.append(box); why.append(lab);
    return [twice('작가로 승인', '', go(true)), ...(m.author_state === 'wait' ? [why, twice('돌려보내기', '', () => go(false, box.value.trim())())] : [])];
  };
  const waiting = async () => { const { data } = await db.rpc('admin_members', { p_wait: true }), n = data?.[0]?.total || 0; $('[data-tab=authors]').textContent = n ? `작가 승인 (${n})` : '작가 승인'; };
  async function members(start) {
    const { data, error } = await db.rpc('admin_members', { p_search: search.elements.q.value.trim(), p_from: start, p_wait: tab === 'authors' }); if (error) throw error;
    return { total: data[0]?.total ?? 0, next: start + data.length, items: data.map((m) => row(m.name || '이름 없음', `${KIND[m.author_state] || m.info?.kind || '회원 구분 없음'} · ${m.email || '이메일 없음'} · ${when(m.joined)} 가입`, [...(m.books || []).map((b, i) => [`책 ${i + 1}`, bookInfo(b)]), ...INFO.map(([k, t]) => [t, m.info?.[k]]), ['이메일', m.email || '받지 않음'], ['가입 방법', (m.ways || '').split(',').map((w) => WAYS[w] || w).join(', ')], ['가입일', when(m.joined)], ['최근 로그인', when(m.last_login)], ['가입 동의', m.agreed ? '동의함' : '아직 안 함']],
      wwFace({ name: m.name || '', photo: m.photo || '', author: m.author_state === 'ok' }, 'mface-m'), ...review(m), twice('탈퇴 처리', '한 번 더 누르면 완전히 삭제됩니다', async () => { const r = await db.rpc('admin_remove_member', { p_id: m.id }); if (r.error) throw r.error; await load(true); }))) };
  }
  async function rows(start) {
    const here = tab, r = await ask({ act: 'rows', tab, from: start, q: search.elements.q.value.trim() }), board = tab === '자유게시판';
    return { total: r.total, next: start + r.rows.length, items: r.rows.map((x) => {
      const mark = (as) => async () => { await ask({ act: 'mark', tab: here, id, as }); await load(true); };
      const pairs = r.head.map((k, i) => [k, x[i]]).filter(([k]) => !/번호$/.test(k)), id = x[x.length - 1], pin = board && x[4] === '공지', off = board && !!x[4] && !pin;
      return row(board ? `${off ? '[숨김] ' : pin ? '[공지] ' : ''}${x[2]}` : tab === '원고투고' ? `${x[3]} (${x[1]})` : x[1], `${board ? `${x[1]} · ` : ''}${x[0]}`, pairs, ...(board ? [twice(off ? '다시 보이기' : '홈페이지에서 숨기기', '', mark(off ? '' : '숨김')), ...(off ? [] : [twice(pin ? '고정 풀기' : '공지로 맨 위에 고정', '', mark(pin ? '' : '공지'))])] : []),
        twice(board ? '글 삭제' : '신청 내용 삭제', '한 번 더 누르면 완전히 삭제됩니다', async () => { await ask({ act: 'remove', tab: here, id }); await load(true); }));
    }) };
  }
  async function load(fresh) {
    const me = ++turn; more.disabled = true; if (fresh) { from = 0; list.replaceChildren(); list.hidden = true; more.hidden = true; say('불러오는 중입니다.'); }
    try {
      const r = await (tab === 'members' || tab === 'authors' ? members : rows)(from); if (me !== turn) return;
      list.append(...r.items); from = r.next; list.hidden = !list.children.length; more.hidden = from >= r.total; more.textContent = '더 보기';
      $('.count').textContent = `모두 ${Number(r.total).toLocaleString('ko-KR')}건`; say(list.children.length ? '' : tab === 'authors' ? '승인을 기다리는 작가가 없습니다.' : '아직 내용이 없습니다.');
    } catch (e) { if (me !== turn) return; $('.count').textContent = ''; say(e.message === 'auth' ? '관리자 확인을 하지 못했습니다. 다시 로그인하거나, 구글 시트 연결 설정을 확인해 주세요.' : '불러오지 못했습니다. 잠시 뒤 다시 해 주세요.'); more.hidden = false; more.textContent = '다시 불러오기'; }
    more.disabled = false;
  }
  const pick = (name) => { tab = name; all('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === name))); search.reset(); write.hidden = name !== '자유게시판'; $('.find span').textContent = name === 'members' || name === 'authors' ? '이름, 이메일, 회원 구분, ISBN 등' : '찾을 말'; load(true); };
  (async () => {
    $('[data-with]').addEventListener('click', async (e) => { e.target.disabled = true; const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split(/[?#]/)[0], queryParams: { prompt: 'select_account' } } }); if (error) show('fail'); });
    all('[data-out]').forEach((b) => b.addEventListener('click', async () => { await db.auth.signOut({ scope: 'local' }); location.replace(location.pathname); }));
    const { data } = await db.auth.getSession(); if (location.search) history.replaceState(null, '', location.pathname);
    if (!data.session) { show('out'); return; }
    const { data: ok, error } = await db.rpc('is_admin'); if (error) throw error;
    if (ok !== true) { show('no'); return; }
    all('[data-tab]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.tab))); more.addEventListener('click', () => load(!from)); search.addEventListener('submit', (e) => { e.preventDefault(); load(true); });
    const wf = write.querySelector('form'), note = wf.querySelector('.form-msg'); let wid = '';
    wf.addEventListener('submit', async (e) => {
      e.preventDefault(); const btn = wf.querySelector('.btn'), title = wf.elements.title.value.trim(), story = wf.elements.story.value.trim(), tell = (t, bad) => { note.textContent = t; note.classList.toggle('bad', bad); };
      if (btn.disabled) return; if (title.length < 2 || story.length < 5) { tell('제목은 2자, 내용은 5자 이상 적어 주세요.', true); return; }
      btn.disabled = true; tell('올리는 중입니다.', false); wid ||= [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
      try { await ask({ act: 'post', id: wid, title, story, pin: wf.elements.pin.checked }); wid = ''; wf.reset(); tell('올렸습니다.', false); search.reset(); await load(true); } catch { tell('올리지 못했습니다. 잠시 뒤 다시 해 주세요.', true); }
      btn.disabled = false;
    });
    wwHeader(); show('main'); pick('members'); waiting();
  })().catch(() => show('fail'));
})();
