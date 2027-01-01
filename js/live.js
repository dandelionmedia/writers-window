// 관리자가 올린 공지, 새 책, 교육 일정과 챌린지 결제 기간. 불러오지 못하면 미리 만든 화면을 그대로 둠
(() => {
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const link = (url, text, cls = 'more') => { const a = el('a', cls, text); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.append(el('span', 'sr', ' (새 창)')); return a; };
  const safe = (u) => /^https:\/\//.test(u || ''), when = (t) => { const d = new Date(t); const x = el('time', '', d.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' })); x.dateTime = d.toISOString(); return x; };
  const box = document.querySelector('[data-live]');
  const MAKE = {
    notice: (p) => { const li = el('li', 'live-post'), d = el('details'), s = el('summary'), b = el('div', 'live-body'); s.append(el('span', 'post-type', '공지사항'), el('strong', '', p.title), when(p.created_at)); b.append(wwRich(p.data.text || '')); if (safe(p.data.url)) b.append(link(p.data.url, '자세히 보기')); d.append(s, b); li.append(d); return li; },
    book: (p) => {
      const b = p.data, x = el('article', 'book'), shelf = el('div', 'shelf'), h = el('h3', '', p.title), by = el('p', 'book-by', `${b.by} 지음`);
      x.dataset.tags = `${b.format === '종이책' ? 'paper' : 'ebook'} new`; by.append(el('span', '', [b.format, b.publisher && `${b.publisher} 발행`].filter(Boolean).join(' · ')));
      if (/^data:image\/jpeg;base64,/.test(b.cover || '')) { const c = el('span', 'cover'), i = new Image(); i.src = b.cover; i.alt = `『${p.title}』 표지`; c.append(i); shelf.append(c); }
      x.append(shelf, h, by, el('p', '', b.text || '')); if (safe(b.url)) x.append(link(b.url, '책 보러 가기')); else x.append(el('span', 'soon', '구매 링크 준비 중')); return x;
    },
    course: (p) => {
      const c = p.data, li = el('li'), dl = el('dl'), day = (t) => new Date(`${t}T00:00:00+09:00`).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }), TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      const seats = Number(c.seats) || 0, left = Math.max(0, seats - (Number(c.taken) || 0)), days = c.until ? Math.round((Date.parse(c.until) - Date.parse(TODAY)) / 864e5) : null, over = days !== null && days < 0, full = seats > 0 && !left, shut = over || full, a = el('a', 'more', shut ? '다음 과정 알림 신청' : '신청하기'); if (shut) li.className = 'is-shut'; li.append(el('h4', '', p.title), el('p', '', c.text || ''));
      [['개강일', c.start && day(c.start)], ['신청 마감', c.until && `${day(c.until)}까지`], ['남은 자리', seats ? (left ? `${left}자리 (정원 ${seats}명)` : `없음 (정원 ${seats}명)`) : ''], ['기간', c.weeks], ['대상', c.target], ['일정', c.schedule], ['강사', c.teacher], ['수강료', c.price]].filter((v) => v[1]).forEach(([k, v]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); });
      a.href = `${box.dataset.apply}?name=${encodeURIComponent(p.title)}`; li.append(dl, el('span', `soon${shut ? '' : ' is-open'}`, over ? '모집 마감' : full ? '자리 마감' : days === 0 ? '오늘 마감' : days !== null && days <= 7 ? `마감 ${days}일 전` : '모집 중'), a); return li;
    },
  };
  if (box && location.protocol !== 'file:') (async () => {
    const { live: kind, url, key } = box.dataset;
    const r = await fetch(`${url}/rest/v1/site_posts?select=id,title,data,created_at&kind=eq.${kind}&shown=is.true&order=created_at.desc&limit=30`, { headers: { apikey: key } }); if (!r.ok) return;
    const rows = await r.json(); if (!rows.length) return;
    box.prepend(...rows.map(MAKE[kind]).sort((a, b) => a.classList.contains('is-shut') - b.classList.contains('is-shut'))); box.hidden = false; document.querySelectorAll('[data-live-none]').forEach((x) => { x.hidden = true; }); document.querySelectorAll('[data-live-on]').forEach((x) => { x.hidden = false; }); box.dispatchEvent(new Event('live', { bubbles: true }));
  })().catch(() => {});

  // 실행독서챌린지: 달마다 마지막 5일에 다음 달 회비를 받음 (한국 시간)
  const pay = document.querySelectorAll('[data-pay]');
  if (pay.length) {
    const now = new Date(Date.now() + 9 * 3600e3), y = now.getUTCFullYear(), m = now.getUTCMonth(), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), open = now.getUTCDate() > last - 5;
    const W = '일월화수목금토', d = (n) => `${m + 1}월 ${n}일(${W[new Date(Date.UTC(y, m, n)).getUTCDay()]})`, term = `${d(last - 4)}~${d(last)}`, next = (m + 1) % 12 + 1;
    document.querySelector('.pay-now').textContent = open ? `지금은 ${next}월 참여 회비 결제 기간입니다. ${d(last)}까지 결제할 수 있습니다.` : `다음 결제 기간은 ${term}이며, ${next}월에 참여합니다.`;
    pay.forEach((a) => { a.hidden = !open; }); document.querySelectorAll('[data-pay-off]').forEach((x) => { x.hidden = open; x.textContent = `${d(last - 4)}부터 결제할 수 있습니다`; });
  }
})();
