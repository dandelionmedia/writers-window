// 내 정보의 회원 기능: 신청 내역, 관심 도서, 실행독서 기록, 회원 자료, 내 댓글. 모두 본인 것만 서버가 보내 줌
window.wwMy = async (db) => {
  const box = document.querySelector('.my'); if (!box) return;
  const $ = (s) => box.querySelector(s), el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const say = (m, t, bad) => { m.textContent = t; m.classList.toggle('bad', !!bad); };
  const day = (t) => new Date(t).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium' });
  const fill = (root, items, none) => root.replaceChildren(...(items.length ? items : [el('li', 'none', none)]));
  const KIND = { contact: '출판 상담', submit: '원고 투고', apply: '교육 신청' }, root = location.href.split(/[?#]/)[0].replace(/account\/(index\.html)?$/, '');
  box.hidden = false;
  const part = (sel, job) => job().catch(() => { const p = $(sel); p.replaceChildren(el('li', 'none', '불러오지 못했습니다. 새로 고쳐 주세요.')); });

  part('.my-requests', async () => {
    const { data, error } = await db.from('requests').select('id,kind,title,status,note,created_at').order('created_at', { ascending: false }); if (error) throw error;
    fill($('.my-requests'), data.map((r) => {
      const li = el('li'), top = el('p'), now = ['접수', '검토 중', '답변 완료'].indexOf(r.status); top.append(el('strong', '', r.title), el('span', 'my-sub', `${KIND[r.kind]} · ${day(r.created_at)}`)); li.append(top);
      if (now < 0) li.append(el('span', 'soon', r.status)); else { const ol = el('ol', 'track'); ['접수', '검토 중', '답변 완료'].forEach((t, i) => { const x = el('li', i <= now ? 'on' : '', t); if (i === now) x.setAttribute('aria-current', 'step'); ol.append(x); }); li.append(ol); }
      if (r.note) li.append(el('p', 'my-note', `출판사 안내: ${r.note}`)); return li;
    }), '로그인한 상태로 상담, 투고, 교육을 신청하면 진행 상황이 여기에 나옵니다.');
  });

  part('.my-books-liked', async () => {
    const all = JSON.parse(box.dataset.books), { data, error } = await db.from('favorites').select('slug').order('created_at', { ascending: false }); if (error) throw error;
    fill($('.my-books-liked'), data.filter((f) => all[f.slug]).map((f) => { const li = el('li'), a = el('a', 'more', `『${all[f.slug]}』`); a.href = `${root}books/${f.slug}/`; li.append(a); return li; }), '도서 상세 페이지에서 ‘관심 도서에 담기’를 누르면 여기에 모입니다.');
  });

  // ---------- 실행독서 기록 ----------
  const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), shift = (m, n) => { const [y, k] = m.split('-').map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };
  const oldest = new Date(Date.parse(TODAY) - 31 * 864e5).toISOString().slice(0, 10), cal = $('.cal'), goal = $('.goal'), gmsg = goal.querySelector('.form-msg'), rmsg = $('.read-msg'), btn = $('.read-today');
  let month = TODAY.slice(0, 7), days = new Set(), turn = 0;
  const mark = async (d, on) => { const r = on ? await db.from('reading_days').insert({ day: d }) : await db.from('reading_days').delete().eq('day', d); if (r.error && r.error.code !== '23505') throw r.error; if (on) days.add(d); else days.delete(d); };
  const draw = () => {
    const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    $('.cal-title').textContent = `${y}년 ${m}월`; $('.cal-next').disabled = month >= TODAY.slice(0, 7);
    cal.replaceChildren(...'일월화수목금토'.split('').map((t) => el('span', 'cal-head', t)), ...Array.from({ length: first }, () => el('span')), ...Array.from({ length: last }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, '0')}`, b = el('button', d === TODAY ? 'now' : '', i + 1), on = days.has(d); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${m}월 ${i + 1}일 ${on ? '읽음' : '안 읽음'}`); b.disabled = d > TODAY || d < oldest;
      b.addEventListener('click', () => toggle(d, !days.has(d), b)); return b;
    }));
    const n = [...days].filter((d) => d.startsWith(month)).length; $('.cal-sum').textContent = `이달에 ${n}일 읽었습니다.`;
    btn.textContent = days.has(TODAY) ? '오늘 읽기 완료했습니다' : '오늘 읽기 완료'; btn.disabled = days.has(TODAY);
  };
  const toggle = async (d, on, b) => { b.disabled = true; say(rmsg, ''); try { await mark(d, on); } catch { say(rmsg, '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.', true); } draw(); };
  const load = async () => {
    const me = ++turn, [a, b] = await Promise.all([db.from('reading_days').select('day').gte('day', `${month}-01`).lt('day', `${shift(month, 1)}-01`), db.from('reading_goals').select('book,pages').eq('month', month).maybeSingle()]);
    if (me !== turn) return; if (a.error || b.error) throw a.error || b.error;
    const today = days.has(TODAY); days = new Set(a.data.map((x) => x.day)); if (today) days.add(TODAY);
    goal.elements.book.value = b.data?.book || ''; goal.elements.pages.value = b.data?.pages || ''; plan(b.data?.pages); say(gmsg, ''); draw();
  };
  const plan = (p) => { $('.plan-day').textContent = p ? `4주 동안 읽으려면 하루에 ${Math.ceil(p / 28)}쪽씩 읽으면 됩니다.` : ''; };
  const go = (n) => { month = shift(month, n); load().catch(() => say(rmsg, '불러오지 못했습니다. 잠시 뒤 다시 해 주세요.', true)); };
  $('.cal-prev').addEventListener('click', () => go(-1)); $('.cal-next').addEventListener('click', () => go(1)); btn.addEventListener('click', () => toggle(TODAY, true, btn));
  goal.addEventListener('submit', async (e) => {
    e.preventDefault(); const book = goal.elements.book.value.trim(), pages = Number(goal.elements.pages.value), b = goal.querySelector('button');
    if (!book || !Number.isInteger(pages) || pages < 1 || pages > 5000) { say(gmsg, '책 제목과 전체 쪽수를 적어 주세요.', true); return; }
    b.disabled = true; const { error } = await db.from('reading_goals').upsert({ month, book, pages }); b.disabled = false; if (!error) plan(pages); say(gmsg, error ? '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.' : '저장했습니다.', !!error);
  });
  load().catch(() => say(rmsg, '불러오지 못했습니다. 새로 고쳐 주세요.', true));

  part('.my-materials', async () => {
    const { data, error } = await db.from('materials').select('title,summary,body').order('sort'); if (error) throw error;
    fill($('.my-materials'), data.map((m) => {
      const li = el('li'), d = el('details'), s = el('summary'), body = el('div', 'board-body'), copy = el('button', 'btn', '내용 복사하기'); s.append(el('strong', '', m.title), el('span', 'board-by', m.summary)); copy.type = 'button';
      copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(m.body.replace(/^## /gm, '')); copy.textContent = '복사했습니다'; } catch { copy.textContent = '복사하지 못했습니다'; } setTimeout(() => { copy.textContent = '내용 복사하기'; }, 2000); });
      body.append(wwRich(m.body), copy); d.append(s, body); li.append(d); return li;
    }), '자료를 준비하고 있습니다.');
  });

  const mine = async () => {
    const { data, error } = await db.from('comments').select('id,body,created_at').order('created_at', { ascending: false }).limit(50); if (error) throw error;
    fill($('.my-comments'), data.map((c) => { const li = el('li'), b = el('button', 'forgot', '지우기'); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; const r = await db.rpc('comment_remove', { p_id: c.id }); if (r.error) { b.disabled = false; b.textContent = '지우지 못했습니다. 다시 누르기'; } else li.remove(); }); li.append(el('p', '', c.body), el('span', 'my-sub', day(c.created_at)), b); return li; }), '자유게시판에 쓴 댓글이 없습니다.');
  };
  part('.my-comments', mine);
};
