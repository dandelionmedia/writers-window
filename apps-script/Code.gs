// 작가의 창 신청 접수: 구글 시트에 저장하고, 시트 주인에게 이메일로 알립니다.
// 출판 상담, 원고 투고, 교육 신청이 각각 다른 탭에 저장됩니다. [이름, 표시할 말, 최대 글자 수, 최소 글자 수]
const KINDS = {
  contact: { sheet: '출판상담', fields: [['name', '이름', 50, 1], ['contact', '연락처', 100, 1], ['stage', '지금 단계', 20, 1], ['topic', '관심 서비스', 100, 0], ['story', '쓰고 싶은 이야기', 3000, 5]] },
  submit: { sheet: '원고투고', fields: [['name', '이름', 50, 1], ['contact', '연락처', 100, 1], ['title', '작품 제목', 100, 1], ['genre', '분야', 30, 1], ['stage', '원고 상태', 20, 1], ['summary', '작품 소개', 2000, 20], ['sample', '원고 일부', 5000, 0]] },
  apply: { sheet: '교육신청', fields: [['name', '이름', 50, 1], ['contact', '연락처', 100, 1], ['course', '관심 과정', 100, 1], ['stage', '글쓰기 경험', 40, 1], ['message', '궁금한 점', 1000, 0]] },
};

// 자유게시판: 누구나 읽는 글이라 신청 내용과 다른 탭에 저장합니다.
// '숨김' 칸에 '공지'라고 적으면 맨 위에 고정되고, 다른 글자를 적으면 홈페이지에서 보이지 않습니다. 줄을 지우면 완전히 삭제됩니다.
const PIN = '공지', BOARD = '자유게시판', BOARD_HEAD = ['작성일시', '이름(별명)', '제목', '내용', '숨김', '삭제 비밀번호(암호화)', '글번호'], BOARD_PAGE = 20;
const count = (key, seconds) => { const c = CacheService.getScriptCache(), n = Number(c.get(key) || 0) + 1; c.put(key, String(n), seconds); return n; };
const hash = (id, pass) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id + ':' + pass, Utilities.Charset.UTF_8));
const boardRows = (sheet) => (sheet && sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, BOARD_HEAD.length).getDisplayValues() : []);
// 누구나 보는 글에 휴대전화 번호, 주민등록번호, 이메일이 있으면 받지 않음
const PRIVATE = /(^|\D)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)|(^|\D)\d{6}-[1-4]\d{6}(?!\d)|[\w.%+-]+@[\w-]+\.[a-z]{2,}/i;
const plain = (v) => v.replace(/^'(?=[=+\-@\t\r])/, '');

// 글 목록: 게시판 탭에서 공개해도 되는 칸만 보냅니다.
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.board !== '1') return reply(false);
    backupIfDue();
    const rows = boardRows(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BOARD)).reverse();
    const at = p.before ? rows.findIndex((r) => r[6] === p.before) : -1;
    if (p.before && at < 0) return reply(true, { posts: [], more: false });
    const shown = rows.slice(at + 1).filter((r) => r[6] && !r[4].trim());
    const pinned = p.before ? [] : rows.filter((r) => r[6] && r[4].trim() === PIN);
    const post = (r) => ({ id: r[6], when: r[0], name: plain(r[1]), title: plain(r[2]), story: plain(r[3]), notice: r[4].trim() === PIN, member: /^[MA]:/.test(r[5]), author: /^A:/.test(r[5]) });
    return reply(true, { posts: pinned.concat(shown.slice(0, BOARD_PAGE)).map(post), more: shown.length > BOARD_PAGE });
  } catch (err) {
    console.error(err);
    return reply(false);
  }
}

// 회원이 쓴 글: 비밀번호 칸에 M:(회원) 또는 A:(승인된 작가)와 알아볼 수 없게 바꾼 회원 번호를 적음
const owner = (me) => hash('member', me.id);
function boardWrite(d, id, me) {
  if (me) d = Object.assign({}, d, { name: me.name.slice(0, 20), pass: '0000' });
  const fields = [['name', 20, 1], ['title', 80, 2], ['story', 3000, 5], ['pass', 20, 4]];
  const v = fields.map((f) => String(d[f[0]] == null ? '' : d[f[0]]).trim().slice(0, f[1]));
  if (d.agree !== true || v.some((x, i) => x.length < fields[i][2])) return reply(false);
  if ((v.join(' ').match(/https?:\/\/|www\./gi) || []).length > 2) return reply(false, { why: 'links' });
  if (PRIVATE.test(v.slice(0, 3).join('\n'))) return reply(false, { why: 'private' });
  const book = SpreadsheetApp.getActiveSpreadsheet(), sheet = book.getSheetByName(BOARD) || book.insertSheet(BOARD);
  if (sheet.getLastRow() === 0) { sheet.appendRow(BOARD_HEAD); sheet.setFrozenRows(1); }
  if (boardRows(sheet).some((r) => r[6] === id)) return reply(true); // 이미 올린 글
  if (count('write' + Math.floor(Date.now() / 600000), 900) > 20) return reply(false, { why: 'busy' }); // 10분에 20개까지
  const safe = (x) => (/^[=+\-@\t\r]/.test(x) ? "'" + x : x);
  const when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, BOARD_HEAD.length).setNumberFormat('@').setValues([[when, safe(v[0]), safe(v[1]), safe(v[2]), '', me ? (me.author ? 'A:' : 'M:') + owner(me) : hash(id, v[3]), id]]);
  SpreadsheetApp.flush();
  try { // 상담 알림까지 막히지 않도록 게시판 알림은 6시간에 10통까지
    if (count('mail', 21600) <= 10) MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 자유게시판 새 글: ' + v[1].replace(/[\r\n]/g, ' '), ['이름: ' + v[0], '', v[2], '', book.getUrl()].join('\n'));
  } catch (err) { console.error('이메일 알림 실패: ' + err); }
  return reply(true);
}

function boardDelete(d, id, me) {
  const key = 'try' + id, cache = CacheService.getScriptCache();
  if (Number(cache.get(key) || 0) >= 5) return reply(false, { why: 'tries' });
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BOARD), at = boardRows(sheet).findIndex((r) => r[6] === id);
  if (at < 0) return reply(true); // 이미 지워진 글
  const saved = sheet.getRange(at + 2, 6).getDisplayValue();
  if (/^[MA]:/.test(saved) && !(me && saved.slice(2) === owner(me))) return reply(false, { why: 'auth' });
  if (!/^[MA]:/.test(saved) && saved !== hash(id, String(d.pass || '').trim())) { count(key, 600); return reply(false, { why: 'pass' }); }
  sheet.deleteRow(at + 2);
  return reply(true);
}

// 관리자 페이지: Supabase 에 로그인한 사람이 관리자인지 물어본 뒤에만 내용을 보냅니다. 두 값은 공개용이라 비밀이 아닙니다.
const MEMBER_URL = 'https://ljhircopoxamogujklog.supabase.co', MEMBER_KEY = 'sb_publishable_9aAdWq5OVe6pUoUDs6nZ8g_m5VhUV3j', ADMIN_PAGE = 50;
function askMember(name, token, body) {
  if (!MEMBER_URL || !MEMBER_KEY || typeof token !== 'string' || token.length > 6000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const r = UrlFetchApp.fetch(MEMBER_URL + '/rest/v1/rpc/' + name, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body || {}), headers: { apikey: MEMBER_KEY, Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText() || 'null') : null;
}
const isAdmin = (token) => askMember('is_admin', token) === true;
const card = (token) => { const c = askMember('my_card', token); return c && c.id && c.name ? c : null; };

// 작가 신청이 들어오면 시트 주인에게 알림. 한 회원이 1시간에 한 번, 모두 합쳐 6시간에 10통까지
function authorWait(token) {
  const me = card(token);
  if (!me || me.state !== 'wait') return reply(false);
  if (count('wait' + me.id, 3600) > 1 || count('waits', 21600) > 10) return reply(true);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 작가 승인 신청: ' + me.name.replace(/[\r\n]/g, ' '), me.name + ' 회원이 작가 승인을 신청했습니다.\n\n관리자 페이지의 작가 승인에서 책 정보를 확인해 주세요.\n' + SITE + 'admin/');
  return reply(true);
}
// 새 회원이 가입을 마치면 시트 주인에게 알림. 개인정보는 적지 않음. 한 회원이 6시간에 한 번, 모두 합쳐 6시간에 20통까지
function memberNew(token) {
  const me = card(token);
  if (!me) return reply(false);
  if (count('new' + me.id, 21600) > 1 || count('news', 21600) > 20) return reply(true);
  const wait = me.state === 'wait';
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 새 회원이 가입했습니다' + (wait ? ' (작가 승인 필요)' : ''),
    ['작가의 창 홈페이지에 새 회원이 가입했습니다.', '가입 시각: ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), '회원 구분: ' + (wait ? '출간 작가 (승인을 기다리고 있습니다)' : '일반 회원'), '', '개인정보를 지키려고 이름과 이메일은 메일에 적지 않습니다. 관리자 페이지의 회원 목록에서 확인해 주세요.', SITE + 'admin/'].join('\n'));
  return reply(true);
}
// 승인 결과를 작가에게 알림. 보내는 주소는 이 시트 주인의 구글 메일, 답장은 REPLY 로 옴
const SITE = 'https://writerswindow.com/', REPLY = 'kyseong3@naver.com';
function authorMail(d) {
  const a = askMember('admin_author', d.token, { p_id: String(d.id || '') });
  if (!a || (a.state !== 'ok' && a.state !== 'no')) return reply(false);
  if (!a.email) return reply(true, { sent: false }); // 이메일을 받지 않는 카카오, 네이버 회원
  const ok = a.state === 'ok';
  MailApp.sendEmail({ to: a.email, replyTo: REPLY, name: '작가의 창', subject: ok ? '[작가의 창] 작가로 승인되었습니다' : '[작가의 창] 작가 신청을 확인해 주세요',
    body: a.name + '님, 안녕하세요. 작가의 창입니다.\n\n' + (ok ? '작가 회원으로 승인되었습니다. 프로필에 금박 작가 뱃지가 붙었습니다.' : '신청하신 책 정보를 다시 확인해 주세요.' + (a.note ? '\n안내: ' + a.note : '')) + '\n\n내 정보 보기: ' + SITE + 'account/' });
  return reply(true, { sent: true });
}

// 신청의 진행 상황이 바뀌었음을 회원에게 알림. 관리자가 메일 보내기를 고른 경우만
function requestMail(d) {
  const q = askMember('admin_request_mail', d.token, { p_id: String(d.id || '') });
  if (!q) return reply(false);
  if (!q.email) return reply(true, { sent: false });
  const kind = { contact: '출판 상담', submit: '원고 투고', apply: '교육 신청' }[q.kind] || '신청';
  MailApp.sendEmail({ to: q.email, replyTo: REPLY, name: '작가의 창', subject: '[작가의 창] ' + kind + ' 진행 상황: ' + q.status,
    body: q.name + '님, 안녕하세요. 작가의 창입니다.\n\n신청하신 ' + kind + '의 진행 상황이 바뀌었습니다.\n\n신청: ' + q.title + '\n진행 상황: ' + q.status + (q.note ? '\n안내: ' + q.note : '') + '\n\n내 정보에서 보기: ' + SITE + 'account/' });
  return reply(true, { sent: true });
}

// 새 소식 메일: 받겠다고 동의한 회원에게만. 제목의 (광고) 표시, 보내는 곳, 수신 거부 방법은 법에서 정한 것이라 늘 붙임
const SENDER = '작가의 창 | 경기도 용인시 수지구 광교중앙로 338, A동 5층 511호 | 전화 0507-1311-9669 | ' + REPLY, SPARE = 20;
function newsLetter(to, title, body, key) {
  const stop = SITE + 'unsubscribe/?k=' + key, esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const para = esc(body).split(/\n{2,}/).map((t) => '<p style="margin:0 0 18px">' + t.replace(/\n/g, '<br>').replace(/https:\/\/[^\s<]+/g, (u) => '<a href="' + u + '" style="color:#173B4B">' + u + '</a>') + '</p>').join('');
  MailApp.sendEmail({ to: to, replyTo: REPLY, name: '작가의 창', subject: '(광고) ' + title.replace(/[\r\n]/g, ' '),
    body: body + '\n\n----------\n' + SENDER + '\n새 소식 메일 받기에 동의하셔서 보내드렸습니다.\n수신 거부(무료): ' + stop,
    htmlBody: '<div style="max-width:600px;margin:0 auto;padding:28px 20px;color:#1C2A30;font-size:16px;line-height:1.8"><p style="margin:0 0 24px;padding-bottom:12px;border-bottom:2px solid #D5B47F;color:#173B4B;font-weight:700">작가의 창</p><h1 style="margin:0 0 24px;color:#173B4B;font-size:22px;line-height:1.5">' + esc(title) + '</h1>' + para
      + '<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #D9D5C8;color:#4B5B62;font-size:13px">' + esc(SENDER) + '<br>새 소식 메일 받기에 동의하셔서 보내드렸습니다. <a href="' + stop + '" style="color:#4B5B62">수신 거부(무료)</a></p></div>' });
}
function news(d) {
  if (d.act === 'news-test') {
    const title = String(d.title || '').trim().slice(0, 100), body = String(d.body || '').trim().slice(0, 10000);
    if (title.length < 2 || body.length < 5) return reply(false);
    newsLetter(Session.getEffectiveUser().getEmail(), title, body, 'test');
    return reply(true, { quota: MailApp.getRemainingDailyQuota() });
  }
  const room = Math.min(25, MailApp.getRemainingDailyQuota() - SPARE); // 신청 알림 메일에 쓸 몫은 남겨 둠
  if (room < 1) return reply(false, { why: 'quota' });
  const n = askMember('admin_news_take', d.token, { p_id: String(d.id || ''), p_max: room });
  if (!n) return reply(false, { why: 'night' });
  let sent = 0, failed = 0;
  n.to.forEach((x) => { try { newsLetter(x.email, n.title, n.body, x.key); sent++; } catch (err) { failed++; console.error('새 소식 메일 실패: ' + err); askMember('admin_news_undo', d.token, { p_id: String(d.id), p_key: x.key }); } });
  return reply(true, { sent: sent, failed: failed });
}

// 자동 백업: 일주일에 한 번, 게시판을 보러 온 방문이나 관리자 페이지를 열 때 확인해 따로 만든 시트에 저장. 최근 4개만 남김
const BACKUP_DAYS = 7, BACKUP_KEEP = 4, CELL = 45000;
const props = () => PropertiesService.getScriptProperties();
const stamp = () => Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
function backupState() {
  const p = props(), id = p.getProperty('BACKUP_FILE');
  return { on: !!p.getProperty('BACKUP_KEY'), last: p.getProperty('BACKUP_LAST') || '', note: p.getProperty('BACKUP_NOTE') || '', url: id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : '' };
}
function backupNow() {
  const p = props(), key = p.getProperty('BACKUP_KEY');
  if (!key) return false;
  p.setProperty('BACKUP_TRY', String(Date.now()));
  try {
    const r = UrlFetchApp.fetch(MEMBER_URL + '/rest/v1/rpc/backup_dump', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ p_key: key }), headers: { apikey: MEMBER_KEY }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('db ' + r.getResponseCode());
    const db = JSON.parse(r.getContentText()), book = SpreadsheetApp.getActiveSpreadsheet(), forms = {};
    if (!db || !Array.isArray(db.profiles)) throw new Error('empty');
    Object.keys(KINDS).map((k) => KINDS[k].sheet).concat(BOARD).forEach((t) => { const s = book.getSheetByName(t); forms[t] = s && s.getLastRow() > 0 ? s.getDataRange().getDisplayValues() : []; });
    const text = JSON.stringify({ made: stamp(), supabase: db, sheets: forms }), rows = [];
    for (let i = 0; i < text.length; i += CELL) rows.push(["'" + text.slice(i, i + CELL)]); // 맨 앞의 ' 는 시트가 글자로만 저장하게 하는 표시
    let file = null;
    try { file = p.getProperty('BACKUP_FILE') ? SpreadsheetApp.openById(p.getProperty('BACKUP_FILE')) : null; } catch (err) { file = null; } // 백업 파일을 지웠으면 새로 만듦
    if (!file) { file = SpreadsheetApp.create('작가의 창 자동 백업'); p.setProperty('BACKUP_FILE', file.getId()); }
    const tab = file.insertSheet(stamp().replace(/:/g, '.'), 0);
    tab.getRange(1, 1, rows.length, 1).setValues(rows);
    SpreadsheetApp.flush();
    // 저장한 것을 다시 읽어 원래 내용과 같은지 확인한 뒤에만 오래된 백업을 지움
    if (tab.getRange(1, 1, rows.length, 1).getValues().map((x) => String(x[0])).join('') !== text) throw new Error('check');
    file.getSheets().filter((s) => s.getSheetId() !== tab.getSheetId()).sort((a, b) => (a.getName() < b.getName() ? 1 : -1)).forEach((s, i) => { if (i >= BACKUP_KEEP - 1 || !/^\d{4}-/.test(s.getName())) file.deleteSheet(s); });
    p.setProperty('BACKUP_LAST', String(Date.now())); p.setProperty('BACKUP_NOTE', '회원 ' + db.profiles.length + '명, 신청 ' + Object.keys(KINDS).reduce((a, k) => a + Math.max(0, forms[KINDS[k].sheet].length - 1), 0) + '건, 게시판 글 ' + Math.max(0, forms[BOARD].length - 1) + '개');
    return true;
  } catch (err) { console.error('백업 실패: ' + err); return false; }
}
// 마지막 백업에서 7일이 지났고, 하루 안에 시도한 적이 없을 때만
function backupIfDue() {
  try {
    const p = props(), old = (k, ms) => Date.now() - Number(p.getProperty(k) || 0) > ms;
    if (!p.getProperty('BACKUP_KEY') || !old('BACKUP_LAST', BACKUP_DAYS * 864e5) || !old('BACKUP_TRY', 864e5)) return;
    const lock = LockService.getScriptLock(); if (!lock.tryLock(1)) return;
    try { if (old('BACKUP_TRY', 864e5)) backupNow(); } finally { lock.releaseLock(); }
  } catch (err) { console.error(err); }
}
function backup(d, lock) {
  if (d.act === 'backup-state') { backupIfDue(); return reply(true, backupState()); }
  lock.waitLock(15000);
  const p = props();
  if (!p.getProperty('BACKUP_KEY')) { // 처음 켤 때: 열쇠를 새로 만들고, 저장소에는 알아볼 수 없게 바꾼 값만 보냄
    const key = Utilities.getUuid() + Utilities.getUuid(), hex = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key, Utilities.Charset.UTF_8).map((b) => ('0' + (b & 255).toString(16)).slice(-2)).join('');
    const r = UrlFetchApp.fetch(MEMBER_URL + '/rest/v1/rpc/admin_backup_key', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ p_hash: hex }), headers: { apikey: MEMBER_KEY, Authorization: 'Bearer ' + d.token }, muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) return reply(false);
    p.setProperty('BACKUP_KEY', key);
  }
  return backupNow() ? reply(true, backupState()) : reply(false, { why: 'backup' });
}

function admin(d, lock) {
  if (!isAdmin(d.token)) return reply(false, { why: 'auth' });
  if (d.act === 'request-mail') return requestMail(d);
  if (d.act === 'news-test' || d.act === 'news-send') return news(d);
  if (d.act === 'backup' || d.act === 'backup-state') return backup(d, lock);
  if (d.act === 'author-mail') return authorMail(d);
  const tabs = Object.keys(KINDS).map((k) => KINDS[k].sheet).concat(BOARD);
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (d.act === 'post') { // 관리자가 쓰는 글: 삭제 비밀번호가 없어 관리자 페이지에서만 지울 수 있음
    const id = String(d.id || ''), title = String(d.title || '').trim().slice(0, 80), story = String(d.story || '').trim().slice(0, 3000);
    if (!/^[0-9a-f]{24}$/.test(id) || title.length < 2 || story.length < 5) return reply(false);
    lock.waitLock(15000);
    const sheet = book.getSheetByName(BOARD) || book.insertSheet(BOARD);
    if (sheet.getLastRow() === 0) { sheet.appendRow(BOARD_HEAD); sheet.setFrozenRows(1); }
    if (boardRows(sheet).some((r) => r[6] === id)) return reply(true); // 이미 올린 글
    const safe = (x) => (/^[=+\-@\t\r]/.test(x) ? "'" + x : x), when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, BOARD_HEAD.length).setNumberFormat('@').setValues([[when, '작가의 창', safe(title), safe(story), d.pin === true ? PIN : '', '', id]]);
    SpreadsheetApp.flush();
    return reply(true);
  }
  if (tabs.indexOf(d.tab) < 0) return reply(false);
  const sheet = book.getSheetByName(d.tab);
  if (d.act === 'rows') {
    const all = sheet && sheet.getLastRow() > 1 ? sheet.getDataRange().getDisplayValues() : [];
    if (!all.length) return reply(true, { head: [], rows: [], total: 0 });
    const safe = all.map((r) => (d.tab === BOARD ? r.filter((_, i) => i !== 5) : r).map(plain)); // 삭제 비밀번호 칸은 보내지 않음
    const q = String(d.q || '').trim().toLowerCase(), from = Math.max(0, Math.floor(Number(d.from) || 0));
    const rows = safe.slice(1).reverse().filter((r) => !q || r.slice(0, -1).join(' ').toLowerCase().indexOf(q) >= 0);
    return reply(true, { head: safe[0], rows: rows.slice(from, from + ADMIN_PAGE), total: rows.length });
  }
  if (d.act === 'mark' || d.act === 'remove') {
    lock.waitLock(15000);
    const last = sheet ? sheet.getLastRow() : 0, ids = last > 1 ? sheet.getRange(2, sheet.getLastColumn(), last - 1, 1).getDisplayValues().map((r) => r[0]) : [];
    const at = /^[0-9a-f]{24}$/.test(String(d.id || '')) ? ids.indexOf(d.id) : -1;
    if (at < 0) return reply(false, { why: 'gone' });
    if (d.act === 'remove') sheet.deleteRow(at + 2);
    else if (d.tab === BOARD && ['', PIN, '숨김'].indexOf(d.as) >= 0) sheet.getRange(at + 2, 5, 1, 1).setValues([[d.as]]);
    else return reply(false);
    SpreadsheetApp.flush();
    return reply(true);
  }
  return reply(false);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || e.postData.contents.length > 20000) return reply(false);
    const d = JSON.parse(e.postData.contents);
    if (d.kind === 'admin') return admin(d, lock);
    if (d.website) return reply(true); // 자동 스팸: 저장하지 않음
    if (d.kind === 'author-wait') return authorWait(d.token);
    if (d.kind === 'member-new') return memberNew(d.token);
    if (d.kind === 'board-mine') { const me = card(d.token); return me ? reply(true, { ids: boardRows(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BOARD)).filter((r) => r[5].slice(0, 2).match(/^[MA]:$/) && r[5].slice(2) === owner(me)).map((r) => r[6]) }) : reply(false, { why: 'auth' }); }
    if (d.kind === 'board' || d.kind === 'board-delete') {
      if (!/^[0-9a-f]{24}$/.test(String(d.id || ''))) return reply(false);
      const me = d.token ? card(d.token) : null;
      if (d.token && !me) return reply(false, { why: 'auth' });
      lock.waitLock(15000);
      return (d.kind === 'board' ? boardWrite : boardDelete)(d, String(d.id), me);
    }
    const kind = Object.prototype.hasOwnProperty.call(KINDS, d.kind) ? KINDS[d.kind] : null;
    const id = String(d.id || '');
    if (!kind || d.agree !== true || !/^[0-9a-f]{24}$/.test(id) || (d.kind === 'submit' && d.rights !== true)) return reply(false);
    const values = kind.fields.map((f) => String(d[f[0]] == null ? '' : d[f[0]]).trim().slice(0, f[2]));
    if (values.some((v, i) => v.length < kind.fields[i][3])) return reply(false);

    lock.waitLock(15000);
    const head = ['접수일시'].concat(kind.fields.map((f) => f[1]), ['개인정보 동의', '접수번호']);
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName(kind.sheet) || book.insertSheet(kind.sheet);
    if (sheet.getLastRow() === 0) { sheet.appendRow(head); sheet.setFrozenRows(1); }
    const last = sheet.getLastRow(), from = Math.max(2, last - 199);
    if (last >= 2 && sheet.getRange(from, head.length, last - from + 1, 1).getValues().some((r) => r[0] === id)) return reply(true); // 이미 저장된 접수

    // 수식으로 실행되지 않도록 글자로만 저장
    const safe = (v) => (/^[=+\-@\t\r]/.test(v) ? "'" + v : v);
    const when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    const row = [when].concat(values, ['동의', id]).map(safe);
    sheet.getRange(last + 1, 1, 1, head.length).setNumberFormat('@').setValues([row]);
    SpreadsheetApp.flush();

    try {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 새 신청: ' + kind.sheet,
        ['새 신청이 들어왔습니다: ' + kind.sheet, '', '개인정보를 지키려고 이름과 연락처, 내용은 메일에 적지 않습니다. 아래에서 로그인해 확인해 주세요.', '', '관리자 페이지: ' + SITE + 'admin/', '구글 시트: ' + book.getUrl()].join('\n'));
    } catch (err) { console.error('이메일 알림 실패: ' + err); } // 시트에는 저장된 상태
    return reply(true);
  } catch (err) {
    console.error(err);
    return reply(false);
  } finally {
    lock.releaseLock();
  }
}

function reply(ok, more) {
  return ContentService.createTextOutput(JSON.stringify(Object.assign({ ok: ok }, more))).setMimeType(ContentService.MimeType.JSON);
}
