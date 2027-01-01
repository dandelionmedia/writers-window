// 독서기록과 공지사항: 관리자가 새로 쓰거나 고치거나 지운 글을 화면에 반영. 관리자인지는 서버(Supabase)가 검사하고 이 파일은 화면만 바꿈
(() => {
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const box = document.querySelector('[data-board]'); if (!box || location.protocol === 'file:') return;
  const { board, url, key, home, img } = box.dataset; let db = null, admin = false;
  const api = async (name, body, open) => {
    if (db && !open) { const r = await db.rpc(name, body); if (r.error) throw r.error; return r.data; }
    const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(name); return r.json();
  };
  const who = (async () => { db = await wwDb(); if (db) admin = (await db.rpc('is_admin')).data === true; return admin; })().catch(() => false);
  const at = (id) => new URL(/^w-/.test(id) ? `${box.dataset.view}?id=${id}` : `${home}${id}/`, location.href).href;
  const dayText = (d) => { const [y, m, n] = d.split('-').map(Number); return `${y}년 ${m}월 ${n}일`; };
  const time = (d, text) => { const t = el('time', '', text); t.dateTime = d; return t; };
  // 본문: 글자, {img:[파일, 가로, 세로]들}, {pic:번호, w, h}, {video:주소}
  const words = (x, text) => text.split('\n').forEach((line, i) => {
    if (i) x.append(el('br')); let from = 0;
    for (const m of line.matchAll(/https:\/\/[^\s<]+/g)) { const a = el('a', '', m[0]); a.href = m[0]; a.target = '_blank'; a.rel = 'noopener'; x.append(line.slice(from, m.index), a); from = m.index + m[0].length; } x.append(line.slice(from));
  });
  const render = (body, pics, title) => {
    const out = document.createDocumentFragment(); let ul = null, n = 0;
    for (const b of body) {
      if (typeof b?.html === 'string') { ul = null; if (window.wwHtml) out.append(wwHtml(b.html, pics)); continue; }
      const li = typeof b === 'string' && b.startsWith('- '); if (!li) ul = null;
      if (li) { if (!ul) out.append(ul = el('ul')); const x = el('li'); words(x, b.slice(2)); ul.append(x); } else if (typeof b === 'string') {
        const m = b.match(/^(##|###) /), x = el(m ? `h${m[1].length}` : 'p'); words(x, m ? b.slice(m[0].length) : b); out.append(x);
      } else if (b.video && /^https:\/\/(www\.youtube\.com|youtu\.be)\//.test(b.video)) { const p = el('p'), a = el('a', 'btn', '유튜브에서 영상 보기'); a.href = b.video; a.target = '_blank'; a.rel = 'noopener'; p.append(a); out.append(p); } else {
        const d = el('div', b.scan ? 'log-scan' : 'log-pic');
        for (const x of b.pic ? [[b.pic, b.w, b.h]] : b.img || []) {
          const src = b.pic ? pics.get(b.pic) : /^[\w-]+\.webp$/.test(x[0]) ? img + x[0] : ''; if (!src) continue;
          const i = new Image(x[1], x[2]); i.src = src; i.alt = `${title} ${++n}번째 그림`; i.decoding = 'async'; if (n > 1 && !b.pic) i.loading = 'lazy';
          if (b.pic) d.append(i); else { const a = el('a'); a.href = src; a.target = '_blank'; a.rel = 'noopener'; a.append(i); d.append(a); }
        }
        out.append(d);
      }
    }
    return out;
  };
  const picsOf = async (id, body) => new Map(body.some((b) => b?.pic || /data-pic=/.test(b?.html || '')) ? (await api('board_pics_of', { p_board: board, p_id: id }, true)).map((x) => [x.id, x.data]) : []);
  // 두 번 눌러야 실행되는 버튼
  const twice = (text, sure, job) => {
    const b = el('button', 'btn', text); b.type = 'button'; let on = false;
    b.addEventListener('click', async () => { if (!on) { on = true; b.textContent = sure; setTimeout(() => { if (!b.disabled) { on = false; b.textContent = text; } }, 5000); return; } b.disabled = true; try { await job(); } catch { b.disabled = false; on = false; b.textContent = '하지 못했습니다. 다시 누르기'; } }); return b;
  };
  window.wwPosts = { el, box, board, api, who, at, render, picsOf, twice, isAdmin: () => admin };

  // ---------- 목록 ----------
  const rows = box.querySelector('[data-rows]');
  const row = (p) => {
    const li = el('li'), a = el('a'); a.href = at(p.id);
    if (board === 'log') { const i = p.thumb ? new Image(84, 84) : el('span', 'log-noimg', '글'); if (p.thumb) { i.src = p.thumb; i.alt = ''; } else i.setAttribute('aria-hidden', 'true'); a.append(el('span', 'log-no'), i, el('strong', '', p.title), el('span', 'log-book', p.book ? `『${p.book}』` : '독서 방법'), time(p.day, p.day.replace(/-/g, '.'))); } else a.append(el('span', 'post-type', '공지사항'), el('strong', '', p.title), time(p.day, dayText(p.day)));
    li.append(a); return li;
  };
  async function drawList() {
    const open = api('board_list', { p_board: board }, true), boss = await who, { posts, talks } = boss ? await api('board_list', { p_board: board }) : await open;
    const links = [...document.querySelectorAll('.log-books li a, .log-tips li a')];
    for (const p of posts) {
      let li = rows.querySelector(`[data-id="${p.id}"]`); const side = links.find((a) => a.pathname === new URL(at(p.id)).pathname);
      if (p.removed) { if (side) side.closest('li').remove(); if (!boss) li?.remove(); else if (li) { li.classList.add('is-removed'); li.querySelector('strong').prepend('[삭제한 글] '); } continue; }
      if (side) side.textContent = p.title;
      if (li) { li.querySelector('strong').textContent = p.title; li.querySelector('.post-sum')?.remove(); const t = li.querySelector('time'); t.dateTime = p.day; t.textContent = board === 'log' ? p.day.replace(/-/g, '.') : dayText(p.day); const b = li.querySelector('.log-book'); if (b) b.textContent = p.book ? `『${p.book}』` : '독서 방법'; } else {
        li = row(p); li.dataset.id = p.id; rows.append(li);
        const d = p.book && [...document.querySelectorAll('.log-books details')].find((x) => x.querySelector('strong').textContent === p.book); if (d) { const x = el('li'), a = el('a', '', p.title); a.href = at(p.id); x.append(a); d.querySelector('ul').append(x); }
      }
      li.dataset.year = p.day.slice(0, 4);
    }
    const all = [...rows.children].map((li, i) => [li, li.querySelector('time').dateTime, i]).sort((a, b) => b[1].localeCompare(a[1]) || (/^w-/.test(b[0].dataset.id) - /^w-/.test(a[0].dataset.id)) || a[2] - b[2]).map((x) => x[0]); rows.append(...all);
    all.forEach((li, i) => { const n = li.querySelector('.log-no'), c = talks[li.dataset.id]; if (n) n.textContent = all.length - i; if (c) li.querySelector('strong').append(el('span', 'log-talk', ` [댓글 ${c}]`)); });
    const none = box.querySelector('[data-rows-none]'); if (none) none.hidden = all.length > 0; rows.hidden = !all.length;
    box.querySelector('.board-write').hidden = !boss; rows.dispatchEvent(new Event('changed'));
  }
  if (rows) drawList().catch(() => {});

  // ---------- 글 하나 ----------
  const body = box.querySelector('.post-body'); if (!body) return;
  (async () => {
    const id = box.dataset.post || new URLSearchParams(location.search).get('id') || '', h1 = box.querySelector('h1'), gone = (t) => { h1.textContent = t; box.querySelector('.log-meta').replaceChildren(); body.replaceChildren(); box.querySelector('.log-tip')?.remove(); };
    if (!box.dataset.post && !/^w-[0-9a-f]{12}$/.test(id)) { gone('글을 찾지 못했습니다.'); return; }
    let p = null; try { p = await api('board_post', { p_board: board, p_id: id }, true); if (p && !p.removed && !Array.isArray(p.body)) throw 0; } catch { if (!box.dataset.post) gone('글을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'); return; }
    if (p?.removed || (!p && !box.dataset.post)) gone('삭제된 글입니다.'); else if (p) {
      const pics = await picsOf(id, p.body); h1.textContent = p.title; document.title = `${p.title} - 작가의 창 출판사`;
      box.querySelector('.log-meta').replaceChildren(...(p.book ? [el('span', '', `『${p.book}』`)] : []), time(p.day, dayText(p.day))); body.replaceChildren(render(p.body, pics, p.title)); body.closest('.article').classList.toggle('has-html', p.body.some((b) => b?.html));
    }
    const boss = await who, dead = p?.removed || (!p && !box.dataset.post);
    if (boss && (!dead || box.dataset.post)) {
      const bar = el('div', 'post-admin'); bar.append(el('span', '', '관리자'));
      if (dead) bar.append(twice('글 되돌리기', '한 번 더 누르면 다시 보입니다', async () => { await api('admin_board_back', { p_board: board, p_id: id }); location.reload(); })); else {
        const a = el('a', 'btn', '수정'); a.href = new URL(`${box.dataset.write}?id=${id}`, location.href).href;
        bar.append(a, twice('삭제', /^w-/.test(id) ? '한 번 더 누르면 완전히 삭제됩니다' : '한 번 더 누르면 삭제됩니다', async () => { await api('admin_board_remove', { p_board: board, p_id: id }); location.href = new URL(box.dataset.back, location.href).href; }));
      }
      box.querySelector('header').append(bar);
    }
    if (!dead && box.dataset.login) { const talk = wwTalk({ api, db: () => db, login: box.dataset.login, admin: () => admin, pre: 'log-' }); box.querySelector('.post-talk').append(talk.box(id)); talk.load([id]).catch(() => {}); }
  })();
})();
