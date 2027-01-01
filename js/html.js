// 공지사항에 붙여 넣은 HTML 코드를 안전한 글로 바꿈. 허용한 태그와 속성만 남기고, 홈페이지 모양과 섞이지 않게 따로 담음(Shadow DOM)
(() => {
  const TAGS = new Set('html body div section article main header footer nav aside h1 h2 h3 h4 h5 h6 p span a b strong i em u s del ins mark small sub sup br hr wbr ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr th td blockquote q cite code pre kbd figure figcaption picture img details summary time abbr address center font button label style svg g path circle ellipse rect line polyline polygon text tspan defs lineargradient radialgradient stop clippath'.split(' '));
  const DROP = new Set('script noscript iframe frame object embed applet link meta base title head form input select textarea template slot audio video canvas math foreignobject use animate set animatetransform animatemotion'.split(' ')); // 안의 글자까지 버림
  const ATTR = new Set('class id style title alt width height align valign bgcolor color size face border cellpadding cellspacing colspan rowspan span start reversed value type open dir lang role datetime cite viewbox fill fill-rule clip-rule clip-path stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity stroke-opacity d cx cy r rx ry x y x1 y1 x2 y2 dx dy points transform offset stop-color stop-opacity gradientunits gradienttransform text-anchor font-size font-weight font-family letter-spacing preserveaspectratio'.split(' '));
  const css = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@(import|charset|namespace)[^;]*;?/gi, '').replace(/url\(\s*(['"]?)(?!\1?(https:|data:image\/|#))[^)]*\)/gi, 'none').replace(/expression\s*\(|javascript:/gi, '');
  // 문서 전체용 모양(html, body, :root)을 이 글 안에만 적용
  const scope = (t) => css(t).replace(/:root\b/g, ':host').replace(/(^|[{},;>\s])(html|body)(?=[\s,{.:#[>])(?![^{}]*;)/gi, (m, a, n) => `${a}.ww-${n.toLowerCase()}`);
  const BASE = `:host{display:block;contain:layout paint;color:#1E2A30;font-size:18px;line-height:1.85;overflow-wrap:anywhere}*,::before,::after{box-sizing:border-box}img,svg{max-width:100%}img{height:auto}
:where(h1,h2,h3,h4){color:#173B4B;line-height:1.4;margin:1.6em 0 .6em}:where(h1){font-size:1.9em}:where(h2){font-size:1.5em;padding-bottom:.4em;border-bottom:2px solid #D5B47F}:where(h3){font-size:1.22em}:where(p){margin:0 0 1.1em}:where(ul,ol){margin:0 0 1.2em;padding-left:1.4em}:where(li){margin:.35em 0}:where(li)::marker{color:#B08D50}
:where(a){color:#173B4B;text-underline-offset:4px}:where(table){width:100%;margin:1.4em 0;border-collapse:collapse;background:#fff}:where(th,td){padding:12px 14px;border:1px solid #D9D5C8;text-align:left}:where(th){background:#173B4B;color:#fff}:where(blockquote){margin:1.4em 0;padding:18px 22px;border-left:4px solid #D5B47F;background:#fff}:where(hr){margin:2em 0;border:0;border-top:1px solid #D9D5C8}:where(img){border-radius:6px}:where(pre){padding:16px;overflow:auto;background:#12242E;color:#F7F4EC}:where(mark){background:#F3E3BF}:where(button){font:inherit}:where(.ww-body)>:first-child{margin-top:0}`;
  const AFTER = '.ww-html,.ww-body{min-height:0!important;height:auto!important;width:auto!important;max-width:100%!important}.ww-html{overflow:visible!important}.ww-scroll{overflow-x:auto;max-width:100%}';
  const clean = (from, to, pics) => {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { to.append(n.data); continue; } if (n.nodeType !== 1) continue;
      const tag = n.localName.toLowerCase();
      if (tag === 'iframe' || tag === 'video') { const m = (n.getAttribute('src') || '').match(/^(?:https:)?\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,20})/); if (m) { const a = document.createElement('a'); a.href = `https://www.youtube.com/watch?v=${m[1]}`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '유튜브에서 영상 보기'; to.append(a); } continue; }
      if (DROP.has(tag)) continue; if (!TAGS.has(tag)) { clean(n, to, pics); continue; }
      const svg = n.namespaceURI === 'http://www.w3.org/2000/svg', root = tag === 'html' || tag === 'body', x = svg ? document.createElementNS(n.namespaceURI, n.localName) : document.createElement(root ? 'div' : tag);
      if (tag === 'style') { if (svg) continue; x.textContent = scope(n.textContent); to.append(x); continue; }
      for (const a of n.attributes) { const k = a.name.toLowerCase(); if (ATTR.has(k) || /^aria-[a-z]+$/.test(k)) x.setAttribute(a.name, k === 'style' ? css(a.value) : /url\(/i.test(a.value) ? css(a.value) : a.value); }
      if (root) x.classList.add(`ww-${tag}`); if (tag === 'button') x.type = 'button';
      if (tag === 'a') { const u = (n.getAttribute('href') || '').trim(); if (/^(https?:\/\/|mailto:|tel:)/i.test(u)) { x.href = u; if (/^http/i.test(u)) { x.target = '_blank'; x.rel = 'noopener noreferrer'; } } else if (/^#./.test(u)) x.setAttribute('href', u); else if (/^\/(?!\/)/.test(u)) x.setAttribute('href', u); }
      if (tag === 'img') { const p = n.getAttribute('data-pic'), u = p ? pics.get(p) : (n.getAttribute('src') || '').trim(); if (!u || !/^(https:\/\/|data:image\/(png|jpeg|gif|webp);)/i.test(u)) continue; x.src = u; x.decoding = 'async'; x.referrerPolicy = 'no-referrer'; if (!x.hasAttribute('alt')) x.alt = ''; }
      clean(n, x, pics); if (tag === 'table') { const w = document.createElement('div'); w.className = 'ww-scroll'; w.append(x); to.append(w); } else to.append(x);
    }
  };
  // 글에 HTML 코드가 있으면 시작하는 자리를, 없으면 -1 을 돌려줌
  window.wwHtmlAt = (text) => { const m = /(^|\n)[ \t]*(```html[ \t]*\n|<(!--|(?:!doctype|html|head|body|style|div|section|article|main|header|h[1-6]|p|ul|ol|table|figure|blockquote|center|span|strong|b|img|a|br|hr|dl|details|svg|link|meta)\b))/i.exec(text); return m && /<[a-z][^>]*>/i.test(text.slice(m.index)) ? m.index + m[1].length : -1; };
  window.wwHtml = (code, pics = new Map()) => {
    const host = document.createElement('div'), doc = new DOMParser().parseFromString(code.replace(/^\s*```html[ \t]*\n/i, '').replace(/\n\s*```\s*$/, ''), 'text/html'), root = host.attachShadow({ mode: 'open' }), base = document.createElement('style'), after = document.createElement('style'), head = document.createDocumentFragment();
    host.className = 'post-html'; base.textContent = BASE; after.textContent = AFTER;
    doc.head.querySelectorAll('style').forEach((s) => { const x = document.createElement('style'); x.textContent = scope(s.textContent); if (s.media) x.media = s.media; head.append(x); }); doc.head.remove();
    const box = document.createDocumentFragment(); clean(doc, box, pics); root.append(base, head, box, after);
    root.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (!a) return; e.preventDefault(); let id = a.getAttribute('href').slice(1); try { id = decodeURIComponent(id); } catch { /* 그대로 씀 */ } root.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); });
    return host;
  };
})();
