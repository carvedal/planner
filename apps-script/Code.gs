/**
 * 스케줄러 앱 ↔ 구글 시트 연결 코드
 * 이 시트의 [확장 프로그램 → Apps Script]에 그대로 붙여넣고 [배포 → 새 배포 → 웹 앱]으로 배포하세요.
 * 연결 키는 시트 상단 메뉴 [스케줄러 앱 → 연결 키 보기]에서 확인할 수 있어요.
 * '알림 받기'를 켠 일정은 이 계정의 구글 캘린더에 자동으로 들어가요 (처음 한 번 캘린더 권한을 허용해야 해요).
 */
const TZ = 'Asia/Seoul';
const CAL_TAB = '캘린더';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('스케줄러 앱')
    .addItem('연결 키 보기', 'showKey')
    .addItem('연결 키 새로 만들기', 'resetKey')
    .addItem('캘린더 권한 확인', 'testCalendar')
    .addToUi();
}

function getKey_() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('APP_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '').slice(0, 20); p.setProperty('APP_KEY', k); }
  return k;
}
function showKey() { SpreadsheetApp.getUi().alert('연결 키', getKey_() + '\n\n이 키를 앱의 [설정 → 구글 시트 연동]에 입력하세요. 다른 사람에게 알려주지 마세요.', SpreadsheetApp.getUi().ButtonSet.OK); }
function resetKey() { PropertiesService.getScriptProperties().deleteProperty('APP_KEY'); showKey(); }
function testCalendar() { SpreadsheetApp.getUi().alert('캘린더 연결됨: ' + CalendarApp.getDefaultCalendar().getName()); }

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  try {
    if (!e || !e.parameter || e.parameter.key !== getKey_()) return json_({ ok: false, error: '연결 키가 맞지 않아요' });
    const data = {};
    SpreadsheetApp.getActive().getSheets().forEach(sh => {
      const name = sh.getName(); if (name === CAL_TAB) return;
      const v = sh.getDataRange().getValues(); if (v.length < 1) return;
      const h = v[0].map(String);
      data[name] = v.slice(1).filter(r => r.some(c => c !== '')).map(r => {
        const o = {}; h.forEach((k, i) => { let c = r[i]; if (c instanceof Date) c = Utilities.formatDate(c, TZ, c.getFullYear() < 1900 ? 'HH:mm' : 'yyyy-MM-dd'); o[k] = c; }); return o;
      });
    });
    return json_({ ok: true, data: data });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.key !== getKey_()) return json_({ ok: false, error: '연결 키가 맞지 않아요' });
    (body.ops || []).forEach(op => {
      if (op.op === 'cal') return calAdd_(op);
      if (op.op === 'caldel') return calDel_(op.prefix);
      const sh = sheet_(op.tab, op.header);
      if (op.op === 'upsert') {
        const id = String(op.row[0]); const n = sh.getLastRow();
        const ids = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0])) : [];
        const i = ids.indexOf(id);
        if (i >= 0) sh.getRange(i + 2, 1, 1, op.row.length).setValues([op.row]); else sh.appendRow(op.row);
      } else if (op.op === 'delete') {
        const n = sh.getLastRow(); if (n < 2) return;
        const ids = sh.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0]));
        const i = ids.indexOf(String(op.id)); if (i >= 0) sh.deleteRow(i + 2);
      } else if (op.op === 'replace') {
        const n = sh.getLastRow(); if (n > 1) sh.getRange(2, 1, n - 1, Math.max(sh.getLastColumn(), op.header.length)).clearContent();
        if (op.rows.length) sh.getRange(2, 1, op.rows.length, op.header.length).setValues(op.rows);
      }
    });
    return json_({ ok: true });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
  finally { lock.releaseLock(); }
}

function sheet_(name, header) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (header && sh.getLastRow() === 0) { sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold'); sh.setFrozenRows(1); }
  sh.getRange('A:Z').setNumberFormat('@'); // keep dates/ids as plain text
  return sh;
}

// ---------- 알림: 구글 캘린더에 일정 넣기 ----------
// 시간 있는 일정: 30분 전 알림 · 종일 일정: 전날 밤 9시 알림
function calAdd_(op) {
  const map = sheet_(CAL_TAB, ['키', '캘린더ID']);
  const n = map.getLastRow();
  const keys = n > 1 ? map.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0])) : [];
  if (keys.indexOf(op.id) >= 0) return;
  const cal = CalendarApp.getDefaultCalendar();
  const p = op.date.split('-').map(Number);
  let ev;
  if (op.time) {
    const t = op.time.split(':').map(Number);
    const start = new Date(p[0], p[1] - 1, p[2], t[0], t[1]);
    ev = cal.createEvent(op.title, start, new Date(start.getTime() + 3600000));
    ev.removeAllReminders(); ev.addPopupReminder(30);
  } else {
    ev = cal.createAllDayEvent(op.title, new Date(p[0], p[1] - 1, p[2]));
    ev.removeAllReminders(); ev.addPopupReminder(180);
  }
  ev.setDescription('스케줄러 앱에서 보낸 알림');
  map.appendRow([op.id, ev.getId()]);
}
function calDel_(prefix) {
  const map = SpreadsheetApp.getActive().getSheetByName(CAL_TAB); if (!map) return;
  const n = map.getLastRow(); if (n < 2) return;
  const rows = map.getRange(2, 1, n - 1, 2).getValues();
  const cal = CalendarApp.getDefaultCalendar();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]).indexOf(prefix) !== 0) continue;
    try { const ev = cal.getEventById(String(rows[i][1])); if (ev) ev.deleteEvent(); } catch (err) {}
    map.deleteRow(i + 2);
  }
}
