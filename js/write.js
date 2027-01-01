// 독서기록과 공지사항 글쓰기(관리자). 저장할 때 서버가 관리자인지 다시 검사함
(async () => {
  if (!window.wwPosts) return;
  const { el, box, board, api, who, at, render, picsOf } = wwPosts, form = box.querySelector('form'), f = form.elements, msg = form.querySelector('.form-msg'), off = box.querySelector('.write-off'), strip = form.querySelector('.pic-strip'), show = box.querySelector('.write-show');
  const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); };
  if (!await who) { off.hidden = false; box.querySelector('.write-wait').hidden = true; return; }
  const asked = new URLSearchParams(location.search).get('id') || '', hex = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const id = /^[a-z0-9-]{1,60}$/.test(asked) ? asked : `w-${hex()}`, art = []; let pics = new Map(), dirty = false; // art: 본문의 [그림 번호] 차례
  const token = (x) => { art.push(x); return `[그림 ${art.length}]`; };
  const toText = (body) => { let out = '', was = false; for (const b of body) { const li = typeof b === 'string' && b.startsWith('- '), t = typeof b === 'string' ? b : b.html ? b.html.replace(/<img data-pic="([0-9a-f-]{36})">/g, (m, p) => token({ pic: p })) : b.video ? b.video : b.pic ? token(b) : (b.img || []).map((x) => token({ img: [x], ...(b.scan ? { scan: true } : {}) })).join('\n'); out += (out ? (li && was ? '\n' : '\n\n') : '') + t; was = li; } return out; };
  const toBody = (text) => {
    text = text.replace(/\r/g, ''); const at = window.wwHtmlAt ? wwHtmlAt(text) : -1, code = at < 0 ? '' : text.slice(at).trim(); if (code) text = text.slice(0, at);
    const out = []; for (const part of text.split(/\n\s*\n/)) {
      let cur = []; const end = () => { if (cur.length) out.push(cur.join('\n')); cur = []; };
      for (const raw of part.split('\n')) {
        const t = raw.trim(), m = t.match(/^\[그림 (\d+)\]$/); if (!t) continue;
        if (m && art[m[1] - 1]) { end(); const a = art[m[1] - 1], last = out[out.length - 1]; if (a.scan && last?.scan) last.img.push(...a.img); else out.push(a.img ? { ...a, img: [...a.img] } : a); } else if (/^https:\/\/(www\.youtube\.com|youtu\.be)\/\S+$/.test(t)) { end(); out.push({ video: t }); } else if (/^(- |##+ )/.test(t)) { end(); out.push(t.replace(/^#{3,} /, '### ')); } else cur.push(t);
      } end();
    } if (code) out.push({ html: code.replace(/\[그림 (\d+)\]/g, (m, n) => art[n - 1]?.pic ? `<img data-pic="${art[n - 1].pic}">` : m) }); return out;
  };
  const drawStrip = () => { strip.replaceChildren(...art.map((a, i) => { const x = el('li'), m = new Image(); m.src = a.pic ? pics.get(a.pic) : box.dataset.img + a.img[0][0]; m.alt = ''; m.loading = 'lazy'; x.append(m, `그림 ${i + 1}`); return x; })); strip.hidden = !art.length; };
  const fill = (p) => { f.title.value = p.title; if (f.book) f.book.value = p.book || ''; f.day.value = p.day; f.text.value = toText(p.body); drawStrip(); };
  f.day.value = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  try {
    if (asked) {
      let p = await api('board_post', { p_board: board, p_id: id }); if (p?.removed) p = null;
      if (p) pics = await picsOf(id, p.body); else if (!/^w-/.test(id)) p = (await (await fetch(box.dataset.source)).json())[board][id];
      if (!p) throw 0; fill(p); box.querySelector('h1').textContent = '글 수정'; form.querySelector('[type=submit]').textContent = '고친 글 저장하기';
    }
  } catch { off.textContent = '글을 불러오지 못했습니다. 목록에서 다시 열어 주세요.'; off.hidden = false; box.querySelector('.write-wait').hidden = true; return; }
  box.querySelector('.write-wait').hidden = true; form.hidden = false;
  form.addEventListener('input', () => { dirty = true; }); addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
  const shrink = async (src, W, H, square, limit) => {
    const k = Math.min(1, W / src.width, H / src.height), side = Math.min(src.width, src.height), c = el('canvas'); c.width = square ? W : Math.round(src.width * k); c.height = square ? W : Math.round(src.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; if (square) x.drawImage(src, (src.width - side) / 2, 0, side, side, 0, 0, W, W); else x.drawImage(src, 0, 0, c.width, c.height);
    for (const q of [0.84, 0.7, 0.5, 0.3]) { const u = c.toDataURL('image/jpeg', q); if (u.length < limit) return { u, w: c.width, h: c.height }; } throw 0;
  };
  f.files.addEventListener('change', async () => {
    const files = [...f.files.files]; f.files.value = ''; let no = 0; say('사진을 준비하는 중입니다.');
    for (const file of files) { try { if (file.size > 3e7 || art.filter((a) => a.pic).length >= 30) throw 0; const r = await shrink(await createImageBitmap(file, { imageOrientation: 'from-image' }), 1200, 9000, false, 890000), pic = crypto.randomUUID(); pics.set(pic, r.u); const t = token({ pic, w: r.w, h: r.h }), i = f.text.selectionEnd ?? f.text.value.length, v = f.text.value; f.text.value = `${v.slice(0, i).trimEnd()}${i ? '\n\n' : ''}${t}\n\n${v.slice(i).trimStart()}`; f.text.selectionStart = f.text.selectionEnd = f.text.value.length - v.slice(i).trimStart().length; dirty = true; } catch { no++; } }
    drawStrip(); live(); say(no ? `사진 ${no}장은 쓸 수 없습니다. 30MB 이하의 JPG나 PNG 사진을 골라 주세요.` : '사진을 본문에 넣었습니다. [그림 번호] 줄을 옮기면 자리가 바뀝니다.', !!no);
  });
  const draw = () => { const body = toBody(f.text.value); show.hidden = false; show.querySelector('div').replaceChildren(render(body, pics, f.title.value)); box.classList.toggle('has-html', body.some((b) => b.html)); };
  form.querySelector('.preview').addEventListener('click', () => { draw(); show.scrollIntoView(); });
  // HTML 코드를 넣으면 아래에 완성된 모습을 바로 보여 줌
  let wait = 0, was = false; const live = () => { const on = !!window.wwHtmlAt && wwHtmlAt(f.text.value) >= 0; if (on) { draw(); if (!was) say('HTML 코드를 알아봤습니다. 아래 미리 보기처럼 올라갑니다.'); } else if (was) { box.classList.remove('has-html'); show.hidden = true; say(''); } was = on; };
  f.text.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(live, 300); }); live();
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = form.querySelector('[type=submit]'), body = toBody(f.text.value), need = (x, t) => { say(t, true); x.focus(); }; if (btn.disabled) return;
    if (f.title.value.trim().length < 2) { need(f.title, '제목을 두 글자 이상 적어 주세요.'); return; } if (!f.day.value) { need(f.day, '날짜를 골라 주세요.'); return; } if (!body.length) { need(f.text, '내용을 적어 주세요.'); return; } if (JSON.stringify(body).length > 190000) { need(f.text, '내용이 너무 깁니다. HTML 코드 안에 든 사진은 빼고, 아래 사진 넣기로 올려 주세요.'); return; }
    btn.disabled = true; say('올리는 중입니다.');
    try {
      const used = body.flatMap((b) => b.pic ? [b] : [...(b.html || '').matchAll(/data-pic="([0-9a-f-]{36})"/g)].filter((m) => pics.has(m[1])).map((m) => ({ pic: m[1] }))); let thumb = '', n = 0;
      if (used.length && /^w-/.test(id)) { const i = new Image(); i.src = pics.get(used[0].pic); await i.decode(); thumb = (await shrink(i, 168, 168, true, 39000)).u; }
      for (const b of used) { say(`사진을 올리는 중입니다. ${++n}/${used.length}`); await api('admin_board_pic', { p_board: board, p_post: id, p_id: b.pic, p_data: pics.get(b.pic) }); }
      await api('admin_board_save', { p_board: board, p_id: id, p_title: f.title.value.trim(), p_book: f.book?.value.trim() || '', p_day: f.day.value, p_body: body, p_thumb: thumb }); dirty = false; location.href = at(id);
    } catch { btn.disabled = false; say('올리지 못했습니다. 관리자 로그인이 풀렸는지 확인하고 다시 눌러 주세요. 적은 내용은 그대로 있습니다.', true); }
  });
})();
