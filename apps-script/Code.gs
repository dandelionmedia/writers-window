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
const plain = (v) => v.replace(/^'(?=[=+\-@\t\r])/, '');

// 글 목록: 게시판 탭에서 공개해도 되는 칸만 보냅니다.
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.board !== '1') return reply(false);
    const rows = boardRows(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BOARD)).reverse();
    const at = p.before ? rows.findIndex((r) => r[6] === p.before) : -1;
    if (p.before && at < 0) return reply(true, { posts: [], more: false });
    const shown = rows.slice(at + 1).filter((r) => r[6] && !r[4].trim());
    const pinned = p.before ? [] : rows.filter((r) => r[6] && r[4].trim() === PIN);
    const post = (r) => ({ id: r[6], when: r[0], name: plain(r[1]), title: plain(r[2]), story: plain(r[3]), notice: r[4].trim() === PIN });
    return reply(true, { posts: pinned.concat(shown.slice(0, BOARD_PAGE)).map(post), more: shown.length > BOARD_PAGE });
  } catch (err) {
    console.error(err);
    return reply(false);
  }
}

function boardWrite(d, id) {
  const fields = [['name', 20, 1], ['title', 80, 2], ['story', 3000, 5], ['pass', 20, 4]];
  const v = fields.map((f) => String(d[f[0]] == null ? '' : d[f[0]]).trim().slice(0, f[1]));
  if (d.agree !== true || v.some((x, i) => x.length < fields[i][2])) return reply(false);
  if ((v.join(' ').match(/https?:\/\/|www\./gi) || []).length > 2) return reply(false, { why: 'links' });
  const book = SpreadsheetApp.getActiveSpreadsheet(), sheet = book.getSheetByName(BOARD) || book.insertSheet(BOARD);
  if (sheet.getLastRow() === 0) { sheet.appendRow(BOARD_HEAD); sheet.setFrozenRows(1); }
  if (boardRows(sheet).some((r) => r[6] === id)) return reply(true); // 이미 올린 글
  if (count('write' + Math.floor(Date.now() / 600000), 900) > 20) return reply(false, { why: 'busy' }); // 10분에 20개까지
  const safe = (x) => (/^[=+\-@\t\r]/.test(x) ? "'" + x : x);
  const when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, BOARD_HEAD.length).setNumberFormat('@').setValues([[when, safe(v[0]), safe(v[1]), safe(v[2]), '', hash(id, v[3]), id]]);
  SpreadsheetApp.flush();
  try { // 상담 알림까지 막히지 않도록 게시판 알림은 6시간에 10통까지
    if (count('mail', 21600) <= 10) MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 자유게시판 새 글: ' + v[1].replace(/[\r\n]/g, ' '), ['이름: ' + v[0], '', v[2], '', book.getUrl()].join('\n'));
  } catch (err) { console.error('이메일 알림 실패: ' + err); }
  return reply(true);
}

function boardDelete(d, id) {
  const key = 'try' + id, cache = CacheService.getScriptCache();
  if (Number(cache.get(key) || 0) >= 5) return reply(false, { why: 'tries' });
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BOARD), at = boardRows(sheet).findIndex((r) => r[6] === id);
  if (at < 0) return reply(true); // 이미 지워진 글
  if (sheet.getRange(at + 2, 6).getDisplayValue() !== hash(id, String(d.pass || '').trim())) { count(key, 600); return reply(false, { why: 'pass' }); }
  sheet.deleteRow(at + 2);
  return reply(true);
}

// 관리자 페이지: Supabase 에 로그인한 사람이 관리자인지 물어본 뒤에만 내용을 보냅니다. 두 값은 공개용이라 비밀이 아닙니다.
const MEMBER_URL = 'https://ljhircopoxamogujklog.supabase.co', MEMBER_KEY = 'sb_publishable_9aAdWq5OVe6pUoUDs6nZ8g_m5VhUV3j', ADMIN_PAGE = 50;
function isAdmin(token) {
  if (!MEMBER_URL || !MEMBER_KEY || typeof token !== 'string' || token.length > 6000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  const r = UrlFetchApp.fetch(MEMBER_URL + '/rest/v1/rpc/is_admin', { method: 'post', contentType: 'application/json', payload: '{}', headers: { apikey: MEMBER_KEY, Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 && r.getContentText().trim() === 'true';
}

function admin(d, lock) {
  if (!isAdmin(d.token)) return reply(false, { why: 'auth' });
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
    if (d.kind === 'board' || d.kind === 'board-delete') {
      if (!/^[0-9a-f]{24}$/.test(String(d.id || ''))) return reply(false);
      lock.waitLock(15000);
      return (d.kind === 'board' ? boardWrite : boardDelete)(d, String(d.id));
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
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 새 ' + kind.sheet + ': ' + values[0].replace(/[\r\n]/g, ' '),
        kind.fields.map((f, i) => f[1] + ': ' + (values[i] || '적지 않음')).concat(['', book.getUrl()]).join('\n'));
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
