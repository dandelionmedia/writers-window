// 출판 준비 진단: 답은 이 화면에서만 쓰고 어디에도 보내거나 저장하지 않음. 상담 신청을 누르면 결과를 상담 양식에 옮겨 적음
(() => {
  const box = document.querySelector('.check'), steps = [...box.querySelectorAll('fieldset')], out = box.querySelector('.check-result'), form = box.querySelector('form'), R = JSON.parse(box.dataset.results), $ = (s) => box.querySelector(s);
  const prev = $('.check-prev'), bar = $('.check-bar i'), where = $('.check-at'); let at = 0;
  const v = (n) => form.elements[n].value, text = (n) => form.querySelector(`[name=${n}]:checked`)?.nextElementSibling.textContent || '';
  const draw = (focus) => { steps.forEach((s, i) => { s.hidden = i !== at; }); prev.hidden = !at; bar.style.width = `${at / steps.length * 100}%`; where.textContent = `질문 ${at + 1} / ${steps.length}`; if (focus) (steps[at].querySelector(':checked') || steps[at].querySelector('input')).focus({ preventScroll: true }); };
  const result = () => {
    // 원고가 어디까지 왔는지가 단계를 정하고, 나머지 답은 먼저 할 일을 고름
    const r = R.stages[v('draft')], todo = [...r.todo]; if (v('topic') === 'no' && v('draft') !== 'done') todo.unshift(R.add.topic); if (v('reader') === 'no') todo.push(R.add.reader); if (v('check') === 'no' && v('draft') !== 'none') todo.push(R.add.check); if (v('goal') !== 'unsure') todo.push(R.goal[v('goal')]);
    $('.check-stage').textContent = r.name; $('.check-text').textContent = r.text; $('.check-todo').replaceChildren(...todo.slice(0, 5).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    const want = v('help'), pick = want === 'learn' && v('draft') !== 'done' ? 'learn' : v('draft') === 'done' ? 'submit' : 'consult'; box.querySelectorAll('[data-to]').forEach((a) => { a.hidden = a.dataset.to !== pick && !(a.dataset.to === 'consult' && pick === 'submit') && !(a.dataset.to === 'consult' && pick === 'learn'); a.classList.toggle('btn-main', a.dataset.to === pick); });
    try { sessionStorage.setItem('ww-check', JSON.stringify({ stage: { none: '아이디어만 있음', some: '쓰는 중', most: '쓰는 중', done: '원고 완성' }[v('draft')], topic: { ebook: '전자책 출판', paper: '종이책 출판' }[v('goal')] || '', story: `[출판 준비 진단 결과: ${r.name}]\n${steps.map((s) => `- ${s.querySelector('legend').textContent.trim()} ${text(s.dataset.q)}`).join('\n')}\n\n쓰고 싶은 이야기: ` })); } catch { /* 옮겨 적지 않음 */ }
    form.hidden = true; out.hidden = false; $('.check-top').hidden = true; out.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); window.wwGo?.('check', 'sent');
  };
  const next = () => { if (!steps[at].querySelector(':checked')) { $('.check-msg').textContent = '하나를 골라 주세요.'; return; } $('.check-msg').textContent = ''; window.wwGo?.('check', 'start'); if (at === steps.length - 1) result(); else { at++; draw(true); } };
  form.addEventListener('submit', (e) => { e.preventDefault(); next(); });
  form.addEventListener('change', () => { $('.check-msg').textContent = ''; });
  prev.addEventListener('click', () => { at--; draw(true); });
  $('.check-again').addEventListener('click', () => { form.reset(); at = 0; form.hidden = false; out.hidden = true; $('.check-top').hidden = false; draw(true); });
  form.hidden = false; $('.check-top').hidden = false; draw();
})();
