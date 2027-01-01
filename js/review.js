// 후기: 승인된 후기를 보여 주고, 로그인한 회원은 후기를 씀. 새로 쓰거나 고친 후기는 관리자가 승인한 뒤에 보임
(() => {
  const box = document.querySelector('[data-reviews]'); if (!box || location.protocol === 'file:') return;
  const { reviews: kind, target, url, key } = box.dataset, $ = (s) => box.querySelector(s), names = JSON.parse(box.dataset.names || '{}'), f = $('form'), msg = $('.form-msg');
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const WHY = { links: '후기에는 인터넷 주소를 넣을 수 없습니다.', private: '개인정보를 지키려고 전화번호, 이메일, 주민등록번호가 있는 글은 받지 않습니다.', busy: '후기는 30개까지 쓸 수 있습니다.' };
  fetch(`${url}/rest/v1/rpc/reviews_of`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_kind: kind, p_target: target || null }) }).then((r) => (r.ok ? r.json() : Promise.reject())).then((list) => {
    if (!list.length) return; $('.review-none')?.remove();
    $('.review-list').append(...list.map((r) => { const q = el('blockquote', '', r.body), by = el('footer', '', [`${r.name || '회원'}${r.author ? ' 작가' : ''}`, target ? '' : names[r.target] || '', r.day.replace(/-/g, '.')].filter(Boolean).join(' · ')); q.append(by); return q; })); $('.review-list').hidden = false;
  }).catch(() => {});
  (async () => {
    const db = await window.wwDb?.(), ask = $('.review-login'); let mine = [];
    if (!db) { ask.hidden = false; return; }
    const { data: me } = await db.from('profiles').select('agreed_at').maybeSingle(); if (!me?.agreed_at) { ask.hidden = false; return; }
    const { data } = await db.from('reviews').select('target,body,state,note').eq('kind', kind); mine = data || []; $('.review-write').hidden = false;
    const at = () => target || f.elements.target.value, old = () => mine.find((r) => r.target === at()), show = () => { const o = old(); f.elements.body.value = o?.body || ''; msg.classList.remove('bad'); msg.textContent = !o ? '' : o.state === 'ok' ? '이미 쓰신 후기가 공개되어 있습니다. 고치면 다시 승인을 기다립니다.' : o.state === 'wait' ? '쓰신 후기가 승인을 기다리고 있습니다.' : `공개되지 않았습니다. ${o.note || '내용을 고쳐 다시 보내 주세요.'}`; };
    f.elements.target?.addEventListener('change', show); show();
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const body = f.elements.body.value.trim(), no = (x, t) => { msg.textContent = t; msg.classList.add('bad'); x.focus(); }, b = f.querySelector('[type=submit]'); if (b.disabled) return;
      if (!at()) { no(f.elements.target, '들은 교육을 골라 주세요.'); return; } if (body.length < 10) { no(f.elements.body, '열 글자 이상 적어 주세요.'); return; } if (wwPrivate.test(body)) { no(f.elements.body, WHY.private); return; } if (!f.elements.agree.checked) { no(f.elements.agree, '후기 공개에 동의해 주세요.'); return; }
      b.disabled = true; const { error } = await db.rpc('review_add', { p_kind: kind, p_target: at(), p_body: body, p_agree: true }); b.disabled = false;
      if (error) { no(f.elements.body, WHY[error.message] || '보내지 못했습니다. 잠시 뒤 다시 해 주세요.'); return; }
      mine = mine.filter((r) => r.target !== at()).concat({ target: at(), body, state: 'wait', note: '' }); msg.classList.remove('bad'); msg.textContent = '후기를 받았습니다. 출판사가 확인하고 승인하면 공개됩니다.'; f.elements.agree.checked = false;
    });
  })().catch(() => {});
})();
