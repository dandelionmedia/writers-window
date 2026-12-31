// 상담 양식: 빠진 항목 안내, 중복 접수 방지, 전송
const cfg = window.CONTACT_CONFIG || {};
document.querySelectorAll('[data-email]').forEach((el) => {
  if (!cfg.email) return;
  const a = document.createElement('a'); a.href = `mailto:${cfg.email}`; a.textContent = cfg.email; el.replaceChildren(a);
});

const form = document.querySelector('.contact-form');
if (form) {
  const btn = form.querySelector('[type=submit]'), msg = form.querySelector('.form-msg'), done = document.querySelector('.done');
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  let id = newId(), sending = false;

  // 게임에서 지은 제목, 클래스 알림 신청을 이어받음
  const q = new URLSearchParams(location.search), title = (q.get('title') || '').trim().slice(0, 30);
  if (title) form.story.value = `가제: ${title}\n`;
  if (q.get('topic') === 'class') { form.querySelector('[name=topic][value="클래스"]').checked = true; }

  const RULES = {
    name: () => form.name_.value.trim() ? '' : '이름을 적어 주세요.',
    contact: () => {
      const v = form.contact.value.trim();
      if (!v) return '연락받을 이메일이나 전화번호를 적어 주세요.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || (/^[\d\s()+-]+$/.test(v) && /^\d{9,13}$/.test(v.replace(/\D/g, ''))) ? '' : '이메일이나 전화번호 형식을 확인해 주세요.';
    },
    stage: () => form.stage.value ? '' : '지금 단계를 골라 주세요.',
    story: () => form.story.value.trim().length >= 5 ? '' : '쓰고 싶은 이야기를 한 문장 이상 적어 주세요.',
    agree: () => form.agree.checked ? '' : '개인정보 수집에 동의해야 신청할 수 있습니다.',
  };
  const inputs = (k) => form.querySelectorAll(`[data-f="${k}"]`);
  function check(k) {
    const text = RULES[k](); document.getElementById(`err-${k}`).textContent = text;
    inputs(k).forEach((el) => (text ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'))); return !text;
  }
  form.addEventListener('input', (e) => { const k = e.target.dataset.f; if (k && document.getElementById(`err-${k}`).textContent) check(k); });
  const tell = (text, bad) => { msg.textContent = text; msg.classList.toggle('bad', Boolean(bad)); };

  if (cfg.endpoint) document.querySelector('.form-off').hidden = true;
  else { btn.disabled = true; btn.textContent = '접수 준비 중'; }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending || !cfg.endpoint) return;
    const bad = Object.keys(RULES).filter((k) => !check(k));
    if (bad.length) { tell(''); inputs(bad[0])[0].focus(); return; }
    sending = true; btn.disabled = true; btn.textContent = '보내는 중'; tell('');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ id, name: form.name_.value.trim(), contact: form.contact.value.trim(), stage: form.stage.value, story: form.story.value.trim(),
          topic: [...form.querySelectorAll('[name=topic]:checked')].map((x) => x.value).join(', '), agree: form.agree.checked, website: form.website.value }),
      });
      if (!(await res.json()).ok) throw new Error('rejected');
      form.reset(); id = newId(); form.hidden = true; done.hidden = false; done.focus(); done.scrollIntoView({ block: 'center' });
    } catch {
      // 같은 접수 번호로 다시 보내므로 두 번 눌러도 한 건만 저장됨
      tell(`전송을 확인하지 못했습니다. 적은 내용은 그대로 있으니 다시 눌러 주세요.${cfg.email ? ` 계속 안 되면 ${cfg.email} 로 보내 주세요.` : ''}`, true);
    }
    clearTimeout(timer); sending = false; btn.disabled = false; btn.textContent = msg.textContent ? '다시 보내기' : '상담 신청하기';
  });
}
