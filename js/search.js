// 통합 검색: 미리 만든 찾아보기 파일과 관리자가 새로 쓴 글의 제목에서 찾음. 찾은 말은 어디에도 보내지 않음
(() => {
  const box = document.querySelector('[data-search]'), q = box.querySelector('input'), list = box.querySelector('.search-list'), say = box.querySelector('.search-say'), kinds = box.querySelector('.filters'), more = box.querySelector('.search-more'), root = box.dataset.root;
  const flat = (s) => s.toLowerCase().normalize('NFC'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  let all = null, kind = '', size = 20, found = [];
  const load = async () => {
    const r = await fetch(box.dataset.search); if (!r.ok) throw 0; all = (await r.json()).map(([p, t, k, x]) => ({ p: root + p, id: p, t, k, x }));
    const live = async (b, k, old, view) => { const a = await fetch(`${box.dataset.url}/rest/v1/rpc/board_list`, { method: 'POST', headers: { apikey: box.dataset.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_board: b }) }); if (!a.ok) return; for (const p of (await a.json()).posts) { const i = all.findIndex((x) => x.id === old + p.id + '/'); if (p.removed) { if (i >= 0) all.splice(i, 1); } else if (i >= 0) all[i].t = p.title; else all.push({ p: `${root}${view}?id=${p.id}`, id: p.id, t: p.title, k, x: p.book ? `『${p.book}』` : '' }); } };
    if (box.dataset.url && location.protocol !== 'file:') await Promise.allSettled([live('log', '독서기록', 'challenge/log/', 'challenge/log/view/'), live('notice', '공지사항', 'community/', 'community/notice/view/')]);
  };
  const mark = (s, words) => { const f = document.createDocumentFragment(), low = flat(s); let i = 0; while (i < s.length) { let at = -1, w = ''; for (const x of words) { const n = low.indexOf(x, i); if (n >= 0 && (at < 0 || n < at)) { at = n; w = x; } } if (at < 0) break; f.append(s.slice(i, at), el('mark', '', s.slice(at, at + w.length))); i = at + w.length; } f.append(s.slice(i)); return f; };
  const draw = () => {
    const words = flat(q.value).split(/\s+/).filter(Boolean), rows = found.filter((x) => !kind || x.k === kind);
    const n = {}; found.forEach((x) => { n[x.k] = (n[x.k] || 0) + 1; }); kinds.hidden = Object.keys(n).length < 2; kinds.replaceChildren(...['', ...Object.keys(n)].map((k) => { const b = el('button', '', k ? `${k} ${n[k]}` : `전체 ${found.length}`); b.type = 'button'; b.setAttribute('aria-pressed', String(k === kind)); b.addEventListener('click', () => { kind = k; size = 20; draw(); kinds.querySelector('[aria-pressed=true]').focus(); }); return b; }));
    list.replaceChildren(...rows.slice(0, size).map((x) => { const li = el('li'), a = el('a'), at = Math.max(0, Math.min(...words.map((w) => flat(x.x).indexOf(w)).filter((i) => i >= 0).concat(9999))), from = at === 9999 ? 0 : Math.max(0, at - 30); a.href = x.p; const t = el('strong'); t.append(mark(x.t, words)); a.append(el('span', 'post-type', x.k), t); if (x.x) { const s = el('span', 'post-sum'); s.append(from ? '…' : '', mark(x.x.slice(from, from + 130), words), x.x.length > from + 130 ? '…' : ''); a.append(s); } li.append(a); return li; }));
    more.hidden = rows.length <= size; list.hidden = !rows.length; say.textContent = !words.length ? '책 제목, 작가 이름, 궁금한 말을 적어 보세요.' : found.length ? `‘${q.value.trim()}’에 대해 ${found.length}건을 찾았습니다.` : `‘${q.value.trim()}’에 맞는 내용이 없습니다. 더 짧은 말로 찾아보세요.`;
  };
  const find = async () => {
    const words = flat(q.value).split(/\s+/).filter(Boolean); kind = ''; size = 20; history.replaceState(null, '', words.length ? `?q=${encodeURIComponent(q.value.trim())}` : location.pathname);
    if (!words.length) { found = []; draw(); return; }
    try { if (!all) { say.textContent = '찾는 중입니다.'; await (find.wait ||= load()); } } catch { find.wait = null; all = null; say.textContent = '불러오지 못했습니다. 잠시 뒤 다시 찾아 주세요.'; return; }
    const bare = (s) => flat(s).replace(/\s/g, ''), score = (x) => { let n = 0; const t = flat(x.t), b = flat(x.x), t2 = bare(x.t); for (const w of words) { if (t.includes(w) || t2.includes(w)) n += 10; else if (b.includes(w)) n += 1; else return 0; } return n + ({ 책: 3, 작가: 2, 안내: 1 }[x.k] || 0); };
    found = all.map((x) => [score(x), x]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).map((x) => x[1]); draw();
  };
  let t = 0; box.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(t); find(); }); q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(find, 250); }); more.addEventListener('click', () => { size += 20; draw(); });
  q.value = (new URLSearchParams(location.search).get('q') || '').slice(0, 60); if (q.value) find(); else { draw(); q.focus({ preventScroll: true }); }
})();
