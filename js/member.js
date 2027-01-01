// 로그인, 회원가입, 내 정보. 권한은 서버(Supabase)가 검사하고 이 파일은 화면만 바꿈
(() => {
  const box = document.querySelector('[data-member]'), { url, key, member: where } = box.dataset;
  if (!url) return; // 아직 연결 전: 준비 중 안내가 그대로 보임
  const $ = (s) => box.querySelector(s), all = (s) => [...box.querySelectorAll(s)];
  const show = (name) => all('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== name; });
  const say = (el, text, bad = true) => { el.textContent = text; el.classList.toggle('bad', bad && !!text); };
  if (location.protocol === 'file:' || !window.supabase) { show('fail'); return; }
  const query = new URLSearchParams(location.search), place = (p) => new URL(`../${p}/`, (box.dataset.base || location.href).split(/[?#]/)[0]).href; // base: 다른 페이지 위에 창으로 떴을 때의 로그인 주소
  const db = supabase.createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'ww-auth', detectSessionInUrl: !box.dataset.base } });
  const WHY = { invalid_credentials: '이메일이나 비밀번호가 맞지 않습니다.', email_not_confirmed: '메일로 보낸 확인 링크를 먼저 눌러 주세요.', weak_password: '더 길고 추측하기 어려운 비밀번호를 써 주세요.', same_password: '지금 쓰는 것과 다른 비밀번호를 적어 주세요.', over_email_send_rate_limit: '메일을 너무 자주 보냈습니다. 잠시 뒤 다시 해 주세요.', over_request_rate_limit: '요청이 많아 잠시 막혔습니다. 몇 분 뒤 다시 해 주세요.' };
  const why = (e) => WHY[e?.code] || '처리하지 못했습니다. 잠시 뒤 다시 해 주세요.';
  // 버튼을 잠그고 실행. 오류는 msg 에 표시하고 true 를 돌려주지 않음
  const run = async (btn, msg, job) => {
    if (btn.disabled) return false;
    btn.disabled = true; say(msg, '');
    try { const { error } = await job(); if (error) throw error; return true; } catch (e) { say(msg, why(e)); return false; } finally { btn.disabled = false; }
  };
  const social = (root, to) => root.querySelectorAll('[data-with]').forEach((b) => b.addEventListener('click', () => run(b, root.querySelector('.form-msg'), () => db.auth.signInWithOAuth({ provider: b.dataset.with, options: { redirectTo: place(to) } }))));

  // ---------- 로그인과 회원가입 ----------
  async function login() {
    const form = $('form'), msg = $('.form-msg'), send = $('[type=submit]'), agree = form.elements.agree, forgot = $('.lost');
    let join = false;
    const step = (name) => { all('[data-step]').forEach((x) => { x.hidden = x.dataset.step !== name; }); say(msg, ''); };
    $('.social-mail')?.addEventListener('click', () => { step('mail'); form.elements[join ? 'name' : 'email'].focus(); });
    $('.login-back').addEventListener('click', () => { step('pick'); $('.social-mail').focus(); });
    const mode = (on) => {
      join = on; all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mode === 'join') === on)));
      all('[data-join]').forEach((x) => { x.hidden = !on; }); forgot.hidden = on; send.textContent = on ? '이메일로 가입하기' : '로그인';
      form.elements.password.autocomplete = on ? 'new-password' : 'current-password'; say(msg, '');
    };
    all('[data-mode]').forEach((b) => b.addEventListener('click', () => mode(b.dataset.mode === 'join')));
    social(box, 'account');
    const emailOk = () => { const v = form.elements.email.value.trim(); if (/^\S+@\S+\.\S+$/.test(v)) return v; say(msg, '이메일 주소를 확인해 주세요.'); form.elements.email.focus(); return ''; };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = emailOk(), password = form.elements.password.value; if (!email) return;
      if (password.length < (join ? 8 : 1)) { say(msg, join ? '비밀번호를 8자 이상 적어 주세요.' : '비밀번호를 적어 주세요.'); form.elements.password.focus(); return; }
      if (!join) { if (await run(send, msg, () => db.auth.signInWithPassword({ email, password }))) location.href = place('account'); return; }
      const name = form.elements.name.value.trim();
      if (!name) { say(msg, '이름이나 별명을 적어 주세요.'); form.elements.name.focus(); return; }
      if (!agree.checked) { say(msg, '가입 동의에 표시해 주세요.'); agree.focus(); return; }
      if (await run(send, msg, () => db.auth.signUp({ email, password, options: { data: { name, agreed: 'yes' }, emailRedirectTo: place('account') } }))) { form.reset(); show('mail'); $('[data-view=mail]').focus(); }
    });
    forgot.addEventListener('click', async () => {
      const email = emailOk();
      if (email && await run(forgot, msg, () => db.auth.resetPasswordForEmail(email, { redirectTo: `${place('account')}?reset=1` }))) say(msg, '가입한 이메일이라면 비밀번호를 바꾸는 링크를 보냈습니다.', false);
    });
    const { data } = await db.auth.getSession();
    if (data.session) { location.replace(place('account')); return; }
    show('login'); mode(box.dataset.base ? 'join' in box.dataset : query.has('join'));
    box.addEventListener('again', () => { show('login'); step('pick'); mode('join' in box.dataset); }); // 창을 닫았다가 다시 열 때
  }

  // ---------- 내 정보 ----------
  async function account() {
    const { data: { session } } = await db.auth.getSession();
    const failed = query.has('code') || query.has('error') || /error=/.test(location.hash), reset = query.has('reset');
    if (query.size || location.hash) history.replaceState(null, '', location.pathname);
    if (!session) { show('out'); if (failed) $('[data-view=out] .lead').textContent = '로그인을 마치지 못했습니다. 이메일 확인 링크를 눌러 오셨다면 확인은 끝났으니 로그인해 주세요.'; return; }
    const { data: p, error } = await db.from('profiles').select('name,agreed_at,created_at,info,more_agreed_at,photo,books,author_state,author_note').maybeSingle();
    if (error) { show('fail'); return; }
    const leave = async () => { await db.auth.signOut({ scope: 'local' }); location.href = place('login'); };
    all('[data-out]').forEach((b) => b.addEventListener('click', leave));
    const out = $('[data-view=main] .leave'), ways = (session.user.identities || session.user.app_metadata.providers || []).map((i) => i.provider || i);
    const removal = (root) => root.querySelector('.leave form').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target, msg = f.querySelector('.form-msg');
      if (f.elements.word.value.trim() !== '탈퇴') { say(msg, '‘탈퇴’라고 적어 주세요.'); return; }
      if (await run(f.querySelector('button'), msg, () => db.rpc('delete_me'))) { await db.auth.signOut({ scope: 'local' }); show('bye'); $('[data-view=bye]').focus(); }
    });
    all('[data-view]').filter((v) => v.querySelector('.leave')).forEach(removal);
    const TEXT = ['kind', 'phone', 'region', 'genre', 'stage', 'intro'];
    const fill = (f) => {
      f.elements.name.value = p?.name || ''; TEXT.forEach((k) => { f.elements[k].value = p?.info?.[k] || ''; });
      const on = (p?.info?.interest || '').split(', '); f.querySelectorAll('[name=interest]').forEach((x) => { x.checked = on.includes(x.value); }); f.elements.more.checked = !!p?.more_agreed_at;
    };
    // ---------- 출간 작가의 책 정보 창 ----------
    const AUTHOR = '출간 작가', dlg = $('.book-box'), df = dlg.querySelector('form'), dmsg = df.querySelector('.form-msg'), holder = df.querySelector('.book-rows'), blank = holder.firstElementChild.cloneNode(true);
    let books = p?.books || [], form = null, before = '', done = false;
    // 13자리 ISBN 으로 바꿈. 옛 10자리도 받음. 잘못된 번호는 빈 글자
    const isbn13 = (t) => {
      let d = t.toUpperCase().replace(/[^\dX]/g, ''); const sum = (s) => [...s].reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0);
      if (/^\d{9}[\dX]$/.test(d) && [...d].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0) { d = `978${d.slice(0, 9)}`; d += (10 - sum(d) % 10) % 10; }
      return /^97[89]\d{10}$/.test(d) && sum(d) % 10 === 0 ? d : '';
    };
    const number = () => { const r = [...holder.children]; r.forEach((x, i) => { x.querySelector('legend span').textContent = i + 1; x.querySelector('.drop-book').hidden = r.length < 2; }); df.querySelector('.add-book').hidden = r.length >= 5; };
    const addBook = (b = {}) => { const r = blank.cloneNode(true); r.querySelectorAll('input').forEach((x) => { x.value = b[x.name] || ''; }); r.querySelector('.drop-book').addEventListener('click', () => { r.remove(); number(); }); holder.append(r); number(); return r; };
    const openBooks = (f, old) => { form = f; before = old; done = false; say(dmsg, ''); holder.replaceChildren(); (books.length ? books : [{}]).forEach(addBook); dlg.showModal(); holder.querySelector('input').focus(); };
    const showBooks = (f) => {
      const on = f.elements.kind.value === AUTHOR, x = f.querySelector('.my-books'); x.hidden = !on;
      x.querySelector('ul').replaceChildren(...(books.length ? books.map((b) => `『${b.title}』 ${b.by} (ISBN ${b.isbn})`) : ['아직 등록한 책이 없습니다.']).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
      if (f.classList.contains('finish')) f.querySelector('[type=submit]').textContent = on ? '작가로 신청하기' : '가입 마치기';
    };
    all('.finish, .rename').forEach((f) => {
      const k = f.elements.kind; let last = '';
      k.addEventListener('focus', () => { last = k.value; });
      k.addEventListener('change', () => { const old = last; last = k.value; showBooks(f); if (k.value === AUTHOR && !books.length) openBooks(f, old); });
      f.querySelector('.edit-books').addEventListener('click', () => openBooks(f, AUTHOR));
    });
    df.querySelector('.add-book').addEventListener('click', () => addBook().querySelector('input').focus());
    df.querySelector('.close-books').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { if (!done && !books.length) form.elements.kind.value = before === AUTHOR ? '' : before; showBooks(form); }); // 그만두면 회원 구분을 되돌림
    df.addEventListener('submit', (e) => {
      e.preventDefault(); const out = [], no = (x, t) => { say(dmsg, t); x.focus(); };
      for (const r of holder.children) {
        const v = (n) => r.querySelector(`[name=${n}]`), code = isbn13(v('isbn').value);
        if (!v('title').value.trim()) { no(v('title'), '책 제목을 적어 주세요.'); return; }
        if (!code) { no(v('isbn'), 'ISBN이 맞지 않습니다. 책에 적힌 숫자를 다시 확인해 주세요.'); return; }
        if (out.some((b) => b.isbn === code)) { no(v('isbn'), '같은 ISBN을 두 번 적었습니다.'); return; }
        if (!v('by').value.trim()) { no(v('by'), '책에 적힌 저자 이름을 적어 주세요.'); return; }
        out.push({ title: v('title').value.trim(), isbn: code, by: v('by').value.trim(), publisher: v('publisher').value.trim() });
      }
      books = out; done = true; dlg.close();
    });
    // 적은 내용을 모음. 빠진 것이 있으면 안내하고 null
    const read = (f, msg) => {
      const no = (x, t) => { say(msg, t); x.focus(); return null; }, v = Object.fromEntries(TEXT.map((k) => [k, f.elements[k].value.trim()])), name = f.elements.name.value.trim(), more = f.elements.more.checked;
      v.interest = [...f.querySelectorAll('[name=interest]:checked')].map((x) => x.value).join(', ');
      if (!name) return no(f.elements.name, '이름이나 별명을 적어 주세요.'); if (!v.kind) return no(f.elements.kind, '회원 구분을 골라 주세요.');
      if (v.kind === AUTHOR && !books.length && p?.author_state !== 'ok') { say(msg, '쓰신 책의 정보를 넣어 주세요.'); openBooks(f, ''); return null; }
      if (v.phone && !/^[\d\s()+-]{8,20}$/.test(v.phone)) return no(f.elements.phone, '연락처를 숫자로 확인해 주세요.');
      if (!more && Object.entries(v).some(([k, x]) => k !== 'kind' && x)) return no(f.elements.more, '선택 내용을 저장하려면 선택 정보 수집에 동의해 주세요. 원하지 않으면 칸을 비워 주세요.');
      return { p_name: name, p_info: v, p_more: more, p_books: v.kind === AUTHOR ? books : [] };
    };
    // 새 회원 가입과 작가 신청을 출판사에 메일로 알림. 실패해도 이미 저장되어 관리자 페이지에 보임
    const tellAdmin = (kind = 'author-wait') => fetch(box.dataset.sheet, { method: 'POST', signal: AbortSignal.timeout(12000), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kind, token: session.access_token }) }).catch(() => {});
    if (!p?.agreed_at || !p.info?.kind) { // 처음 온 회원, 회원 구분을 아직 고르지 않은 회원: 여기까지 마쳐야 가입이 끝남
      const f = $('[data-view=finish] .finish'), msg = f.querySelector('.form-msg'); fill(f); showBooks(f); show('finish');
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const v = read(f, msg); if (!v) return;
        if (!f.elements.agree.checked) { say(msg, '가입 동의에 표시해 주세요.'); f.elements.agree.focus(); return; }
        if (await run(f.querySelector('button'), msg, () => db.rpc('save_profile', { ...v, p_agree: true }))) { await tellAdmin('member-new'); location.reload(); }
      });
      return;
    }
    const NAMES = { google: '구글', 'custom:kakao': '카카오', email: '이메일', 'custom:naver': '네이버' };
    $('.me-name').textContent = p.name; $('.me-mail').textContent = session.user.email || '받지 않음'; $('.me-way').textContent = ways.map((w) => NAMES[w] || w).join(', ');
    $('.me-date').textContent = new Date(p.created_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' });
    // 프로필 사진: 이 컴퓨터에서 정사각형으로 자르고 줄인 뒤에만 보냄(촬영 위치 같은 정보도 함께 빠짐)
    const face = () => { const me = { name: p.name, photo: p.photo, author: p.author_state === 'ok' }; $('.me-face').replaceChildren(wwFace(me, 'mface-l')); $('.photo-off').hidden = !p.photo; try { localStorage.setItem('ww-face', JSON.stringify(me)); } catch { /* 저장소가 가득 참 */ } wwHeader(); };
    const shrink = async (file) => {
      const src = await createImageBitmap(file, { imageOrientation: 'from-image' }), side = Math.min(src.width, src.height), c = document.createElement('canvas'); c.width = c.height = 280;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 280, 280); x.imageSmoothingQuality = 'high';
      x.drawImage(src, (src.width - side) / 2, (src.height - side) * 0.2, side, side, 0, 0, 280, 280); return c.toDataURL('image/jpeg', 0.85); // 세로 사진은 얼굴이 있는 위쪽을 남김
    };
    const pick = $('.photo-file'), pmsg = $('.photo .form-msg'), savePhoto = async (btn, photo, done) => { if (await run(btn, pmsg, () => db.rpc('save_photo', { p_photo: photo }))) { p.photo = photo; face(); say(pmsg, done, false); } };
    $('.photo-on').addEventListener('click', () => pick.click());
    pick.addEventListener('change', async () => {
      const file = pick.files[0]; pick.value = ''; if (!file) return;
      let photo; try { if (file.size > 3e7) throw 0; photo = await shrink(file); } catch { say(pmsg, '이 사진은 쓸 수 없습니다. 30MB 이하의 JPG나 PNG 사진을 골라 주세요.'); return; }
      savePhoto($('.photo-on'), photo, '사진을 저장했습니다.');
    });
    $('.photo-off').addEventListener('click', () => savePhoto($('.photo-off'), '', '사진을 지웠습니다.'));
    face();
    const status = () => {
      const x = $('.author-state'), s = p.author_state; x.hidden = s !== 'wait' && s !== 'no';
      $('.me-kind').textContent = p.info.kind + ({ wait: ' (승인 대기)', no: ' (승인되지 않음)' }[s] || '');
      x.textContent = s === 'wait' ? '작가 승인을 기다리고 있습니다. 관리자가 책 정보를 확인하고 승인하면 작가 회원이 되고, 프로필에 금박 작가 뱃지가 붙습니다.' : `작가로 승인되지 않았습니다. ${p.author_note ? `안내: ${p.author_note} ` : ''}아래에서 책 정보를 고쳐 저장하면 다시 신청됩니다.`;
    };
    status();
    const nf = $('.rename'), pf = $('.repass'); fill(nf); showBooks(nf);
    nf.addEventListener('submit', async (e) => { e.preventDefault(); const msg = nf.querySelector('.form-msg'), v = read(nf, msg); if (!v) return; if (await run(nf.querySelector('button'), msg, () => db.rpc('save_profile', v))) { const was = p.author_state, { data: now } = await db.from('profiles').select('name,info,books,author_state,author_note').maybeSingle();
      Object.assign(p, now || { name: v.p_name, info: v.p_info }); books = p.books || []; if (p.author_state === 'wait' && was !== 'wait') tellAdmin(); $('.me-name').textContent = p.name; status(); face(); showBooks(nf); say(msg, p.author_state === 'wait' ? (was === 'wait' ? '저장했습니다. 작가 승인을 기다리고 있습니다.' : '작가로 신청했습니다. 관리자가 확인하면 승인됩니다.') : '저장했습니다.', false); } });
    pf.hidden = !(ways.includes('email') || reset);
    pf.addEventListener('submit', async (e) => { e.preventDefault(); const v = pf.elements.password.value, msg = pf.querySelector('.form-msg'); if (v.length < 8) { say(msg, '비밀번호를 8자 이상 적어 주세요.'); return; } if (await run(pf.querySelector('button'), msg, () => db.auth.updateUser({ password: v }))) { pf.reset(); say(msg, '비밀번호를 바꿨습니다.', false); } });
    show('main'); if (reset) pf.elements.password.focus(); wwMy(db);
    const { data: admin } = await db.rpc('is_admin'); $('.to-admin').hidden = admin !== true; if (admin === true) out.hidden = true; await wwAdmin(admin === true ? db : null);
  }
  (where === 'login' ? login() : account()).catch(() => show('fail'));
})();
