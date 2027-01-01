// 댓글 상자: 자유게시판과 독서기록이 함께 씀. 누구나 읽고 회원만 씀. 글자로만 화면에 넣음(textContent)
window.wwTalk = ({ api, db, login, admin = () => false, pre = '' }) => {
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; }, boxes = new Map();
  function draw(id, list) {
    const t = boxes.get(id); if (!t) return;
    if (t.num) t.num.textContent = list.length ? ` 댓글 ${list.length}` : ''; t.list.replaceChildren(...list.map((c) => {
      const li = el('li'), by = el('p', 'board-by', c.name); if (c.author) by.append(' ', el('span', 'by-author', '작가')); by.append(` · ${new Date(c.created_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })}`);
      li.append(by, el('p', 'talk-text', c.body));
      if (c.mine || admin()) { const b = el('button', 'forgot', '댓글 지우기'); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; try { await api('comment_remove', { p_id: c.id }); await load([id]); } catch { b.disabled = false; } }); li.append(b); }
      return li;
    }));
  }
  async function load(ids) { if (!ids.length) return; const all = await api('comments_of', { p_posts: ids.map((id) => pre + id) }); ids.forEach((id) => draw(id, all.filter((c) => c.post_id === pre + id))); }
  function box(id, num) {
    const x = el('div', 'talk'), ul = el('ul'); x.append(el(pre ? 'h2' : 'h3', '', '댓글'), ul); boxes.set(id, { num, list: ul });
    if (!db()) { const a = el('a', 'more', '로그인하고 댓글 쓰기'); a.href = login; x.append(a); return x; }
    const f = el('form'), lab = el('label', '', '댓글 쓰기 (이름과 댓글이 모두에게 보입니다)'), t = el('textarea'), b = el('button', 'btn', '댓글 올리기'), m = el('p', 'err'); t.rows = 2; t.maxLength = 500; b.type = 'submit'; m.setAttribute('role', 'alert'); lab.append(t); f.append(lab, b, m); f.noValidate = true;
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const v = t.value.trim(); if (b.disabled) return; if (v.length < 2) { m.textContent = '두 글자 이상 적어 주세요.'; return; }
      if (wwPrivate.test(v)) { m.textContent = '개인정보를 지키려고 전화번호, 이메일, 주민등록번호가 있는 글은 올리지 않습니다. 지우고 다시 눌러 주세요.'; return; }
      b.disabled = true; m.textContent = '';
      try { await api('comment_add', { p_post: pre + id, p_body: v }); t.value = ''; await load([id]); } catch (err) { m.textContent = /links/.test(err.message) ? '인터넷 주소는 하나까지만 넣을 수 있습니다.' : /busy/.test(err.message) ? '잠시 뒤에 다시 써 주세요.' : '올리지 못했습니다. 내 정보에서 가입을 마쳤는지 확인해 주세요.'; }
      b.disabled = false;
    });
    x.append(f); return x;
  }
  return { box, load };
};
