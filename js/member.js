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
    const { data: p, error } = await db.from('profiles').select('name,agreed_at,created_at').maybeSingle();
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
    if (!p?.agreed_at) { // 구글, 카카오, 네이버로 처음 온 회원: 동의를 받아야 가입이 끝남
      const f = $('[data-view=finish] .finish'), msg = f.querySelector('.form-msg'); f.elements.name.value = p?.name || ''; show('finish');
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const name = f.elements.name.value.trim();
        if (!name) { say(msg, '이름이나 별명을 적어 주세요.'); return; } if (!f.elements.agree.checked) { say(msg, '가입 동의에 표시해 주세요.'); return; }
        if (await run(f.querySelector('button'), msg, () => db.rpc('save_profile', { p_name: name, p_agree: true }))) location.reload();
      });
      return;
    }
    const NAMES = { google: '구글', kakao: '카카오', email: '이메일', 'custom:naver': '네이버' };
    $('.me-name').textContent = p.name; $('.me-mail').textContent = session.user.email || '받지 않음'; $('.me-way').textContent = ways.map((w) => NAMES[w] || w).join(', ');
    $('.me-date').textContent = new Date(p.created_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' });
    const nf = $('.rename'), pf = $('.repass'); nf.elements.name.value = p.name;
    nf.addEventListener('submit', async (e) => { e.preventDefault(); const name = nf.elements.name.value.trim(), msg = nf.querySelector('.form-msg'); if (!name) { say(msg, '이름이나 별명을 적어 주세요.'); return; } if (await run(nf.querySelector('button'), msg, () => db.rpc('save_profile', { p_name: name }))) { $('.me-name').textContent = name; say(msg, '저장했습니다.', false); } });
    pf.hidden = !(ways.includes('email') || reset);
    pf.addEventListener('submit', async (e) => { e.preventDefault(); const v = pf.elements.password.value, msg = pf.querySelector('.form-msg'); if (v.length < 8) { say(msg, '비밀번호를 8자 이상 적어 주세요.'); return; } if (await run(pf.querySelector('button'), msg, () => db.auth.updateUser({ password: v }))) { pf.reset(); say(msg, '비밀번호를 바꿨습니다.', false); } });
    show('main'); if (reset) pf.elements.password.focus();
    const { data: admin } = await db.rpc('is_admin'); $('.to-admin').hidden = admin !== true; if (admin === true) out.hidden = true;
  }
  (where === 'login' ? login() : account()).catch(() => show('fail'));
})();
