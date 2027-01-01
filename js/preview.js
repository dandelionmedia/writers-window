// 책 본문 미리보기: 관리자가 올린 쪽이 있는 책에만 단추가 보임. 누르면 책을 펼치듯 넘겨 봄
(() => {
  const open = document.querySelector('[data-preview]'); if (!open || location.protocol === 'file:') return;
  const { preview: slug, url, key, title } = open.dataset, api = async (f, b) => { const r = await fetch(`${url}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw 0; return r.json(); };
  let total = 0, at = 1, box = null; const pages = new Map(), wide = matchMedia('(min-width: 900px)');
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const get = (n) => { if (!pages.has(n)) pages.set(n, api('preview_page', { p_slug: slug, p_n: n }).then((d) => { if (!/^data:image\/jpeg;base64,/.test(d || '')) throw 0; return d; }).catch((e) => { pages.delete(n); throw e; })); return pages.get(n); };
  // 넓은 화면: 첫 쪽은 혼자, 그다음부터 두 쪽씩. 좁은 화면: 한 쪽씩
  const shown = () => (!wide.matches || at === 1 ? [at] : [at - at % 2, at - at % 2 + 1].filter((n) => n <= total));
  const draw = async () => {
    const now = shown(), stage = box.querySelector('.reader-stage'), say = box.querySelector('.reader-at'); stage.dataset.n = now.join('-');
    box.querySelector('.reader-prev').disabled = now[0] <= 1; box.querySelector('.reader-next').disabled = now[now.length - 1] >= total; say.textContent = `${now.join('·')}쪽 / 전체 ${total}쪽`;
    box.querySelector('.reader-end').hidden = now[now.length - 1] < total;
    try { const src = await Promise.all(now.map(get)); if (stage.dataset.n !== now.join('-')) return; stage.replaceChildren(...src.map((s, i) => { const m = new Image(); m.src = s; m.alt = `『${title}』 미리보기 ${now[i]}쪽`; return m; })); stage.scrollTop = 0; now.concat(now[now.length - 1] + 1).filter((n) => n <= total).forEach((n) => get(n).catch(() => {})); } catch { stage.replaceChildren(el('p', '', '불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.')); }
  };
  const move = (d) => { const now = shown(), n = d > 0 ? now[now.length - 1] + 1 : now[0] - 1; if (n < 1 || n > total) return; at = n; draw(); };
  const make = () => {
    box = el('dialog', 'reader'); box.setAttribute('aria-label', `『${title}』 미리보기`);
    const btn = (c, label, path) => { const b = el('button', c); b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`; return b; };
    const x = btn('reader-x', '닫기', 'M5 5l14 14M19 5L5 19'), p = btn('reader-prev', '이전 쪽', 'M15 4l-8 8 8 8'), n = btn('reader-next', '다음 쪽', 'M9 4l8 8-8 8'), at2 = el('p', 'reader-at'), end = el('p', 'reader-end', '미리보기는 여기까지입니다. '), go = el('a', '', '구매처 보기'); at2.setAttribute('role', 'status'); go.href = '#buy'; go.addEventListener('click', () => box.close()); end.append(go);
    x.addEventListener('click', () => box.close()); p.addEventListener('click', () => move(-1)); n.addEventListener('click', () => move(1));
    box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); }); box.addEventListener('mousedown', (e) => { if (e.target === box) box.close(); });
    let sx = null; const stage = el('div', 'reader-stage'); stage.addEventListener('touchstart', (e) => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true }); stage.addEventListener('touchend', (e) => { if (sx === null) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 60) move(d < 0 ? 1 : -1); sx = null; });
    box.append(x, stage, p, n, at2, end); document.body.append(box); wide.addEventListener('change', () => box.open && draw());
  };
  open.addEventListener('click', () => { if (!box) make(); at = 1; box.showModal(); draw(); });
  api('preview_count', { p_slug: slug }).then((n) => { total = n; if (n > 0) { open.textContent = `본문 미리보기 (${n}쪽)`; open.hidden = false; } }).catch(() => {});
})();
