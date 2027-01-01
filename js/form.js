// 신청 양식: 빠진 항목 안내, 중복 접수 방지, 전송
const form = document.querySelector('.form'), endpoint = form.dataset.endpoint, email = form.dataset.email;
const btn = form.querySelector('[type=submit]'), msg = form.querySelector('.form-msg'), done = document.querySelector('.done');
const fields = [...form.querySelectorAll('.field')];
const inputs = (f) => [...f.querySelectorAll('input, select, textarea')];
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
let id = newId(), sending = false;
const WHY = { private: '개인정보를 지키려고 전화번호, 이메일, 주민등록번호가 있는 글은 올리지 않습니다. 지우고 다시 눌러 주세요.', auth: '로그인이 끝났습니다. 새로 고쳐 다시 로그인해 주세요.', links: '인터넷 주소는 한 글에 2개까지만 넣을 수 있습니다.', busy: '지금 글이 많이 올라오고 있습니다. 10분 뒤에 다시 눌러 주세요.' };

// 교육 과정에서 넘어오면 그 과정을 골라 둠
const want = new URLSearchParams(location.search).get('course'), course = form.elements.course;
if (want && course && [...course.options].some((o) => o.value === want)) course.value = want;
const named = new URLSearchParams(location.search).get('name'); // 관리자가 올린 모집 중인 과정
if (named && course) { const o = new Option(named.slice(0, 100), 'live'); course.add(o, 1); course.value = 'live'; }

// 출판 준비 진단을 마치고 오면 결과를 상담 양식에 옮겨 적음
if (form.dataset.kind === 'contact') try {
  const c = JSON.parse(sessionStorage.getItem('ww-check') || 'null');
  if (c && new URLSearchParams(location.search).has('check')) { form.elements.stage.value = c.stage; form.elements.story.value = c.story; form.querySelectorAll('[name=topic]').forEach((x) => { if (x.value === c.topic) x.checked = true; }); }
} catch { /* 빈 양식으로 시작 */ }

// 로그인한 회원: 게시판은 비밀번호 없이 쓰고, 신청은 내 정보에서 진행 상황을 볼 수 있음
let member = null, me = null;
const ready = (async () => {
  const db = await window.wwDb?.(); if (!db) return;
  const { data } = await db.from('profiles').select('name,agreed_at').maybeSingle(); if (!data?.agreed_at) return;
  member = db; me = data; const n = form.elements.name; if (!n.value) n.value = data.name;
  if (form.dataset.kind === 'board') { n.readOnly = true; const p = form.elements.pass; p.required = false; p.closest('.field').hidden = true; }
  const t = document.querySelector('.as-member'); if (t) t.hidden = false;
})().catch(() => {});

function wrong(f) {
  const el = inputs(f)[0], v = el.value.trim(), kind = f.dataset.k;
  if (kind === 'check' || !el.required) return '';
  if (kind === 'agree') return el.checked ? '' : f.dataset.e;
  if (!v || v.length < Number(f.dataset.min || 1)) return f.dataset.e;
  if (kind === 'contact') {
    const mail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), phone = /^[\d\s()+-]+$/.test(v) && /^\d{9,13}$/.test(v.replace(/\D/g, ''));
    if (!mail && !phone) return '이메일이나 전화번호 형식을 확인해 주세요.';
  }
  return '';
}
function check(f) {
  const text = wrong(f); f.querySelector('.err').textContent = text;
  inputs(f).forEach((el) => (text ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'))); return !text;
}
if (form.dataset.kind !== 'board') form.addEventListener('input', () => window.wwGo?.(form.dataset.kind, 'start'), { once: true });
form.addEventListener('input', (e) => { const f = e.target.closest('.field'); if (f?.querySelector('.err').textContent) check(f); if (!sending) tell(''); });
const tell = (text, bad) => { msg.textContent = text; msg.classList.toggle('bad', Boolean(bad)); };

function answers() {
  const data = { kind: form.dataset.kind, id, website: form.elements.website.value };
  fields.forEach((f) => {
    const name = f.dataset.n, list = inputs(f);
    if (f.dataset.k === 'check') data[name] = list.filter((x) => x.checked).map((x) => x.value).join(', ');
    else if (f.dataset.k === 'agree') data[name] = list[0].checked;
    else if (name === 'course') data[name] = list[0].selectedOptions[0].textContent;
    else data[name] = list[0].value.trim();
  });
  return data;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (sending) return;
  const bad = fields.filter((f) => !check(f));
  if (bad.length) { tell(`확인이 필요한 항목이 ${bad.length}개 있습니다.`, true); inputs(bad[0])[0].focus(); return; }
  if (!endpoint && form.dataset.kind === 'board') { tell('빠진 항목은 없습니다. 다만 게시판을 준비하고 있어 글은 올라가지 않았습니다.'); return; }
  if (!endpoint) { tell(`빠진 항목은 없습니다. 다만 온라인 접수를 준비하고 있어 신청은 전송되지 않았습니다.${email ? ` 급한 문의는 ${email} 로 보내 주세요.` : ''}`); return; }
  if (form.dataset.kind === 'board' && wwPrivate.test(['name', 'title', 'story'].map((n) => form.elements[n].value).join('\n'))) { tell(WHY.private, true); return; }
  sending = true; btn.disabled = true; btn.textContent = '보내는 중'; tell(''); await ready;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
  try {
    const res = await fetch(endpoint, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...answers(), ...(member && form.dataset.kind === 'board' ? { token: (await member.auth.getSession()).data.session?.access_token || 'x' } : {}) }) });
    const r = await res.json();
    if (!r.ok) throw Object.assign(new Error('rejected'), { why: WHY[r.why] });
    if (member && form.dataset.kind !== 'board') { const a = answers(); await member.rpc('request_add', { p_id: id, p_kind: form.dataset.kind, p_title: a.title || a.course || '출판 상담' }).then(() => {}, () => {}); }
    if (form.dataset.kind !== 'board') { window.wwGo?.(form.dataset.kind, 'sent'); try { sessionStorage.removeItem('ww-check'); } catch { /* 없음 */ } }
    form.reset(); if (me) form.elements.name.value = me.name; form.dispatchEvent(new Event('sent')); id = newId(); form.hidden = true; done.hidden = false; done.focus(); done.scrollIntoView({ block: 'center' });
  } catch (err) {
    // 같은 접수 번호로 다시 보내므로 두 번 눌러도 한 건만 저장됨
    tell(err.why || `전송을 확인하지 못했습니다. 적은 내용은 그대로 있으니 다시 눌러 주세요.${email ? ` 계속 안 되면 ${email} 로 보내 주세요.` : ''}`, true);
  }
  clearTimeout(timer); sending = false; btn.disabled = false; btn.textContent = msg.textContent ? '다시 보내기' : form.dataset.button;
});
