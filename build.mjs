// 작가의 창 홈페이지 만들기: content 폴더의 내용을 읽어 각 페이지를 만듭니다.
// 실행: build.bat 더블 클릭 또는 node build.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, rmdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const fail = (m) => { console.error(`\n[멈춤] ${m}\n기존 홈페이지 파일은 바꾸지 않았습니다.`); process.exit(1); };
const load = (n) => {
  try { return JSON.parse(readFileSync(join(ROOT, 'content', `${n}.json`), 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { return fail(`content/${n}.json 을 읽지 못했습니다. 쉼표나 따옴표가 빠지지 않았는지 확인해 주세요.\n${e.message}`); }
};
const site = load('site'), books = load('books'), authors = load('authors'), { services, process: steps, cost } = load('services');
const challenge = load('challenge'), hero = load('hero'), courses = load('courses'), faq = load('faq'), reviews = load('reviews'), readings = load('readings'), checkup = load('check');
const drafts = existsSync(join(ROOT, 'content', 'drafts.json')) ? load('drafts') : []; // 확인 중인 글: drafts 폴더에 미리보기만 만듦
const posts = load('posts').filter((p) => p.public).sort((a, b) => b.date.localeCompare(a.date));

// ---------- 내용 확인 ----------
const slugOk = (list, name) => { const seen = new Set(); list.forEach((x) => { if (!/^[a-z0-9-]+$/.test(x.slug || '') || seen.has(x.slug)) fail(`${name}: slug "${x.slug}" 는 영문 소문자, 숫자, - 로만 쓰고 겹치지 않아야 합니다.`); seen.add(x.slug); }); };
slugOk(books, 'books.json'); slugOk(authors, 'authors.json'); slugOk(courses, 'courses.json'); slugOk(posts, 'posts.json'); slugOk(drafts, 'drafts.json');
const FORMATS = ['전자책', '종이책'], TYPES = ['공지사항', '출판 이야기'];
const needImage = (f, where) => { if (f && !existsSync(join(ROOT, 'images', f))) fail(`${where}: images 폴더에 ${f} 파일이 없습니다.`); };
const needDate = (d, where) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail(`${where}: 날짜 "${d}" 는 2027-01-15 처럼 적어 주세요.`); };
books.forEach((b) => {
  if (!authors.some((a) => a.slug === b.author)) fail(`books.json: 『${b.title}』의 author "${b.author}" 가 authors.json 에 없습니다.`);
  if (!b.formats.length || b.formats.some((f) => !FORMATS.includes(f))) fail(`books.json: 『${b.title}』의 formats 는 전자책, 종이책만 쓸 수 있습니다.`);
  needImage(b.cover, `books.json 『${b.title}』`); if (b.date) needDate(b.date, `books.json 『${b.title}』`);
});
authors.forEach((a) => needImage(a.photo, `authors.json ${a.name}`));
posts.forEach((p) => { needDate(p.date, `posts.json ${p.title}`); needImage(p.image, `posts.json ${p.title}`); if (!TYPES.includes(p.type)) fail(`posts.json: ${p.title} 의 type 은 공지사항 또는 출판 이야기로 적어 주세요.`); });
slugOk(challenge.notices, 'challenge.json notices'); slugOk(challenge.reviews, 'challenge.json reviews'); challenge.notices.forEach((n) => needDate(n.date, `challenge.json ${n.title}`));
const FT = site.footer; needDate(FT.updated, 'site.json footer.updated');
const MB = site.member || { url: '', key: '', on: [] }, MEMBER_OPEN = Boolean(MB.url && MB.key && MB.on.length);
if (MB.url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(MB.url)) fail('site.json: member.url 은 https://이름.supabase.co 형식이며 끝에 / 가 없어야 합니다.');
if (MB.key && !/^sb_publishable_/.test(MB.key)) fail('site.json: member.key 에는 sb_publishable_ 로 시작하는 공개용 키만 넣습니다. 비밀 키(sb_secret_, service_role)는 절대 넣지 마세요.');
if (MB.on.some((x) => !['google', 'kakao', 'naver', 'email'].includes(x))) fail('site.json: member.on 에는 google, kakao, naver, email 만 쓸 수 있습니다.');
const isUrl = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
if (site.domain && !isUrl(site.domain)) fail('site.json: domain 은 https://주소/ 형식으로 적어 주세요.');
if (site.boardEndpoint && !isUrl(site.boardEndpoint)) fail('site.json: boardEndpoint 는 https:// 로 시작하는 주소여야 합니다.');
if (site.kakaoChat && !/^https:\/\/(pf|open)\.kakao\.com\//.test(site.kakaoChat)) fail('site.json: kakaoChat 은 https://pf.kakao.com/ 이나 https://open.kakao.com/ 으로 시작하는 주소여야 합니다.');
if (site.endpoint && !isUrl(site.endpoint)) fail('site.json: endpoint 는 https:// 로 시작하는 주소여야 합니다.');

// ---------- 도구 ----------
const LIVE = site.domain ? site.domain.replace(/\/*$/, '/') : '';
const SHARE = LIVE || site.previewUrl; // 공유 이미지에 쓰는 주소
const BASE = new URL(SHARE).pathname;
const ID = (x) => `${SHARE}#${x}`; // 구조화 데이터에서 같은 대상을 가리키는 이름
// 본문이 바뀐 날짜를 기억함: sitemap.xml 과 작가 프로필에 실제 수정일을 적기 위함
const MODFILE = join(ROOT, 'content/.lastmod.json'), MODS = existsSync(MODFILE) ? JSON.parse(readFileSync(MODFILE, 'utf8')) : {}, NEWMODS = {};
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const modOf = (path, text) => { const hash = createHash('sha1').update(text).digest('hex').slice(0, 12), old = MODS[path]; return (NEWMODS[path] = old && old.hash === hash ? old : { hash, date: TODAY }).date; };
const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (d) => { const [y, m, n] = d.split('-').map(Number); return `<time datetime="${d}">${y}년 ${m}월 ${n}일</time>`; };
const ver = (f) => createHash('sha1').update(readFileSync(join(ROOT, f))).digest('hex').slice(0, 8);
const V = Object.fromEntries(['css/site.css', 'js/site.js', 'js/slides.js', 'js/form.js', 'js/board.js', 'js/member.js', 'js/admin.js', 'js/my.js', 'js/live.js', 'js/log.js', 'js/talk.js', 'js/posts.js', 'js/write.js', 'js/html.js', 'js/dash.js', 'js/preview.js', 'js/review.js', 'js/check.js', 'js/search.js', 'js/stop.js', 'js/manage.js'].map((f) => [f, `${f}?v=${ver(f)}`]));
// 이미지: 작은 파일이 있고 원본이 그대로일 때만 작은 파일을 씀. 원본을 바꾸면 자동으로 원본을 보여 줌
const SMALL = existsSync(join(ROOT, 'images/small/list.json')) ? JSON.parse(readFileSync(join(ROOT, 'images/small/list.json'), 'utf8')) : {};
function picture(f, w, ht, alt, { sizes = '', lazy = true } = {}) {
  const s = SMALL[f], ok = s && createHash('sha1').update(readFileSync(join(ROOT, 'images', f))).digest('hex').startsWith(s.hash);
  const small = ok ? s.widths.map((x) => [`@/images/small/${f.replace(/\.\w+$/, '')}-${x}.webp`, x]).filter(([u]) => existsSync(join(ROOT, u.slice(2)))) : [];
  const src = small.length ? small[small.length - 1][0] : `@/images/${f}`;
  return `<img src="${h(src)}"${small.length > 1 ? ` srcset="${small.map(([u, x]) => `${h(u)} ${x}w`).join(', ')}" sizes="${sizes}"` : ''} width="${w}" height="${ht}"${lazy ? ' loading="lazy"' : ''} alt="${h(alt)}">`;
}
const authorOf = (b) => authors.find((a) => a.slug === b.author);
const booksOf = (a) => books.filter((b) => b.author === a.slug);
const ext = (url, text, cls = 'more') => `<a class="${cls}" href="${h(url)}" target="_blank" rel="noopener">${h(text)}<span class="sr"> (새 창)</span></a>`;
// 화면 오른쪽 아래의 카카오톡 상담 위젯. 펼치고 접는 것은 details 라 자바스크립트가 없어도 열림
const TALK_OFF = /^(admin|login|unsubscribe)\/|\/write\//, KAKAO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.4.3.7.6.5l4.3-2.9 1.4.1c5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg>';
const talk = site.kakaoChat ? `<details class="talk-box"><summary><span class="talk-open">${KAKAO_ICON}카톡 상담</span><span class="talk-shut"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>닫기</span></summary>
<div class="talk-card"><div class="talk-who"><img src="@/images/small/founder-480.webp" alt="" width="64" height="64" loading="lazy"><p><b>${h(site.ceo)} 대표</b><span>출판사 작가의 창</span></p></div>
<p>출판과 원고, 교육에 대해 궁금한 점을 ${h(site.ceo)} 대표에게 카카오톡으로 바로 물어보세요.</p><a class="btn btn-kakao" href="${h(site.kakaoChat)}" target="_blank" rel="noopener">${KAKAO_ICON}카카오톡 대화 시작하기<span class="sr"> (새 창)</span></a><p class="talk-note">강의나 회의 중에는 답이 늦을 수 있습니다.</p></div></details>` : '';
const kakaoBtn = (cls = 'btn') => (site.kakaoChat ? ext(site.kakaoChat, '카카오톡으로 상담하기', `${cls} btn-kakao`) : '');
const soon = (t = '준비 중') => `<span class="soon">${h(t)}</span>`;

const MENU = [
  ['about/', '출판사 소개', [['about/#intro', '출판사 소개'], ['about/#philosophy', '출판 철학'], ['about/#ceo', '대표 소개'], ['about/#history', '출판사 연혁']]],
  ['books/', '도서 소개', [['books/#all', '전체 도서'], ['books/#new', '신간 도서'], ['books/#ebook', '전자책'], ['books/#paper', '종이책']]],
  ['authors/', '작가 소개', [['authors/#writers', '출간 작가'], ['authors/#interview', '작가 인터뷰'], ['authors/#works', '작가별 도서']]],
  ['publishing/', '출판 서비스', [['publishing/check/', '출판 준비 진단'], ['publishing/#process', '출판 절차'], ['publishing/#editing', '원고 교정·교열'], ['publishing/#design', '표지·내지 디자인'], ['publishing/#marketing', '출판 마케팅'], ['publishing/#consult', '원고 투고·상담']]],
  ['academy/', '작가 아카데미', [['academy/#ebook', '전자책 출판'], ['academy/#paper', '종이책 출판'], ['academy/#ai', 'AI 글쓰기'], ['academy/apply/', '교육 신청'], ['academy/#reviews', '수강 후기']]],
  ['challenge/', '실행독서챌린지', [['challenge/#about', '챌린지 소개'], ['challenge/#rules', '실천 규칙'], ['challenge/#join', '참가 안내'], ['challenge/notice/', '챌린지 공지사항'], ['challenge/log/', '김유성 독서기록']]],
  ['community/', '커뮤니티', [['community/#notice', '공지사항'], ['community/#stories', '출판 이야기'], ['community/board/', '자유게시판'], ['community/#faq', '자주 묻는 질문'], ['community/#inquiry', '문의하기']]],
];

// 글꼴은 화면을 먼저 보여 준 뒤 적용
const FONTS = ['https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600&amp;display=swap', 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css'];
// 로그인 기능에만 쓰는 Supabase 공식 프로그램. 내용이 바뀌면 브라우저가 실행하지 않도록 지문(integrity)을 함께 적음
const LIB = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js', 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p'];
const files = new Map();
// 페이지 하나: 본문 안의 @/ 는 홈페이지 첫 주소를 뜻함
// 보안 규칙: 정한 프로그램만 실행하고, 정한 곳(회원 저장소, 신청 접수)으로만 내용을 보냄
const JS_ON = "document.documentElement.classList.add('js');", FONT_ON = "this.media='all'", sha = (t) => `'sha256-${createHash('sha256').update(t).digest('base64')}'`;
const CSP = `default-src 'none'; script-src 'self' 'unsafe-hashes' ${sha(JS_ON)} ${sha(FONT_ON)} ${LIB[0]}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' data: blob:; media-src 'self'; manifest-src 'self'; connect-src 'self' ${MB.url} https://script.google.com https://script.googleusercontent.com; form-action 'self'; base-uri 'none'`;
const CSP_HTML = CSP.replace("img-src 'self' data: blob:", "img-src 'self' data: blob: https:"); // 공지사항의 HTML 글에는 다른 곳에 올린 그림도 보임
// 검색 결과에 보이는 설명은 네이버 기준에 맞춰 80자 이내로. 여기 없는 페이지는 80자 안에 들어가는 문장까지만 씀
const META = {
  '': '작가의 창은 개인의 경험과 지식을 책으로 만드는 출판사입니다. 전자책·종이책 출판과 책쓰기 교육, 작가 마케팅을 안내합니다.',
  'books/ai-video/': '김유성의 전자책 『AI 영상제작의 기초부터 실전까지』. 영상 제작의 72가지 핵심 개념과 차례, 구매처를 안내합니다.',
  'books/childhood-dream/': '김진아의 에세이 『하다 보니, 어릴 적 꿈을 향해 가고 있었다』. 책 소개와 차례, 저자와 구매처를 안내합니다.',
  'books/safe-table/': '김용연의 전자책 『안전한 식탁의 비밀』. 가정에서 실천하는 식품안전 이야기와 차례, 구매처를 안내합니다.',
  'authors/': '작가의 창과 함께한 김유성, 김진아, 김용연 작가의 프로필과 인터뷰, 쓴 책을 소개합니다.',
  'authors/kim-yuseong/': '김유성 작가(친절한유성쌤) 프로필. 작가의 창 대표이자 유쌤클래스 소장의 이력, 학력, 자격, 저서를 소개합니다.',
  'authors/kim-jina/': '김진아 작가 프로필. 전자책을 쓴 디지털·AI 교육 강사 김진아의 소개글과 이력, 자격, 책, 블로그를 소개합니다.',
  'authors/kim-yongyeon/': '김용연 작가(Yongyeon Kim, OPL) 프로필. 식품 분야에서 32년간 일한 작가의 이력, 관심 분야, 책을 소개합니다.',
};
const clip = (d) => {
  if (d.length <= 80) return d; let t = '';
  for (const s of d.split(/(?<=[.!?]) /)) { if (`${t} ${s}`.trim().length > 80) break; t = `${t} ${s}`.trim(); }
  return t.length >= 25 ? t : `${d.slice(0, 79).replace(/\s+\S*$/, '')}…`;
};
function page({ path, title, seo = '', desc, body, ld = [], crumbs = [], js = [], image = 'images/share.jpg', noindex = false, abs = false, bodyClass = '', kind = 'website', date = '', lib = false }) {
  const mod = noindex ? '' : modOf(path, [title, seo, desc, body].join('\n'));
  const root = abs ? BASE : '../'.repeat(path.split('/').length - 1) || './';
  const top = path.split('/')[0] + '/';
  const full = path ? `${seo || title} - 작가의 창 출판사` : seo || title;
  const nav = MENU.map(([u, t, sub], i) => `<li${u === top ? ' class="here"' : ''}>
<a href="@/${u}"${u === path ? ' aria-current="page"' : ''}>${t}</a><button type="button" class="sub-btn" aria-expanded="false" aria-controls="sub-${i}"><span class="sr">${t} 하위 메뉴</span></button>
<ul id="sub-${i}">${sub.map(([su, st]) => `<li><a href="@/${su}"${su === path ? ' aria-current="page"' : ''}>${st}</a></li>`).join('')}</ul></li>`).join('\n');
  const graph = [...ld];
  if (LIVE && crumbs.length) graph.push({ '@type': 'BreadcrumbList', itemListElement: [['', '홈'], ...crumbs].map(([u, n], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: LIVE + u })) });
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(full)}</title>
<meta name="description" content="${h(META[path] || clip(desc))}">
${noindex ? '<meta name="robots" content="noindex">\n' : '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">\n'}${LIVE && !noindex ? `<link rel="canonical" href="${h(LIVE + path)}">\n<meta property="og:url" content="${h(LIVE + path)}">\n` : ''}<meta property="og:type" content="${kind}">${date ? `\n<meta property="article:published_time" content="${date}T00:00:00+09:00">` : ''}
<meta property="og:site_name" content="작가의 창">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${h(full)}">
<meta property="og:description" content="${h(META[path] || clip(desc))}">
<meta property="og:image" content="${h(SHARE + image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#173B4B">
<meta http-equiv="Content-Security-Policy" content="${js.includes('js/html.js') ? CSP_HTML : CSP}">
${path === '' ? Object.entries(site.searchVerify || {}).filter(([, c]) => c).map(([k, c]) => `<meta name="${k}-site-verification" content="${h(c)}">\n`).join('') : ''}${LIVE ? '<link rel="alternate" type="application/rss+xml" title="작가의 창 새 글" href="@/rss.xml">\n' : ''}<link rel="icon" sizes="16x16 32x32 48x48" href="@/favicon.ico?v=2">
<link rel="icon" type="image/png" sizes="192x192" href="@/images/icon-192.png?v=2">
<link rel="apple-touch-icon" href="@/images/icon-192.png?v=2">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
${FONTS.map((u) => `<link rel="stylesheet" href="${u}" media="print" onload="${FONT_ON}">`).join('\n')}
<noscript>${FONTS.map((u) => `<link rel="stylesheet" href="${u}">`).join('')}</noscript>
<link rel="stylesheet" href="@/${V['css/site.css']}">
${graph.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c').replaceAll('$MOD', mod)}</script>\n` : ''}<script>${JS_ON}</script>
${lib ? `<script src="${LIB[0]}" integrity="${LIB[1]}" crossorigin="anonymous" defer></script>\n` : ''}${['js/site.js', ...js].map((f) => `<script src="@/${V[f]}" defer></script>`).join('\n')}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<a class="skip" href="#main">본문 바로가기</a>
<header class="site-header">
<a class="logo" href="@/">${picture('logo.png', 640, 200, "작가의 창 WRITER'S WINDOW", { lazy: false })}</a>
<nav class="site-nav" id="site-nav" aria-label="주 메뉴"><ul class="menu">
${nav}
</ul><a class="nav-submit nav-find" href="@/search/">홈페이지에서 찾기</a><a class="nav-submit" href="@/submit/">원고 투고</a>${MEMBER_OPEN ? `<a class="nav-submit nav-login" href="@/login/" data-in="@/account/">로그인</a><a class="nav-submit nav-join" href="@/login/?join=1">회원가입</a><button type="button" class="nav-submit nav-out" data-url="${h(MB.url)}" data-key="${h(MB.key)}" data-to="@/" data-lib="${LIB[0]}" data-sri="${LIB[1]}" data-host="${LIVE ? new URL(LIVE).hostname : ''}" hidden>로그아웃</button>` : ''}</nav>
${MEMBER_OPEN ? '<div class="head-in"><a class="head-login" href="@/login/">로그인</a><a class="head-join" href="@/login/?join=1">회원가입</a></div>' : ''}
<a class="head-find" href="@/search/"${path === 'search/' ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><span class="sr">홈페이지에서 찾기</span></a>
<a class="btn btn-main head-cta" href="@/contact/"${path === 'contact/' ? ' aria-current="page"' : ''}>출판 상담</a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav"><span class="bars" aria-hidden="true"></span><span class="sr">메뉴 열기</span></button>
</header>
<main id="main" tabindex="-1">
${body}
</main>
<footer class="site-footer">
<div class="wrap brands"><p class="brands-title" lang="en">Family Brands</p><ul>${FT.brands.map((b) => { const img = picture(b.image, b.width, b.height, b.name); return `<li>${b.url === '/' ? `<a href="@/" aria-label="작가의 창 첫 화면">${img}</a>` : b.url ? `<a href="${h(b.url)}" target="_blank" rel="noopener" aria-label="${h(b.name)} (새 창)">${img}</a>` : `<span>${img}</span>`}</li>`; }).join('')}</ul></div>
<div class="wrap foot-info">
<div><a class="foot-logo" href="@/">${picture('logo-white.png', 700, 220, "작가의 창 WRITER'S WINDOW")}</a></div>
<div><p class="foot-name"><span><b>${h(FT.company)}</b></span><span>대표 ${h(site.ceo)}</span><span>출판사 신고번호 ${h(FT.publisherNo)}</span><span>통신판매업신고 ${h(FT.salesNo)}</span><span>사업자등록번호 ${h(FT.businessNo)}</span></p>
<p><span>주소 ${h(FT.address)}</span>${site.email ? `<span>이메일 <a href="mailto:${h(site.email)}">${h(site.email)}</a></span>` : ''}${FT.phones.map((t) => `<span>${h(t.name)} <a href="tel:${t.number.replace(/\D/g, '')}">${h(t.number)}</a></span>`).join('')}</p>
<p class="foot-end"><span>© ${FT.updated.slice(0, 4)} ${h(FT.company)}. All rights reserved.</span><span>마지막 업데이트 ${FT.updated.replace(/-/g, '.')}</span><span><a href="@/privacy/"><b>개인정보처리방침</b></a></span></p></div>
</div>
</footer>
<a class="to-top" href="#main" aria-label="맨 위로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 12l6-6 6 6"/></svg></a>
${TALK_OFF.test(path) ? '' : talk}
</body>
</html>
`;
  files.set(`${path}${path === '404.html' ? '' : 'index.html'}`, { html: html.replace(/@\//g, root), path, noindex, mod, title, desc, body });
}

// ---------- 되풀이되는 조각 ----------
const cover = (b, { link, lazy = true, alt = '', sizes = '(max-width: 680px) 52vw, 250px' } = {}) => {
  const img = picture(b.cover, b.coverW, b.coverH, alt, { sizes, lazy });
  return link ? `<a class="cover" href="${link}"${alt ? '' : ' tabindex="-1" aria-hidden="true"'}>${img}</a>` : `<span class="cover">${img}</span>`;
};
// 1기 이야기 글이 공개되어 있을 때만 연결
const firstLink = (t) => (posts.some((p) => p.slug === 'first-class') ? `<a class="more" href="@/community/first-class/">${t}</a>` : '');
// 구매처: 서점 아이콘과 링크, ISBN 검색 안내
const buyBox = (b, H = 'h2') => b.buy.length ? `<div class="buy"${H === 'h2' ? ' id="buy"' : ''}><${H}>책 구매하기</${H}><ul class="stores">${b.buy.map((x) => `<li><a href="${h(x.url)}" target="_blank" rel="noopener"${x.icon ? ` data-buy="${b.slug}:${x.icon}"` : ''}>${x.icon ? `<img src="@/images/store-${x.icon}.png" alt="" width="28" height="28">` : ''}<span>${h(x.name)}</span><span class="sr"> (새 창)</span></a></li>`).join('')}</ul>
${b.isbn ? `<div class="isbn"><p>교보문고, 예스24, 알라딘에서 <b>ISBN을 검색하시면</b> ${h(authorOf(b).name)} 작가의 책이 나옵니다.</p><p class="isbn-no"><span>ISBN</span> <strong>${h(b.isbn)}</strong> <button type="button" data-copy="${h(b.isbn)}" hidden>번호 복사</button></p></div>` : ''}</div>` : soon('구매 링크 준비 중');
const TAG = { 전자책: 'ebook', 종이책: 'paper' };
const bookCard = (b, H = 'h3') => `<article class="book" data-tags="${[...b.formats.map((f) => TAG[f]), b.isNew ? 'new' : ''].join(' ').trim()}">
<div class="shelf">${cover(b, { link: `@/books/${b.slug}/` })}</div>
<${H}><a href="@/books/${b.slug}/">${h(b.title)}</a></${H}>
<p class="book-by">${h(authorOf(b).name)} 지음<span>${h([b.formats.join(', '), b.publisher && `${b.publisher} 발행`].filter(Boolean).join(' · '))}</span></p>
<p>${h(b.short)}</p>
${b.buy[0] ? ext(b.buy[0].url, `${b.buy[0].name}에서 책 보기`).replace('<a ', `<a data-buy="${b.slug}:${b.buy[0].icon}" `) : soon('구매 링크 준비 중')}
</article>`;
const face = (a, lazy = true) => a.photo
  ? `<span class="face${a.photoFull ? ' face-full' : ''}">${picture(a.photo, 880, 1101, a.photoAlt, { sizes: '(max-width: 680px) 360px, 480px', lazy })}</span>`
  : booksOf(a)[0] ? `<span class="face face-none">${cover(booksOf(a)[0], { lazy })}</span>` : ''; // 사진이 없으면 쓴 책을 보여 줌
const stepList = `<ol class="steps">${steps.map((s) => `<li><h3>${h(s.name)}</h3><p>${h(s.text)}</p></li>`).join('')}</ol>`;
const postRow = (p) => `<li data-id="${p.slug}"><a href="@/community/${p.slug}/"><span class="post-type">${h(p.type)}</span><strong>${h(p.title)}</strong><span class="post-sum">${h(p.summary)}</span>${day(p.date)}</a></li>`;
const RECRUIT = '모집 중', open = courses.some((c) => c.status === RECRUIT), APPLY = open ? '교육 신청하기' : '다음 과정 알림 신청';
const courseRow = (c) => `<li><h4>${h(c.name)}</h4><p>${h(c.text)}</p><dl><div><dt>기간</dt><dd>${h(c.weeks)}</dd></div>${[['대상', c.target], ['일정', c.schedule], ['강사', c.teacher], ['수강료', c.price]].filter((x) => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${h(v)}</dd></div>`).join('')}</dl>${c.status && !/준비 중/.test(c.status) ? `<span class="soon">${h(c.status)}</span>` : ''}<a class="more" href="@/academy/apply/?course=${c.slug}">${c.status === RECRUIT ? '신청하기' : '알림 신청'}<span class="sr">: ${h(c.name)}</span></a></li>`;
const head = (title, text, links = [], scene = '') => `<section class="page-head${scene ? ` head-${scene}` : ''}"><div class="wrap"><h1>${title}</h1><p>${text}</p>${links.length ? `<nav class="in-page" aria-label="이 페이지의 내용">${links.map(([u, t]) => `<a href="${u}">${t}</a>`).join('')}</nav>` : ''}</div></section>`;
const closing = (title, text, btns = '<a class="btn btn-light" href="@/contact/">출판 상담 신청하기</a><a class="btn btn-line" href="@/submit/">원고 투고하기</a>') => `<section class="closing"><div class="wrap"><h2>${title}</h2><p>${text}</p><div class="btns">${btns}</div></div></section>`;
const empty = (title, text, link = '') => `<div class="empty"><h3>${title}</h3><p>${text}</p>${link}</div>`;

// ---------- 구조화 데이터 (확인된 사실만) ----------
const orgRef = { '@type': 'Organization', '@id': ID('organization'), name: '작가의 창', url: SHARE };
const personId = (a) => `${SHARE}authors/${a.slug}/#person`;
const personRef = (a) => ({ '@type': 'Person', '@id': personId(a), name: a.name, jobTitle: a.role, url: `${SHARE}authors/${a.slug}/` });
const orgName = (name) => ({ '@type': 'Organization', name });
// 작가 프로필: 화면에 보이는 내용만 적음
const person = (a) => { const p = a.profile || {}, s = a.seo || {}; return { ...personRef(a), description: a.short, ...(s.alternateName ? { alternateName: s.alternateName } : {}), ...(a.photo ? { image: `${SHARE}images/${a.photo}` } : {}), ...(p.posts ? { worksFor: p.posts.slice(0, 3).map(([n]) => n === '출판사 작가의 창' ? orgRef : orgName(n)) } : {}), ...(s.alumniOf ? { alumniOf: s.alumniOf.map((n) => ({ '@type': 'CollegeOrUniversity', name: n })) } : {}), ...(p.certs ? { hasCredential: p.certs.map((n) => ({ '@type': 'EducationalOccupationalCredential', name: n.replace(/ 등$/, '') })) } : {}), ...(p.areas ? { knowsAbout: p.areas.map(([n]) => n) } : {}), ...(s.sameAs ? { sameAs: s.sameAs } : {}) }; };
const ORG = { ...orgRef, alternateName: [site.nameEn, '작가의 창 출판사', '출판사 작가의 창'], description: site.description, slogan: site.slogan, foundingDate: site.foundingYear, founder: personRef(authors.find((a) => a.name === site.ceo)), logo: `${SHARE}images/logo.png`, image: `${SHARE}images/share.jpg`, ...(site.email ? { email: site.email } : {}), telephone: '+82-' + FT.phones[0].number.replace(/^0/, ''), address: { '@type': 'PostalAddress', addressCountry: 'KR', streetAddress: FT.address } };
const bookLd = (b) => ({ '@type': 'Book', '@id': `${SHARE}books/${b.slug}/#book`, url: `${SHARE}books/${b.slug}/`, name: b.title, alternativeHeadline: b.subtitle, author: personRef(authorOf(b)), inLanguage: 'ko', description: b.short, image: `${SHARE}images/${b.cover}`, genre: b.subject, ...(b.isbn ? { isbn: b.isbn } : {}), ...(b.date ? { datePublished: b.date } : {}), ...(b.publisher ? { publisher: { '@type': 'Organization', name: b.publisher } } : {}), bookFormat: b.formats.includes('종이책') ? 'https://schema.org/Paperback' : 'https://schema.org/EBook', ...(b.buy[0] ? { sameAs: b.buy.map((x) => x.url).filter((u) => !/search/.test(u)) } : {}) });
const faqLd = (list) => ({ '@type': 'FAQPage', mainEntity: list.map(([q, x]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: x } })) });
// 검색 설명이 너무 짧은 글은 본문 앞부분을 이어 붙임
const longDesc = (summary, body) => { let t = summary; for (const l of body) { if (t.length >= 70) break; if (!/^(- |#)/.test(l)) t += ` ${l}`; } return t.length > 130 ? `${t.slice(0, 128).replace(/\s+\S*$/, '')}…` : t; };
const FAQ_LD = { '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };

// 관리자가 쓰고 고치고 지우는 게시판: log(김유성 독서기록), notice(공지사항). 글은 Supabase 에, 미리 만든 글은 이 홈페이지 파일에 있음
const BOARDS = { log: { home: 'challenge/log/', list: 'challenge/log/#board', root: 'challenge/log/', name: '김유성 독서기록', top: ['challenge/', '실행독서챌린지'] }, notice: { home: 'community/', list: 'community/#notice', root: 'community/notice/', name: '공지사항', top: ['community/', '커뮤니티'] } };
const boardAt = (b, post = null) => (MEMBER_OPEN ? ` data-board="${b}" data-url="${h(MB.url)}" data-key="${h(MB.key)}" data-home="@/${BOARDS[b].home}" data-back="@/${BOARDS[b].list}" data-view="@/${BOARDS[b].root}view/" data-write="@/${BOARDS[b].root}write/" data-img="@/images/log/"${post === null ? '' : ` data-post="${post}"${b === 'log' ? ' data-login="@/login/"' : ''}`}` : '');
const writeBtn = (b) => (MEMBER_OPEN ? `<a class="btn btn-main board-write" href="@/${BOARDS[b].root}write/" hidden>글쓰기</a>` : '');
const SOURCE = { log: {}, notice: {} }; // 미리 만든 글을 고칠 때 글쓰기 화면이 불러오는 원래 내용
// 후기: 승인된 후기 목록과 회원이 쓰는 양식. 고를 것(targets)이 있으면 교육 후기
const CLASSES = { 'class-1': '전자책 출판하기 1기', ...Object.fromEntries(courses.map((c) => [c.slug, c.name])) };
const reviewBox = (kind, target, targets, none) => `<div data-reviews="${kind}"${target ? ` data-target="${target}"` : ''} data-url="${h(MB.url)}" data-key="${h(MB.key)}"${targets ? ` data-names="${h(JSON.stringify(targets))}"` : ''}>${none}<div class="quotes review-list" hidden></div>
<p class="review-login" hidden>로그인한 회원은 후기를 쓸 수 있습니다. <a href="@/login/">로그인하고 후기 쓰기</a></p>
<details class="review-write" hidden><summary>후기 쓰기</summary><form novalidate>${targets ? `<div class="field"><label>들은 교육<select name="target"><option value="">골라 주세요</option>${Object.entries(targets).map(([k, t]) => `<option value="${k}">${h(t)}</option>`).join('')}</select></label></div>` : ''}<div class="field"><label>후기<small>10자에서 1,000자</small><textarea name="body" rows="5" maxlength="1000"></textarea></label></div>
<div class="field agree"><label><input type="checkbox" name="agree"><span>이 후기를 이름(별명)과 함께 홈페이지에 공개하는 데 동의합니다. 출판사가 확인한 뒤 공개하며, 내 정보에서 언제든지 지울 수 있습니다.</span></label></div><button class="btn btn-main" type="submit">후기 보내기</button><p class="form-msg" role="status"></p></form></details></div>`;
const liveAt = (kind) => (MEMBER_OPEN ? `data-live="${kind}" data-url="${h(MB.url)}" data-key="${h(MB.key)}"` : ''); // 관리자가 올린 내용이 들어올 자리

// ---------- 메인 ----------
const interviews = authors.filter((a) => a.interview);
const homePosts = posts.filter((p) => p.slug !== 'first-class').slice(0, 3); // 1기 이야기는 바로 위에서 소개
const ceo = authors.find((a) => a.name === site.ceo) || authors[0];
const newBooks = books.filter((b) => b.isNew).slice(0, 3);
// 슬라이드 배경 장면: PC와 휴대폰용 사진을 따로 씀
const stage = (n, inner = '', first = false) => `<div class="stage"><picture><source media="(max-width: 900px)" srcset="@/images/scene/${n}-m.webp"><img src="@/images/scene/${n}.webp" width="2000" height="1125" alt=""${first ? ' fetchpriority="high"' : ' loading="lazy"'}></picture>${inner}</div>`;
const COURSE_IDS = [['전자책 출판', 'ebook'], ['종이책 출판', 'paper'], ['AI 글쓰기', 'ai'], ['작가 활동', 'writer']];
page({
  path: '', title: '작가의 창 출판사 - 전자책·종이책 출판과 책쓰기 교육', desc: site.description, js: ['js/slides.js', 'js/live.js'], ld: [ORG, { '@type': 'WebSite', '@id': ID('website'), name: '작가의 창', alternateName: ['작가의 창 출판사', site.nameEn], inLanguage: 'ko', url: SHARE, publisher: { '@id': ID('organization') } }, ...newBooks.map(bookLd)], bodyClass: 'home',
  body: `<section class="slides" aria-roledescription="슬라이드" aria-label="작가의 창 소개">
<div class="slide slide-1 on" role="group" aria-label="1 / 3">${stage('books', hero.links.map((l) => [l, books.find((b) => b.slug === l.book)]).filter((x) => x[1]).map(([l, b]) => `<a href="@/books/${b.slug}/" style="${['x', 'y', 'w', 'h'].map((k, i) => `--${k}:${l.pc[i]}%;--m${k}:${l.phone[i]}%`).join(';')}"><span class="sr">『${h(b.title)}』 상세 보기</span></a>`).join(''), true)}<div class="wrap">
<div class="slide-text"><p class="brand">작가의 창 <span lang="en">Writer's Window</span></p><h1>당신의 이야기가<br>세상을 만나는 창</h1><p>개인의 경험과 지식을 책으로 만들어 독자와 연결하는 출판사입니다.</p>
<div class="btns"><a class="btn btn-light" href="@/contact/">출판 상담</a><a class="btn btn-line" href="@/submit/">원고 투고</a></div></div>
</div></div>
<div class="slide slide-2" role="group" aria-label="2 / 3"><div class="portrait">${picture(ceo.photo, 880, 1101, `작가의 창 대표 ${ceo.name}`, { sizes: '(max-width: 900px) 100vw, 60vw', lazy: false })}</div><div class="wrap">
<div class="slide-text"><h2>책의 주인공은<br>언제나 작가입니다</h2><p>AI는 창작을 돕는 도구로 씁니다. 작가의 경험과 진정성, 사실 확인, 저작권 존중을 중심에 둡니다.</p>
<div class="btns"><a class="btn btn-light" href="@/about/#philosophy">출판 철학</a></div></div>
</div></div>
<div class="slide slide-3" role="group" aria-label="3 / 3">${stage('desk')}<div class="wrap">
<div class="slide-text"><h2>첫 상담부터<br>홍보까지 함께</h2><p>제목도 원고도 없는 단계에서 시작할 수 있습니다. 나누고 싶은 경험이면 충분합니다.</p>
<div class="btns"><a class="btn btn-light" href="@/publishing/">출판 서비스</a></div></div>
</div></div>
<div class="slide-nav" hidden><div class="wrap">
<button type="button" data-to="0">출판사 소개</button><button type="button" data-to="1">책의 원칙</button><button type="button" data-to="2">함께하는 과정</button>
<button type="button" class="slide-stop" aria-label="자동 넘김 멈추기"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-stop" d="M9 6v12M15 6v12"/><path class="i-play" d="M8 5l11 7-11 7z"/></svg></button>
</div></div>
</section>

<section class="sec" aria-labelledby="t-about"><div class="wrap split">
<h2 id="t-about">생각을 글로,<br>글을 책으로,<br>책을 세상으로</h2>
<div><p class="lead">자신만의 지식과 경험이 있어도 책으로 정리하는 일은 어렵습니다. 작가의 창은 그 첫 문장부터 독자를 만나는 날까지 곁에서 돕기 위해 시작했습니다.</p>
<p>교육에서 쓴 원고를 출판으로 잇고, 출간 뒤에는 작가와 책을 알리는 일까지 함께 준비합니다.</p>
<a class="more" href="@/about/">출판사 소개 보기</a></div>
</div></section>

<section class="sec sec-white" aria-labelledby="t-service"><div class="wrap">
<div class="sec-head"><h2 id="t-service">책을 만드는 일,<br>책을 알리는 일</h2><a class="more" href="@/publishing/">출판 서비스 전체 보기</a></div>
<div class="panes">${[['출판', '전자책과 종이책을 기획부터 유통 등록까지 함께 준비합니다.', 'publishing/#services'], ['교육', '작가 아카데미에서 주제 찾기부터 원고 완성까지 배웁니다.', 'academy/'], ['제작 지원', '교정·교열, 표지와 내지 디자인, EPUB 제작을 돕습니다.', 'publishing/#editing'], ['작가 마케팅', '작가 프로필과 홍보영상, 온라인 홍보를 준비합니다.', 'publishing/#marketing']].map(([t, x, u]) => `<a href="@/${u}"><h3>${t}</h3><p>${x}</p></a>`).join('')}</div>
</div></section>

<section class="sec" aria-labelledby="t-books"><div class="wrap">
<div class="sec-head"><div><h2 id="t-books">1기 작가의 책</h2><p class="head-sub">전자책 출판하기 1기 클래스에서 세 작가가 쓴 책입니다.</p></div><a class="more" href="@/books/">전체 도서 보기</a></div>
<div class="books">${newBooks.length ? newBooks.map((b) => bookCard(b)).join('\n') : empty('새 책을 준비하고 있습니다', '출간하면 이곳에서 소개하겠습니다.')}</div>
</div></section>

<section class="sec sec-white" aria-labelledby="t-authors"><div class="wrap">
<div class="sec-head"><h2 id="t-authors">책을 쓴 사람들</h2><a class="more" href="@/authors/">작가 소개 보기</a></div>
<ul class="names">${authors.slice(0, 3).map((a) => `<li>${face(a) || '<span></span>'}<div><h3><a href="@/authors/${a.slug}/">${h(a.name)}</a></h3><p class="role">${h(a.role)}</p></div><div><p>${h(a.short)}</p>${booksOf(a).map((b) => `<p class="wrote"><a href="@/books/${b.slug}/">『${h(b.title)}』</a></p>`).join('')}</div></li>`).join('')}</ul>
</div></section>

<section class="sec" data-live-on hidden><div class="wrap"><div class="sec-head"><h2>지금 모집하는 교육</h2><a class="more" href="@/academy/">작가 아카데미 보기</a></div><ul class="courses live-courses" ${liveAt('course')} data-apply="@/academy/apply/"></ul></div></section>

<section class="sec sec-forest" aria-labelledby="t-academy"><div class="wrap split">
<div><h2 id="t-academy">작가 아카데미</h2><p>쓰고 싶은 이야기를 원고로, 원고를 책으로 만드는 실습 과정입니다. 일정과 수강료는 정해지면 알려드립니다.</p><div class="btns"><a class="btn btn-light" href="@/academy/">교육 과정 보기</a><a class="btn btn-line" href="@/academy/apply/">${APPLY}</a></div></div>
<ul class="course-lines">${courses.map((c) => `<li><span>${h(c.name)}</span><span>${h(c.weeks)}</span></li>`).join('')}</ul>
</div></section>

<section class="sec" aria-labelledby="t-process"><div class="wrap">
<div class="sec-head"><h2 id="t-process">출판은 이렇게 진행합니다</h2><a class="more" href="@/publishing/#process">출판 절차 자세히 보기</a></div>
${stepList}
<div class="check-link"><p><strong>내 원고는 지금 어느 단계일까요?</strong> 여섯 가지 질문에 답하면 지금 할 일을 알려 드립니다.</p><a class="btn btn-main" href="@/publishing/check/">출판 준비 진단하기</a></div>
</div></section>

<section class="sec sec-white" aria-labelledby="t-cases"><div class="wrap split">
<h2 id="t-cases">4주 동안,<br>세 사람이 세 권을<br>썼습니다</h2>
<div><p class="lead">2026년 11월 전자책 출판하기 1기 클래스에서 김유성, 김진아, 김용연 작가가 각자의 경험을 책으로 만들었습니다. 세 권 모두 12월에 출간했습니다.</p>
${firstLink('1기 클래스 이야기 읽기')}
${interviews.length ? `<p>${interviews.map((a) => ext(a.interview, `${a.name} 작가 인터뷰`)).join(' ')}</p>` : ''}</div>
</div></section>

<section class="sec" aria-labelledby="t-posts"><div class="wrap">
<div class="sec-head"><h2 id="t-posts">출판 이야기</h2><a class="more" href="@/community/">커뮤니티 보기</a></div>
${homePosts.length ? `<ul class="posts">${homePosts.map(postRow).join('')}</ul>` : empty('첫 글을 준비하고 있습니다', '')}
</div></section>
${closing('당신의 이야기는 무엇인가요?', '제목도 원고도 없어도 괜찮습니다.')}`,
});

// ---------- 출판사 소개 ----------
page({
  path: 'about/', title: '출판사 소개', seo: '출판사 소개, 출판 철학과 연혁', desc: '작가의 창은 김유성 대표가 2026년에 설립한 출판사입니다. 출판 철학, 대표 소개, 연혁을 안내합니다.', ld: [ORG], crumbs: [['about/', '출판사 소개']],
  body: `${head('출판사 소개', '작가의 생각과 이야기를 세상과 연결하는 창입니다.', [['#intro', '출판사 소개'], ['#philosophy', '출판 철학'], ['#ceo', '대표 소개'], ['#history', '연혁']])}
<section class="sec" id="intro"><div class="wrap split"><h2>작가의 창은<br>어떤 출판사인가요?</h2><div>
<p class="lead">작가의 창(Writer's Window)은 개인의 경험과 전문 지식을 책으로 기록하고 독자와 연결하는 출판사입니다.</p>
<p>강사의 강의 노하우, 직장인의 실무 경험, 소상공인의 사업 이야기, 삶에서 얻은 깨달음은 모두 책의 소재가 됩니다. 전자책에서 시작해 종이책 출판과 작가 발굴로 넓혀 갑니다.</p>
<dl class="rows"><div><dt>출판사명</dt><dd>작가의 창 (Writer's Window)</dd></div><div><dt>대표</dt><dd>${h(site.ceo)}</dd></div><div><dt>설립</dt><dd>${h(site.foundingYear)}년</dd></div><div><dt>하는 일</dt><dd>전자책·종이책 출판, 출판 교육, 제작 지원, 작가 마케팅</dd></div>${site.business.map((b) => `<div><dt>${h(b.name)}</dt><dd>${h(b.value)}</dd></div>`).join('')}</dl></div></div></section>
<section class="sec sec-white" id="philosophy"><div class="wrap split"><h2>AI는 도구이고,<br>주인공은 작가입니다</h2><div>
<p class="lead">${h(site.philosophy)}</p><p>작가의 창은 AI를 창작을 돕는 도구로 씁니다. 작가의 고유한 경험과 진정성, 사실 확인과 저작권 존중을 중심에 둡니다.</p>
<dl class="rows"><div><dt>지식</dt><dd>경험과 전문 지식을 기록합니다.</dd></div><div><dt>창작</dt><dd>이야기를 독창적인 콘텐츠로 키웁니다.</dd></div><div><dt>성장</dt><dd>쓰고 펴내며 새 역량을 발견합니다.</dd></div><div><dt>소통</dt><dd>책으로 작가와 독자를 연결합니다.</dd></div><div><dt>영감</dt><dd>한 사람의 이야기가 다른 사람의 시작이 됩니다.</dd></div></dl></div></div></section>
<section class="sec" id="ceo"><div class="wrap split split-photo">${face(ceo)}<div><h2>대표 ${h(ceo.name)}</h2><p class="role">${h(ceo.role)}</p>${ceo.bio.map((p) => `<p>${h(p)}</p>`).join('')}<div class="links"><a class="more" href="@/authors/${ceo.slug}/">작가 ${h(ceo.name)} 보기</a>${ceo.links.slice(0, 1).map((l) => ext(l.url, l.name)).join('')}</div></div></div></section>
<section class="sec sec-white" id="brands"><div class="wrap"><h2>교육과 출판, 홍보를 잇습니다</h2><dl class="trio"><div><dt>유쌤클래스</dt><dd>AI 글쓰기와 출판 교육으로 예비 작가를 만납니다.</dd></div><div><dt>작가의 창</dt><dd>도서를 기획하고 출판하며 유통을 돕습니다.</dd></div><div><dt>민들레미디어</dt><dd>디자인과 홍보영상, 작가 홈페이지, 온라인마케팅을 맡습니다.</dd></div></dl></div></section>
<section class="sec" id="history"><div class="wrap split"><h2>출판사 연혁</h2><ol class="history">${site.history.map((x) => `<li>${day(x.date)}<div><strong>${h(x.text)}</strong>${x.note ? `<p>${h(x.note)}</p>` : ''}</div></li>`).join('')}</ol></div></section>
${closing('함께 만들 다음 책을 기다립니다', '쓰고 싶은 이야기를 들려주세요.')}`,
});

// ---------- 도서 ----------
page({
  path: 'books/', title: '도서 소개', seo: '도서 소개, 신간 전자책과 종이책', desc: '작가의 창 작가들이 쓴 전자책과 종이책을 소개합니다. 신간, 전자책, 종이책으로 나누어 볼 수 있습니다.', js: ['js/live.js'], ld: books.map(bookLd), crumbs: [['books/', '도서 소개']],
  body: `${head('도서 소개', '자신의 경험과 지식을 책으로 옮긴 작가들의 이야기입니다. 책마다 발행한 출판사를 함께 적었습니다.')}
<section class="sec sec-tight"><div class="wrap">
<div class="filters" role="group" aria-label="도서 분류" hidden>${[['all', '전체 도서'], ['new', '신간 도서'], ['ebook', '전자책'], ['paper', '종이책']].map(([k, t]) => `<button type="button" data-filter="${k}" aria-pressed="${k === 'all'}">${t}</button>`).join('')}</div>
<p class="count" role="status"></p>
<h2 class="sr">도서 목록</h2>
<div class="books" data-list ${liveAt('book')}>${books.map((b) => bookCard(b)).join('\n')}</div>
<div class="empty" data-empty hidden><h3>아직 소개할 책이 없습니다</h3><p>이 분류의 책은 출간하면 소개하겠습니다.</p></div>
</div></section>
${closing('다음 책은 당신의 이야기일 수 있습니다', '원고가 있다면 투고를, 아직 없다면 상담을 이용해 주세요.')}`,
});
books.forEach((b) => {
  const a = authorOf(b), spec = [['저자', `<a href="@/authors/${a.slug}/">${h(a.name)}</a>`], ['발행처', h(b.publisher)], ['발행일', b.date ? day(b.date) : ''], ['형식', h([b.formats.join(', '), b.file].filter(Boolean).join(', '))], ['분야', h(b.subject)], ['ISBN', h(b.isbn)]];
  page({
    path: `books/${b.slug}/`, js: MEMBER_OPEN ? ['js/preview.js', 'js/review.js'] : [], title: `${b.title} (${a.name})`, desc: `${a.name} 작가의 ${b.formats.join('·')} 『${b.title}』. ${b.short} 저자 소개와 차례, 구매처를 안내합니다.`, image: existsSync(join(ROOT, `images/share-${b.slug}.jpg`)) ? `images/share-${b.slug}.jpg` : undefined, ld: [bookLd(b)], crumbs: [['books/', '도서 소개'], [`books/${b.slug}/`, b.title]],
    body: `<section class="book-top"><div class="wrap"><div class="shelf">${cover(b, { lazy: false, alt: `『${b.title}』 표지`, sizes: '(max-width: 680px) 60vw, 310px' })}</div><div>
<p class="back"><a href="@/books/">도서 소개</a></p><h1>${h(b.title)}</h1><p class="lead">${h(b.subtitle)}</p>${MEMBER_OPEN ? `<button type="button" class="btn read-open" data-preview="${b.slug}" data-title="${h(b.title)}" data-url="${h(MB.url)}" data-key="${h(MB.key)}" hidden>본문 미리보기</button>` : ''}${buyBox(b)}
<dl class="rows">${spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${v || soon()}</dd></div>`).join('')}</dl>
${b.note ? `<p class="small">${h(b.note)}</p>` : ''}${MEMBER_OPEN ? `<p class="heart" data-slug="${b.slug}" data-login="@/login/"><button type="button" class="btn" aria-pressed="false">관심 도서에 담기</button><span role="status"></span></p>` : ''}</div></div></section>
<section class="sec sec-white"><div class="wrap split"><h2>책 소개</h2><div>${b.intro.map((p, i) => `<p${i ? '' : ' class="lead"'}>${h(p)}</p>`).join('')}${b.readers ? `<h3>이런 분께 권합니다</h3><p>${h(b.readers)}</p>` : ''}</div></div></section>
${(b.quotes || []).length ? `<section class="sec"><div class="wrap split"><h2>책 속 문장</h2><div class="quotes">${b.quotes.map((q) => `<blockquote>${h(q)}</blockquote>`).join('')}</div></div></section>` : ''}
${b.toc.length ? `<section class="sec"><div class="wrap split"><h2>차례</h2><ol class="toc">${b.toc.map((t) => `<li>${h(t)}</li>`).join('')}</ol></div></section>` : ''}
<section class="sec sec-white"><div class="wrap split${a.photo ? ' split-photo' : ''}">${a.photo ? face(a) : `<h2>${h(a.name)}</h2>`}<div>${a.photo ? `<h2>${h(a.name)}</h2>` : ''}<p class="role">${h(a.role)}</p><p>${h(a.bio[0])}</p><a class="more" href="@/authors/${a.slug}/">작가 소개 보기</a></div></div></section>
${MEMBER_OPEN ? `<section class="sec" id="reviews"><div class="wrap split"><h2>독자 후기</h2>${reviewBox('book', b.slug, null, '<p class="review-none">아직 공개된 후기가 없습니다. 읽은 느낌을 들려주세요.</p>')}</div></section>` : ''}
${books.length > 1 ? `<section class="sec sec-white"><div class="wrap"><h2>함께 볼 책</h2><div class="books books-two">${books.filter((x) => x !== b).slice(0, 3).map((x) => bookCard(x)).join('\n')}</div></div></section>` : ''}`,
  });
});

// ---------- 작가 ----------
page({
  path: 'authors/', title: '작가 소개', seo: '작가 소개, 전자책을 쓴 사람들', desc: `작가의 창과 함께한 ${authors.map((a) => `${a.name}(『${booksOf(a)[0]?.title}』)`).join(', ')} 작가의 프로필과 책을 소개합니다.`, ld: [{ '@type': 'ItemList', name: '작가의 창 출간 작가', itemListElement: authors.map((a, i) => ({ '@type': 'ListItem', position: i + 1, name: a.name, url: `${SHARE}authors/${a.slug}/` })) }], crumbs: [['authors/', '작가 소개']],
  body: `${head('작가 소개', '자신의 이야기를 책으로 옮긴 사람들입니다.', [['#writers', '출간 작가'], ['#interview', '작가 인터뷰'], ['#works', '작가별 도서']])}
<section class="sec" id="writers"><div class="wrap"><h2>출간 작가</h2><ul class="people people-big">${authors.map((a) => `<li>${face(a)}<div><h3><a href="@/authors/${a.slug}/">${h(a.name)}</a></h3><p class="role">${h(a.role)}</p><p>${h(a.short)}</p><a class="more" href="@/authors/${a.slug}/">작가 소개 보기<span class="sr">: ${h(a.name)}</span></a></div></li>`).join('')}</ul></div></section>
<section class="sec sec-white" id="interview"><div class="wrap split"><h2>작가 인터뷰</h2>${interviews.length ? `<ul class="plain">${interviews.map((a) => `<li>${ext(a.interview, `${a.name} 작가 인터뷰`)}</li>`).join('')}</ul>` : empty('첫 인터뷰를 준비하고 있습니다', '책을 쓰게 된 계기와 집필 과정을 작가에게 직접 듣겠습니다.')}</div></section>
<section class="sec" id="works"><div class="wrap split"><h2>작가별 도서</h2><dl class="rows works">${authors.map((a) => `<div><dt>${h(a.name)}</dt><dd>${booksOf(a).map((b) => `<a href="@/books/${b.slug}/">『${h(b.title)}』</a>`).join('<br>') || soon()}</dd></div>`).join('')}</dl></div></section>
${closing('작가의 이름으로 만날 날을 기다립니다', '첫 책을 준비하는 분도 상담할 수 있습니다.')}`,
});
const authorName = (a) => `<p class="back"><a href="@/authors/">작가 소개</a></p><h1>${h(a.name)}${a.profile?.nameEn ? ` <span class="name-en" lang="en">${h(a.profile.nameEn)}</span>` : ''}</h1><p class="role">${h(a.role)}</p>${a.profile?.lab ? `<p class="lab">${h(a.profile.lab)}</p>` : ''}`;
// 자세한 프로필(profile)이 있는 작가: 좌우명과 소개글을 먼저, 이력과 관심 분야를 이어서 보여 줌
const authorIntro = (a) => a.profile ? `${a.profile.quote ? `<p class="author-quote">${h(a.profile.quote)}</p>` : ''}<h2 class="author-path">${h(a.profile.aboutTitle || '작가 소개글')}</h2>${a.profile.about.map((p) => `<p>${h(p)}</p>`).join('')}` : a.bio.map((p, i) => `<p${a.photo || i ? '' : ' class="lead"'}>${h(p)}</p>`).join('');
const tickList = (x, cls = '') => `<ul class="ticks${cls}">${x.map((t) => `<li>${h(t)}</li>`).join('')}</ul>`;
const pairList = (x, cls = '') => `<dl class="rows${cls}">${x.map(([t, d]) => `<div><dt>${h(t)}</dt><dd>${h(d)}</dd></div>`).join('')}</dl>`;
const authorMore = (p) => [['현재 활동', p.posts], ['주요 이력', p.career], ['학력', p.education], ['자격', p.certs], ['관심 분야와 활동 영역', p.areas]].filter(([, x]) => x)
  .map(([t, x], i) => `<section class="sec sec-white${i ? ' sec-join' : ''}"><div class="wrap split"><h2>${t}</h2>${Array.isArray(x[0]) ? pairList(x, x === p.posts ? ' rows-posts' : '') : tickList(x, x.length > 9 ? ' ticks-two' : '')}</div></section>`).join('\n');
authors.forEach((a) => page({
  path: `authors/${a.slug}/`, title: `${a.name} 작가`, seo: `${a.name} 작가 프로필, 저서와 이력`, desc: a.seo?.desc || `${a.role} ${a.name}. ${a.short}`, kind: 'profile', image: existsSync(join(ROOT, `images/share-${a.slug}.jpg`)) ? `images/share-${a.slug}.jpg` : a.photo ? `images/${a.photo}` : undefined, ld: [{ '@type': 'ProfilePage', '@id': `${SHARE}authors/${a.slug}/`, url: `${SHARE}authors/${a.slug}/`, name: `${a.name} 작가 프로필`, inLanguage: 'ko', dateModified: '$MOD', isPartOf: { '@id': ID('website') }, mainEntity: person(a) }, ...booksOf(a).map(bookLd), ...(a.faq ? [faqLd(a.faq)] : [])], crumbs: [['authors/', '작가 소개'], [`authors/${a.slug}/`, a.name]],
  body: `<section class="author-top"><div class="wrap split${a.photo ? ' split-photo' : ''}">${a.photo ? `${face(a, false)}<div>${authorName(a)}` : `<div>${authorName(a)}</div><div>`}${authorIntro(a)}${a.links.length ? `<div class="links">${a.links.map((l) => ext(l.url, l.name)).join('')}</div>` : ''}</div></div></section>
${a.profile ? authorMore(a.profile) : ''}
<section class="sec${a.profile ? '' : ' sec-white'}"><div class="wrap"><h2>${h(a.name)} 작가의 책</h2><div class="books books-two">${booksOf(a).length === 1 ? `${bookCard(booksOf(a)[0])}${buyBox(booksOf(a)[0], 'h3')}` : booksOf(a).map((b) => `<div>${bookCard(b)}${buyBox(b, 'h3')}</div>`).join('\n') || empty('다음 책을 준비하고 있습니다', '')}</div>${a.profile?.coBooks ? `<h3 class="co-title">함께 쓴 책</h3><ul class="co-books">${a.profile.coBooks.map(([t, y, u, c]) => `<li><a href="${h(u)}" target="_blank" rel="noopener"><img src="@/images/${c}" alt="『${h(t)}』 표지" width="480" height="676" loading="lazy" decoding="async"><strong>${h(t)}</strong><span>${y}년 · 교보문고</span><span class="sr"> (새 창)</span></a></li>`).join('')}</ul>` : ''}</div></section>
${a.profile?.plans ? `<section class="sec sec-white"><div class="wrap split"><h2>앞으로 쓸 책</h2><div>${tickList(a.profile.plans)}<p class="small">집필 계획이며 제목과 내용은 바뀔 수 있습니다.</p></div></div></section>` : ''}
${a.faq ? `<section class="sec${a.profile?.plans ? '' : ' sec-white'}"><div class="wrap split"><h2>${h(a.name)} 작가에 대해 자주 묻는 질문</h2><div class="faq">${a.faq.map(([q, x]) => `<details><summary>${h(q)}</summary><p>${h(x)}</p></details>`).join('')}</div></div></section>` : ''}
${a.interview ? `<section class="sec"><div class="wrap split"><h2>작가 인터뷰</h2><p>${ext(a.interview, '인터뷰 읽기')}</p></div></section>` : ''}`,
}));

// ---------- 출판 서비스 ----------
page({
  path: 'publishing/', title: '출판 서비스', seo: '전자책·종이책 출판 서비스와 절차', desc: '전자책·종이책 출판, 원고 교정·교열, 표지·내지 디자인, 출판 마케팅까지 상담부터 홍보까지의 절차를 안내합니다.', crumbs: [['publishing/', '출판 서비스']],
  ld: services.map((s) => ({ '@type': 'Service', name: s.name, description: s.short, provider: { '@type': 'Organization', name: '작가의 창' } })),
  body: `${head('출판 서비스', '상담에서 시작해 원고와 디자인, 출간과 홍보까지 이어집니다.', [['#process', '출판 절차'], ['#services', '서비스 구성'], ['#cost', '비용과 기간'], ['#editing', '원고 교정·교열'], ['#design', '표지·내지 디자인'], ['#marketing', '출판 마케팅'], ['#consult', '원고 투고·상담']], 'desk')}
<section class="sec" id="process"><div class="wrap"><h2>출판 절차</h2>${stepList}<div class="check-link"><p><strong>내 원고는 지금 어느 단계일까요?</strong> 여섯 가지 질문에 답하면 지금 할 일을 알려 드립니다.</p><a class="btn btn-main" href="@/publishing/check/">출판 준비 진단하기</a></div></div></section>
<section class="sec sec-white" id="services"><div class="wrap"><h2>서비스 구성</h2><div class="service-list">${services.map((s) => `<article id="s-${s.id}"><h3>${h(s.name)}</h3><p>${h(s.short)}</p><ul>${s.items.map((i) => `<li>${h(i)}</li>`).join('')}</ul></article>`).join('')}</div>
</div></section>
<section class="sec sec-white sec-join" id="cost"><div class="wrap split"><div><h2>비용과 기간</h2><p>같은 책이 없듯 작업도 책마다 다릅니다. 아래 네 가지를 듣고 비용과 기간을 안내합니다.</p><div class="btns"><a class="btn btn-main" href="@/contact/">비용 상담하기</a>${kakaoBtn()}</div></div><dl class="rows">${cost.map(([t, x]) => `<div><dt>${h(t)}</dt><dd>${h(x)}</dd></div>`).join('')}</dl></div></section>
<section class="sec" id="editing"><div class="wrap split"><h2>원고 교정·교열</h2><div><p class="lead">맞춤법부터 문장의 흐름, 사실 관계까지 독자의 눈으로 다시 읽습니다.</p><dl class="rows"><div><dt>교정</dt><dd>맞춤법과 띄어쓰기, 잘못 쓴 글자를 바로잡습니다.</dd></div><div><dt>교열</dt><dd>어색한 문장과 표현, 앞뒤가 맞지 않는 내용을 다듬습니다.</dd></div><div><dt>사실 확인</dt><dd>숫자와 인용, 출처를 작가와 함께 확인합니다.</dd></div></dl></div></div></section>
<section class="sec sec-white" id="design"><div class="wrap split"><h2>표지·내지 디자인</h2><div><p class="lead">책의 첫인상과 읽는 편안함을 함께 만듭니다.</p><dl class="rows"><div><dt>표지</dt><dd>책의 주제와 독자에 맞는 표지를 디자인합니다.</dd></div><div><dt>내지</dt><dd>글자와 여백, 그림의 위치를 읽기 편하게 편집합니다.</dd></div><div><dt>EPUB</dt><dd>휴대폰과 전자책 단말기에서 읽는 파일로 만듭니다.</dd></div></dl></div></div></section>
<section class="sec" id="marketing"><div class="wrap split"><h2>출판 마케팅</h2><div><p class="lead">책이 나온 다음, 독자가 책과 작가를 알아볼 수 있게 준비합니다.</p><dl class="rows">${services.find((s) => s.id === 'branding').about.map(([t, x]) => `<div><dt>${h(t)}</dt><dd>${h(x)}</dd></div>`).join('')}</dl></div></div></section>
<section class="sec sec-white" id="consult"><div class="wrap"><h2>원고 투고·상담</h2><div class="choice"><a href="@/contact/"><h3>출판 상담</h3><p>아이디어만 있거나 원고를 쓰는 중이라면 상담에서 시작하세요.</p><span class="more">상담 신청하기</span></a><a href="@/submit/"><h3>원고 투고</h3><p>완성했거나 거의 다 쓴 원고가 있다면 원고를 소개해 주세요.</p><span class="more">투고하기</span></a></div></div></section>`,
});

// ---------- 출판 준비 진단 ----------
page({
  path: 'publishing/check/', title: '출판 준비 진단', seo: '내 원고는 어느 단계일까, 출판 준비 진단', desc: '여섯 가지 질문에 답하면 지금 출판 준비의 어느 단계인지와 다음에 할 일을 알려 드립니다. 1분이면 끝납니다.', js: ['js/check.js'], crumbs: [['publishing/', '출판 서비스'], ['publishing/check/', '출판 준비 진단']],
  body: `${head('출판 준비 진단', '여섯 가지 질문에 답하면 지금 단계와 다음에 할 일을 알려 드립니다.', [], 'desk')}
<section class="sec sec-tight"><div class="wrap check" data-results="${h(JSON.stringify(checkup.results))}">
<div class="check-top" hidden><p class="check-at" role="status"></p><div class="check-bar" aria-hidden="true"><i></i></div></div>
<form novalidate hidden>${checkup.questions.map((q) => `<fieldset data-q="${q.id}" hidden><legend>${h(q.q)}</legend>${q.a.map(([v, t]) => `<label><input type="radio" name="${q.id}" value="${v}"><span>${h(t)}</span></label>`).join('')}</fieldset>`).join('')}
<p class="check-msg" role="alert"></p><div class="btns"><button type="submit" class="btn btn-main">다음</button><button type="button" class="btn check-prev" hidden>이전 질문</button></div></form>
<div class="check-result" tabindex="-1" hidden><p class="check-label">지금 단계</p><h2 class="check-stage"></h2><p class="lead check-text"></p><h3>지금 해 보면 좋은 일</h3><ol class="check-todo"></ol>
<div class="btns"><a class="btn" data-to="submit" href="@/submit/">원고 투고하기</a><a class="btn" data-to="learn" href="@/academy/">작가 아카데미 보기</a><a class="btn" data-to="consult" href="@/contact/?check=1">이 결과로 상담 신청하기</a></div><p class="links"><button type="button" class="forgot check-again">처음부터 다시 하기</button></p></div>
<p class="small check-note">답은 이 화면에서만 쓰고 저장하지 않습니다. 상담 신청을 누르면 결과가 상담 양식에 미리 적히고, 보내기 전에 고치거나 지울 수 있습니다.</p>
<noscript><p class="notice">진단하려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript></div></section>`,
});
page({
  path: 'search/', title: '홈페이지에서 찾기', desc: '작가의 창의 책과 작가, 출판 이야기, 교육, 독서기록을 한 번에 찾습니다.', noindex: true, js: ['js/search.js'],
  body: `${head('홈페이지에서 찾기', '책과 작가, 출판 이야기, 교육, 독서기록을 한 번에 찾습니다.')}
<section class="sec sec-tight"><div class="wrap search" data-search="@/data/search.json?v=$SEARCH" data-root="@/"${MEMBER_OPEN ? ` data-url="${h(MB.url)}" data-key="${h(MB.key)}"` : ''}><form role="search" class="search-form"><label class="sr" for="search-q">찾을 말</label><input id="search-q" type="search" maxlength="60" autocomplete="off" placeholder="예: 전자책, 김유성, 식품안전"><button type="submit" class="btn btn-main">찾기</button></form>
<p class="search-say" role="status"></p><div class="filters" role="group" aria-label="종류" hidden></div><ul class="posts search-list" hidden></ul><button type="button" class="btn search-more" hidden>더 보기</button><noscript><p class="notice">찾으려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript></div></section>`,
});
if (MEMBER_OPEN) page({
  path: 'unsubscribe/', title: '새 소식 메일 그만 받기', desc: '작가의 창 새 소식 메일의 수신을 거부하는 페이지입니다.', noindex: true, js: ['js/stop.js'],
  body: `${head('새 소식 메일 그만 받기', '단추를 누르면 바로 처리됩니다. 로그인하지 않아도 됩니다.')}
<section class="sec sec-tight"><div class="wrap" data-stop data-url="${h(MB.url)}" data-key="${h(MB.key)}"><button type="button" class="btn btn-main">수신 거부하기</button><p class="lead" role="status"></p><p>회원 정보는 그대로 남습니다. 다시 받고 싶으면 내 정보에서 바꿀 수 있습니다.</p></div></section>`,
});

// ---------- 아카데미 ----------
const group = ([g, id]) => { const list = courses.filter((c) => c.group === g); return list.length ? `<section class="course-group" id="${id}"><h3>${g}</h3><ul class="courses">${list.map(courseRow).join('')}</ul></section>` : `<section class="course-group" id="${id}"><h3>${g}</h3><p>${soon()}</p></section>`; };
page({
  path: 'academy/', title: '작가 아카데미', seo: '책쓰기 교육, 작가 아카데미', desc: '전자책 출판, 종이책 출판, AI 글쓰기 등 작가의 창이 준비하는 교육 과정과 기간을 안내합니다.', js: ['js/live.js', ...(MEMBER_OPEN ? ['js/review.js'] : [])], crumbs: [['academy/', '작가 아카데미']],
  body: `${head('작가 아카데미', '매주 결과물을 하나씩 남기며 자신의 책에 가까워지는 실습 과정입니다.', [['#ebook', '전자책 출판'], ['#paper', '종이책 출판'], ['#ai', 'AI 글쓰기'], ['@/academy/apply/', '교육 신청'], ['#reviews', '수강 후기']])}
<section class="sec" id="first"><div class="wrap split"><div><h2>1기 클래스는<br>이렇게 진행했습니다</h2><p>2026년 11월에 진행한 전자책 출판하기 과정입니다.</p>${firstLink('1기 이야기 읽기')}</div><ol class="weeks"><li><b>1주</b><div><h3>주제 선정과 목차 기획</h3><p>주제, 가제, 목차</p></div></li><li><b>2주</b><div><h3>AI를 활용한 원고 집필</h3><p>전자책 원고 초안</p></div></li><li><b>3주</b><div><h3>원고 완성과 전자책 디자인</h3><p>최종 원고, 표지, 전자책 파일</p></div></li><li><b>4주</b><div><h3>최종 점검과 출판 도전</h3><p>전자책 출판 준비</p></div></li></ol></div></section>
<section class="sec" data-live-on hidden><div class="wrap"><h2>모집 중인 과정</h2><ul class="courses live-courses" ${liveAt('course')} data-apply="@/academy/apply/"></ul></div></section>
<section class="sec sec-white" id="courses"><div class="wrap"><h2>${open ? '교육 과정' : '준비하고 있는 과정'}</h2>${open ? '' : '<p class="notice"><span data-live-none>지금 모집 중인 과정은 없습니다. </span>아래 기간은 계획이며, 일정과 강사, 수강료는 정해지는 대로 알려드립니다.</p>'}${COURSE_IDS.map(group).join('')}</div></section>
<section class="sec" id="reviews"><div class="wrap split"><h2>수강 후기</h2>${(() => { const old = reviews.length ? `<div class="quotes">${reviews.map((x) => `<blockquote>${h(x.text)}<footer>${h(x.by)}</footer></blockquote>`).join('')}</div>` : empty('수강 후기를 준비하고 있습니다', '수강생이 직접 쓰고 공개에 동의한 후기만 싣겠습니다.').replace('class="empty"', 'class="empty review-none"'); return MEMBER_OPEN ? reviewBox('course', '', CLASSES, old) : old; })()}</div></section>
<section class="closing"><div class="wrap"><h2>다음 과정을 기다리신다면</h2><p>관심 있는 과정을 알려주세요. 일정이 정해지면 안내합니다.</p><div class="btns"><a class="btn btn-light" href="@/academy/apply/">${APPLY}</a></div></div></section>`,
});

// ---------- 커뮤니티 ----------
const BOARD_OPEN = Boolean(site.boardEndpoint);
const NOTICES = posts.filter((p) => p.type === '공지사항');
const list = (t) => { const x = posts.filter((p) => p.type === t); return x.length ? `<ul class="posts">${x.map(postRow).join('')}</ul>` : empty('아직 올린 글이 없습니다', '새 소식이 생기면 이곳에서 알려드리겠습니다.'); };
const faqGroups = [...new Set(faq.map((f) => f.group))];
page({
  path: 'community/', title: '커뮤니티', seo: '출판 이야기와 자주 묻는 질문', desc: '작가의 창 공지사항과 출판 이야기, 출판과 교육에 관해 자주 묻는 질문을 모았습니다.', js: ['js/posts.js'], ld: [FAQ_LD], crumbs: [['community/', '커뮤니티']],
  body: `${head('커뮤니티', '작가의 창 소식과 책을 만드는 이야기를 나눕니다.', [['#notice', '공지사항'], ['#stories', '출판 이야기'], ['@/community/board/', '자유게시판'], ['#faq', '자주 묻는 질문'], ['#inquiry', '문의하기']])}
<section class="sec" id="notice"${boardAt('notice')}><div class="wrap"><div class="sec-head"><h2>공지사항</h2>${writeBtn('notice')}</div><ul class="posts" data-rows${NOTICES.length ? '' : ' hidden'}>${NOTICES.map(postRow).join('')}</ul><div data-rows-none${NOTICES.length ? ' hidden' : ''}>${empty('아직 올린 글이 없습니다', '새 소식이 생기면 이곳에서 알려드리겠습니다.')}</div></div></section>
<section class="sec sec-white" id="stories"><div class="wrap"><h2>출판 이야기</h2>${list('출판 이야기')}</div></section>
<section class="sec sec-white sec-join" id="board"><div class="wrap split"><h2>자유게시판</h2><div><p class="lead">책을 읽은 감상, 글을 쓰며 든 생각, 나누고 싶은 이야기를 자유롭게 적는 곳입니다.</p>${BOARD_OPEN ? '' : `<p>${soon('글쓰기 준비 중')}</p>`}<div class="btns"><a class="btn btn-main" href="@/community/board/">자유게시판 가기</a></div></div></div></section>
<section class="sec" id="faq"><div class="wrap split"><h2>자주 묻는 질문</h2><div class="faq">${faqGroups.map((g) => `<h3>${h(g)}</h3>${faq.filter((f) => f.group === g).map((f) => `<details><summary>${h(f.q)}</summary><p>${h(f.a)}</p></details>`).join('')}`).join('')}</div></div></section>
<section class="sec sec-white" id="inquiry"><div class="wrap split"><h2>문의하기</h2><div><p class="lead">출판과 관련한 문의는 상담 양식으로 남겨 주세요.</p><dl class="rows"><div><dt>이메일</dt><dd>${site.email ? `<a href="mailto:${h(site.email)}">${h(site.email)}</a>` : soon()}</dd></div></dl><div class="btns"><a class="btn btn-main" href="@/contact/">출판 상담 신청하기</a>${kakaoBtn()}</div></div></div></section>`,
});
const rich = (lines) => { let out = '', ul = false; for (const l of lines) { const li = l.startsWith('- '); if (li !== ul) { out += li ? '<ul>' : '</ul>'; ul = li; } out += li ? `<li>${h(l.slice(2))}</li>` : l.startsWith('### ') ? `<h3>${h(l.slice(4))}</h3>` : l.startsWith('## ') ? `<h2>${h(l.slice(3))}</h2>` : `<p>${h(l)}</p>`; } return out + (ul ? '</ul>' : ''); };
const postPage = (p, draft) => { const notice = !draft && p.type === '공지사항'; page({
  path: `${draft ? 'drafts' : 'community'}/${p.slug}/`, noindex: draft, title: p.title, desc: longDesc(p.summary, p.body), kind: 'article', date: p.date, crumbs: [['community/', '커뮤니티'], [`community/${p.slug}/`, p.title]], image: p.image ? `images/${p.image}` : undefined,
  ld: [{ '@type': 'Article', headline: p.title, description: p.summary, datePublished: p.date, inLanguage: 'ko', author: orgRef, publisher: orgRef, mainEntityOfPage: `${SHARE}community/${p.slug}/`, image: `${SHARE}images/${p.image || 'share.jpg'}` }],
  js: notice ? ['js/html.js', 'js/posts.js'] : [],
  body: `${draft ? '<div class="wrap"><p class="notice notice-top"><strong>공개 전 초안입니다.</strong> 내 컴퓨터에서만 보입니다.</p></div>' : ''}<article class="article"${notice ? boardAt('notice', p.slug) : ''}><header><p class="back"><a href="@/community/#${p.type === '공지사항' ? 'notice' : 'stories'}">${h(p.type)}</a></p><h1>${h(p.title)}</h1><p class="log-meta">${day(p.date)}</p></header><div class="post-body">${p.image ? `<img src="@/images/${h(p.image)}" alt="${h(p.imageAlt)}">` : ''}${rich(p.body)}${p.source ? ext(p.source.url, p.source.name) : ''}</div></article>
<section class="sec sec-white"><div class="wrap"><h2>다른 글</h2><ul class="posts">${posts.filter((x) => x !== p).slice(0, 3).map(postRow).join('')}</ul></div></section>`,
}); };
posts.forEach((p) => postPage(p, false)); drafts.forEach((p) => postPage(p, true));

// ---------- 실행독서챌린지 (content/challenge.json) ----------
const C = challenge, ym = (m) => { const [y, n] = m.split('-').map(Number); return [y, n]; };
const PAY = (cls) => `${ext(C.payUrl, `회비 ${C.fee} 결제하기`, cls).replace('<a ', '<a data-pay ')}<span class="pay-off" data-pay-off hidden></span>`;
const noteRow = (n) => `<li><a href="@/challenge/notice/${n.slug}/"><span class="post-type">${n.past ? '지난 모집' : '공지'}</span><strong>${h(n.title)}</strong><span class="post-sum">${h(n.summary)}</span>${day(n.date)}</a></li>`;
const logRow = (r) => `<li><a href="@/challenge/log/${r.slug}/"><span class="post-type">독서기록</span><strong>${h(r.title)}</strong><span class="post-sum">${h(r.summary)}</span>${r.date ? day(r.date) : ''}</a></li>`;
const now = C.logs[0], allLogs = C.logs.reduce((n, l) => n + l.entries.length, 0) + C.tips.length, firstYear = ym(C.logs[C.logs.length - 1].month)[0];
const RULES = [
  ['이달의 책과 고른 이유', '매월 초', '읽을 책을 정하고 책 제목, 저자, 고른 이유를 담은 정사각형 이미지를 게시판에 올립니다.'],
  ['4주 독서 목표', '매월 초', '책의 전체 쪽수를 4주로 나누고, 주마다 읽을 시작 쪽과 마지막 쪽을 정사각형 이미지로 만들어 올립니다.'],
  ['매일 읽을 분량', '매월 초', '한 주의 목표를 하루 분량으로 나누어, 4주 동안 날마다 읽을 쪽수를 정사각형 이미지로 만들어 올립니다.'],
  ['오늘의 읽기 완료', '매일', '목표한 분량을 읽은 뒤 자신의 독서목표 글에 날짜와 ‘읽기완료!’를 댓글로 남깁니다.'],
];
const POWERS = [['깊이 생각하는 힘', '긴 논리를 따라가고 여러 관점을 비교하며 생각의 깊이를 키웁니다.'], ['좋은 질문을 만드는 힘', '문제의 핵심을 이해하고 이유와 근거를 묻는 습관을 만듭니다.'], ['정보를 판단하는 힘', 'AI가 제시한 정보도 비판적으로 살필 배경지식을 쌓습니다.'], ['지식을 연결하는 힘', '서로 다른 분야의 생각을 이어 새로운 관점을 발견합니다.'], ['배움을 실천하는 힘', '책에서 만난 통찰을 일상과 일의 작은 행동으로 바꿉니다.']];
page({
  path: 'challenge/', title: '실행독서챌린지', seo: '실행독서챌린지, 한 달 한 권 온라인 독서모임', desc: `한 달에 한 권, 읽고 싶은 책을 골라 4주간 읽고 매일 기록하는 온라인 독서모임입니다. 월 회비는 ${C.fee}입니다.`, js: ['js/live.js'], crumbs: [['challenge/', '실행독서챌린지']],
  body: `${head('실행독서챌린지', '한 달에 한 권, 읽고 싶은 책을 골라 읽고 삶에서 하나를 실행합니다.', [['#about', '챌린지 소개'], ['#choose', '책 고르기'], ['#rules', '실천 규칙'], ['#join', '참가 안내'], ['#news', '공지와 독서기록']])}
<section class="sec" id="about"><div class="wrap split"><h2>독서의 완성은<br>마지막 페이지가<br>아닙니다</h2><div>
<p class="lead">책장을 덮는 순간, 진짜 독서가 시작됩니다.</p><p>읽고 끝나는 독서가 아니라 생각을 나누고 행동으로 연결하는 독서입니다. 내가 고른 책을 4주 동안 읽고 날마다 기록하며, 배운 것 가운데 하나를 작은 행동으로 옮깁니다.</p>
<dl class="rows"><div><dt>한 달 목표</dt><dd>내가 고른 책 한 권</dd></div><div><dt>기간</dt><dd>매월 4주</dd></div><div><dt>인증</dt><dd>매일 읽기 완료 댓글</dd></div><div><dt>회비</dt><dd>월 ${h(C.fee)}</dd></div><div><dt>진행</dt><dd>AI콘텐츠마케팅연구소 유쌤클래스 김유성</dd></div></dl></div></div></section>
<section class="sec sec-white" id="choose"><div class="wrap"><h2>이번 달 책은 내가 고릅니다</h2><dl class="trio"><div><dt>읽고 싶은 책이면 무엇이든</dt><dd>정해진 공통 도서는 없습니다. 자기계발, 경영, 인문, 소설, 에세이, 기술 서적까지 마음이 가는 책을 고릅니다.</dd></div><div><dt>나의 속도에 맞는 한 권</dt><dd>두께와 난이도를 스스로 판단해 4주 안에 다 읽을 수 있는 책을 고릅니다.</dd></div><div><dt>서로 다른 책, 함께하는 기록</dt><dd>다른 회원의 독서계획을 보며 다양한 책을 만나고 꾸준한 습관을 만듭니다.</dd></div></dl>
<p class="notice">요즘 고민하는 문제, 일에 바로 써 보고 싶은 주제, 오래 미뤄 둔 책에서 시작해 보세요. 책은 직접 사거나 도서관에서 빌려 준비합니다.</p></div></section>
<section class="sec" id="rules"><div class="wrap"><h2>매월 실천하는 네 가지 규칙</h2>
<ol class="steps steps-four">${RULES.map(([t, w, x]) => `<li><h3>${t}</h3><p class="role">${w}</p><p>${x}</p></li>`).join('')}</ol>
<div class="split plan"><div><h3>280쪽 책이라면 이렇게 나눕니다</h3><p>하루에 10쪽이면 4주 만에 한 권을 다 읽습니다.</p><p>${ext(C.sampleUrl, '실제 독서목표 글 보기')}</p></div>
<dl class="rows">${[1, 2, 3, 4].map((w) => `<div><dt>${w}주차</dt><dd>${(w - 1) * 70 + 1}~${w * 70}쪽</dd></div>`).join('')}<div><dt>댓글 예시</dt><dd>2027년 1월 1일 읽기완료!</dd></div></dl></div>${MEMBER_OPEN ? '<div class="split plan"><div><h3>읽은 날을 달력에 남겨 보세요</h3></div><div><p>작가의 창 회원은 내 정보에서 이달의 책을 적고, 날마다 읽은 쪽수를 남길 수 있습니다. 얼마나 읽었는지와 이어 읽은 날 수가 보이고, 7일 연속이나 완주를 이루면 배지를 받습니다. 나만 볼 수 있는 기록이며, 챌린지 참가자의 댓글 인증은 그대로 독서목표 게시판에 남깁니다.</p><a class="more" href="@/account/#reading">내 독서 달력 열기</a></div></div>' : ''}</div></section>
<section class="sec sec-forest" id="why"><div class="wrap split"><div><h2>AI 시대일수록<br>생각하는 힘이<br>중요합니다</h2><p>AI가 빠르게 답을 내놓을수록 무엇을 묻고 무엇을 판단할지는 우리에게 달려 있습니다. AI는 도구이고, 생각의 주인은 나입니다.</p></div>
<dl class="powers">${POWERS.map(([t, x]) => `<div><dt>${t}</dt><dd>${x}</dd></div>`).join('')}</dl></div></section>
<section class="sec" id="join"><div class="wrap split"><div><h2>참가 안내</h2><p>회비는 책값이 아니라 꾸준함을 위한 약속입니다.</p></div><div>
<p class="lead">참여할 달의 전달 마지막 5일 동안 월 회비 ${h(C.fee)}을 결제합니다.</p>
<dl class="rows"><div><dt>결제 기간</dt><dd><strong class="pay-now">매월 마지막 5일 동안 다음 달 회비를 결제합니다.</strong></dd></div><div><dt>참여 자격</dt><dd>결제를 확인하면 그달 한 달 동안 정회원으로 참여합니다.</dd></div><div><dt>독서 계획</dt><dd>매월 초에 책을 고르고 이미지 3장을 독서목표 게시판에 올립니다.</dd></div><div><dt>매일 읽기</dt><dd>4주 동안 읽고 자신의 글에 완료 댓글을 남깁니다.</dd></div><div><dt>별도 준비</dt><dd>책값은 회비에 들어 있지 않습니다.</dd></div></dl>
<div class="btns">${PAY('btn btn-main')}${ext(C.boardUrl, '독서목표 게시판 보기', 'btn')}</div>
<p class="small">결제와 게시판은 유쌤클래스 홈페이지에서 새 창으로 열립니다. 개인의 성과를 보장하는 프로그램은 아니며, 변화는 각자의 참여와 실천에 달려 있습니다.</p>
<h3 class="refund-title">환불 안내</h3><dl class="rows">${C.refund.map(([t, x]) => `<div><dt>${h(t)}</dt><dd>${h(x)}</dd></div>`).join('')}</dl><p class="small">유쌤클래스 결제 페이지의 환불 기준입니다. ${ext(C.payUrl, '환불 안내 전체 보기', '')}</p></div></div></section>
<section class="sec sec-white" id="news"><div class="wrap"><div class="sec-head"><h2>공지사항</h2><a class="more" href="@/challenge/notice/">공지 전체 보기</a></div><ul class="posts">${C.notices.slice(0, 3).map(noteRow).join('')}</ul></div></section>
<section class="sec"><div class="wrap"><div class="sec-head"><h2>김유성 독서기록</h2><a class="more" href="@/challenge/log/">독서기록 전체 보기</a></div><p class="lead">${ym(now.month).map((n, i) => n + (i ? '월' : '년')).join(' ')}에 고른 책은 『${h(now.book)}』입니다.</p><ul class="posts">${C.reviews.slice(0, 3).map(logRow).join('')}</ul></div></section>
${closing('읽는 사람에서, 실행하는 사람으로', '책 한 권의 배움으로 삶 속의 작은 변화를 시작해 보세요.', `${PAY('btn btn-light')}<a class="btn btn-line" href="#rules">실천 규칙 보기</a>`)}`,
});
page({
  path: 'challenge/notice/', title: '실행독서챌린지 공지사항', desc: '실행독서챌린지의 모집 소식, 선정도서와 독서 계획, 응원의 글을 모았습니다.', crumbs: [['challenge/', '실행독서챌린지'], ['challenge/notice/', '공지사항']],
  body: `${head('실행독서챌린지 공지사항', '모집 소식과 선정도서, 독서 계획을 안내합니다.')}
<section class="sec sec-tight"><div class="wrap"><h2 class="sr">공지 목록</h2><ul class="posts">${C.notices.map(noteRow).join('')}</ul><p class="links"><a class="more" href="@/challenge/#join">지금 참가 방법 보기</a></p></div></section>`,
});
const years = [...new Set(C.logs.map((l) => ym(l.month)[0]))];
// 게시판: 제목과 책은 challenge.json 의 logs·tips, 본문과 날짜는 readings.json 에서 가져옴
const idOf = (u) => new URL(u).searchParams.get('idx');
const LOGS = [...C.logs.flatMap((l) => l.entries.map((e) => ({ ...e, book: l.book }))), ...C.tips.map((e) => ({ ...e, book: '' }))].map((e) => {
  const id = idOf(e.url), x = readings[id]; if (!x) fail(`readings.json: ${id} 글이 없습니다 (${e.title}).`); needDate(x.date, `readings.json ${id}`);
  for (const b of x.body) for (const [f] of b.img || []) if (!existsSync(join(ROOT, 'images/log', f))) fail(`readings.json ${id}: images/log/${f} 파일이 없습니다.`);
  return { ...e, id, ...x, slug: e.slug || id, thumb: existsSync(join(ROOT, `images/log/${id}-t.webp`)) ? `${id}-t.webp` : '', review: C.reviews.find((v) => v.slug === e.slug) };
}).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
if (new Set(LOGS.map((l) => l.slug)).size !== LOGS.length) fail('독서기록 주소가 겹칩니다.');
if (LOGS.length !== Object.keys(readings).length) fail('readings.json 에 목록에 없는 글이 있습니다.');
const dot = (d) => `<time datetime="${d}">${d.replace(/-/g, '.')}</time>`, logHref = (e) => `@/challenge/log/${e.slug}/`;
const entry = (e) => `<a href="${logHref(LOGS.find((l) => l.url === e.url))}">${h(e.title)}</a>`;
const boardRow = (l, i) => `<li data-id="${l.slug}" data-year="${l.date.slice(0, 4)}"><a href="${logHref(l)}"><span class="log-no">${LOGS.length - i}</span>${l.thumb ? `<img src="@/images/log/${l.thumb}" alt="" width="84" height="84" loading="lazy" decoding="async">` : '<span class="log-noimg" aria-hidden="true">영상</span>'}<strong>${h(l.title)}</strong><span class="log-book">${l.book ? `『${h(l.book)}』` : '독서 방법'}</span>${dot(l.date)}</a></li>`;
page({
  path: 'challenge/log/', title: '김유성 독서기록', seo: '김유성 실행독서챌린지 독서기록', desc: `김유성 소장이 ${firstYear}년부터 한 달에 한 권씩 읽고 남긴 독서기록 ${allLogs}편을 게시판으로 모았습니다.`, js: ['js/log.js', 'js/posts.js'], crumbs: [['challenge/', '실행독서챌린지'], ['challenge/log/', '김유성 독서기록']],
  body: `${head('김유성 독서기록', `${firstYear}년부터 읽은 책 ${C.logs.length}권, 독서기록 ${allLogs}편입니다.`, [['#board', '독서기록 게시판'], ['#books', '달마다 읽은 책']])}
<section class="sec sec-white" id="board" tabindex="-1"${boardAt('log')}><div class="wrap"><div class="board-head"><h2>독서기록 게시판</h2><p class="log-count" role="status">전체 ${allLogs}편</p>${writeBtn('log')}</div>
<form class="log-tool" role="search" hidden><label><span class="sr">독서기록 검색</span><input type="search" maxlength="40" placeholder="책 이름, 제목"></label><label><span class="sr">연도 고르기</span><select><option value="">모든 연도</option>${[...new Set(LOGS.map((l) => l.date.slice(0, 4)))].map((y) => `<option value="${y}">${y}년</option>`).join('')}</select></label></form>
<ol class="log-list" data-log data-rows>${LOGS.map(boardRow).join('\n')}</ol><p class="board-state log-none" hidden>찾는 글이 없습니다. 다른 낱말로 찾아보세요.</p><nav class="log-pages" aria-label="게시판 쪽 이동" hidden></nav></div></section>
<section class="sec" id="books"><div class="wrap"><h2>달마다 읽은 책</h2><p class="shelf-help">책 이름을 누르면 그 달의 기록이 나옵니다.</p>
${years.map((y) => `<div class="split log-year" id="y${y}"><h3>${y}년</h3><div class="log-books">${C.logs.filter((l) => ym(l.month)[0] === y).map((l) => `<details><summary><span class="log-month">${ym(l.month)[1]}월</span><strong>${h(l.book)}</strong>${l.by ? `<span class="log-by">${h(l.by)}</span>` : ''}</summary><ul>${l.entries.map((e) => `<li>${entry(e)}</li>`).join('')}</ul></details>`).join('')}</div></div>`).join('\n')}
<div class="split log-year log-tips"><h3>독서 방법</h3><ul class="ticks">${C.tips.map((e) => `<li>${entry(e)}</li>`).join('')}</ul></div></div></section>
${closing('이번 달, 어떤 책을 읽고 싶으세요?', '한 달에 한 권, 함께 읽고 기록해 보세요.', '<a class="btn btn-light" href="@/challenge/#join">참가 안내 보기</a>')}`,
});
const chPage = (dir, name, x, others, row) => page({
  path: `challenge/${dir}/${x.slug}/`, title: x.title, desc: x.summary, crumbs: [['challenge/', '실행독서챌린지'], [`challenge/${dir}/`, name], [`challenge/${dir}/${x.slug}/`, x.title]],
  ld: x.date ? [{ '@type': 'Article', headline: x.title, description: x.summary, datePublished: x.date, inLanguage: 'ko', author: personRef(ceo), publisher: orgRef, image: `${SHARE}images/share.jpg` }] : [],
  body: `<article class="article"><header><p class="back"><a href="@/challenge/${dir}/">${name}</a></p><h1>${h(x.title)}</h1>${x.date ? day(x.date) : ''}</header>${x.past ? '<p class="notice notice-past"><strong>지난 모집입니다.</strong> 신청이 끝났습니다.</p>' : ''}${rich(x.body)}<div class="links">${x.past ? '<a class="more" href="@/challenge/#join">지금 참가 방법 보기</a>' : ''}${x.url ? ext(x.url, '유쌤클래스에서 원문 보기') : ''}</div></article>
<section class="sec sec-white"><div class="wrap"><h2>다른 공지</h2><ul class="posts">${others.filter((o) => o !== x).slice(0, 3).map(row).join('')}</ul></div></section>`,
});
C.notices.forEach((n) => chPage('notice', '챌린지 공지사항', n, C.notices, noteRow));
// 독서기록 본문: 글은 글로, 옛 블로그 글을 통째로 담은 그림은 그림으로 보여 줌
const inline = (t) => h(t).replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}<span class="sr"> (새 창)</span></a>`).replace(/\n/g, '<br>');
const logBody = (l) => {
  let out = '', ul = false, n = 0; const total = l.body.reduce((a, b) => a + (b.img ? b.img.length : 0), 0), list = (on) => { if (on !== ul) { out += on ? '<ul>' : '</ul>'; ul = on; } };
  for (const b of l.body) {
    if (typeof b === 'string') {
      const li = b.startsWith('- '); list(li);
      const title = b.startsWith('## ') || (/^\p{Extended_Pictographic}/u.test(b) && b.length < 45 && !/[\n]|[.!?:]$|(다|요)$/.test(b));
      out += li ? `<li>${inline(b.slice(2))}</li>` : title ? `<h2>${inline(b.replace(/^## /, ''))}</h2>` : `<p>${inline(b)}</p>`;
    } else if (b.video) { list(false); out += `<p>${ext(b.video, '유튜브에서 영상 보기', 'btn')}</p>`; } else {
      list(false);
      out += `<div class="${b.scan ? 'log-scan' : 'log-pic'}">${b.img.map(([f, w, ht]) => { n++; return `<a href="@/images/log/${f}" target="_blank" rel="noopener"><img src="@/images/log/${f}" alt="${h(l.title)}${total > 1 ? ` ${n}번째 그림` : ''}" width="${w}" height="${ht}"${n > 1 ? ' loading="lazy"' : ''} decoding="async"><span class="sr"> (새 창에서 크게 보기)</span></a>`; }).join('')}</div>`;
    }
  }
  list(false); return out + (l.review ? rich(l.review.body) : '');
};
LOGS.forEach((l, i) => {
  const r = l.review, title = r ? r.title : l.title, scan = l.body.some((b) => b.scan), [y, m, d] = l.date.split('-').map(Number), side = (x, t) => (x ? `<a href="${logHref(x)}"><span>${t}</span><strong>${h(x.title)}</strong></a>` : '<span></span>');
  SOURCE.log[l.slug] = { title, book: l.book, day: l.date, body: [...l.body, ...(r ? r.body : [])] };
  const desc = r ? r.summary : `김유성 소장이 ${y}년 ${m}월 ${d}일에 쓴 ${l.book ? `『${l.book}』 독서기록` : '독서 방법'}입니다. ${l.title}`;
  page({
    path: `challenge/log/${l.slug}/`, title, desc, js: ['js/talk.js', 'js/posts.js'], crumbs: [['challenge/', '실행독서챌린지'], ['challenge/log/', '김유성 독서기록'], [`challenge/log/${l.slug}/`, title]],
    ld: [{ '@type': 'Article', headline: title, description: desc, datePublished: l.date, inLanguage: 'ko', author: personRef(ceo), publisher: orgRef, image: l.body.find((b) => b.img) ? `${SHARE}images/log/${l.body.find((b) => b.img).img[0][0]}` : `${SHARE}images/share.jpg` }],
    body: `<article class="article log-article"${boardAt('log', l.slug)}><header><p class="back"><a href="@/challenge/log/">김유성 독서기록</a></p><h1>${h(title)}</h1><p class="log-meta">${l.book ? `<span>『${h(l.book)}』</span>` : ''}${day(l.date)}</p></header>${scan ? '<p class="log-tip">글씨가 작으면 그림을 눌러 크게 볼 수 있습니다.</p>' : ''}<div class="post-body">${logBody(l)}</div><div class="post-talk"></div><div class="links"><a class="more" href="@/challenge/log/">목록으로</a>${ext(l.url, '유쌤클래스에서 원문 보기')}</div><nav class="log-side" aria-label="이전 글과 다음 글">${side(LOGS[i + 1], '이전 글')}${side(LOGS[i - 1], '다음 글')}</nav></article>`,
  });
});

// ---------- 신청 양식 ----------
const OPEN = Boolean(site.endpoint);
const label = (f) => `${h(f.t)}${f.req ? '' : ' <small>선택</small>'}`;
function field(f) {
  const attrs = `name="${f.n}"${f.req ? ' required' : ''} aria-describedby="${f.help ? `help-${f.n} ` : ''}err-${f.n}"`;
  const err = `<p class="err" id="err-${f.n}" role="alert"></p>`, help = f.help ? `<p class="help" id="help-${f.n}">${h(f.help)}</p>` : '';
  if (f.k === 'check') return `<fieldset class="field" data-k="check" data-n="${f.n}"><legend>${label(f)}</legend><div class="checks">${f.o.map((o) => `<label><input type="checkbox" name="${f.n}" value="${h(o)}"><span>${h(o)}</span></label>`).join('')}</div>${err}</fieldset>`;
  if (f.k === 'pass') return `<div class="field" data-k="pass" data-n="${f.n}" data-e="${h(f.e)}" data-min="${f.min}"><label for="f-${f.n}">${label(f)}</label>${help}<input id="f-${f.n}" type="password" ${attrs} maxlength="${f.max}" autocomplete="off">${err}</div>`;
  if (f.k === 'agree') return `<div class="field agree" data-k="agree" data-n="${f.n}" data-e="${h(f.e)}"><label><input type="checkbox" ${attrs}><span>${f.t}</span></label>${err}</div>`;
  const id = `f-${f.n}`;
  const input = f.k === 'select' ? `<select id="${id}" ${attrs}><option value="">골라 주세요</option>${f.o.map(([v, t]) => `<option value="${h(v)}">${h(t)}</option>`).join('')}</select>`
    : f.k === 'long' ? `<textarea id="${id}" ${attrs} rows="${f.rows || 6}" maxlength="${f.max}"></textarea>`
    : `<input id="${id}" type="text" ${attrs} maxlength="${f.max}"${f.auto ? ` autocomplete="${f.auto}"` : ''}>`;
  return `<div class="field" data-k="${f.k}" data-n="${f.n}" data-e="${h(f.e || '')}"${f.min ? ` data-min="${f.min}"` : ''}><label for="${id}">${label(f)}</label>${help}${input}${err}</div>`;
}
const opt = (...a) => a.map((x) => [x, x]);
const WHO = [{ n: 'name', k: 'text', t: '이름', req: 1, max: 50, auto: 'name', e: '이름을 적어 주세요.' }, { n: 'contact', k: 'contact', t: '이메일 또는 전화번호', req: 1, max: 100, e: '연락받을 이메일이나 전화번호를 적어 주세요.' }];
const AGREE = (use) => ({ n: 'agree', k: 'agree', req: 1, t: `${use}을 위해 개인정보를 수집하고 이용하는 데 동의합니다. 적은 내용은 ${use}에만 쓰고 끝난 뒤 1년 동안 보관합니다. 동의하지 않으면 신청할 수 없습니다. <a href="@/privacy/" target="_blank" rel="noopener">개인정보처리방침<span class="sr"> (새 창)</span></a>`, e: '개인정보 수집에 동의해야 신청할 수 있습니다.' });
const FORMS = {
  contact: { path: 'contact/', title: '출판 상담', seo: '전자책·종이책 출판 상담 신청', intro: '쓰고 싶은 이야기를 두세 문장으로 들려주세요. 제목도 원고도 없어도 괜찮습니다.', button: '상담 신청하기', done: '상담 신청을 받았습니다', side: [['이미 쓴 원고가 있나요?', '원고 투고에서 작품을 소개해 주세요.', 'submit/', '원고 투고하기'], ['교육을 찾고 있나요?', '작가 아카데미에서 과정을 볼 수 있습니다.', 'academy/', '작가 아카데미 보기']],
    fields: [...WHO, { n: 'stage', k: 'select', t: '지금 단계', req: 1, o: opt('아이디어만 있음', '쓰는 중', '원고 완성'), e: '지금 단계를 골라 주세요.' }, { n: 'topic', k: 'check', t: '관심 있는 서비스', o: services.map((s) => s.name) }, { n: 'story', k: 'long', t: '쓰고 싶은 이야기', req: 1, min: 5, max: 3000, e: '쓰고 싶은 이야기를 한 문장 이상 적어 주세요.' }, AGREE('상담 답변')] },
  submit: { path: 'submit/', title: '원고 투고', seo: '원고 투고 방법과 신청', intro: '완성했거나 거의 다 쓴 원고를 소개해 주세요. 작품의 주제와 내용을 읽고 답변드립니다.', button: '투고 신청하기', done: '원고 투고 신청을 받았습니다', side: [['원고 파일은 받지 않습니다', '원고 전체를 안전하게 받을 방법을 준비하고 있습니다. 지금은 소개와 원고 일부만 적어 주세요.'], ['아직 쓰는 중인가요?', '출판 상담에서 시작할 수 있습니다.', 'contact/', '출판 상담 신청하기']],
    fields: [...WHO, { n: 'title', k: 'text', t: '작품 제목', req: 1, max: 100, e: '작품 제목을 적어 주세요. 가제도 괜찮습니다.' }, { n: 'genre', k: 'select', t: '분야', req: 1, o: opt('에세이', '소설·시', '실용·취미', '경제·경영', '자기계발', '인문·교육', 'IT·기술', '기타'), e: '분야를 골라 주세요.' }, { n: 'stage', k: 'select', t: '원고 상태', req: 1, o: opt('일부 완성', '초고 완성', '퇴고 완료'), e: '원고 상태를 골라 주세요.' }, { n: 'summary', k: 'long', t: '작품 소개', req: 1, min: 20, max: 2000, help: '주제와 예상 독자, 줄거리나 차례를 적어 주세요.', e: '작품 소개를 20자 이상 적어 주세요.' }, { n: 'sample', k: 'long', t: '원고 일부', max: 5000, rows: 8, help: '보여주고 싶은 부분을 5,000자까지 붙여 넣을 수 있습니다.' }, { n: 'rights', k: 'agree', req: 1, t: '직접 쓴 원고이며 투고할 권리가 있습니다.', e: '투고할 권리가 있는 원고인지 확인해 주세요.' }, AGREE('투고 검토와 답변')] },
  apply: { path: 'academy/apply/', title: open ? '교육 신청' : '다음 과정 알림 신청', seo: open ? '책쓰기 교육 신청' : '책쓰기 교육 알림 신청', intro: open ? '관심 있는 과정을 골라 신청해 주세요.' : '관심 있는 과정을 알려주세요. 지금 모집 중인 과정은 없으며, 일정이 정해지면 안내합니다.', button: open ? '교육 신청하기' : '알림 신청하기', done: open ? '교육 신청을 받았습니다' : '알림 신청을 받았습니다', side: [['과정을 아직 못 골랐나요?', '과정별 내용과 기간을 먼저 살펴보세요.', 'academy/', '교육 과정 보기']],
    fields: [...WHO, { n: 'course', k: 'select', t: '관심 과정', req: 1, o: courses.map((c) => [c.slug, `${c.name} (${c.weeks})`]), e: '관심 과정을 골라 주세요.' }, { n: 'stage', k: 'select', t: '글쓰기 경험', req: 1, o: opt('처음 써 봅니다', '블로그나 SNS에 써 봤습니다', '책을 내 봤습니다'), e: '글쓰기 경험을 골라 주세요.' }, { n: 'message', k: 'long', t: '궁금한 점', max: 1000, rows: 4 }, AGREE('교육 안내')] },
};
Object.entries(FORMS).forEach(([kind, f]) => page({
  path: f.path, title: f.title, seo: f.seo, desc: f.intro, js: ['js/form.js'], crumbs: kind === 'apply' ? [['academy/', '작가 아카데미'], [f.path, f.title]] : [[f.path, f.title]],
  body: `${head(f.title, f.intro, [], 'desk')}
<section class="sec sec-tight"><div class="wrap form-wrap"><div>
${OPEN ? '' : '<p class="notice form-off"><strong>온라인 접수를 준비하고 있습니다.</strong> 지금은 양식을 작성해도 전송되거나 저장되지 않습니다. 전화나 이메일로 문의해 주세요.</p>'}
${OPEN ? '' : `<div class="btns direct"><a class="btn btn-main" href="tel:${FT.phones[0].number.replace(/\D/g, '')}">전화 ${h(FT.phones[0].number)}</a>${site.email ? `<a class="btn" href="mailto:${h(site.email)}?subject=${encodeURIComponent(`[작가의 창] ${f.title} 문의`)}">이메일 보내기</a>` : ''}</div>${site.email ? `<p class="direct-mail">이메일 주소: ${h(site.email)}</p>` : ''}`}
<form class="form" data-kind="${kind}" data-endpoint="${h(site.endpoint)}" data-email="${h(site.email)}" data-button="${f.button}" method="post" novalidate>
${f.fields.map(field).join('\n')}
<div class="trap" aria-hidden="true"><label>비워 두세요 <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<button class="btn btn-main" type="submit">${OPEN ? f.button : '작성 내용 확인하기'}</button>
<p class="form-msg" role="status"></p>
<noscript><p class="notice">신청하려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript>
</form>
<div class="done" tabindex="-1" hidden><h2>${f.done}</h2><p>적어 주신 연락처로 답변드리겠습니다.</p><p class="as-member" hidden>진행 상황은 <a href="@/account/">내 정보</a>에서 볼 수 있습니다.</p><a class="more" href="@/">홈으로 가기</a></div>
</div><aside aria-label="함께 볼 안내">${site.kakaoChat ? `<div><h2>바로 묻고 싶다면</h2><p>카카오톡으로 편하게 물어보세요.</p>${kakaoBtn()}</div>` : ''}${OPEN ? `<div><h2>전화와 이메일</h2><p><a href="tel:${FT.phones[0].number.replace(/\D/g, '')}">${h(FT.phones[0].number)}</a><br><a href="mailto:${h(site.email)}">${h(site.email)}</a></p></div>` : ''}${f.side.map(([t, x, u, l]) => `<div><h2>${t}</h2><p>${x}</p>${u ? `<a class="more" href="@/${u}">${l}</a>` : ''}</div>`).join('')}</aside></div></section>`,
}));

// ---------- 자유게시판 ----------
const BOARD_FIELDS = [
  { n: 'name', k: 'text', t: '이름 또는 별명', req: 1, max: 20, auto: 'nickname', e: '이름이나 별명을 적어 주세요.' },
  { n: 'title', k: 'text', t: '제목', req: 1, min: 2, max: 80, e: '제목을 두 글자 이상 적어 주세요.' },
  { n: 'story', k: 'long', t: '내용', req: 1, min: 5, max: 3000, rows: 9, help: '3,000자까지 쓸 수 있습니다.', e: '내용을 다섯 글자 이상 적어 주세요.' },
  { n: 'pass', k: 'pass', t: '삭제 비밀번호', req: 1, min: 4, max: 20, help: '글을 지울 때 씁니다. 다른 곳에서 쓰는 비밀번호는 넣지 마세요.', e: '비밀번호를 4자 이상 적어 주세요.' },
  { n: 'agree', k: 'agree', req: 1, t: '이름(별명)과 글이 누구에게나 공개되며, 직접 지울 때까지 보관되는 데 동의합니다. <a href="@/privacy/" target="_blank" rel="noopener">개인정보처리방침<span class="sr"> (새 창)</span></a>', e: '글 공개에 동의해야 올릴 수 있습니다.' },
];
page({
  path: 'community/board/', title: '자유게시판', desc: '책을 읽은 감상과 글쓰기 이야기를 자유롭게 나누는 작가의 창 자유게시판입니다.', js: ['js/form.js', 'js/talk.js', 'js/board.js'], noindex: !BOARD_OPEN, crumbs: [['community/', '커뮤니티'], ['community/board/', '자유게시판']],
  body: `${head('자유게시판', '책과 글쓰기, 일상의 생각까지 자유롭게 나눕니다.', [['#list', '글 목록'], ['#write', '글쓰기']])}
<section class="sec sec-tight" id="list"><div class="wrap board" data-endpoint="${h(site.boardEndpoint || '')}" data-url="${h(MB.url)}" data-key="${h(MB.key)}" data-login="@/login/"><div class="board-head"><h2>글 목록</h2><a class="btn btn-main" href="#write">글쓰기</a></div>
<p class="board-state" role="status" tabindex="-1">${BOARD_OPEN ? '글을 불러오는 중입니다.' : '게시판을 준비하고 있습니다. 문을 열면 이곳에 글이 올라옵니다.'}</p>
<ul class="board-list" hidden></ul><button class="btn board-more" type="button" hidden>글 더 보기</button>
<noscript><p class="notice">글을 보고 쓰려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript></div></section>
<section class="sec sec-white" id="write"><div class="wrap form-wrap"><div><h2>글쓰기</h2>
${BOARD_OPEN ? '' : '<p class="notice form-off"><strong>글쓰기를 준비하고 있습니다.</strong> 지금은 글을 써도 올라가거나 저장되지 않습니다.</p>'}
<form class="form" data-kind="board" data-endpoint="${h(site.boardEndpoint || '')}" data-email="${h(site.email)}" data-button="글 올리기" method="post" novalidate>
${BOARD_FIELDS.map(field).join('\n')}
<p class="notice as-member" hidden>회원으로 글을 씁니다. 삭제 비밀번호 없이 쓰고, 로그인한 상태에서 지울 수 있습니다.</p>
<div class="trap" aria-hidden="true"><label>비워 두세요 <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<button class="btn btn-main" type="submit">${BOARD_OPEN ? '글 올리기' : '작성 내용 확인하기'}</button>
<p class="form-msg" role="status"></p>
</form>
<div class="done" tabindex="-1" hidden><h2>글을 올렸습니다</h2><p>글 목록 맨 위에서 볼 수 있습니다.</p><div class="btns"><a class="btn btn-main" href="#list">글 목록 보기</a><button class="btn" type="button">하나 더 쓰기</button></div></div>
</div><aside aria-label="게시판 안내"><div><h2>함께 지켜 주세요</h2><p>광고, 욕설과 비방, 다른 사람의 저작물을 그대로 옮긴 글은 알리지 않고 숨기거나 지울 수 있습니다.</p></div><div><h2>개인정보는 적지 마세요</h2><p>모두가 보는 게시판입니다. 전화번호, 주소, 계좌번호는 쓰지 말아 주세요. 전화번호와 이메일이 들어간 글은 올라가지 않습니다.</p></div><div><h2>글을 지우고 싶다면</h2><p>글을 펼쳐 삭제 비밀번호를 넣으면 바로 지워집니다. 회원이 쓴 글은 로그인하면 비밀번호 없이 지울 수 있습니다. 비밀번호를 잊었거나 문제가 되는 글을 보셨다면 이메일로 알려 주세요.</p>${site.email ? `<a class="more" href="mailto:${h(site.email)}">${h(site.email)}</a>` : ''}</div></aside></div></section>`,
});

// ---------- 정책, 오류 ----------
page({
  path: 'privacy/', title: '개인정보처리방침', desc: '작가의 창 출판사가 상담, 투고, 교육 신청에서 받는 개인정보와 보관 기간, 이용자의 권리를 안내합니다.', crumbs: [['privacy/', '개인정보처리방침']],
  body: `${head('개인정보처리방침', '작가의 창 출판사는 필요한 정보만 받고, 정한 기간이 지나면 지웁니다.')}
<section class="sec sec-tight"><div class="wrap"><dl class="rows policy">
<div><dt>받는 정보</dt><dd>공통: 이름, 이메일 또는 전화번호<br>출판 상담: 지금 단계, 관심 있는 서비스(선택), 쓰고 싶은 이야기<br>원고 투고: 작품 제목, 분야, 원고 상태, 작품 소개, 원고 일부(선택)<br>교육 신청: 관심 과정, 글쓰기 경험, 궁금한 점(선택)<br>자유게시판: 이름 또는 별명, 제목, 내용, 삭제 비밀번호(알아볼 수 없게 바꿔 저장)${MEMBER_OPEN ? '<br>회원: 이름(별명), 회원 구분, 이메일, 가입 방법, 가입과 로그인 시각, 직접 올린 프로필 사진(선택), 출간 작가의 책 제목·ISBN·저자 이름·출판사(작가 확인용), 신청 내역과 진행 상황, 관심 도서, 독서 기록(읽은 날과 쪽수), 게시판 댓글, 후기, 새 소식 메일 수신 동의 시각<br>방문 통계: 날짜와 페이지별 방문 수, 방문할 때마다 새로 만드는 임의의 번호, 방문 시각, 본 페이지, 기기 종류와 화면 크기, 브라우저, 들어온 곳, 대략의 지역, 회원 구분(이름, 이메일, IP 주소는 저장하지 않음. 지역은 접속한 순간 IP 주소로 찾고 IP 주소는 남기지 않음. 쿠키 대신 브라우저 저장소에 방문한 적이 있는지만 표시함)' + [["email", "비밀번호(이메일 가입, 알아볼 수 없게 바꿔 저장)"], ["google", "구글이 보내는 프로필 사진 주소와 회원 번호"], ["kakao", "카카오가 보내는 프로필 사진 주소와 회원 번호"], ["naver", "네이버 회원 번호와 이름"]].filter(([k]) => MB.on.includes(k)).map(([, t]) => `, ${t}`).join('') + '' : ''}</dd></div>
<div><dt>이용 목적</dt><dd>상담 답변, 투고 검토와 답변, 신청한 교육의 안내에만 사용합니다. 자유게시판의 이름(별명), 제목, 내용, 작성 시각은 홈페이지에 공개합니다.${MEMBER_OPEN ? ' 회원이 쓴 댓글은 이름(별명), 작가 표시와 함께 공개합니다. 후기는 쓴 회원이 공개에 동의하고 출판사가 승인한 경우에만 이름(별명)과 함께 공개합니다. 새 소식 메일은 따로 동의한 회원에게만 보내며, 내 정보나 메일의 수신 거부 링크에서 언제든지 그만 받을 수 있습니다.' : ''}${MEMBER_OPEN ? ' 회원 정보는 본인 확인과 회원 관리에 사용하고, 따로 동의한 선택 정보는 출판 상담과 교육 안내에 참고합니다. 만 14세 미만은 가입할 수 없습니다.' : ''}</dd></div>
<div><dt>보관 기간</dt><dd>상담, 투고 검토, 교육 안내가 끝난 뒤 1년 동안 보관하고 지웁니다. 그 전에 삭제를 요청하면 바로 지웁니다. 자유게시판 글은 쓴 사람이 지우거나 삭제를 요청할 때까지 보관합니다.${MEMBER_OPEN ? ' 회원 정보는 탈퇴하면 바로 지웁니다. 선택 정보는 내 정보에서 동의를 거두면 바로 지웁니다. 회원의 신청 내역, 관심 도서, 독서 기록, 댓글도 탈퇴하면 함께 지웁니다.' : ''}${MEMBER_OPEN ? ' 방문 통계 가운데 방문할 때마다 남기는 기록은 90일 동안 보관하고 지웁니다. 자료가 사라지는 사고에 대비한 백업 사본은 일주일에 한 번 만들어 최근 네 개만 보관하므로, 지운 정보가 사본에는 길면 5주 동안 남았다가 없어집니다. 사본은 복구할 때만 씁니다.' : ''}</dd></div>
<div><dt>이용하는 외부 서비스</dt><dd>신청 내용과 게시판 글은 Google의 스프레드시트와 이메일 서비스에 저장되며, Google의 해외 서버에서 처리될 수 있습니다.${MEMBER_OPEN ? ' 회원 정보는 Supabase Pte. Ltd.(싱가포르 회사)에 맡겨 서울 지역 서버에 저장합니다.' + (MB.on.includes('email') ? ' 가입 확인과 비밀번호 변경 메일은 네이버 메일로 보냅니다.' : '') + ' 회원 정보의 백업 사본은 출판사의 Google 드라이브에 보관하고, 새 소식과 진행 상황 메일은 Google 메일로 보냅니다.' : ''} 홈페이지는 GitHub Pages로 제공하고 글꼴은 jsDelivr와 Google Fonts에서 불러오므로, 접속할 때 IP 주소 같은 접속 정보가 이 서비스들에 전달됩니다.</dd></div>
${MEMBER_OPEN ? `<div><dt>개인정보 국외 이전</dt><dd>회원가입과 로그인 기능을 운영하려고 외국 회사에 처리를 맡깁니다.<br>받는 곳: Supabase Pte. Ltd. (privacy@supabase.com)<br>국가: 싱가포르, 미국(기술 지원을 맡은 계열사 Supabase, Inc.)<br>항목: 위의 회원 정보<br>시기와 방법: 가입하거나 로그인할 때, 회원 정보를 고칠 때 암호화된 통신으로 전송<br>목적: 회원 정보 보관과 로그인 처리<br>보관 기간: 회원 탈퇴 또는 위탁 계약이 끝날 때까지<br>거부 방법: 가입하지 않거나 탈퇴하면 이전되지 않습니다. 이 경우 회원 기능은 쓸 수 없지만 홈페이지는 그대로 볼 수 있습니다.<br><br>받는 곳: Google LLC (개인정보 문의: support.google.com/policies)<br>국가: 미국 등 Google의 서버가 있는 나라<br>항목: 상담·투고·교육 신청 내용, 회원 정보의 백업 사본(프로필 사진 제외), 메일을 보낼 이메일 주소<br>시기와 방법: 신청할 때, 일주일에 한 번 백업할 때, 메일을 보낼 때 암호화된 통신으로 전송<br>목적: 신청 접수, 자료 복구, 메일 발송<br>보관 기간: 신청 내용은 위의 보관 기간, 백업 사본은 길면 5주<br>거부 방법: 신청하거나 가입하지 않으면 이전되지 않습니다.</dd></div>` : ''}
<div><dt>보호 조치</dt><dd>모든 내용은 암호화된 통신으로 주고받습니다. 신청 내용은 출판사만 볼 수 있는 문서에 보관하고, 알림 메일에는 이름과 연락처를 적지 않습니다.${MEMBER_OPEN ? ' 회원 정보는 본인과 관리자만 볼 수 있으며, 관리자인지는 서버에서 매번 확인합니다. 비밀번호는 알아볼 수 없게 바꿔 저장합니다.' : ''} 자유게시판에는 전화번호와 이메일, 주민등록번호가 들어간 글을 올릴 수 없습니다.</dd></div>
<div><dt>제3자 제공</dt><dd>받은 정보를 다른 곳에 팔거나 제공하지 않습니다. 법에 따라 요구받은 경우는 예외입니다.</dd></div>
<div><dt>이용자의 권리</dt><dd>자신의 정보를 보거나 고치거나 지워 달라고 언제든지 요청할 수 있습니다.</dd></div>
<div><dt>보호책임자</dt><dd>대표 ${h(site.ceo)}, 문의: ${site.email ? `<a href="mailto:${h(site.email)}">${h(site.email)}</a>` : '연락처 준비 중'}</dd></div>
<div><dt>시행일</dt><dd>${BOARD_OPEN ? '자유게시판은 2026년 12월 31일부터, ' + (MEMBER_OPEN ? '회원가입은 2027년 1월 1일부터, ' : '') + (OPEN ? '상담·투고·교육 신청은 2027년 1월 1일부터 적용합니다.' : '상담·투고·교육 신청은 온라인 접수를 시작하는 날부터 적용합니다.') : '온라인 접수나 자유게시판을 시작하는 날부터 적용합니다.'}</dd></div>
</dl></div></section>`,
});
// ---------- 관리자가 쓴 글 보기와 글쓰기 ----------
NOTICES.forEach((p) => { SOURCE.notice[p.slug] = { title: p.title, day: p.date, body: [...p.body, ...(p.source ? [p.source.url] : [])] }; });
if (MEMBER_OPEN) for (const [b, x] of Object.entries(BOARDS)) {
  const crumbs = (t, p) => [x.top, [b === 'log' ? x.home : 'community/', x.name], [`${x.root}${p}/`, t]];
  page({ path: `${x.root}view/`, title: `${x.name} 글 보기`, desc: `작가의 창 ${x.name} 게시판에 올라온 글입니다.`, noindex: true, js: [b === 'log' ? 'js/talk.js' : 'js/html.js', 'js/posts.js'], crumbs: crumbs('글 보기', 'view'),
    body: `<article class="article log-article"${boardAt(b, '')}><header><p class="back"><a href="@/${x.list}">${x.name}</a></p><h1>글을 불러오는 중입니다.</h1><p class="log-meta"></p></header><div class="post-body"><noscript><p>글을 보려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript></div><div class="post-talk"></div><div class="links"><a class="more" href="@/${x.list}">목록으로</a></div></article>` });
  page({ path: `${x.root}write/`, title: `${x.name} 글쓰기`, desc: `작가의 창 관리자가 ${x.name} 글을 쓰는 페이지입니다.`, noindex: true, js: [...(b === 'notice' ? ['js/html.js'] : []), 'js/posts.js', 'js/write.js'], crumbs: crumbs('글쓰기', 'write'),
    body: `<section class="article write-page"${boardAt(b)} data-source="@/data/posts.json"><header><p class="back"><a href="@/${x.list}">${x.name}</a></p><h1>글쓰기</h1></header><p class="write-wait" role="status">관리자인지 확인하는 중입니다.</p><p class="notice write-off" hidden>관리자만 글을 쓸 수 있습니다. 관리자 구글 계정으로 <a href="@/login/">로그인</a>해 주세요.</p>
<form class="form" novalidate hidden><div class="field"><label>제목<input type="text" name="title" maxlength="150"></label></div>${b === 'log' ? '<div class="field"><label>책 이름<small>선택</small><input type="text" name="book" maxlength="100"></label></div>' : ''}<div class="field"><label>날짜<input type="date" name="day"></label></div>
<div class="field"><label>내용<textarea name="text" rows="16" maxlength="${b === 'notice' ? 180000 : 60000}"></textarea></label>${b === 'notice' ? '<p class="write-help"><strong>HTML 코드를 그대로 붙여 넣으면</strong> 꾸며진 글로 바뀌고, 아래에 미리 보기가 바로 나옵니다.</p>' : ''}<p class="write-help">소제목은 줄 앞에 ## 을, 목록은 줄 앞에 - 를 붙입니다. 문단 사이는 한 줄 비웁니다. 유튜브 주소를 한 줄에 넣으면 영상 단추가 됩니다.</p></div>
<div class="field"><label>사진 넣기<small>여러 장을 고를 수 있습니다</small><input type="file" name="files" accept="image/*" multiple></label><ul class="pic-strip" hidden></ul></div>
<div class="btns"><button class="btn btn-main" type="submit">글 올리기</button><button class="btn preview" type="button">미리 보기</button></div><p class="form-msg" role="status"></p></form><div class="write-show" hidden><h2>미리 보기</h2><div></div></div></section>` });
}

// ---------- 회원과 관리자 ----------
const SOCIAL = [['kakao', 'custom:kakao', '카카오로 시작하기', '<path fill="#191919" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.4.3.7.6.5l4.3-2.9 1.4.1c5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/>'],
  ['naver', 'custom:naver', '네이버로 시작하기', '<path fill="#fff" d="M15.5 12.7 8.2 2.5H3v19h5.5V11.300l7.300 10.2H21v-19h-5.5z"/>'],
  ['google', 'google', '구글로 시작하기', '<path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.2A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/>']];
const socials = (which) => `<div class="socials">${SOCIAL.filter(([n]) => which.includes(n)).map(([n, id, t, svg]) => `<button type="button" class="social social-${n}" data-with="${id}"${MEMBER_OPEN ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg><span>${t}</span></button>`).join('')}</div>`;
const input = (n, t, type, more = '', help = '') => `<div class="field"><label>${t}${help ? `<small>${help}</small>` : ''}<input type="${type}" name="${n}" ${more}></label></div>`;
const LOCAL = '서울 경기 인천 강원 충북 충남 대전 세종 전북 전남 광주 경북 경남 대구 울산 부산 제주 해외'.split(' ');
const pickOne = (n, t, list, help = '') => `<div class="field"><label>${t}${help ? `<small>${help}</small>` : ''}<select name="${n}"><option value="">골라 주세요</option>${list.map((v) => `<option>${v}</option>`).join('')}</select></label></div>`;
// 회원 정보: 회원 구분만 필수. 나머지는 선택이며 동의를 따로 받음(서버도 동의가 없으면 저장하지 않음)
const infoFields = `${input('name', '이름 또는 별명', 'text', 'maxlength="30" autocomplete="name"', '필수')}
${pickOne('kind', '회원 구분', ['예비 작가', '출간 작가', '독자', '교육 수강생', '기관·단체', '기타'], '필수')}
<div class="my-books" hidden><p><strong>등록할 책</strong></p><ul></ul><p class="my-books-help">출간 작가는 관리자가 책 정보를 확인하고 승인하면 가입이 끝납니다.</p><button type="button" class="btn edit-books">책 정보 고치기</button></div>
<fieldset class="more-info"><legend>더 알려 주실 내용 <small>선택</small></legend><p>적지 않아도 가입할 수 있습니다. 적어 주시면 상담과 안내에 참고합니다.</p>
${input('phone', '연락처', 'tel', 'maxlength="20" autocomplete="tel"')}
${pickOne('region', '활동 지역', LOCAL)}
<fieldset class="field"><legend>관심 있는 일</legend><div class="checks">${['책 출간', '출판 교육', '실행독서챌린지', '새 책 소식'].map((v) => `<label><input type="checkbox" name="interest" value="${v}"><span>${v}</span></label>`).join('')}</div></fieldset>
${input('genre', '쓰고 있거나 쓰고 싶은 분야', 'text', 'maxlength="100" placeholder="예: 에세이, 자기계발, 동화"')}
${pickOne('stage', '원고 상태', ['아직 생각 중', '쓰는 중', '원고 완성', '이미 출간함', '해당 없음'])}
<div class="field"><label>소개 <small>저서, 하는 일, 블로그 주소 등</small><textarea name="intro" rows="4" maxlength="500"></textarea></label></div>
<div class="field agree"><label><input type="checkbox" name="more"><span>(선택) 출판 상담과 교육 안내를 위해 연락처, 활동 지역, 관심 있는 일, 쓰는 분야, 원고 상태, 소개를 수집하고 이용하는 데 동의합니다. 탈퇴하거나 동의를 거둘 때까지 보관합니다.</span></label></div></fieldset>`;
const joinAgree = '<div class="field agree"><label><input type="checkbox" name="agree"><span>만 14세 이상이며, 회원 관리를 위해 이름(별명), 회원 구분, 로그인 정보(출간 작가는 책 제목, ISBN, 저자 이름, 출판사 포함)를 수집하고 이용하는 데 동의합니다. 탈퇴할 때까지 보관합니다. 동의하지 않으면 가입할 수 없습니다. <a href="@/privacy/" target="_blank" rel="noopener">개인정보처리방침<span class="sr"> (새 창)</span></a></span></label></div>';
const MSG = '<p class="form-msg" role="status"></p>';
const leave = `<details class="leave"><summary>회원 탈퇴</summary><p>탈퇴하면 회원 정보가 바로 지워지고 되돌릴 수 없습니다. 자유게시판에 쓴 글은 함께 지워지지 않으니 먼저 지워 주세요.</p><form novalidate>${input('word', '확인을 위해 ‘탈퇴’라고 적어 주세요', 'text', 'maxlength="10" autocomplete="off"')}<button class="btn" type="submit">탈퇴하기</button>${MSG}</form></details>`;
const memberPage = (kind, title, desc, intro, body) => page({
  path: `${kind}/`, title, desc, noindex: true, js: [...(kind === 'account' ? ['js/my.js'] : []), 'js/member.js'], lib: MEMBER_OPEN,
  body: `${head(title, intro)}
<section class="sec sec-tight"><div class="wrap member" data-member="${kind}" data-url="${h(MB.url)}" data-key="${h(MB.key)}" data-sheet="${h(site.boardEndpoint || '')}">
${body}
<div data-view="fail" hidden><p class="lead">화면을 불러오지 못했습니다.</p><p>인터넷 연결을 확인하고 새로 고쳐 주세요. 내 컴퓨터의 파일로 열었다면 공개된 홈페이지에서 이용해 주세요.</p></div>
<noscript><p class="notice">로그인하려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript>
</div></section>`,
});
const bookBox = `<dialog class="book-box" aria-labelledby="book-box-title"><form novalidate><h2 id="book-box-title">쓰신 책을 알려 주세요</h2><p>관리자가 책을 확인하고 승인하면 작가 회원이 됩니다. ISBN은 책 뒤표지나 서점의 책 소개에 있는 13자리 번호입니다.</p>
<div class="book-rows"><fieldset class="book-row"><legend>책 <span>1</span></legend>${input('title', '책 제목', 'text', 'maxlength="100"', '필수')}${input('isbn', 'ISBN', 'text', 'maxlength="20" inputmode="numeric" placeholder="예: 9791139073553"', '필수')}${input('by', '책에 적힌 저자 이름', 'text', 'maxlength="50"', '필수')}${input('publisher', '출판사', 'text', 'maxlength="50"', '선택')}<button type="button" class="forgot drop-book">이 책 빼기</button></fieldset></div>
<p><button type="button" class="forgot add-book">책 더 넣기</button></p>${MSG}<div class="btns"><button class="btn btn-main" type="submit">책 정보 넣기</button><button type="button" class="btn close-books">취소</button></div></form></dialog>`;
const off = MEMBER_OPEN ? '' : ' disabled';
// 로그인 카드: 다른 페이지에서 로그인을 누르면 js/site.js 가 이 카드를 가져와 창으로 띄움
const MAIL_ON = !MEMBER_OPEN || MB.on.includes('email');
page({
  path: 'login/', title: '회원가입 및 로그인', desc: '작가의 창 회원 로그인과 회원가입 페이지입니다.', noindex: true, js: ['js/member.js'], lib: MEMBER_OPEN,
  body: `<section class="login-stage"><div class="member login-card" data-member="login" data-url="${h(MB.url)}" data-key="${h(MB.key)}" data-sheet="${h(site.boardEndpoint || '')}">
<header class="login-top"><p lang="en">Writer's Window</p><h1 id="login-title">회원가입 및 로그인</h1></header>
<div class="login-in">${MEMBER_OPEN ? '<p data-view="wait" role="status">불러오는 중입니다.</p>' : '<p class="notice form-off"><strong>회원가입을 준비하고 있습니다.</strong> 아직 가입하거나 로그인할 수 없습니다.</p>'}
<div data-view="login"${MEMBER_OPEN ? ' hidden' : ''}>
<div data-step="pick"><p class="login-lead">처음이면 회원가입이, 이미 회원이면 로그인이 됩니다.</p>
${socials(MEMBER_OPEN ? MB.on : ['google', 'kakao', 'naver'])}
${MAIL_ON ? `<p class="or"><span>또는</span></p><button type="button" class="social social-mail"${off}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5h18v13H3zM3.5 6l8.5 7 8.5-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><span>이메일로 시작하기</span></button>` : ''}
<div class="login-note"><p>이미 회원이라면 처음 가입한 방법을 골라 주세요. 다른 방법을 고르면 새 회원으로 가입될 수 있습니다.</p><p>이름(별명)과 이메일은 출판사의 회원 목록에 저장되며, 만 14세 이상만 가입할 수 있습니다. <a href="@/privacy/" target="_blank" rel="noopener">개인정보처리방침<span class="sr"> (새 창)</span></a></p></div></div>
<div data-step="mail" hidden><div class="filters" role="group" aria-label="로그인 또는 회원가입"><button type="button" data-mode="login" aria-pressed="true"${off}>로그인</button><button type="button" data-mode="join" aria-pressed="false"${off}>회원가입</button></div>
<form novalidate><fieldset${off}>
<div data-join hidden>${input('name', '이름 또는 별명', 'text', 'maxlength="30" autocomplete="nickname"')}</div>
${input('email', '이메일', 'email', 'maxlength="200" autocomplete="email"')}
${input('password', '비밀번호', 'password', 'maxlength="72" autocomplete="current-password"', '가입할 때는 8자 이상')}
<div data-join hidden>${joinAgree}</div>
<button class="btn btn-main" type="submit">로그인</button></fieldset>
<div class="login-more"><button type="button" class="forgot login-back">다른 방법 고르기</button><button type="button" class="forgot lost"${off}>비밀번호를 잊으셨나요?</button></div>
</form></div>${MSG}</div>
<div data-view="mail" tabindex="-1" hidden><h2>메일을 확인해 주세요</h2><p class="lead">보내드린 메일의 확인 링크를 누르면 가입이 끝납니다.</p><p>메일이 보이지 않으면 스팸함을 살펴봐 주세요. 이미 가입한 이메일이라면 새 메일이 가지 않을 수 있으니 로그인해 주세요.</p></div>
<div data-view="fail" hidden><p class="lead">화면을 불러오지 못했습니다.</p><p>인터넷 연결을 확인하고 새로 고쳐 주세요. 내 컴퓨터의 파일로 열었다면 공개된 홈페이지에서 이용해 주세요.</p></div>
<noscript><p class="notice">로그인하려면 브라우저의 자바스크립트를 켜 주세요.</p></noscript></div></div></section>`,
});
memberPage('account', '내 정보', '작가의 창 회원 정보를 확인하고 고치는 페이지입니다.', '회원 정보를 확인하고 고칠 수 있습니다.', `${MEMBER_OPEN ? '<p data-view="wait" role="status">불러오는 중입니다.</p>' : '<p class="notice form-off"><strong>회원 기능을 준비하고 있습니다.</strong></p>'}
<div data-view="out" hidden><p class="lead">로그인이 필요합니다.</p><a class="btn btn-main" href="@/login/">로그인하기</a></div>
<div data-view="finish" hidden><h2>회원 정보를 알려 주세요</h2><form class="finish" novalidate>${infoFields}${joinAgree}<button class="btn btn-main" type="submit">가입 마치기</button>${MSG}</form><p class="links"><button type="button" class="forgot" data-out>다른 계정으로 로그인</button></p>${leave}</div>
<div data-view="main" hidden><div class="photo"><div class="me-face"></div><div><p class="photo-btns"><button type="button" class="btn photo-on">사진 고르기</button><button type="button" class="forgot photo-off" hidden>사진 지우기</button></p><p>(선택) 사진은 회원님과 출판사 관리자만 볼 수 있습니다. 지우거나 탈퇴하면 바로 삭제됩니다.</p>${MSG}<input class="photo-file" type="file" accept="image/*" hidden></div></div>
<p class="notice author-state" role="status" hidden></p><dl class="rows"><div><dt>이름</dt><dd class="me-name"></dd></div><div><dt>회원 구분</dt><dd class="me-kind"></dd></div><div><dt>이메일</dt><dd class="me-mail"></dd></div><div><dt>가입 방법</dt><dd class="me-way"></dd></div><div><dt>가입일</dt><dd class="me-date"></dd></div></dl>
<div class="btns"><a class="btn btn-main to-admin" href="@/admin/" hidden>관리자 페이지</a><button type="button" class="btn" data-out>로그아웃</button></div>
<div class="my" data-books="${h(JSON.stringify(Object.fromEntries(books.map((b) => [b.slug, b.title]))))}" data-courses="${h(JSON.stringify(CLASSES))}" hidden>
<section><h2>내 신청 내역</h2><ul class="my-list my-requests"></ul></section>
<section id="reading"><h2>실행독서 기록</h2><p>오늘 읽은 쪽수를 적고 단추를 누르세요. 지난날은 달력에서 누르면 표시됩니다. 나만 볼 수 있습니다.</p><dl class="read-nums"></dl><div class="read-goal" hidden><div><i></i></div><p></p></div><div class="cal-bar"><button type="button" class="cal-prev" aria-label="이전 달">‹</button><strong class="cal-title" role="status"></strong><button type="button" class="cal-next" aria-label="다음 달">›</button></div><div class="cal"></div><p class="cal-sum"></p><div class="read-now"><label>오늘 읽은 쪽수<input class="read-pages" type="text" inputmode="numeric" maxlength="4"></label><button type="button" class="btn btn-main read-today">오늘 읽기 완료</button></div><p class="form-msg read-msg" role="status"></p>
<form class="goal" novalidate>${input('book', '이달의 책', 'text', 'maxlength="100"')}${input('pages', '전체 쪽수', 'text', 'inputmode="numeric" maxlength="4"')}<p class="plan-day"></p><button class="btn" type="submit">이달의 책 저장하기</button>${MSG}</form><h3>독서 배지</h3><ul class="medals"></ul></section>
<section><h2>회원 자료</h2><p>책을 준비할 때 바로 쓸 수 있는 양식입니다.</p><ul class="board-list my-materials"></ul></section>
<section><h2>관심 도서</h2><ul class="my-list my-books-liked"></ul></section>
<section><h2>내 후기</h2><ul class="my-list my-reviews"></ul></section>
<section><h2>내 댓글</h2><ul class="my-list my-comments"></ul></section>
<section class="my-news" id="news"><h2>새 소식 메일</h2><p>(선택) 새 책과 교육, 행사 소식을 가입한 이메일로 보내 드립니다. 광고성 정보이며, 동의하지 않아도 모든 회원 기능을 쓸 수 있습니다. 언제든지 그만 받을 수 있습니다.</p><ul class="my-list my-news-state"></ul><p><button type="button" class="btn" hidden>동의하고 메일 받기</button></p>${MSG}</section></div>
<form class="rename" novalidate><h2>회원 정보 고치기</h2>${infoFields}<button class="btn" type="submit">저장하기</button>${MSG}</form>
<form class="repass" novalidate hidden><h2>비밀번호 바꾸기</h2>${input('password', '새 비밀번호', 'password', 'maxlength="72" autocomplete="new-password"', '8자 이상')}<button class="btn" type="submit">비밀번호 바꾸기</button>${MSG}</form>${leave}</div>
${bookBox}
<div data-view="bye" tabindex="-1" hidden><p class="lead">탈퇴했습니다. 회원 정보를 지웠습니다.</p><a class="more" href="@/">홈으로 가기</a></div>`);
const TABS = [['dash', '대시보드'], ['members', '회원'], ['authors', '작가 승인'], ['출판상담', '출판 상담'], ['원고투고', '원고 투고'], ['교육신청', '교육 신청'], ['자유게시판', '자유게시판'], ['reviews', '후기 승인'], ['posts', '새 책·교육 모집'], ['previews', '책 미리보기'], ['news', '새 소식 메일'], ['stats', '방문 통계'], ['backup', '자동 백업']];
const PAGE_NAMES = () => JSON.stringify(Object.fromEntries([...files.values()].filter((v) => !v.noindex).map((v) => [`/${v.path}`, v.path === '' ? '첫 화면' : v.title.replace(/ \([^)]*\)$/, '')])));
const DASH = (() => {
  const card = (k, t, go, sub = '', cls = '') => `<${go ? `button type="button" data-go="${go}"` : 'div'} class="dash-card${cls}"><span>${t}</span><strong data-k="${k}">-</strong><small${sub.startsWith('@') ? ` data-k="${sub.slice(1)}"` : ''}>${sub.startsWith('@') ? '' : sub}</small></${go ? 'button' : 'div'}>`;
  const panel = (cls, t, inner, size = '') => `<section class="dash-panel${size}"><h3>${t}</h3>${inner || `<div class="${cls}"></div>`}</section>`;
  return `<div class="dash" hidden><p class="notice dash-warn" role="alert" hidden></p>
<div class="dash-cards">${card('now', '<i class="dash-dot" aria-hidden="true"></i>지금 보고 있는 사람', '', '20초마다 새로 셉니다', ' dash-main')}${card('today', '오늘 방문', '', '자정부터 지금까지')}${card('views', '오늘 본 페이지', '', '방문한 사람이 연 페이지')}${card('members', '회원', 'members', '@joined')}${card('wait', '작가 승인 대기', 'authors', '누르면 승인 화면으로')}</div>
<div class="dash-todo-row">${[['reviews', '승인을 기다리는 후기', 'reviews'], ['backup', '마지막 자동 백업', 'backup']].map(([k, t, go]) => `<button type="button" data-go="${go}"><span>${t}</span><b data-k="${k}">…</b></button>`).join('')}</div>
<div class="dash-grid">${panel('', '지금 보고 있는 사람', '<ul class="dash-live"></ul><p class="dash-at" data-k="at"></p>', ' dash-wide')}${panel('', '들어온 신청과 글', `<ul class="dash-todo">${[['출판상담', '출판 상담'], ['원고투고', '원고 투고'], ['교육신청', '교육 신청'], ['자유게시판', '자유게시판 글']].map(([k, t]) => `<li><button type="button" data-go="${k}"><span>${t}</span><b data-k="f-${k}">…</b></button></li>`).join('')}</ul>`)}</div>
<div class="dash-head"><h3>방문한 사람</h3><div class="filters" role="group" aria-label="기간">${[[1, '오늘'], [7, '최근 7일'], [30, '최근 30일']].map(([d, t]) => `<button type="button" data-days="${d}" aria-pressed="${d === 1}">${t}</button>`).join('')}</div></div>
<div class="dash-grid dash-three">${panel('d-device', '어떤 기기로')}${panel('d-place', '어느 지역에서')}${panel('d-who', '어떤 사람이')}${panel('d-came', '어디를 거쳐서')}${panel('d-again', '처음 온 사람, 다시 온 사람')}${panel('d-soft', '어떤 앱으로')}${panel('d-hours', '몇 시에', '', ' dash-full')}${panel('d-flow', '신청까지의 흐름', '', ' dash-full')}</div>
${panel('', '오늘 방문한 사람', '<p class="dash-none dash-visits-none">아직 오늘 방문한 사람이 없습니다.</p><div class="dash-visits-box" tabindex="0" role="region" aria-label="오늘 방문한 사람 표" hidden><table><thead><tr><th>들어온 때</th><th>누구</th><th>지역</th><th>기기</th><th>화면</th><th>들어온 곳</th><th>마지막 페이지</th></tr></thead><tbody class="dash-visits"></tbody></table></div><p class="dash-at">최근 100명까지 보입니다. 이름과 IP 주소는 저장하지 않습니다.<br>지역은 통신사 정보로 어림한 것이라 실제와 다를 수 있고, 알기 어려우면 나라만 나옵니다. 지역 자료: <a href="https://db-ip.com" target="_blank" rel="noopener">IP Geolocation by DB-IP</a>(CC BY 4.0, 2027년 1월 자료를 한국 지역만 추려 씀)</p>')}
${panel('d-days', '최근 30일 방문')}
<div class="dash-grid dash-three">${panel('', '최근 신청', '<ul class="dash-lines d-forms"><li class="dash-none">불러오는 중입니다.</li></ul>')}${panel('', '새 회원', '<ul class="dash-lines d-newest"></ul>')}${panel('', '최근 댓글', '<ul class="dash-lines d-talks"></ul>')}</div>
<section class="dash-panel"><h3>바로 가기</h3><p class="dash-links"><a class="btn" href="@/community/notice/write/">공지사항 쓰기</a><a class="btn" href="@/challenge/log/write/">독서기록 쓰기</a><a class="btn" href="@/community/board/">자유게시판 보기</a><a class="btn" href="@/">홈페이지 보기</a></p></section></div>`;
})();
page({ path: 'admin/', title: '관리자', desc: '작가의 창 관리자 페이지입니다.', noindex: true, bodyClass: 'admin-page', js: ['js/dash.js', 'js/manage.js', 'js/admin.js'], lib: MEMBER_OPEN,
  body: `${head('관리자', '회원과 신청 내용, 자유게시판을 관리합니다.')}
<section class="sec sec-tight"><div class="wrap" data-admin data-url="${h(MB.url)}" data-key="${h(MB.key)}" data-sheet="${h(site.boardEndpoint)}" data-pages="${h(PAGE_NAMES())}" data-log="@/challenge/log/" data-books="${h(JSON.stringify(Object.fromEntries(books.map((b) => [b.slug, b.title]))))}" data-courses="${h(JSON.stringify(CLASSES))}">
${MEMBER_OPEN ? '<p data-view="wait" role="status">불러오는 중입니다.</p>' : '<p class="notice form-off"><strong>관리자 페이지를 준비하고 있습니다.</strong> 회원 기능을 연결하면 쓸 수 있습니다.</p>'}
<div data-view="out" class="member"${MEMBER_OPEN ? ' hidden' : ''}><p class="lead">관리자 구글 계정으로 로그인해 주세요.</p>${socials(['google'])}</div>
<div data-view="no" hidden><p class="lead">관리자 계정이 아닙니다.</p><p>관리자로 정한 구글 계정으로만 들어올 수 있습니다.</p><button type="button" class="btn" data-out>다른 계정으로 로그인</button></div>
<div data-view="main" class="admin-main" hidden>
<div class="admin-side" role="group" aria-label="관리할 내용">${TABS.map(([k, t]) => `<button type="button" data-tab="${k}" data-name="${t}" aria-pressed="false">${t}</button>`).join('')}<button type="button" class="admin-out" data-out>로그아웃</button></div>
<div class="admin-body"><h2 class="admin-title">대시보드</h2>
${DASH}
<div class="admin-work" hidden>
<details class="write" hidden><summary>작가의 창 이름으로 글 쓰기</summary><form novalidate>${input('title', '제목', 'text', 'maxlength="80"')}<div class="field"><label>내용<textarea name="story" rows="6" maxlength="3000"></textarea></label></div><div class="field agree"><label><input type="checkbox" name="pin" checked><span>공지로 맨 위에 고정</span></label></div><button class="btn btn-main" type="submit">자유게시판에 올리기</button>${MSG}</form></details>
<p class="site-links" hidden><a class="more" href="@/community/notice/write/">공지사항 쓰기</a> <a class="more" href="@/challenge/log/write/">독서기록 쓰기</a></p>
<details class="write site-post" hidden><summary>새 책이나 교육 일정 올리기</summary><form novalidate>
<div class="field"><label>무엇을 올릴까요?<select name="kind"><option value="book">새 책 (도서 소개에 보임)</option><option value="course">교육 일정 (작가 아카데미에 보임)</option></select></label></div>
${input('title', '제목 (책 제목, 과정 이름)', 'text', 'maxlength="100"')}
<div class="field"><label>내용<textarea name="text" rows="6" maxlength="3000"></textarea></label></div>
<div data-for="book">${input('by', '저자', 'text', 'maxlength="50"')}${input('publisher', '출판사', 'text', 'maxlength="50"')}<div class="field"><label>형식<select name="format"><option>전자책</option><option>종이책</option></select></label></div>${input('isbn', 'ISBN', 'text', 'maxlength="20"')}<div class="field"><label>표지 그림<input type="file" name="file" accept="image/*"></label><div class="cover-now"></div></div></div>
<div data-for="course">${input('start', '개강일', 'date', '')}${input('until', '신청 마감일', 'date', '', '지나면 저절로 모집 마감으로 바뀝니다')}${input('seats', '정원', 'text', 'inputmode="numeric" maxlength="3" placeholder="예: 10"', '적으면 남은 자리가 보입니다')}${input('taken', '신청이 확정된 사람 수', 'text', 'inputmode="numeric" maxlength="3" placeholder="예: 3"', '남은 자리는 정원에서 이 수를 뺀 값입니다')}${input('weeks', '기간', 'text', 'maxlength="50" placeholder="예: 4주"')}${input('schedule', '일정', 'text', 'maxlength="100" placeholder="예: 2027년 3월 6일부터 매주 토요일 오전 10시"')}${input('target', '대상', 'text', 'maxlength="100"')}${input('teacher', '강사', 'text', 'maxlength="50"')}${input('price', '수강료', 'text', 'maxlength="50"')}</div>
<div data-for="book">${input('url', '연결할 주소', 'url', 'maxlength="500" placeholder="https://"', '선택')}</div>
<button class="btn btn-main" type="submit">홈페이지에 올리기</button>${MSG}</form></details>
<div class="admin-extra" hidden></div>
<p class="admin-note" role="status"></p>
<form class="find"><label><span>이름, 이메일, 회원 구분 등</span> <input type="search" name="q" maxlength="100"></label><button class="btn" type="submit">찾기</button></form>
<p class="count" role="status"></p><p class="board-state" role="status"></p><ul class="board-list" hidden></ul><button type="button" class="btn board-more" hidden>더 보기</button><div class="stats" hidden></div></div></div></div>
<div data-view="fail" hidden><p class="lead">화면을 불러오지 못했습니다.</p><p>인터넷 연결을 확인하고 새로 고쳐 주세요. 관리자 페이지는 공개된 홈페이지 주소에서만 열립니다.</p></div>
</div></section>` });

page({ path: '404.html', title: '페이지를 찾을 수 없습니다', desc: '주소가 바뀌었거나 없는 페이지입니다.', noindex: true, abs: true, body: `${head('페이지를 찾을 수 없습니다', '주소가 바뀌었거나 없는 페이지입니다.')}<section class="sec sec-tight"><div class="wrap btns"><a class="btn btn-main" href="@/">홈으로 가기</a><a class="btn" href="@/books/">도서 소개 보기</a></div></section>` });

// ---------- 통합 검색 자료 ----------
const KIND_OF = (p) => (/^books\/./.test(p) ? '책' : /^authors\/./.test(p) ? '작가' : /^challenge\/log\/./.test(p) ? '독서기록' : /^challenge\/notice\/./.test(p) ? '챌린지 공지' : /^community\/(?!board)./.test(p) ? (NOTICES.some((n) => p === `community/${n.slug}/`) ? '공지사항' : '출판 이야기') : '안내');
const wordsOf = (x) => x.replace(/<(script|style|noscript|nav|form|button|dialog)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const SEARCH = JSON.stringify([...files.values()].filter((v) => !v.noindex && v.path).map((v) => { const name = v.title.replace(/ \([^)]*\)$/, ''), t = wordsOf(v.body.split('<h2>함께 볼 책</h2>')[0]), i = t.indexOf(name); return [v.path, v.title, KIND_OF(v.path), (i >= 0 && i < 60 ? t.slice(i + name.length) : t).replace(/^[\s.,·:]+/, '').slice(0, 2500)]; }));
{ const f = files.get('search/index.html'); f.html = f.html.replace('$SEARCH', createHash('sha1').update(SEARCH).digest('hex').slice(0, 8)); }

// ---------- 저장 ----------
const out = new Map([...files].map(([f, v]) => [f, v.html]));
// 예전 주소로 들어온 방문자를 새 주소로 보냄
for (const [old, to] of [['contact.html', 'contact/'], ['privacy.html', 'privacy/']]) out.set(old, `<!DOCTYPE html>\n<html lang="ko"><head><meta charset="UTF-8"><title>작가의 창</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}index.html"></head><body><p><a href="${to}index.html">새 주소로 이동하기</a></p></body></html>\n`);
if (LIVE) {
  out.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...files.values()].filter((v) => !v.noindex).map((v) => `<url><loc>${h(LIVE + v.path)}</loc><lastmod>${v.mod}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  out.set('CNAME', `${new URL(LIVE).hostname}\n`); // GitHub Pages 에 연결할 도메인
  // 네이버와 구독 프로그램에 제출하는 새 글 목록 (날짜가 있는 글만)
  const feed = [...posts.map((p) => [p, `community/${p.slug}/`, p.type]), ...C.notices.map((n) => [n, `challenge/notice/${n.slug}/`, '실행독서챌린지 공지']), ...LOGS.slice(0, 15).map((l) => [l.review ? { ...l.review, date: l.date } : { title: l.title, summary: `${l.book ? `『${l.book}』 ` : ''}독서기록입니다.`, date: l.date, body: l.body.filter((b) => typeof b === 'string').length ? l.body.filter((b) => typeof b === 'string') : [`『${l.book}』 독서기록입니다. 그림으로 남긴 글이라 홈페이지에서 볼 수 있습니다.`] }, `challenge/log/${l.slug}/`, '김유성 독서기록'])].sort((a, b) => b[0].date.localeCompare(a[0].date));
  const rfc = (d) => new Date(`${d}T00:00:00Z`).toUTCString().replace('GMT', '+0900');
  out.set('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n<title>${h(site.name)}</title>\n<link>${h(LIVE)}</link>\n<description>${h(site.description)}</description>\n<language>ko</language>\n<atom:link href="${h(LIVE)}rss.xml" rel="self" type="application/rss+xml"/>\n${feed.map(([x, path, type]) => `<item>\n<title>${h(x.title)}</title>\n<link>${h(LIVE + path)}</link>\n<guid isPermaLink="true">${h(LIVE + path)}</guid>\n<category>${h(type)}</category>\n<pubDate>${rfc(x.date)}</pubDate>\n<description>${h(rich(x.body))}</description>\n</item>`).join('\n')}\n</channel>\n</rss>\n`);
  // 모든 검색 로봇을 허용. 이름을 따로 적은 것은 네이버, 구글, 빙, 챗GPT, 클로드, 퍼플렉시티의 검색용 로봇
  out.set('robots.txt', `User-agent: *\nAllow: /\n\n${['Yeti', 'Googlebot', 'bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot'].map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\n\nSitemap: ${LIVE}sitemap.xml\n`);
  // AI 도구가 홈페이지 구조를 빨리 이해하도록 돕는 안내문
  const link = (path, name, text) => `- [${name}](${LIVE}${path}): ${text}`;
  out.set('llms.txt', `# 작가의 창 (Writer's Window)\n\n> ${site.description}\n\n- 설립: ${site.foundingYear}년, 대표 ${site.ceo}\n- 문의: ${site.email}\n\n## 작가\n\n${authors.map((a) => link(`authors/${a.slug}/`, `${a.name} 작가`, a.faq ? a.faq[0][1] : a.short)).join('\n')}\n\n## 도서\n\n${books.map((b) => link(`books/${b.slug}/`, `『${b.title}』`, `${authorOf(b).name} 지음, ${b.date.slice(0, 4)}년, ${b.formats.join('·')}, ISBN ${b.isbn}. ${b.short}`)).join('\n')}\n\n## 안내\n\n${[['about/', '출판사 소개'], ['publishing/', '출판 서비스'], ['academy/', '작가 아카데미'], ['challenge/', '실행독서챌린지'], ['community/', '커뮤니티와 자주 묻는 질문']].map(([p, n]) => link(p, n, h(files.get(`${p}index.html`).desc))).join('\n')}\n`);
  if (site.indexNowKey) out.set(`${site.indexNowKey}.txt`, site.indexNowKey); // 네이버와 빙에 새 글을 알릴 때 쓰는 공개 확인 파일
}
// 지난번에 만든 초안 미리보기만 지우고, 같은 폴더에 둔 다른 파일은 건드리지 않음
if (existsSync(join(ROOT, 'drafts'))) for (const d of readdirSync(join(ROOT, 'drafts'))) { const f = join(ROOT, 'drafts', d, 'index.html'); if (existsSync(f) && readFileSync(f, 'utf8').includes('공개 전 초안입니다')) { rmSync(f); if (!readdirSync(dirname(f)).length) rmdirSync(dirname(f)); } }
const LOG = join(ROOT, 'content', '.pages');
const before = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n').filter(Boolean) : [];
out.set('data/search.json', SEARCH);
if (MEMBER_OPEN) out.set('data/posts.json', JSON.stringify(SOURCE)); // 미리 만든 글을 고칠 때 글쓰기 화면이 읽음
for (const [f, html] of out) { mkdirSync(dirname(join(ROOT, f)), { recursive: true }); writeFileSync(join(ROOT, f), html); }
// 이 프로그램이 전에 만든 페이지 가운데 내용이 없어진 것만 지움
for (const f of before) {
  if (out.has(f) || !/^[a-z0-9/-]+\.(html|xml|txt)$/.test(f) || !existsSync(join(ROOT, f))) continue;
  rmSync(join(ROOT, f)); const d = dirname(join(ROOT, f)); if (d !== ROOT && !readdirSync(d).length) rmdirSync(d);
}
writeFileSync(MODFILE, JSON.stringify(NEWMODS, null, 1) + '\n');
writeFileSync(LOG, [...out.keys()].filter((f) => !f.startsWith('drafts/')).join('\n') + '\n');
console.log(`완료: 페이지 ${files.size - drafts.length}개를 만들었습니다.${drafts.length ? ` 공개 전 초안 ${drafts.length}편은 drafts 폴더에 있습니다.` : ''}`);
console.log(`- 온라인 접수: ${OPEN ? '연결됨' : '준비 중 (site.json 의 endpoint 가 비어 있음)'}`);
console.log(`- 자유게시판: ${BOARD_OPEN ? '연결됨' : '준비 중 (site.json 의 boardEndpoint 가 비어 있음)'}`);
console.log(`- 운영 도메인: ${LIVE || '미정 (sitemap.xml, robots.txt, 대표 주소는 도메인을 넣으면 만들어집니다)'}`);
