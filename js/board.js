// 자유게시판: 글 목록, 더 보기, 비밀번호로 삭제. 방문자가 쓴 글은 글자로만 화면에 넣음(textContent)
(() => {
  const board = document.querySelector('.board'), url = board.dataset.endpoint;
  if (!url) return; // 아직 연결 전: 준비 중 안내가 그대로 보임
  const list = board.querySelector('.board-list'), state = board.querySelector('.board-state'), more = board.querySelector('.board-more');
  const form = document.querySelector('.form'), done = document.querySelector('.done');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const say = (text) => { state.textContent = text; state.hidden = !text; };
  const ask = async (address, options = {}) => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
    try { return await (await fetch(address, { ...options, signal: stop.signal })).json(); } finally { clearTimeout(timer); }
  };
  let last = '', turn = 0, db = null, token = '', own = new Set();
  const post = (body) => ask(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const badge = () => el('span', 'by-author', '작가');
  // 댓글: 회원만 쓰고 누구나 읽음
  const api = async (name, body) => {
    if (db) { const r = await db.rpc(name, body); if (r.error) throw r.error; return r.data; }
    const r = await fetch(`${board.dataset.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: board.dataset.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('comments'); return r.json();
  };
  const talk = new Map();
  function drawTalk(id, list) {
    const t = talk.get(id); if (!t) return;
    t.num.textContent = list.length ? ` 댓글 ${list.length}` : ''; t.list.replaceChildren(...list.map((c) => {
      const li = el('li'), by = el('p', 'board-by', c.name); if (c.author) by.append(' ', badge()); by.append(` · ${new Date(c.created_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })}`);
      li.append(by, el('p', 'talk-text', c.body)); if (c.mine) { const b = el('button', 'forgot', '댓글 지우기'); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; try { await api('comment_remove', { p_id: c.id }); await loadTalk([id]); } catch { b.disabled = false; } }); li.append(b); } return li;
    }));
  }
  async function loadTalk(ids) { if (!ids.length || !board.dataset.url) return; const all = await api('comments_of', { p_posts: ids }); ids.forEach((id) => drawTalk(id, all.filter((c) => c.post_id === id))); }
  function talkBox(id, num) {
    const box = el('div', 'talk'), ul = el('ul'); box.append(el('h3', '', '댓글'), ul); talk.set(id, { num, list: ul });
    if (!db) { const a = el('a', 'more', '로그인하고 댓글 쓰기'); a.href = board.dataset.login; box.append(a); return box; }
    const f = el('form'), lab = el('label', '', '댓글 쓰기 (이름과 댓글이 모두에게 보입니다)'), t = el('textarea'), b = el('button', 'btn', '댓글 올리기'), m = el('p', 'err'); t.rows = 2; t.maxLength = 500; b.type = 'submit'; m.setAttribute('role', 'alert'); lab.append(t); f.append(lab, b, m); f.noValidate = true;
    f.addEventListener('submit', async (e) => { e.preventDefault(); const v = t.value.trim(); if (b.disabled) return; if (v.length < 2) { m.textContent = '두 글자 이상 적어 주세요.'; return; } if (wwPrivate.test(v)) { m.textContent = '개인정보를 지키려고 전화번호, 이메일, 주민등록번호가 있는 글은 올리지 않습니다. 지우고 다시 눌러 주세요.'; return; } b.disabled = true; m.textContent = ''; try { await api('comment_add', { p_post: id, p_body: v }); t.value = ''; await loadTalk([id]); } catch (x) { m.textContent = /links/.test(x.message) ? '인터넷 주소는 하나까지만 넣을 수 있습니다.' : /busy/.test(x.message) ? '잠시 뒤에 다시 써 주세요.' : '올리지 못했습니다. 내 정보에서 가입을 마쳤는지 확인해 주세요.'; } b.disabled = false; });
    box.append(f); return box;
  }

  function row(p) {
    const li = el('li'), box = el('details'), sum = el('summary'), body = el('div', 'board-body');
    const by = el('span', 'board-by', p.name), num = el('span', 'talk-num'); if (p.author) by.append(' ', badge()); by.append(` · ${p.when.slice(0, 16).replace(/-/g, '.')}`, num);
    sum.append(el('strong', '', p.notice ? `[공지] ${p.title}` : p.title), by);
    const form = el('form', 'board-del'), label = el('label', '', '삭제 비밀번호 '), input = el('input'), btn = el('button', '', '글 삭제'), msg = el('p', 'err');
    input.type = 'password'; input.maxLength = 20; input.required = true; input.autocomplete = 'off'; label.append(input); btn.type = 'submit'; msg.setAttribute('role', 'alert'); if (p.member) { input.required = false; label.hidden = true; }
    form.append(label, btn, msg);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); if (btn.disabled) return;
      btn.disabled = true; msg.textContent = '';
      try {
        const r = await post({ kind: 'board-delete', id: p.id, pass: input.value.trim(), ...(p.member ? { token: (await db.auth.getSession()).data.session?.access_token || 'x' } : {}) });
        if (r.ok) { await load(true); say(list.children.length ? '글을 삭제했습니다.' : '글을 삭제했습니다. 이제 올라온 글이 없습니다.'); state.focus(); return; }
        msg.textContent = r.why === 'tries' ? '여러 번 틀려서 잠시 막았습니다. 10분 뒤에 다시 해 주세요.' : r.why === 'auth' ? '로그인을 확인하지 못했습니다. 새로 고쳐 다시 해 주세요.' : r.why === 'pass' ? '비밀번호가 맞지 않습니다.' : '삭제하지 못했습니다. 잠시 뒤 다시 해 주세요.';
      } catch { msg.textContent = '삭제를 확인하지 못했습니다. 잠시 뒤 다시 해 주세요.'; }
      btn.disabled = false;
    });
    body.append(el('p', '', p.story)); body.append(talkBox(p.id, num)); if (!p.notice && (!p.member || own.has(p.id))) body.append(form); // 공지는 관리자 페이지에서만 지움
    if (p.notice) li.className = 'pinned';
    box.append(sum, body); li.append(box);
    return li;
  }

  async function load(fresh) {
    const me = ++turn; more.disabled = true;
    if (fresh) { last = ''; if (!list.children.length) say('글을 불러오는 중입니다.'); }
    try {
      const r = await ask(`${url}?board=1&before=${last}&t=${Date.now()}`);
      if (me !== turn) return;
      if (!r.ok) throw new Error('rejected');
      const rows = r.posts.map(row);
      if (fresh) list.replaceChildren(...rows); else list.append(...rows);
      loadTalk(r.posts.map((p) => p.id)).catch(() => {});
      if (r.posts.length) last = r.posts[r.posts.length - 1].id;
      list.hidden = !list.children.length; more.hidden = !r.more; more.textContent = '글 더 보기';
      say(list.children.length ? '' : '아직 올라온 글이 없습니다. 첫 글을 남겨 주세요.');
    } catch {
      if (me !== turn) return;
      say('글을 불러오지 못했습니다. 잠시 뒤 다시 해 주세요.'); more.hidden = false; more.textContent = '다시 불러오기';
    }
    more.disabled = false;
  }
  more.addEventListener('click', () => load(!last));
  const mine = async () => { if (!db) return; token = (await db.auth.getSession()).data.session?.access_token || ''; const r = await post({ kind: 'board-mine', token }).catch(() => ({})); own = new Set(r.ids || []); };
  form.addEventListener('sent', async () => { await mine(); load(true); });
  done.querySelector('button').addEventListener('click', () => { done.hidden = true; form.hidden = false; form.querySelector('input').focus(); });
  (async () => { db = (await window.wwDb?.()) || null; await Promise.all([load(true), mine().then(() => own.size && load(true))]); })();
})();
