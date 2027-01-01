// 관리자 대시보드. 숫자와 목록은 서버가 관리자인지 확인한 뒤에만 보내 줌
window.wwDash = ({ box, db, ask, pick, el, when }) => {
  const root = box.querySelector('.dash'), $ = (s) => root.querySelector(s), names = JSON.parse(box.dataset.pages), n = (x) => Number(x || 0).toLocaleString('ko-KR');
  const pageName = (p) => names[p] || (/^\/challenge\/log\/view/.test(p) ? '독서기록 새 글' : /^\/community\/notice\/view/.test(p) ? '공지사항 새 글' : p === '/login/' ? '로그인·회원가입' : p === '/account/' ? '내 정보' : p);
  const land = (() => { try { return new Intl.DisplayNames(['ko'], { type: 'region' }); } catch { return null; } })();
  const place = (p) => (!p ? '알 수 없음' : /^[A-Z]{2}$/.test(p) ? p === 'KR' ? '대한민국' : land?.of(p) || p : p), who = (w) => (w ? `회원 · ${w}` : '손님');
  const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - (typeof t === 'number' ? t : Date.parse(t))) / 1000)); return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : `${Math.floor(s / 86400)}일 전`; };
  const clock = (t) => new Date(t).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
  const put = (k, v) => { root.querySelectorAll(`[data-k="${k}"]`).forEach((x) => { x.textContent = v; }); };
  const ICON = { 스마트폰: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18.5h2', 태블릿: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10.5 17.5h3', PC: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 20h6M12 16v4' };
  const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[d] || ICON.PC); s.append(p); return s; };
  const none = (t) => el('p', 'dash-none', t);
  // 가로 막대: 이름, 막대, 숫자와 비율
  const bars = (list, order) => {
    const sum = list.reduce((a, x) => a + Number(x[1]), 0); if (!sum) return none('아직 기록이 없습니다.');
    let l = order ? order.map((k) => [k, list.find((x) => x[0] === k)?.[1] || 0]) : list; if (l.length > 7) l = [...l.slice(0, 6), ['그 밖', l.slice(6).reduce((a, x) => a + Number(x[1]), 0)]];
    const top = Math.max(...l.map((x) => Number(x[1]))), ol = el('ol', 'dash-bars'); l.forEach(([k, v]) => { const li = el('li'), t = el('span', 'dash-track'), b = el('i'); b.style.width = `${v / top * 100}%`; t.append(b); li.append(el('span', '', k), t, el('b', '', `${n(v)}명`), el('small', '', `${Math.round(v / sum * 100)}%`)); ol.append(li); }); return ol;
  };
  // 세로 막대: 마우스를 올리거나 누르면 값이 보임
  const columns = (list, label) => {
    const max = Math.max(1, ...list.map((x) => x.v)), w = el('div', 'dash-cols'), tip = el('p', 'dash-tip', ''), ol = el('ol'); tip.setAttribute('aria-hidden', 'true');
    list.forEach((x) => { const li = el('li'), b = el('i'); b.style.height = `${x.v / max * 100}%`; if (x.now) li.className = 'is-now'; if (!x.v) b.style.minHeight = '0'; li.append(b, el('span', 'sr', `${x.name} ${n(x.v)}${label}`), el('small', '', x.tick || '')); const on = () => { tip.textContent = `${x.name} ${n(x.v)}${label}`; }; li.addEventListener('pointerenter', on); li.addEventListener('click', on); ol.append(li); });
    tip.textContent = `가장 많은 때 ${n(Math.max(...list.map((x) => x.v)))}${label}`; w.append(tip, ol); return w;
  };
  let days = 1, turn = 0, timer = 0, live = [];
  const drawLive = (d) => {
    put('now', n(d.now)); put('today', n(d.today)); put('views', n(d.views)); live = d.list; const on = live.filter((x) => x.live), L = $('.dash-live'), T = $('.dash-visits');
    L.replaceChildren(...(on.length ? on.slice(0, 8).map((x) => { const li = el('li'), i = el('span', 'dash-dev'), b = el('div'); i.append(icon(x.device)); b.append(el('strong', '', pageName(x.path)), el('span', '', [who(x.who), place(x.place), x.device].join(' · '))); li.append(i, b, el('time', '', `${Math.max(1, Math.round((Date.now() - Date.parse(x.started)) / 60000))}분째`)); return li; }) : [el('li', 'dash-none', '지금은 보고 있는 사람이 없습니다.')]));
    if (on.length > 8) L.append(el('li', 'dash-none', `그 밖에 ${on.length - 8}명`));
    T.replaceChildren(...live.map((x) => { const tr = el('tr'), td = (t, k) => { const c = el('td', '', t); c.dataset.t = k; return c; }, st = td('', '들어온 때'); st.append(clock(x.started)); if (x.live) st.append(el('em', '', '접속 중')); tr.append(st, td(`${who(x.who)}${x.again ? ' (다시 옴)' : ''}`, '누구'), td(place(x.place), '지역'), td(x.device, '기기'), td(`${x.os}, ${x.browser}, ${x.screen.replace('x', '×')}`, '화면'), td(x.came, '들어온 곳'), td(`${pageName(x.path)} (${n(x.views)}쪽 봄)`, '마지막 페이지')); return tr; }));
    $('.dash-visits-box').hidden = !live.length; $('.dash-visits-none').hidden = live.length > 0; put('at', `${new Date().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' })} 기준`);
  };
  const tick = async () => { if (root.hidden || document.visibilityState !== 'visible') return; const r = await db.rpc('admin_live'); if (!r.error && r.data?.list) drawLive(r.data); };
  const drawDash = (d) => {
    const g = d.groups, L = (k) => g[k] || []; put('members', n(d.members)); put('joined', d.joined ? `오늘 ${n(d.joined)}명 가입` : `최근 7일 ${n(d.week)}명 가입`); put('wait', n(d.wait)); put('talks', n(d.talk_week));
    $('[data-go=authors]').classList.toggle('is-todo', d.wait > 0);
    $('.d-device').replaceChildren(bars(L('device'), ['스마트폰', '태블릿', 'PC'])); $('.d-place').replaceChildren(bars(L('place').map(([k, v]) => [place(k), v]))); $('.d-who').replaceChildren(bars(L('who').map(([k, v]) => [who(k), v]))); $('.d-came').replaceChildren(bars(L('came')));
    $('.d-again').replaceChildren(bars(L('again').map(([k, v]) => [k === 'true' ? '다시 온 사람' : '처음 온 사람', v]))); $('.d-soft').replaceChildren(bars(L('browser')));
    const h = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul', hour: '2-digit', hour12: false })) % 24; $('.d-hours').replaceChildren(columns([...Array(24)].map((_, i) => ({ name: `${i}시`, v: Number(d.hours[i] || 0), tick: i % 6 ? '' : `${i}시`, now: days === 1 && i === h })), '명'));
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); $('.d-days').replaceChildren(columns([...Array(30)].map((_, k) => { const i = 29 - k, x = new Date(Date.parse(today) - i * 864e5).toISOString().slice(0, 10), m = `${Number(x.slice(5, 7))}월 ${Number(x.slice(8))}일`; return { name: m, v: Number(d.days.find((y) => y.day === x)?.visit || 0), tick: i % 7 ? '' : i ? `${Number(x.slice(5, 7))}.${Number(x.slice(8))}` : '오늘', now: !i }; }), '번'));
    $('.d-newest').replaceChildren(...(d.newest.length ? d.newest.map((m) => line(m.name || '이름 없음', `${m.kind || '회원 구분 없음'} · ${ago(m.at)}`)) : [el('li', 'dash-none', '아직 회원이 없습니다.')]));
    $('.d-talks').replaceChildren(...(d.talks.length ? d.talks.map((c) => line(c.body, `${c.name} · ${c.post.startsWith('log-') ? '독서기록' : '자유게시판'} · ${ago(c.at)}`, c.post.startsWith('log-') ? box.dataset.log + (c.post.startsWith('log-w-') ? `view/?id=${c.post.slice(4)}` : `${c.post.slice(4)}/`) : '')) : [el('li', 'dash-none', '아직 댓글이 없습니다.')]));
  };
  // 신청까지의 흐름: 방문 → 화면 열기 → 쓰기 시작 → 보냄
  const drawFlow = (d) => {
    const v = Number(d.visit || 0), F = [['contact', '출판 상담'], ['submit', '원고 투고'], ['apply', '교육 신청'], ['check', '출판 준비 진단']], t = el('table'), head = el('tr'), body = el('tbody'), th = el('thead'); ['', '화면을 연 방문', '쓰기 시작', '끝까지 보냄'].forEach((x) => head.append(el('th', '', x))); th.append(head);
    F.forEach(([k, name]) => { const [o, s, e] = ['open', 'start', 'sent'].map((x) => Number(d[`go:${k}:${x}`] || 0)), tr = el('tr'), cell = (x, of, label, sub) => { const c = el('td'); c.dataset.t = label; c.append(el('b', '', n(x)), el('small', '', of ? `${sub} ${Math.round(x / of * 100)}%` : '')); const bar = el('i'); bar.style.width = `${o ? Math.min(100, x / o * 100) : 0}%`; c.append(bar); return c; }; tr.append(el('th', '', name), cell(o, v, '화면을 연 방문', '방문의'), cell(s, o, '쓰기 시작', '연 방문의'), cell(e, s, '끝까지 보냄', '시작한 방문의')); body.append(tr); });
    t.append(th, body); $('.d-flow').replaceChildren(el('p', 'dash-at', `이 기간의 방문은 ${n(v)}번입니다.`), t);
  };
  const line = (a, b, href) => { const li = el('li'), s = el(href ? 'a' : 'strong', '', a); if (href) s.href = href; li.append(s, el('span', '', b)); return li; };
  const warn = (t) => { const w = $('.dash-warn'); w.textContent = t; w.hidden = !t; };
  async function load() {
    const me = ++turn; warn(''); const [a, b, c] = await Promise.all([db.rpc('admin_dash', { p_days: days }), db.rpc('admin_live'), db.rpc('admin_funnel', { p_days: days })]); if (me !== turn) return;
    if (!c.error && c.data) drawFlow(c.data);
    const ok = !a.error && a.data?.groups, now = !b.error && b.data?.list; if (!ok || !now) warn('방문 현황을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.'); if (ok) drawDash(a.data); if (now) drawLive(b.data);
  }
  // 신청 내용은 구글 시트에서 따로 가져와 조금 늦게 나옴
  async function forms() {
    db.rpc('admin_reviews').then(({ data }) => { const w = (data || []).filter((r) => r.state === 'wait').length; put('reviews', n(w)); });
    ask({ act: 'backup-state' }).then((b) => { const old = b.on && Date.now() - Number(b.last || 0) > 9 * 864e5; put('backup', !b.on ? '꺼짐' : b.last ? ago(Number(b.last)) : '아직 없음'); $('[data-go=backup]').classList.toggle('is-todo', !b.on || old); }, () => put('backup', '확인 못함'));
    const TAB = [['출판상담', '출판 상담'], ['원고투고', '원고 투고'], ['교육신청', '교육 신청'], ['자유게시판', '자유게시판']], all = [], done = await Promise.allSettled(TAB.map(([t]) => ask({ act: 'rows', tab: t, from: 0, q: '' })));
    done.forEach((r, i) => { const t = TAB[i][0]; put(`f-${t}`, r.status === 'fulfilled' ? n(r.value.total) : '확인 못함'); if (r.status === 'fulfilled' && t !== '자유게시판') r.value.rows.slice(0, 5).forEach((x) => all.push([x[0], t === '원고투고' ? `${x[3]} (${x[1]})` : x[1], TAB[i][1], t])); });
    all.sort((a, b) => b[0].localeCompare(a[0])); const ul = $('.d-forms'); ul.replaceChildren(...(all.length ? all.slice(0, 5).map(([t, a, k, tab]) => { const li = el('li'), b = el('button', '', a); b.type = 'button'; b.addEventListener('click', () => pick(tab)); li.append(b, el('span', '', `${k} · ${t}`)); return li; }) : [el('li', 'dash-none', done.some((r) => r.status === 'rejected') ? '신청 내용을 불러오지 못했습니다.' : '아직 신청이 없습니다.')]));
  }
  root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.go)));
  root.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', () => { days = Number(b.dataset.days); root.querySelectorAll('[data-days]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); load(); }));
  document.addEventListener('visibilitychange', tick);
  return { open: () => { root.hidden = false; clearInterval(timer); timer = setInterval(tick, 20000); load(); forms().catch(() => {}); }, close: () => { root.hidden = true; clearInterval(timer); } };
};
