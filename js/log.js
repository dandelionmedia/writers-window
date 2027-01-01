// 독서기록 게시판: 검색, 연도별 보기, 쪽 나누기. 자바스크립트가 꺼져 있으면 전체 목록이 그대로 보임
(() => {
  const list = document.querySelector('[data-log]'); if (!list) return;
  const SIZE = 15, tool = document.querySelector('.log-tool'), q = tool.querySelector('input'), year = tool.querySelector('select');
  const count = document.querySelector('.log-count'), none = document.querySelector('.log-none'), nav = document.querySelector('.log-pages');
  const flat = (s) => s.toLowerCase().replace(/[\s"'“”‘’『』]/g, '');
  let rows, text; const read = () => { rows = [...list.children]; text = rows.map((r) => flat(r.textContent)); }; read();
  const first = new URLSearchParams(location.search); let page = Math.max(1, parseInt(first.get('page'), 10) || 1);
  q.value = (first.get('q') || '').slice(0, 40); if ([...year.options].some((o) => o.value === first.get('year'))) year.value = first.get('year');
  const button = (n, label, on) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    if (on) b.setAttribute('aria-current', 'page'); else b.addEventListener('click', () => { page = n; draw(true); });
    if (label === n) b.setAttribute('aria-label', `${n}쪽`); return b;
  };
  function draw(move) {
    const key = flat(q.value), hit = rows.filter((r, i) => (!year.value || r.dataset.year === year.value) && text[i].includes(key)), last = Math.max(1, Math.ceil(hit.length / SIZE));
    page = Math.min(page, last); const show = new Set(hit.slice((page - 1) * SIZE, page * SIZE)); rows.forEach((r) => { r.hidden = !show.has(r); });
    count.textContent = key || year.value ? `찾은 글 ${hit.length}편` : `전체 ${hit.length}편`; none.hidden = hit.length > 0; list.hidden = !hit.length;
    const from = Math.max(1, Math.min(page - 2, last - 4)), to = Math.min(last, from + 4), b = [];
    if (from > 1) b.push(button(1, '처음')); if (page > 1) b.push(button(page - 1, '이전'));
    for (let n = from; n <= to; n++) b.push(button(n, n, n === page));
    if (page < last) b.push(button(page + 1, '다음')); if (to < last) b.push(button(last, '마지막'));
    nav.replaceChildren(...b); nav.hidden = last < 2;
    const p = new URLSearchParams(); if (q.value.trim()) p.set('q', q.value.trim()); if (year.value) p.set('year', year.value); if (page > 1) p.set('page', page);
    history.replaceState(null, '', location.pathname + (p.size ? `?${p}` : '') + (move ? '' : location.hash));
    if (move) { const top = document.getElementById('board'); top.scrollIntoView(); top.focus({ preventScroll: true }); }
  }
  tool.hidden = false; tool.addEventListener('submit', (e) => { e.preventDefault(); page = 1; draw(); });
  q.addEventListener('input', () => { page = 1; draw(); }); year.addEventListener('change', () => { page = 1; draw(); }); draw();
  list.addEventListener('changed', () => { read(); draw(); }); // 관리자가 쓰거나 지운 글이 반영된 뒤
})();
