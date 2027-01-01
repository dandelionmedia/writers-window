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
    const { data, error } = await db.from('requests').select('id,kind,title,status,note,created_at,updated_at').order('created_at', { ascending: false }); if (error) throw error;
    fill($('.my-requests'), data.map((r) => {
      const li = el('li'), top = el('p'), now = ['접수', '검토 중', '답변 완료'].indexOf(r.status); top.append(el('strong', '', r.title), el('span', 'my-sub', `${KIND[r.kind]} · ${day(r.created_at)} 신청${r.status !== '접수' && r.updated_at ? ` · ${day(r.updated_at)} ${r.status}` : ''}`)); li.append(top);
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
  let month = TODAY.slice(0, 7), days = new Map(), turn = 0, every = new Map(), goals = [], target = 0; const pin = $('.read-pages');
  const mark = async (d, on, pages = 0) => { const r = on ? await db.from('reading_days').upsert({ day: d, pages }, { onConflict: 'user_id,day' }) : await db.from('reading_days').delete().eq('day', d); if (r.error) throw r.error; [days, every].forEach((m) => (on ? m.set(d, pages) : m.delete(d))); };
  // 이어 읽은 날: 오늘이나 어제까지 끊기지 않은 날 수와 가장 길었던 기록
  const streak = () => { const l = [...every.keys()].sort(), prev = (d) => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10); let best = 0, run = 0, was = ''; l.forEach((d) => { run = prev(d) === was ? run + 1 : 1; was = d; best = Math.max(best, run); }); return { now: was === TODAY || was === prev(TODAY) ? run : 0, best }; };
  const MEDAL = [['첫 기록', '읽은 날을 처음 남겼습니다', (x) => x.total >= 1], ['7일 연속', '일주일을 빠짐없이 읽었습니다', (x) => x.best >= 7], ['한 달 20일', '한 달에 20일 넘게 읽었습니다', (x) => x.month >= 20], ['첫 완주', '이달의 책을 끝까지 읽었습니다', (x) => x.done >= 1], ['세 권 완주', '이달의 책 세 권을 완주했습니다', (x) => x.done >= 3], ['100일 독서', '모두 100일을 읽었습니다', (x) => x.total >= 100]];
  const medals = () => {
    const by = {}; every.forEach((p, d) => { const m = by[d.slice(0, 7)] ||= { n: 0, p: 0 }; m.n++; m.p += p; }); const s = streak(), x = { total: every.size, best: s.best, month: Math.max(0, ...Object.values(by).map((m) => m.n)), done: goals.filter((g) => (by[g.month]?.p || 0) >= g.pages).length };
    $('.read-nums').replaceChildren(...[['이어 읽는 중', `${s.now}일`], ['모두 읽은 날', `${x.total}일`], ['완주한 책', `${x.done}권`]].map(([a, b]) => { const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); return d; }));
    $('.medals').replaceChildren(...MEDAL.map(([t, why, ok]) => { const li = el('li', ok(x) ? 'on' : ''); li.append(el('strong', '', t), el('span', '', why), el('em', '', ok(x) ? '받음' : '아직')); return li; }));
    const read = by[month]?.p || 0, bar = $('.read-goal'); bar.hidden = !target; if (target) { const k = Math.min(100, Math.round(read / target * 100)); bar.querySelector('i').style.width = `${k}%`; bar.querySelector('p').textContent = k >= 100 ? `${target}쪽을 모두 읽었습니다. 완주를 축하합니다!` : `${target}쪽 가운데 ${read}쪽을 읽었습니다 (${k}%)`; }
  };
  const draw = () => {
    const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    $('.cal-title').textContent = `${y}년 ${m}월`; $('.cal-next').disabled = month >= TODAY.slice(0, 7);
    cal.replaceChildren(...'일월화수목금토'.split('').map((t) => el('span', 'cal-head', t)), ...Array.from({ length: first }, () => el('span')), ...Array.from({ length: last }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, '0')}`, b = el('button', d === TODAY ? 'now' : '', i + 1), on = days.has(d); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${m}월 ${i + 1}일 ${on ? `읽음${days.get(d) ? ` ${days.get(d)}쪽` : ''}` : '안 읽음'}`); if (days.get(d)) b.append(el('small', '', `${days.get(d)}쪽`)); b.disabled = d > TODAY || d < oldest;
      b.addEventListener('click', () => toggle(d, !days.has(d), b)); return b;
    }));
    const n = [...days.keys()].filter((d) => d.startsWith(month)).length; $('.cal-sum').textContent = `이달에 ${n}일 읽었습니다.`;
    btn.textContent = days.has(TODAY) ? '오늘 쪽수 고치기' : '오늘 읽기 완료'; btn.disabled = false; medals();
  };
  const toggle = async (d, on, b, pages = 0) => { b.disabled = true; say(rmsg, ''); try { await mark(d, on, pages); if (on && d === TODAY) say(rmsg, pages ? `오늘 ${pages}쪽을 기록했습니다.` : '오늘 읽은 날로 표시했습니다.'); } catch { say(rmsg, '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.', true); } draw(); };
  const load = async () => {
    const me = ++turn, [a, b] = await Promise.all([db.from('reading_days').select('day,pages').gte('day', `${month}-01`).lt('day', `${shift(month, 1)}-01`), db.from('reading_goals').select('book,pages').eq('month', month).maybeSingle()]);
    if (me !== turn) return; if (a.error || b.error) throw a.error || b.error;
    days = new Map(a.data.map((x) => [x.day, x.pages || 0])); if (every.has(TODAY)) days.set(TODAY, every.get(TODAY)); target = b.data?.pages || 0;
    goal.elements.book.value = b.data?.book || ''; goal.elements.pages.value = b.data?.pages || ''; plan(b.data?.pages); say(gmsg, ''); draw();
  };
  const plan = (p) => { $('.plan-day').textContent = p ? `4주 동안 읽으려면 하루에 ${Math.ceil(p / 28)}쪽씩 읽으면 됩니다.` : ''; };
  const go = (n) => { month = shift(month, n); load().catch(() => say(rmsg, '불러오지 못했습니다. 잠시 뒤 다시 해 주세요.', true)); };
  $('.cal-prev').addEventListener('click', () => go(-1)); $('.cal-next').addEventListener('click', () => go(1)); btn.addEventListener('click', () => { const v = pin.value.trim(), n = Number(v || 0); if (!Number.isInteger(n) || n < 0 || n > 2000) { say(rmsg, '읽은 쪽수를 숫자로 적어 주세요.', true); pin.focus(); return; } toggle(TODAY, true, btn, n); });
  goal.addEventListener('submit', async (e) => {
    e.preventDefault(); const book = goal.elements.book.value.trim(), pages = Number(goal.elements.pages.value), b = goal.querySelector('button');
    if (!book || !Number.isInteger(pages) || pages < 1 || pages > 5000) { say(gmsg, '책 제목과 전체 쪽수를 적어 주세요.', true); return; }
    b.disabled = true; const { error } = await db.from('reading_goals').upsert({ month, book, pages }); b.disabled = false; if (!error) { plan(pages); target = pages; goals = goals.filter((g) => g.month !== month).concat({ month, pages }); medals(); } say(gmsg, error ? '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.' : '저장했습니다.', !!error);
  });
  (async () => {
    const [a, b] = await Promise.all([db.from('reading_days').select('day,pages').order('day', { ascending: false }).limit(1000), db.from('reading_goals').select('month,pages')]); if (a.error || b.error) throw a.error || b.error;
    every = new Map(a.data.map((x) => [x.day, x.pages || 0])); goals = b.data; if (every.get(TODAY)) pin.value = every.get(TODAY); await load();
  })().catch(() => say(rmsg, '불러오지 못했습니다. 새로 고쳐 주세요.', true));

  // ---------- 새 소식 메일 ----------
  part('.my-news-state', async () => {
    const { data, error } = await db.from('profiles').select('news_at').maybeSingle(); if (error) throw error; const mail = (await db.auth.getSession()).data.session?.user.email, b = $('.my-news button'), m = $('.my-news .form-msg'); let at = data.news_at;
    const show = () => { $('.my-news-state').replaceChildren(el('li', '', !mail ? '이메일을 받지 않는 방법으로 가입하셔서 메일을 보낼 수 없습니다.' : at ? `${day(at)}에 작가의 창 새 소식 메일(광고성 정보) 받기에 동의하셨습니다.` : '새 소식 메일을 받지 않고 있습니다.')); b.hidden = !mail; b.textContent = at ? '그만 받기' : '동의하고 메일 받기'; };
    b.addEventListener('click', async () => { b.disabled = true; const r = await db.rpc('save_news', { p_on: !at }); b.disabled = false; if (r.error) { say(m, '저장하지 못했습니다. 잠시 뒤 다시 해 주세요.', true); return; } at = r.data; say(m, at ? '메일 받기에 동의하셨습니다.' : `${day(new Date())}에 수신 거부를 처리했습니다.`); show(); }); show();
  });
  part('.my-reviews', async () => {
    const { data, error } = await db.from('reviews').select('id,kind,target,body,state,note,created_at').order('created_at', { ascending: false }); if (error) throw error; const names = { book: JSON.parse(box.dataset.books), course: JSON.parse(box.dataset.courses) };
    fill($('.my-reviews'), data.map((r) => { const li = el('li'), b = el('button', 'forgot', '지우기'); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; const x = await db.rpc('review_remove', { p_id: r.id }); if (x.error) { b.disabled = false; b.textContent = '지우지 못했습니다. 다시 누르기'; } else li.remove(); }); li.append(el('p', '', r.body), el('span', 'my-sub', `${names[r.kind][r.target] || ''} · ${day(r.created_at)} · ${{ wait: '승인 대기', ok: '공개됨', no: '공개되지 않음' }[r.state]}`)); if (r.note) li.append(el('p', 'my-note', `출판사 안내: ${r.note}`)); li.append(b); return li; }), '쓴 후기가 없습니다. 책 상세 페이지나 작가 아카데미의 수강 후기에서 쓸 수 있습니다.');
  });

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
    fill($('.my-comments'), data.map((c) => { const li = el('li'), b = el('button', 'forgot', '지우기'); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; const r = await db.rpc('comment_remove', { p_id: c.id }); if (r.error) { b.disabled = false; b.textContent = '지우지 못했습니다. 다시 누르기'; } else li.remove(); }); li.append(el('p', '', c.body), el('span', 'my-sub', day(c.created_at)), b); return li; }), '쓴 댓글이 없습니다.');
  };
  part('.my-comments', mine);
};
