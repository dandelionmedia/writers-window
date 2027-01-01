// 관리자 페이지의 후기 승인, 책 미리보기, 새 소식 메일, 자동 백업
window.wwManage = ({ db, ask, el, row, twice, when, box, again }) => {
  const root = box.querySelector('.admin-extra'), books = JSON.parse(box.dataset.books), courses = JSON.parse(box.dataset.courses), call = async (f, b) => { const r = await db.rpc(f, b); if (r.error) throw r.error; return r.data; };
  const field = (t, x, help) => { const d = el('div', 'field'), l = el('label', '', t); if (help) l.append(el('small', '', help)); l.append(x); d.append(l); return d; }, say = (m, t, bad) => { m.textContent = t; m.classList.toggle('bad', !!bad); }, note = () => { const m = el('p', 'form-msg'); m.setAttribute('role', 'status'); return m; };
  const button = (t, main) => { const b = el('button', main ? 'btn btn-main' : 'btn', t); b.type = 'button'; return b; }, none = { total: 0, next: 0, items: [] };
  async function reviews() {
    const list = await call('admin_reviews'), S = { wait: '승인 대기', ok: '공개됨', no: '공개 안 함' };
    return { total: list.length, next: list.length, items: list.map((r) => {
      const set = (ok, n = '') => async () => { await call('admin_review_set', { p_id: r.id, p_ok: ok, p_body: r.body, p_note: n }); await again(); }, why = el('input'); why.type = 'text'; why.maxLength = 200; why.value = r.note;
      return row(r.body.slice(0, 60), `${S[r.state]} · ${r.kind === 'book' ? `책 『${books[r.target] || r.target}』` : `교육 ${courses[r.target] || r.target}`} · ${r.name} · ${when(r.created_at)}`, [['후기', r.body]], ...(r.state === 'ok' ? [] : [twice('승인하고 공개하기', '', set(true))]), ...(r.state === 'no' ? [] : [field('공개하지 않는 이유 (쓴 회원에게 보임)', why), twice('공개하지 않기', '', () => set(false, why.value.trim())())]), twice('삭제', '한 번 더 누르면 완전히 삭제됩니다', async () => { await call('review_remove', { p_id: r.id }); await again(); }));
    }) };
  }
  async function previews() {
    const now = new Map((await call('admin_previews')).map((v) => [v.slug, v])), help = el('p', 'notice', '책 본문을 쪽마다 그림(JPG, PNG)으로 저장해 올려 주세요. 한 권에 20쪽까지입니다. 작가와 책을 발행한 출판사(이페이지)가 공개에 동의한 쪽만 올려야 합니다.'), list = el('div', 'manage-list');
    for (const [slug, title] of Object.entries(books)) {
      const v = now.get(slug), s = el('section', 'dash-panel'), f = el('input'), ok = el('input'), okl = el('label'), m = note(), up = button('미리보기 올리기', true), strip = el('ul', 'pic-strip'); let pics = [];
      f.type = 'file'; f.accept = 'image/*'; f.multiple = true; ok.type = 'checkbox'; okl.append(ok, el('span', '', '작가와 출판사가 공개에 동의한 쪽입니다.')); const agree = el('div', 'field agree'); agree.append(okl);
      f.addEventListener('change', async () => {
        pics = []; strip.replaceChildren(); const files = [...f.files].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true })); if (!files.length) return; if (files.length > 20) { say(m, '20쪽까지 올릴 수 있습니다.', true); return; } say(m, '그림을 준비하는 중입니다.');
        try { for (const x of files) { if (x.size > 3e7) throw 0; const src = await createImageBitmap(x, { imageOrientation: 'from-image' }), k = Math.min(1, 1200 / src.width, 1700 / src.height), c = el('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); const u = [0.86, 0.72, 0.55, 0.4].map((q) => c.toDataURL('image/jpeg', q)).find((z) => z.length < 890000); if (!u) throw 0; pics.push(u); const li = el('li'), i = new Image(); i.src = u; i.alt = ''; li.append(i, `${pics.length}쪽`); strip.append(li); } say(m, `${pics.length}쪽을 골랐습니다. 파일 이름 순서대로 놓았습니다.`); } catch { pics = []; strip.replaceChildren(); say(m, '쓸 수 없는 그림이 있습니다. 30MB 이하의 JPG나 PNG를 골라 주세요.', true); }
      });
      up.addEventListener('click', async () => { if (!pics.length) { say(m, '올릴 그림을 골라 주세요.', true); return; } if (!ok.checked) { say(m, '공개에 동의를 받았는지 확인하고 표시해 주세요.', true); ok.focus(); return; } up.disabled = true; try { await call('admin_preview_show', { p_slug: slug, p_pages: 0 }); for (let i = 0; i < pics.length; i++) { say(m, `올리는 중입니다. ${i + 1}/${pics.length}`); await call('admin_preview_page', { p_slug: slug, p_n: i + 1, p_data: pics[i] }); } await call('admin_preview_show', { p_slug: slug, p_pages: pics.length }); await again(); } catch { up.disabled = false; say(m, '올리지 못했습니다. 잠시 뒤 다시 눌러 주세요.', true); } });
      s.append(el('h3', '', `『${title}』`), el('p', '', v ? `${v.pages}쪽 공개 중 · ${when(v.updated_at)}` : '아직 미리보기가 없습니다.'), field('본문 그림', f, '여러 장을 한 번에 고르세요'), strip, agree, up, m); if (v) s.append(twice('미리보기 내리기', '한 번 더 누르면 올린 그림이 지워집니다', async () => { await call('admin_preview_show', { p_slug: slug, p_pages: 0 }); await again(); })); list.append(s);
    }
    root.replaceChildren(help, list); return none;
  }
  let draft = { id: '', title: '', body: '' };
  async function news() {
    const d = await call('admin_news'), s = el('section', 'dash-panel'), t = el('input'), b = el('textarea'), m = note(), test = button('나에게 시험으로 보내기'), save = button('저장하기', true); t.type = 'text'; t.maxLength = 90; b.rows = 12; b.maxLength = 10000; t.value = draft.title; b.value = draft.body; [t, b].forEach((x) => x.addEventListener('input', () => { draft.title = t.value; draft.body = b.value; }));
    const good = () => { if (t.value.trim().length < 2 || b.value.trim().length < 5) { say(m, '제목과 내용을 적어 주세요.', true); return false; } return true; };
    test.addEventListener('click', async () => { if (!good()) return; test.disabled = true; say(m, '보내는 중입니다.'); try { await ask({ act: 'news-test', title: t.value, body: b.value }); say(m, '관리자 구글 메일로 보냈습니다. 받은 모습을 확인해 주세요.'); } catch { say(m, '보내지 못했습니다. 잠시 뒤 다시 해 주세요.', true); } test.disabled = false; });
    save.addEventListener('click', async () => { if (!good()) return; save.disabled = true; try { await call('admin_news_save', { p_id: draft.id || crypto.randomUUID(), p_title: t.value, p_body: b.value }); draft = { id: '', title: '', body: '' }; await again(); } catch { save.disabled = false; say(m, '저장하지 못했습니다. 이미 보낸 메일은 고칠 수 없습니다.', true); } });
    const btns = el('div', 'btns'); btns.append(save, test); s.append(el('h3', '', draft.id ? '메일 고치기' : '새 메일 쓰기'), el('p', '', `지금 받겠다고 동의한 회원은 ${d.people}명입니다. 저장한 뒤 아래 목록에서 보냅니다.`), field('제목', t, '앞에 (광고) 표시가 저절로 붙습니다'), field('내용', b, '문단 사이는 한 줄 비우고, 주소는 https:// 로 적으세요'), btns, m, el('p', 'small', '보내는 곳의 이름과 주소, 수신 거부 링크는 메일 아래에 저절로 붙습니다. 밤 9시부터 아침 8시까지는 보낼 수 없습니다. 구글 메일은 하루에 보낼 수 있는 수가 정해져 있어(보통 100통), 남은 사람은 다음 날 이어서 보냅니다.'));
    root.replaceChildren(s);
    return { total: d.news.length, next: d.news.length, items: d.news.map((n) => {
      const go = note(), stop = (t) => { say(go, t, true); go.parentNode.querySelectorAll('button').forEach((x) => { x.disabled = false; }); }, send = async () => { let sum = 0; for (;;) { say(go, `보내는 중입니다. 지금까지 ${sum}명`); let r; try { r = await ask({ act: 'news-send', id: n.id }); } catch (e) { stop(`${sum ? `${sum}명에게 보냈습니다. ` : ''}${{ quota: '오늘 보낼 수 있는 수를 다 썼습니다. 내일 이어서 보내 주세요.', night: '지금은 보낼 수 없습니다. 아침 8시부터 밤 9시 사이에 보내 주세요.' }[e.message] || '보내지 못한 사람이 있습니다. 잠시 뒤 이어서 보내 주세요.'}`); return; } sum += r.sent; if (r.failed || !r.sent) { if (r.failed) { stop(`${sum}명에게 보냈고 ${r.failed}명에게는 보내지 못했습니다. 잠시 뒤 이어서 보내 주세요.`); return; } break; } } await again(); };
      return row(n.title, `${n.sent ? `${n.sent}명에게 보냄` : '아직 보내지 않음'} · ${when(n.at)}`, [['내용', n.body], ['보낸 사람 수', `${n.sent}명`], ['남은 사람 수', `${n.left}명`]], ...(n.sent ? [] : [twice('고치기', '', async () => { draft = { id: n.id, title: n.title, body: n.body }; await again(); scrollTo(0, 0); })]), ...(n.left ? [twice(n.sent ? '남은 사람에게 보내기' : `회원 ${n.left}명에게 보내기`, `한 번 더 누르면 ${n.left}명에게 바로 보냅니다`, send)] : []), go);
    }) };
  }
  async function backup() {
    const d = await ask({ act: 'backup-state' }), s = el('section', 'dash-panel'), m = note(), b = button(d.on ? '지금 백업하기' : '자동 백업 켜기', true);
    s.append(el('h3', '', d.on ? '자동 백업이 켜져 있습니다' : '자동 백업이 꺼져 있습니다'), el('p', '', d.last ? `마지막 백업: ${when(Number(d.last))} (${d.note})` : '아직 백업한 적이 없습니다.'), el('p', '', '일주일에 한 번 회원 정보, 신청 내용, 게시판 글, 댓글, 후기, 독서 기록을 대표님의 구글 드라이브에 따로 저장합니다. 최근 네 번만 남기고 오래된 것은 지웁니다. 사진과 방문 기록은 빠집니다.'));
    b.addEventListener('click', async () => { b.disabled = true; say(m, '백업하는 중입니다. 잠시 기다려 주세요.'); try { await ask({ act: 'backup' }); await again(); } catch { b.disabled = false; say(m, '백업하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', true); } });
    s.append(b); if (/^https:\/\/docs\.google\.com\//.test(d.url)) { const a = el('a', 'more', '백업 파일 열기'); a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; const p = el('p'); p.append(a); s.append(p); } s.append(m, el('p', 'small', '백업 파일에는 개인정보가 들어 있습니다. 다른 사람과 공유하지 마세요.')); root.replaceChildren(s); return none;
  }
  return { reviews, previews, news, backup };
};
