// 로그인, 회원가입, 내 정보. 권한은 서버(Supabase)가 검사하고 이 파일은 화면만 바꿈
(() => {
  const box = document.querySelector('[data-member]'), { url, key, member: where } = box.dataset;
  if (!url) return; // 아직 연결 전: 준비 중 안내가 그대로 보임
  const $ = (s) => box.querySelector(s), all = (s) => [...box.querySelectorAll(s)];
  const show = (name) => all('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== name; });
  const say = (el, text, bad = true) => { el.textContent = text; el.classList.toggle('bad', bad && !!text); };
  if (location.protocol === 'file:' || !window.supabase) { show('fail'); return; }
  const query = new URLSearchParams(location.search), place = (p) => new URL(`../${p}/`, location.href.split(/[?#]/)[0]).href;
  const db = supabase.createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'ww-auth' } });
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
    const form = $('form'), msg = $('.form-msg'), send = $('[type=submit]'), agree = form.elements.agree, forgot = $('.forgot');
    let join = false;
    if (query.has('join')) { document.querySelector('.page-head h1').textContent = '회원가입'; document.title = document.title.replace('로그인', '회원가입'); }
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
    show('login'); mode(query.has('join'));
  }

  // ---------- 내 정보 ----------
  async function account() {
    const { data: { session } } = await db.auth.getSession();
    const failed = query.has('code') || query.has('error') || /error=/.test(location.hash), reset = query.has('reset');
    if (query.size || location.hash) history.replaceState(null, '', location.pathname);
    if (!session) { show('out'); if (failed) $('[data-view=out] .lead').textContent = '로그인을 마치지 못했습니다. 이메일 확인 링크를 눌러 오셨다면 확인은 끝났으니 로그인해 주세요.'; return; }
    const { data: p, error } = await db.from('profiles').select('name,agreed_at,created_at,info,more_agreed_at,photo').maybeSingle();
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
    // 적은 내용을 모음. 빠진 것이 있으면 안내하고 null
    const read = (f, msg) => {
      const no = (x, t) => { say(msg, t); x.focus(); return null; }, v = Object.fromEntries(TEXT.map((k) => [k, f.elements[k].value.trim()])), name = f.elements.name.value.trim(), more = f.elements.more.checked;
      v.interest = [...f.querySelectorAll('[name=interest]:checked')].map((x) => x.value).join(', ');
      if (!name) return no(f.elements.name, '이름이나 별명을 적어 주세요.'); if (!v.kind) return no(f.elements.kind, '회원 구분을 골라 주세요.');
      if (v.phone && !/^[\d\s()+-]{8,20}$/.test(v.phone)) return no(f.elements.phone, '연락처를 숫자로 확인해 주세요.');
      if (!more && Object.entries(v).some(([k, x]) => k !== 'kind' && x)) return no(f.elements.more, '선택 내용을 저장하려면 선택 정보 수집에 동의해 주세요. 원하지 않으면 칸을 비워 주세요.');
      return { p_name: name, p_info: v, p_more: more };
    };
    if (!p?.agreed_at || !p.info?.kind) { // 처음 온 회원, 회원 구분을 아직 고르지 않은 회원: 여기까지 마쳐야 가입이 끝남
      const f = $('[data-view=finish] .finish'), msg = f.querySelector('.form-msg'); fill(f); show('finish');
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const v = read(f, msg); if (!v) return;
        if (!f.elements.agree.checked) { say(msg, '가입 동의에 표시해 주세요.'); f.elements.agree.focus(); return; }
        if (await run(f.querySelector('button'), msg, () => db.rpc('save_profile', { ...v, p_agree: true }))) location.reload();
      });
      return;
    }
    const NAMES = { google: '구글', kakao: '카카오', email: '이메일', 'custom:naver': '네이버' };
    $('.me-name').textContent = p.name; $('.me-kind').textContent = p.info.kind; $('.me-mail').textContent = session.user.email || '받지 않음'; $('.me-way').textContent = ways.map((w) => NAMES[w] || w).join(', ');
    $('.me-date').textContent = new Date(p.created_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' });
    // 프로필 사진: 이 컴퓨터에서 정사각형으로 자르고 줄인 뒤에만 보냄(촬영 위치 같은 정보도 함께 빠짐)
    const face = () => { const me = { name: p.name, photo: p.photo, author: p.info.kind === '출간 작가' }; $('.me-face').replaceChildren(wwFace(me, 'mface-l')); $('.photo-off').hidden = !p.photo; try { localStorage.setItem('ww-face', JSON.stringify(me)); } catch { /* 저장소가 가득 참 */ } wwHeader(); };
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
    const nf = $('.rename'), pf = $('.repass'); fill(nf);
    nf.addEventListener('submit', async (e) => { e.preventDefault(); const msg = nf.querySelector('.form-msg'), v = read(nf, msg); if (!v) return; if (await run(nf.querySelector('button'), msg, () => db.rpc('save_profile', v))) { $('.me-name').textContent = v.p_name; $('.me-kind').textContent = v.p_info.kind; p.name = v.p_name; p.info = v.p_info; face(); say(msg, '저장했습니다.', false); } });
    pf.hidden = !(ways.includes('email') || reset);
    pf.addEventListener('submit', async (e) => { e.preventDefault(); const v = pf.elements.password.value, msg = pf.querySelector('.form-msg'); if (v.length < 8) { say(msg, '비밀번호를 8자 이상 적어 주세요.'); return; } if (await run(pf.querySelector('button'), msg, () => db.auth.updateUser({ password: v }))) { pf.reset(); say(msg, '비밀번호를 바꿨습니다.', false); } });
    show('main'); if (reset) pf.elements.password.focus();
    const { data: admin } = await db.rpc('is_admin'); $('.to-admin').hidden = admin !== true; if (admin === true) out.hidden = true;
  }
  (where === 'login' ? login() : account()).catch(() => show('fail'));
})();
