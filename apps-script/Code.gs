// 작가의 창 상담 접수: 구글 시트에 저장하고, 시트 주인에게 이메일로 알립니다.
const SHEET = '상담신청';
const HEAD = ['접수일시', '이름', '연락처', '지금 단계', '쓰고 싶은 이야기', '관심 분야', '개인정보 동의', '접수번호'];
const STAGES = ['아이디어만 있음', '쓰는 중', '원고 완성'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || e.postData.contents.length > 20000) return reply(false);
    const d = JSON.parse(e.postData.contents);
    if (d.website) return reply(true); // 자동 스팸: 저장하지 않음
    const t = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
    const row = { name: t(d.name, 50), contact: t(d.contact, 100), stage: t(d.stage, 20), story: t(d.story, 3000), topic: t(d.topic, 100), id: t(d.id, 40) };
    if (!row.name || !row.contact || row.story.length < 5 || STAGES.indexOf(row.stage) < 0 || d.agree !== true || !/^[0-9a-f]{24}$/.test(row.id)) return reply(false);

    lock.waitLock(15000);
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName(SHEET) || book.insertSheet(SHEET);
    if (sheet.getLastRow() === 0) { sheet.appendRow(HEAD); sheet.setFrozenRows(1); }
    const last = sheet.getLastRow(), from = Math.max(2, last - 199);
    if (last >= 2 && sheet.getRange(from, HEAD.length, last - from + 1, 1).getValues().some((r) => r[0] === row.id)) return reply(true); // 이미 저장된 접수

    // 수식으로 실행되지 않도록 글자로만 저장
    const safe = (v) => (/^[=+\-@\t\r]/.test(v) ? "'" + v : v);
    const when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    const values = [when, row.name, row.contact, row.stage, row.story, row.topic, '동의', row.id].map(safe);
    sheet.getRange(last + 1, 1, 1, HEAD.length).setNumberFormat('@').setValues([values]);
    SpreadsheetApp.flush();

    try {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[작가의 창] 새 상담 신청: ' + row.name.replace(/[\r\n]/g, ' '),
        ['이름: ' + row.name, '연락처: ' + row.contact, '지금 단계: ' + row.stage, '관심 분야: ' + (row.topic || '선택 안 함'), '', row.story, '', book.getUrl()].join('\n'));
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
