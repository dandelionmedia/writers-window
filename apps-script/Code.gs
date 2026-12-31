// 작가의 창 신청 접수: 구글 시트에 저장하고, 시트 주인에게 이메일로 알립니다.
// 출판 상담, 원고 투고, 교육 신청이 각각 다른 탭에 저장됩니다. [이름, 표시할 말, 최대 글자 수, 최소 글자 수]
const KINDS = {
  contact: { sheet: '출판상담', fields: [['name', '이름', 50, 1], ['contact', '연락처', 100, 1], ['stage', '지금 단계', 20, 1], ['topic', '관심 서비스', 100, 0], ['story', '쓰고 싶은 이야기', 3000, 5]] },
  submit: { sheet: '원고투고', fields: [['name', '이름', 50, 1], ['contact', '연락처', 100, 1], ['title', '작품 제목', 100, 1], ['genre', '분야', 30, 1], ['stage', '원고 상태', 20, 1], ['summary', '작품 소개', 2000, 20], ['sample', '원고 일부', 5000, 0]] },
  apply: { sheet: '교육신청', fields: [['name', '이름', 50, 1], ['contact', '연락처', 100, 1], ['course', '관심 과정', 100, 1], ['stage', '글쓰기 경험', 40, 1], ['message', '궁금한 점', 1000, 0]] },
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || e.postData.contents.length > 20000) return reply(false);
    const d = JSON.parse(e.postData.contents);
    if (d.website) return reply(true); // 자동 스팸: 저장하지 않음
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

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON);
}
