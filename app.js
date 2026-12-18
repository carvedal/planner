'use strict';
/* 스케줄러 — single-file app. Data lives in the user's Google Sheet (via Apps Script);
   this file holds no personal data. Without a connection it runs on local storage only. */

// ---------- sheet schema (tab name + column headers) ----------
const TABS = {
  events:   { tab: '일정',   cols: [['id','id'],['title','제목'],['time','시간'],['rep','반복'],['lunar','음력'],['y','년'],['m','월'],['d','일'],['color','색'],['prep','준비할것'],['adj','주말조정'],['alert','알림'],['skip','제외']] },
  checks:   { tab: '체크',   cols: [['key','키']] },
  routines: { tab: '루틴',   cols: [['id','id'],['slot','시간대'],['name','이름'],['ord','순서']] },
  settings: { tab: '설정',   cols: [['key','키'],['value','값']] },
  meals:    { tab: '식단',   cols: [['id','id'],['date','날짜'],['slot','끼니'],['name','메뉴'],['made','만듦'],['shot','촬영']] },
  recipes:  { tab: '메뉴재료', cols: [['id','메뉴'],['ings','재료'],['last','마지막']] },
  buys:     { tab: '구매',   cols: [['id','id'],['name','이름'],['date','날짜'],['from','출처'],['got','샀음']] },
  sides:    { tab: '밑반찬', cols: [['id','id'],['name','이름'],['madeOn','만든날'],['level','상태']] },
  health:   { tab: '건강',   cols: [['id','날짜'],['s','아침수축'],['di','아침이완'],['f','공복혈당'],['p','식후혈당'],['es','저녁수축'],['edi','저녁이완']] },
  memos:    { tab: '메모',   cols: [['id','id'],['text','내용'],['proj','프로젝트'],['date','날짜'],['done','완료'],['at','적은날']] },
  econ:     { tab: '경제일정', cols: [['id','id'],['date','날짜'],['title','제목'],['kind','종류'],['alert','알림'],['dir','방향']] },
  trades:   { tab: '매매일지', cols: [['id','id'],['date','날짜'],['side','구분'],['name','종목'],['why','이유'],['plan','계획'],['mood','기분'],['logged','기록']] },
  watch:    { tab: '관심종목', cols: [['id','id'],['name','종목'],['state','상태'],['why','이유'],['entry','매수타점'],['target','목표가'],['stop','손절가'],['event','볼것'],['check','확인일'],['memo','메모'],['at','추가일']] },
  holds:    { tab: '보유',   cols: [['id','id'],['name','종목'],['check','점검일'],['stop','손절'],['take','익절']] },
  briefs:   { tab: '브리핑', cols: [['id','종류'],['title','이름'],['lines','내용']] },
  uploads:  { tab: '업로드', cols: [['id','id'],['date','날짜'],['title','제목'],['steps','단계'],['views','조회수'],['memo','메모'],['cuts','컷'],['edit','편집메모']] },
  ideas:    { tab: '아이디어', cols: [['id','id'],['title','제목'],['memo','메모'],['date','날짜']] },
  exdays:   { tab: '운동',   cols: [['id','날짜'],['list','목록']] },
};
const NUM = new Set(['y','m','d','ord','level','s','di','f','p','es','edi']);
const BOOL = new Set(['lunar','adj','alert','made','shot','got','done','logged']);
const VERSION = '0.4.5';
const LS = { data: 'planner.data', conn: 'planner.conn', queue: 'planner.queue', ui: 'planner.ui' };
const SLOTS = ['아침', '점심', '저녁', '취침 전'];
const COLORS = [['#FFDD9C', '노랑'], ['#F6D3CF', '분홍'], ['#DDEBC8', '연두'], ['#E2DAF2', '보라'], ['#D6E4F5', '하늘'], ['', '색 없음']];
const DARKC = { '#FFDD9C': '#5C4B22', '#F6D3CF': '#5A3A37', '#DDEBC8': '#3E4A32', '#E2DAF2': '#433C55', '#D6E4F5': '#33435A' };
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// ---------- tiny helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const md = s => { s = String(s || ""); return `${+s.slice(5, 7)}/${+s.slice(8, 10)}`; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
};
const ICON = {
  left: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 3L5 7l4 4"/></svg>',
  right: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 3l4 4-4 4"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>',
};

// ---------- lunar (Korean calendar via the browser's built-in 'dangi' calendar) ----------
const lunarFmt = (() => { for (const c of ['dangi', 'chinese']) { try { const f = new Intl.DateTimeFormat('en-u-ca-' + c, { month: 'numeric', day: 'numeric' }); if (f.resolvedOptions().calendar === c) return f; } catch (e) {} } return null; })();
const lunarCache = {};
function lunarOf(s) {
  if (lunarCache[s]) return lunarCache[s];
  if (!lunarFmt) return null;
  const p = lunarFmt.formatToParts(parse(s)); const mo = (p.find(x => x.type === 'month') || {}).value || ''; const da = (p.find(x => x.type === 'day') || {}).value || '';
  return (lunarCache[s] = { m: parseInt(mo, 10), d: parseInt(da, 10), leap: /bis|윤/.test(mo) });
}

// ---------- Korean public holidays (computed; 임시공휴일·선거일은 직접 추가) ----------
const holCache = {};
function holidaysOf(Y) {
  if (holCache[Y]) return holCache[Y];
  const H = {}, add = (s, n) => { H[s] = H[s] ? H[s] + ' · ' + n : n; };
  const L = {}; for (let d = new Date(Y, 0, 1); d.getFullYear() === Y; d.setDate(d.getDate() + 1)) { const s = ymd(d), l = lunarOf(s); if (l && !l.leap) L[l.m + '/' + l.d] = s; }
  const fixed = [['01-01', '신정'], ['03-01', '삼일절'], ['05-01', '노동절'], ['05-05', '어린이날'], ['06-06', '현충일'], ['07-17', '제헌절'], ['08-15', '광복절'], ['10-03', '개천절'], ['10-09', '한글날'], ['12-25', '성탄절']];
  fixed.forEach(([m, n]) => add(`${Y}-${m}`, n));
  const seol = L['1/1'], chu = L['8/15'], bud = L['4/8'];
  const seolDays = seol ? [addDays(seol, -1), seol, addDays(seol, 1)] : [], chuDays = chu ? [addDays(chu, -1), chu, addDays(chu, 1)] : [];
  seolDays.forEach(s => add(s, '설날')); chuDays.forEach(s => add(s, '추석')); if (bud) add(bud, '부처님오신날');
  const base = Object.assign({}, H), isOff = s => !!H[s];
  const next = (from, weekdayOnly) => { let s = addDays(from, 1); while (isOff(s) || parse(s).getDay() === 0 || (weekdayOnly && parse(s).getDay() === 6)) s = addDays(s, 1); return s; };
  [seolDays, chuDays].forEach(days => { if (!days.length) return; if (days.some(s => parse(s).getDay() === 0 || base[s] !== (days === seolDays ? '설날' : '추석'))) add(next(days[2], false), '대체공휴일'); });
  ['03-01', '05-01', '05-05', '07-17', '08-15', '10-03', '10-09', '12-25'].map(m => `${Y}-${m}`).concat(bud ? [bud] : []).forEach(s => { const w = parse(s).getDay(); if (w === 0 || w === 6 || base[s].includes(' · ')) add(next(s, true), '대체공휴일'); });
  return (holCache[Y] = H);
}
const holidayOn = s => cfg('공휴일', 'Y') === 'Y' ? holidaysOf(+s.slice(0, 4))[s] || '' : '';
const isHoliday = s => !!holidaysOf(+s.slice(0, 4))[s];

// ---------- state ----------
let S = null;
let UI = Object.assign({ view: 'today', todayView: 'list', fold: {}, calMonth: null, sel: null, theme: 'all', form: null, ckEdit: null }, store.get(LS.ui, {}));
function cfg(k, d) { const r = S.settings.find(x => x.key === k); return r ? r.value : d; }
function setCfg(k, v) { const r = S.settings.find(x => x.key === k); if (r) r.value = String(v); else S.settings.push({ key: k, value: String(v) }); saveTable('settings'); }

function blank() {
  return {
    events: [{ id: 'pay', title: '월급', time: '', rep: 'month', lunar: false, y: 0, m: 0, d: 5, color: '', prep: '', adj: true, alert: false }],
    checks: [],
    routines: [['아침', '영양제'], ['점심', '물 마시기'], ['저녁', '운동'], ['저녁', '스트레칭'], ['취침 전', '내일 준비']].map(([slot, name], i) => ({ id: 'r' + i, slot, name, ord: i })),
    settings: [{ key: '이름', value: '' }],
  };
}

// ---------- persistence & sync (same pattern as the 가계부 app) ----------
const conn = () => store.get(LS.conn, null);
function persist() { store.set(LS.data, S); }
function header(type) { return TABS[type].cols.map(c => c[1]); }
// 시트가 '14:00' 같은 글자를 시각으로 바꿔 버리지 않게, 시각처럼 보이는 값은 앞에 ' 를 붙여 글자로 저장해요
const asText = v => typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? "'" + v : v;
function rowOf(type, obj) { return TABS[type].cols.map(([f]) => BOOL.has(f) ? (obj[f] ? 'Y' : '') : (obj[f] == null ? '' : asText(obj[f]))); }
function queue(op) { if (!conn()) return; const q = store.get(LS.queue, []); q.push(op); store.set(LS.queue, q); flushSoon(); }
function upsert(type, obj) { persist(); queue({ op: 'upsert', tab: TABS[type].tab, header: header(type), row: rowOf(type, obj) }); }
function removeRow(type, id) { persist(); queue({ op: 'delete', tab: TABS[type].tab, header: header(type), id }); }
function saveTable(type) { persist(); queue({ op: 'replace', tab: TABS[type].tab, header: header(type), rows: S[type].map(o => rowOf(type, o)) }); }
let flushTimer = null, syncing = false;
function flushSoon() { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 600); }
async function flush() {
  const c = conn(); if (!c || syncing) return; const q = store.get(LS.queue, []); if (!q.length) return;
  syncing = true;
  try {
    const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: c.key, ops: q }) });
    const j = await res.json(); if (!j.ok) throw new Error(j.error || '저장 실패');
    store.set(LS.queue, store.get(LS.queue, []).slice(q.length));
  } catch (e) { toast('시트 저장을 못 했어요. 연결되면 다시 보낼게요.'); }
  syncing = false; const el = $('#syncLabel'); if (el) el.textContent = syncText();
}
function normalize(raw) {
  const out = {};
  for (const t in TABS) {
    out[t] = (raw[TABS[t].tab] || []).map(row => { const o = {}; TABS[t].cols.forEach(([f, h]) => { let v = row[h]; if (NUM.has(f)) v = Number(v) || 0; else if (BOOL.has(f)) v = v === true || v === 'Y' || v === 'TRUE'; else v = v == null ? '' : String(v); if (typeof v === 'string' && v[0] === "'") v = v.slice(1); if (f === 'time' && v && !/^\d{1,2}:\d{2}$/.test(v)) v = ''; o[f] = v; }); return o; })
      .filter(o => Object.values(o).some(v => v !== '' && v !== 0 && v !== false));
  }
  return out;
}
async function pull() {
  const c = conn(); if (!c) return false;
  await flush();
  try {
    const res = await fetch(`${c.url}?action=load&key=${encodeURIComponent(c.key)}`);
    const j = await res.json(); if (!j.ok) throw new Error(j.error || '불러오기 실패');
    const got = normalize(j.data);
    if (!got.events.length && !got.routines.length && S) { // empty sheet: upload what's on this phone
      for (const t in TABS) saveTable(t);
    } else { S = got; persist(); }
    return true;
  } catch (e) { toast('시트에서 못 불러왔어요: ' + e.message); return false; }
}
function syncText() { const c = conn(); if (!c) return '연결 안 됨 · 이 폰에만 저장돼요'; const n = store.get(LS.queue, []).length; return n ? `보내는 중 ${n}건` : '연결됨 · 폰 ↔ PC 같이 쓰기'; }

// ---------- checks (anything ticked: routines, events, prep items) ----------
const checkSet = () => new Set(S.checks.map(c => c.key));
function isOn(key) { return S.checks.some(c => c.key === key); }
function toggle(key) {
  const i = S.checks.findIndex(c => c.key === key);
  if (i >= 0) { S.checks.splice(i, 1); removeRow('checks', key); } else { S.checks.push({ key }); upsert('checks', { key }); }
}

// ---------- events: when does an event happen? ----------
function occurs(e, s) {
  if (e.skip && e.skip.split(',').includes(s)) return false;
  const d = parse(s), y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate();
  if (e.rep === 'none') return e.y === y && e.m === m && e.d === dd;
  if (e.rep === 'year' && e.lunar) { const l = lunarOf(s); return !!l && !l.leap && l.m === e.m && l.d === e.d; }
  if (e.rep === 'year') return e.m === m && e.d === dd;
  if (e.rep === 'month') {
    const dim = new Date(y, m, 0).getDate(); const p = new Date(y, m - 1, Math.min(e.d, dim));
    if (e.adj) while (p.getDay() === 0 || p.getDay() === 6 || isHoliday(ymd(p))) p.setDate(p.getDate() - 1);
    return ymd(p) === s;
  }
  return false;
}
const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');
const eventsOn = s => S.events.filter(e => occurs(e, s)).sort(byTime);
const prepOf = e => (e.prep ? e.prep.split(' | ').filter(Boolean) : []);
const repLabel = e => e.rep === 'month' ? '매월' : e.rep === 'year' ? (e.lunar ? `매년 음력 ${e.m}/${e.d}` : '매년') : '';

// ---------- greeting ----------
function greeting() {
  const now = new Date(), s = today(), h = now.getHours(), w = now.getDay(), name = cfg('이름', '') || 'there';
  const evs = eventsOn(s), l = lunarOf(s), md0 = s.slice(5);
  const bday = evs.find(e => /생일/.test(e.title));
  const pay = S.events.find(e => e.id === 'pay');
  const payDay = x => pay && occurs(pay, x);
  if (bday) return bday.title === '내 생일' ? ['Happy birthday', name, '생일 축하해요'] : ['Happy birthday', 'to ' + bday.title.replace(/\s*생일/, ''), `오늘은 ${bday.title}이에요`];
  if (l && !l.leap && l.m === 1 && l.d === 1) return ['Happy New Year', name, '새해 복 많이 받아요'];
  if (l && !l.leap && l.m === 8 && l.d === 15) return ['Happy Chuseok', name, '즐거운 추석 보내요'];
  if (md0 === '12-25') return ['Merry Christmas', name, '메리 크리스마스'];
  if (md0 === '12-31') return ['See you next year', name, '올해도 수고했어요'];
  if (payDay(s)) return ['Payday', name, '월급날이에요'];
  if (payDay(addDays(s, -1))) return ['Save first', name, '저축 먼저 챙기기'];
  if (payDay(addDays(s, 3))) return ['Almost there', name, '월급까지 거의 다 왔어요'];
  if (w === 1 && h < 12) return ['Slow start', name, '천천히 시작해요'];
  if (w === 5 && h >= 18) return ['Weekend mode', name, '주말 모드 시작'];
  return h < 5 ? ['Good night', name, '잘 자요'] : h < 12 ? ['Good morning', name, '좋은 아침이에요'] : h < 18 ? ['Good afternoon', name, '좋은 오후예요'] : ['Good evening', name, '좋은 저녁이에요'];
}

// ---------- views ----------
const NAV = [['calendar', '달력'], ['memo', '메모'], ['today', '오늘'], ['meals', '식단'], ['econ', '경제'], ['channel', '채널'], ['settings', '설정']];
function render() {
  const dk = cfg('다크모드', '') === 'Y'; document.documentElement.classList.toggle('dark', dk); const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = dk ? '#121418' : '#C9D2E3';
  $('#nav').innerHTML = NAV.map(([k, l]) => `<button type="button" data-act="nav" data-v="${k}" class="${UI.view === k ? 'on' : ''}">${l}</button>`).join('');
  const v = { today: vToday, calendar: vCalendar, settings: vSettings, meals: vMeals, memo: vMemo, econ: vEcon, channel: vChannel }[UI.view] || vSoon;
  let out; try { out = v(); } catch (err) { console.error(err); out = `<div class="card"><h2>화면을 그리다 문제가 생겼어요</h2><div class="s13 muted2">이 화면을 캡처해서 Claude에게 보여주세요.</div><div class="s12" style="word-break:break-all">${esc(UI.view + ' · ' + (UI.mTab || '') + ' · ' + (err && err.message))}</div></div>`; }
  $('#view').innerHTML = out;
  store.set(LS.ui, { view: UI.view, todayView: UI.todayView, fold: UI.fold, theme: UI.theme });
}

function vToday() {
  const s = today(), d = new Date(), [g1, g2, gko] = greeting(), set = checkSet();
  const evs = eventsOn(s), tmr = addDays(s, 1), tevs = eventsOn(tmr);
  const slots = SLOTS.map(slot => ({ slot, items: S.routines.filter(r => r.slot === slot).sort((a, b) => a.ord - b.ord) })).filter(g => g.items.length);
  const total = S.routines.length, done = S.routines.filter(r => set.has(`r:${s}:${r.id}`)).length;
  const alerts = evs.filter(e => e.alert);
  let html = `<div class="top"><span></span><span class="s14" style="font-weight:500">${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일</span><span></span></div>
  <h1>${esc(g1)},<br>${esc(g2)}</h1><div class="s13 muted2" style="padding:0 4px;margin-top:-6px">${esc(gko)}</div>
  <div class="chips"><span class="chip on" style="display:inline-flex;align-items:center">루틴 ${done} / ${total}</span>
  <button type="button" class="chip" data-act="calTheme" data-v="plan">일정 ${evs.length}개 ›</button><button type="button" class="chip" data-act="calTheme" data-v="health">서방 기록 ›</button>${dinnerChip(s)}${holidayOn(s) ? `<span class="chip" style="display:inline-flex;align-items:center;color:var(--red)">${esc(holidayOn(s))}</span>` : ''}</div>`;
  if (alerts.length) html += `<button type="button" class="banner" data-act="calTheme" data-v="plan"><div class="grow"><div class="s12 muted2">오늘 알림</div><div style="font-weight:600;margin-top:2px">${alerts.map(e => esc((e.time ? e.time + ' ' : '') + e.title)).join(' · ')}</div></div><span class="arrow">${ICON.right}</span></button>`;
  html += `<div class="seg"><button type="button" data-act="todayView" data-v="list" class="${UI.todayView !== 'time' ? 'on' : ''}">To do list</button><button type="button" data-act="todayView" data-v="time" class="${UI.todayView === 'time' ? 'on' : ''}">시간표</button></div>`;
  if (UI.todayView === 'time') return html + vTimeline(s, evs) + tomorrowCard(tmr, tevs);
  html += `<div class="card"><div class="row"><span class="circle" style="width:36px;height:36px;background:var(--navon)">${ICON.check}</span><div><h2>매일 루틴</h2><div class="s12 muted">눌러서 체크</div></div></div>`;
  slots.forEach(g => {
    const n = g.items.filter(r => set.has(`r:${s}:${r.id}`)).length;
    html += `<div class="rgroup"><div class="between s12"><span class="b">${g.slot}</span><span class="muted">${n} / ${g.items.length}</span></div><div class="chips">${g.items.map(r => { const on = set.has(`r:${s}:${r.id}`), hk = hKind(r); return `<button type="button" class="rchip ${on ? 'on' : ''}" ${hk ? `data-act="hrOpen" data-v="${r.id}"` : `data-act="check" data-k="r:${s}:${r.id}"`}>${on ? '✓ ' : ''}${esc(r.name)}${hk && hVal(s, hk) ? ` <b>${hVal(s, hk)}</b>` : ''}</button>`; }).join('')}</div>${hrForm(s, g.items)}</div>`;
  });
  if (!slots.length) html += `<div class="s13 muted">설정에서 루틴을 추가해요</div>`;
  html += `</div><div class="card"><div class="between"><h2>오늘 일정</h2><span class="s11 muted">달력과 연동</span></div>`;
  html += evs.length ? evs.map(e => checkRow(`ev:${e.id}:${s}`, e.title, e.time || '종일')).join('') : `<div class="s13 muted">오늘은 일정이 없어요</div>`;
  html += todayExtra(s) + `</div>` + tomorrowCard(tmr, tevs);
  return html;
}
function tomorrowCard(tmr, tevs) {
  const d = parse(tmr);
  return `<button type="button" class="banner" data-act="goDate" data-v="${tmr}"><div class="grow"><div class="s12 muted2">내일 미리보기 · ${DOW[d.getDay()]}요일</div><div style="font-weight:500;margin-top:4px">${tevs.length ? tevs.map(e => esc((e.time ? e.time + ' ' : '') + e.title)).join(' · ') : '아직 일정 없음'}</div></div><span class="arrow">${ICON.right}</span></button>`;
}
function checkRow(key, label, time, extra) {
  const on = isOn(key);
  return `<div class="row"><button type="button" class="check ${on ? 'on' : ''}" data-act="check" data-k="${esc(key)}"><span class="box">${on ? '✓' : ''}</span>${time ? `<span class="s13 muted2" style="width:42px;flex-shrink:0;font-variant-numeric:tabular-nums">${esc(time)}</span>` : ''}<span class="t grow">${esc(label)}</span></button>${extra || ''}</div>`;
}

function vTimeline(s, evs) {
  const H = 36, C = 40;
  const blocks = (() => { try { return JSON.parse(cfg('시간표', '')); } catch (e) { return null; } })() || [['수면', 0, 7.5, 'fold'], ['회사', 9, 18, 'fold']];
  const tev = evs.filter(e => e.time).map(e => { const [hh, mm] = e.time.split(':').map(Number); const a = hh + mm / 60; return [e.title, a, Math.min(24, a + 1)]; });
  const ranges = blocks.filter(b => b[3] === 'fold');
  const folded = (b) => (b[0] in UI.fold ? UI.fold[b[0]] : !tev.some(t => t[1] < b[2] && t[2] > b[1]));
  const segs = []; let t0 = 0;
  ranges.sort((a, b) => a[1] - b[1]).forEach(b => { if (b[1] > t0) segs.push([t0, b[1], false]); segs.push([b[1], b[2], folded(b)]); t0 = b[2]; });
  if (t0 < 24) segs.push([t0, 24, false]);
  const y = t => { let acc = 0; for (const [a, b, f] of segs) { if (t >= b) { acc += f ? C : (b - a) * H; continue; } if (t > a) acc += f ? 0 : (t - a) * H; break; } return acc; };
  const fmt = t => `${pad(Math.floor(t))}:${pad(Math.round((t % 1) * 60))}`;
  let out = `<div class="card"><div class="between"><h2>시간표</h2><span class="s11 muted">시간 넣은 일정은 자동으로 들어가요</span></div><div class="tl" style="height:${y(24)}px">`;
  segs.forEach(([a, b, f]) => { if (!f) for (let h = Math.ceil(a); h < b; h++) out += `<div class="h" style="top:${y(h)}px">${fmt(h)}</div>`; });
  blocks.forEach(b => {
    const f = b[3] === 'fold' && folded(b);
    out += `<div class="blk" style="top:${y(b[1]) + 1}px;height:${(f ? C : (b[2] - b[1]) * H) - 2}px;background:${b[3] === 'fold' ? 'var(--navon)' : 'var(--yellow)'}"><span><b>${esc(b[0])}</b> <span class="s11 muted2">${fmt(b[1])}–${fmt(b[2])}</span></span>${b[3] === 'fold' ? `<button type="button" class="mini" data-act="fold" data-v="${esc(b[0])}" data-f="${f ? 0 : 1}">${f ? '펼치기' : '접기'}</button>` : ''}</div>`;
  });
  tev.forEach(([t, a, b]) => { out += `<div class="blk" style="top:${y(a) + 1}px;height:${(b - a) * H - 2}px;background:var(--card);border:1px solid #B4BAC6"><span><b>${esc(t)}</b> <span class="s11 muted2">${fmt(a)}</span></span></div>`; });
  const n = new Date(); out += `<div class="now" style="top:${y(n.getHours() + n.getMinutes() / 60)}px"></div></div></div>`;
  return out;
}

// ---------- calendar ----------
const CAL_TABS = [['all', '전체'], ['plan', '일정'], ['meal', '식단'], ['econ', '경제'], ['ex', '운동'], ['ch', '채널'], ['health', '건강']];
function vCalendar() {
  if (!UI.calMonth) UI.calMonth = today().slice(0, 7);
  if (!UI.sel) UI.sel = today();
  const [Y, M] = UI.calMonth.split('-').map(Number), first = new Date(Y, M - 1, 1).getDay(), dim = new Date(Y, M, 0).getDate();
  const n = Math.ceil((first + dim) / 7) * 7, t = today(), dark = cfg('다크모드', '') === 'Y';
  const ready = UI.theme === 'all' || UI.theme === 'plan', th = UI.theme;
  let html = `<div class="top"><button type="button" class="circle" data-act="month" data-v="-1" aria-label="지난달">${ICON.left}</button><span class="row" style="gap:8px"><span class="s14" style="font-weight:500">${Y}년</span>${UI.calMonth !== today().slice(0, 7) || UI.sel !== today() ? `<button type="button" class="chip sm y" data-act="calToday">오늘</button>` : ''}</span><button type="button" class="circle" data-act="month" data-v="1" aria-label="다음달">${ICON.right}</button></div>
  <h1>${EN[M - 1]}</h1><div class="chips" style="flex-wrap:nowrap;overflow-x:auto">${CAL_TABS.map(([k, l]) => `<button type="button" class="chip ${UI.theme === k ? 'on' : ''}" style="flex-shrink:0;padding:0 10px" data-act="theme" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="cal"><div class="wk">${DOW.map(x => `<span>${x}</span>`).join('')}</div><div class="grid">`;
  for (let i = 0; i < n; i++) {
    const dt = new Date(Y, M - 1, i - first + 1), s = ymd(dt), inM = dt.getMonth() === M - 1;
    const evs = eventsOn(s), col = evs.map(e => e.color || (isBday(e) ? '#F6D3CF' : '')).find(Boolean) || '';
    const tc = ready ? null : themeCell(th, s, inM);
    const bg = ready ? (col ? (dark ? DARKC[col] || col : col) : '') : tc.bg;
    html += `<button type="button" class="cell ${inM ? '' : 'out'} ${s === t ? 'today' : ''} ${s === UI.sel ? 'sel' : ''}" style="${bg ? `background:${bg}` : ''}" data-act="sel" data-v="${s}" aria-label="${dt.getMonth() + 1}월 ${dt.getDate()}일"><span class="n" style="${holidayOn(s) && s !== t ? 'color:var(--red);font-weight:600' : ''}">${dt.getDate()}</span>${holidayOn(s) ? `<span class="hol">${esc(holidayOn(s).split(' · ')[0])}</span>` : ''}`;
    if (ready) {
      evs.slice(0, 3).forEach((e, k) => { if (isBday(e)) { html += `<span class="ev" style="align-items:center"><img src="icons/bday-cat.png" alt="" style="width:22px;height:22px"><span class="tt">${esc(e.title)}</span></span>`; return; } html += `<span class="ev">${e.time ? `<span class="tm">${e.time}</span>` : ''}<span class="tt">${esc(e.title)}${k === 2 && evs.length > 3 ? ' +' + (evs.length - 3) : ''}</span></span>`; });
      if (th === 'all' && inM) html += allDots(s);
    } else html += bdayMark(s, inM) + tc.html + (inM && evs.some(e => !isBday(e)) ? '<span class="dots"><i style="background:var(--ink)"></i></span>' : '');
    html += `</button>`;
  }
  html += `</div><div class="legend">${ready ? `<span><i style="background:var(--dark);border-radius:5px"></i>오늘</span>${th === 'all' ? allLegend() : '<span><i style="background:var(--yellow)"></i>색은 일정마다 골라요</span>'}<span style="color:var(--red)">빨간 날짜 = 공휴일</span>` : themeLegend(th)}</div></div>`;
  return html + (ready ? dayPanel(UI.sel) : themePanel(th, UI.sel));
}
function dayPanel(s) {
  const d = parse(s), evs = eventsOn(s);
  let html = `<div class="card"><div class="between"><h2>${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일</h2><span class="s11 muted">오늘 화면과 연동</span></div>${holidayOn(s) ? `<div class="row"><span class="pill" style="color:var(--red);border-color:var(--red)">공휴일</span><span class="s14">${esc(holidayOn(s))}</span></div>` : ''}`;
  if (evs.length) {
    html += `<div class="sec"><div class="s12 muted">이날 일정</div>`;
    evs.forEach(e => {
      const sub = [repLabel(e), e.alert ? '알림 켬' : ''].filter(Boolean).join(' · ');
      html += checkRow(`ev:${e.id}:${s}`, e.title + (sub ? ` · ${sub}` : ''), e.time || '종일', `<button type="button" class="mini" data-act="editEv" data-id="${e.id}">고치기</button><button type="button" class="mini" data-act="delEv" data-id="${e.id}">빼기</button>`);
      if (UI.delAsk === e.id) html += `<div style="background:var(--soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px"><div class="s13">반복 일정이에요. 어떻게 뺄까요?</div><div class="chips"><button type="button" class="chip sm y" data-act="delEv" data-id="${e.id}" data-v="once">이날만 빼기</button><button type="button" class="chip sm on" data-act="delEv" data-id="${e.id}" data-v="all">전체 빼기</button><button type="button" class="chip sm line" data-act="delEv" data-id="${e.id}" data-v="cancel">취소</button></div></div>`;
    });
    html += `</div>`;
    const ck = UI.ckEdit, target = evs[0];
    html += `<div class="sec"><div class="s12 muted">준비할 것${evs.length > 1 ? ` · 새 항목은 ${esc(target.title)}에 붙어요` : ''}</div>`;
    evs.forEach(e => prepOf(e).forEach((p, j) => { html += checkRow(`pr:${e.id}:${s}:${p}`, p, '', `<button type="button" class="mini" data-act="editPrep" data-id="${e.id}" data-j="${j}">고치기</button><button type="button" class="mini" data-act="delPrep" data-id="${e.id}" data-j="${j}">빼기</button>`); }));
    html += `<div class="row" style="margin-top:4px"><input class="input grow" id="prepInput" placeholder="준비할 것 (예: 우산)" value="${ck ? esc(prepOf(S.events.find(x => x.id === ck.id) || {})[ck.j] || '') : ''}"><button type="button" class="btn" data-act="savePrep" data-id="${ck ? ck.id : target.id}">${ck ? '수정 저장' : '추가'}</button></div></div>`;
  }
  if (UI.theme === 'all' && !(UI.form && UI.form.editId)) return html + todayExtra(s) + addChooser(s) + `</div>`;
  const f = UI.form || { title: '', time: '', rep: 'none', lunar: false, color: '#FFDD9C', alert: false };
  const l = lunarOf(s);
  const chip = (on, act, v, label) => `<button type="button" class="chip sm line ${on ? 'on' : ''}" data-act="${act}" data-v="${v}">${label}</button>`;
  html += `<div class="sec"><div class="s12 muted">${f.editId ? '일정 고치기' : '일정 추가'}</div>
  ${f.editId ? `<div class="row"><span class="label">날짜</span><input class="input" type="date" id="evDate" value="${s}" style="width:160px" aria-label="날짜 옮기기"><span class="s11 muted">${f.rep === 'none' ? '바꾸면 그날로 옮겨져요' : '바꾸면 이번만 / 앞으로 전부 중에 골라요'}</span></div>` : ''}
  <div class="row"><input class="input" type="time" id="evTime" value="${esc(f.time)}" style="width:108px;flex-shrink:0" aria-label="시간 (선택)"><input class="input grow" id="evTitle" placeholder="일정 내용 (예: 병원)" value="${esc(f.title)}"><button type="button" class="btn" data-act="saveEv">${f.editId ? '수정 저장' : '추가'}</button></div>
  <div class="row" style="min-height:40px"><span class="label">반복</span><div class="chips">${chip(f.rep === 'none', 'fRep', 'none', '안 함')}${chip(f.rep === 'month', 'fRep', 'month', `매월 ${d.getDate()}일`)}${chip(f.rep === 'year', 'fRep', 'year', `매년 ${d.getMonth() + 1}/${d.getDate()}`)}</div></div>`;
  if (f.rep === 'year') html += `<div class="row" style="min-height:40px"><span class="label">날짜</span><div class="chips">${chip(!f.lunar, 'fLunar', '0', '양력')}${chip(f.lunar, 'fLunar', '1', l ? `음력 (${l.m}/${l.d})` : '음력')}</div></div>`;
  html += `<div class="row" style="min-height:40px"><span class="label">색</span><div class="chips" style="align-items:center">${COLORS.map(([c, nm]) => c ? `<button type="button" class="swatch ${f.color === c ? 'on' : ''}" style="background:${c}" data-act="fColor" data-v="${c}" aria-label="${nm}"></button>` : `<button type="button" class="chip sm line ${f.color === '' ? 'on' : ''}" data-act="fColor" data-v="">없음</button>`).join('')}</div></div>
  <button type="button" class="check" data-act="fAlert" style="min-height:44px"><span class="switch ${f.alert ? 'on' : ''}"></span><span class="grow"><span style="display:block">알림 받기</span><span class="s12 muted">${conn() ? '폰 캘린더로 보내서 알림이 울려요' : '구글 시트를 연결하면 폰 캘린더로 알림이 가요'}</span></span></button>`;
  if (UI.mvAsk && f.editId) html += `<div style="background:var(--soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px"><div class="s13">반복 일정이에요. <b>${md(UI.mvAsk.nd)}${UI.mvAsk.time ? ' ' + UI.mvAsk.time : ''}</b>(으)로 어떻게 바꿀까요?</div><div class="chips"><button type="button" class="chip sm y" data-act="saveEv" data-v="once">이번만</button><button type="button" class="chip sm y" data-act="saveEv" data-v="all">앞으로 전부</button><button type="button" class="chip sm line" data-act="saveEv" data-v="cancel">취소</button></div></div>`;
  if (f.editId) html += `<button type="button" class="mini" style="align-self:flex-start" data-act="cancelEv">고치기 취소</button>`;
  return html + memoSection(s) + `</div></div>`;
}

// ---------- settings ----------
function vSettings() {
  const c = conn();
  let html = `<h1 style="margin-top:8px">Settings</h1>
  <div class="card"><h2>내 정보</h2><div class="row"><span class="s13 muted2" style="width:90px">인사 이름</span><input class="input grow" id="nameInput" placeholder="영문 이름 (예: Jiyoung)" value="${esc(cfg('이름', ''))}"><button type="button" class="btn" data-act="saveName">저장</button></div></div>
  <div class="card"><div class="between"><h2>매일 루틴</h2><span class="s11 muted">오늘 화면 체크리스트</span></div>`;
  SLOTS.forEach(slot => {
    const items = S.routines.filter(r => r.slot === slot).sort((a, b) => a.ord - b.ord);
    html += `<div class="sec"><div class="s12 b">${slot}</div><div class="chips">${items.map(r => `<span class="chip sm line" style="display:inline-flex;align-items:center;gap:6px">${esc(r.name)}<button type="button" data-act="delRoutine" data-id="${r.id}" aria-label="${esc(r.name)} 빼기" style="border:0;background:transparent;padding:0;color:var(--sub)">×</button></span>`).join('')}</div>
    <div class="row"><input class="input grow" data-slot="${slot}" placeholder="${slot}에 추가"><button type="button" class="btn" data-act="addRoutine" data-v="${slot}">추가</button></div></div>`;
  });
  html += `</div><div class="card"><h2>화면</h2><button type="button" class="check" data-act="dark" style="min-height:48px"><span class="grow">다크 모드</span><span class="switch ${cfg('다크모드', '') === 'Y' ? 'on' : ''}"></span></button><button type="button" class="check" data-act="hol" style="min-height:48px"><span class="grow"><span style="display:block">공휴일 표시</span><span class="s12 muted">대체공휴일 포함 · 임시공휴일·선거일은 일정으로 추가</span></span><span class="switch ${cfg('공휴일', 'Y') === 'Y' ? 'on' : ''}"></span></button></div>
  <div class="card"><h2>구글 시트 연동</h2><div class="s13 muted2" id="syncLabel">${syncText()}</div>
  <input class="input" id="connUrl" placeholder="웹 앱 주소 (https://script.google.com/...)" value="${c ? esc(c.url) : ''}"><input class="input" id="connKey" placeholder="연결 키" value="${c ? esc(c.key) : ''}">
  <div class="row"><button type="button" class="btn grow" data-act="connect">${c ? '다시 연결' : '연결하기'}</button>${c ? '<button type="button" class="btn" style="background:var(--chip);color:var(--ink)" data-act="pull">지금 불러오기</button>' : ''}</div></div>
  <div class="card"><h2>데이터 가져오기</h2><div class="s12 muted">Claude가 준 가져오기 코드를 붙여넣으면 루틴·일정이 한 번에 들어가요</div><textarea class="input" id="importBox" rows="3" style="height:auto;padding:10px 12px" placeholder="가져오기 코드 붙여넣기"></textarea><button type="button" class="btn" data-act="importData">가져오기</button></div>` + settingsExtra() + `
  <div class="s11 muted" style="text-align:center">스케줄러 v${VERSION}</div>`;
  return html;
}
function vSoon() {
  const name = NAV.find(n => n[0] === UI.view)[1];
  return `<h1 style="margin-top:8px">${name}</h1><div class="card"><h2>${name} 탭은 다음 버전에서 만들어요</h2><div class="s13 muted2">디자인 시안에서 정한 그대로 하나씩 붙여갈게요. 지금 버전은 오늘 화면과 달력(일정)이 실제로 저장돼요.</div></div>`;
}

// ---------- calendar alerts → Google Calendar (via the sheet's Apps Script) ----------
function syncAlerts() {
  if (!conn()) return;
  const sent = (() => { try { return JSON.parse(cfg('캘린더보냄', '[]')); } catch (e) { return []; } })();
  const want = [];
  for (let i = 0; i < 60; i++) { const s = addDays(today(), i); S.events.filter(e => e.alert && occurs(e, s)).forEach(e => want.push({ k: `${e.id}@${s}`, e, s })); (S.econ || []).filter(e => e.alert && e.date === s).forEach(e => want.push({ k: `${e.id}@${s}`, e: { title: '[경제] ' + e.title, time: ecTime(e) }, s })); }
  const add = want.filter(w => !sent.includes(w.k));
  if (!add.length) return;
  add.forEach(w => queue({ op: 'cal', id: w.k, title: w.e.title, date: w.s, time: w.e.time || '' }));
  setCfg('캘린더보냄', JSON.stringify(sent.filter(k => k.split('@')[1] >= today()).concat(add.map(w => w.k))));
}
function unsendAlerts(id) {
  if (!conn()) return;
  queue({ op: 'caldel', prefix: id + '@' });
  const sent = (() => { try { return JSON.parse(cfg('캘린더보냄', '[]')); } catch (e) { return []; } })();
  setCfg('캘린더보냄', JSON.stringify(sent.filter(k => !k.startsWith(id + '@'))));
}

// ---------- actions ----------
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }
const ACT = {
  nav: v => { UI.view = v; window.scrollTo(0, 0); },
  todayView: v => { UI.todayView = v; },
  fold: (v, el) => { UI.fold[v] = el.dataset.f === '1'; },
  check: (v, el) => toggle(el.dataset.k),
  calToday: () => { UI.calMonth = today().slice(0, 7); UI.sel = today(); },
  calTheme: v => { UI.view = 'calendar'; UI.theme = v; UI.sel = today(); UI.calMonth = today().slice(0, 7); },
  goDate: (v, el) => { UI.view = 'calendar'; UI.theme = (el && el.dataset.th) || 'plan'; UI.sel = v; UI.calMonth = v.slice(0, 7); window.scrollTo(0, 0); },
  month: v => { const [y, m] = UI.calMonth.split('-').map(Number); const d = new Date(y, m - 1 + Number(v), 1); UI.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; UI.sel = today().slice(0, 7) === UI.calMonth ? today() : ymd(d); },
  theme: v => { UI.theme = v; },
  sel: v => { UI.sel = v; UI.ckEdit = null; UI.delAsk = null; if (UI.form && !UI.form.editId) UI.form = Object.assign(UI.form, { title: readVal('#evTitle'), time: readVal('#evTime') }); },
  fRep: v => { form().rep = v; },
  fLunar: v => { form().lunar = v === '1'; },
  fColor: v => { form().color = v; },
  fAlert: () => { form().alert = !form().alert; },
  cancelEv: () => { UI.form = null; UI.mvAsk = null; },
  saveEv: v => {
    if (v === 'cancel') { UI.mvAsk = null; return; }
    const f = form(), pend = (v === 'once' || v === 'all') && UI.mvAsk;
    const title = pend ? pend.title : readVal('#evTitle').trim(), time = pend ? pend.time : readVal('#evTime');
    if (!title) { toast('일정 내용을 적어주세요'); return; }
    const nd = pend ? pend.nd : f.editId ? (readVal('#evDate') || UI.sel) : UI.sel, moved = nd !== UI.sel;
    UI.mvAsk = null;
    if (f.editId) {
      const e0 = S.events.find(x => x.id === f.editId);
      if (e0 && e0.rep !== 'none' && !pend && (moved || time !== (e0.time || ''))) { UI.mvAsk = { title, time, nd }; UI.form = Object.assign({}, UI.form, { title, time }); return; }
      if (e0 && v === 'once') {
        e0.skip = (e0.skip ? e0.skip + ',' : '') + UI.sel; upsert('events', e0); unsendAlerts(e0.id);
        const n = parse(nd), c = Object.assign({}, e0, { id: uid(), title, time, rep: 'none', lunar: false, y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate(), color: f.color, alert: f.alert, skip: '' });
        S.events.push(c); upsert('events', c); UI.form = null; UI.sel = nd; UI.calMonth = nd.slice(0, 7); syncAlerts();
        toast(moved ? `이번만 ${md(nd)}로 옮겼어요` : '이번만 바꿨어요'); return;
      }
    }
    const d = parse(nd), l = lunarOf(nd);
    if (f.editId) {
      const e = S.events.find(x => x.id === f.editId); if (!e) return;
      const dateChanged = moved || f.rep !== e.rep || f.lunar !== e.lunar;
      if (moved && e.skip) e.skip = '';
      Object.assign(e, { title, time, color: f.color, alert: f.alert });
      if (dateChanged) Object.assign(e, { rep: f.rep, lunar: f.rep === 'year' && f.lunar }, f.rep === 'year' && f.lunar && l ? { m: l.m, d: l.d } : { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
      unsendAlerts(e.id); upsert('events', e); toast(moved ? `${md(nd)}로 옮겼어요` : '고쳤어요');
      if (moved) { UI.sel = nd; UI.calMonth = nd.slice(0, 7); }
    } else {
      const lun = f.rep === 'year' && f.lunar && l;
      const e = { id: uid(), title, time, rep: f.rep, lunar: !!lun, y: d.getFullYear(), m: lun ? l.m : d.getMonth() + 1, d: lun ? l.d : d.getDate(), color: f.color, prep: '', adj: false, alert: f.alert };
      S.events.push(e); upsert('events', e); toast('추가했어요');
    }
    UI.form = null; syncAlerts();
  },
  editEv: (v, el) => { const e = S.events.find(x => x.id === el.dataset.id); if (e) UI.form = { editId: e.id, title: e.title, time: e.time, rep: e.rep, lunar: e.lunar, color: e.color, alert: e.alert }; },
  delEv: (v, el) => {
    const e = S.events.find(x => x.id === el.dataset.id); if (!e) return;
    if (e.rep !== 'none' && !v) { UI.delAsk = e.id; return; }
    UI.delAsk = null;
    if (v === 'cancel') return;
    if (v === 'once') { e.skip = (e.skip ? e.skip + ',' : '') + UI.sel; upsert('events', e); unsendAlerts(e.id); syncAlerts(); toast('이날만 뺐어요'); return; }
    S.events = S.events.filter(x => x.id !== e.id); unsendAlerts(e.id); removeRow('events', e.id); UI.form = null; toast('뺐어요');
  },
  savePrep: (v, el) => {
    const val = readVal('#prepInput').trim(); if (!val) return;
    const e = S.events.find(x => x.id === el.dataset.id); if (!e) return;
    const list = prepOf(e); if (UI.ckEdit) list[UI.ckEdit.j] = val; else list.push(val);
    e.prep = list.join(' | '); upsert('events', e); UI.ckEdit = null;
  },
  editPrep: (v, el) => { UI.ckEdit = { id: el.dataset.id, j: Number(el.dataset.j) }; },
  delPrep: (v, el) => { const e = S.events.find(x => x.id === el.dataset.id); if (!e) return; const list = prepOf(e); list.splice(Number(el.dataset.j), 1); e.prep = list.join(' | '); upsert('events', e); UI.ckEdit = null; },
  saveName: () => { setCfg('이름', readVal('#nameInput').trim()); toast('저장했어요'); },
  addRoutine: v => { const inp = document.querySelector(`input[data-slot="${v}"]`); const name = inp ? inp.value.trim() : ''; if (!name) return; const ord = Math.max(0, ...S.routines.map(r => r.ord)) + 1; const r = { id: uid(), slot: v, name, ord }; S.routines.push(r); upsert('routines', r); },
  delRoutine: (v, el) => { S.routines = S.routines.filter(r => r.id !== el.dataset.id); removeRow('routines', el.dataset.id); },
  hol: () => { setCfg('공휴일', cfg('공휴일', 'Y') === 'Y' ? 'N' : 'Y'); },
  dark: () => { setCfg('다크모드', cfg('다크모드', '') === 'Y' ? '' : 'Y'); },
  connect: async () => {
    const url = readVal('#connUrl').trim(), key = readVal('#connKey').trim();
    if (!/^https:\/\/script\.google\.com\//.test(url) || !key) { toast('주소와 연결 키를 확인해 주세요'); return; }
    store.set(LS.conn, { url, key }); toast('연결하는 중…');
    if (await pull()) { toast('연결했어요'); syncAlerts(); }
    render();
  },
  importData: () => {
    let d; try { d = JSON.parse(decodeURIComponent(escape(atob(readVal('#importBox').trim())))); } catch (e) { toast('코드를 읽지 못했어요. 전부 복사했는지 확인해 주세요'); return; }
    if (d.routines) { S.routines = d.routines; saveTable('routines'); }
    (d.events || []).forEach(e => { const i = S.events.findIndex(x => x.id === e.id); if (i >= 0) S.events[i] = e; else S.events.push(e); });
    saveTable('events');
    (d.settings || []).forEach(x => setCfg(x.key, x.value));
    syncAlerts(); toast('가져왔어요');
  },
  pull: async () => { if (await pull()) toast('불러왔어요'); render(); },
};
function form() { if (!UI.form) UI.form = { title: readVal('#evTitle'), time: readVal('#evTime'), rep: 'none', lunar: false, color: '#FFDD9C', alert: false }; else { UI.form.title = readVal('#evTitle'); UI.form.time = readVal('#evTime'); } return UI.form; }
const readVal = s => { const el = $(s); return el ? el.value : ''; };
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act] || ACT2[el.dataset.act]; if (!fn) return;
  const keep = KEEP.has(el.dataset.act) ? [...document.querySelectorAll('input[id],textarea[id]')].map(i => [i.id, i.value]) : null;
  const r = fn(el.dataset.v, el); if (r && r.then) return; render();
  if (keep) keep.forEach(([id, v]) => { const i = document.getElementById(id); if (i && i.type !== 'date' || i && v) i.value = v; });
});
// chip-only taps that should keep what was already typed in the open form
const KEEP = new Set(['mShootNew', 'bNewG', 'wPct', 'wState', 'trMood', 'trSide', 'mSlot', 'chShot', 'ecKind', 'ecAlert', 'fRep', 'fLunar', 'fColor', 'fAlert']);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { const b = e.target.parentElement && e.target.parentElement.querySelector('.btn'); if (b) b.click(); } });

// ---------- start ----------
(async function start() {
  S = store.get(LS.data, null) || (typeof SEED !== 'undefined' ? SEED : blank());
  for (const t in TABS) if (!S[t]) S[t] = [];
  (S.events || []).forEach(e => { if (e.time && !/^\d{1,2}:\d{2}$/.test(e.time)) e.time = ''; });
  persist(); render(); loadMap(); loadWx();
  if (location.hash.slice(1) && NAV.some(n => n[0] === location.hash.slice(1))) { UI.view = location.hash.slice(1); render(); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js'); } catch (e) {} }
  if (conn()) { if (await pull()) { syncAlerts(); render(); } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { flush(); loadMap(); loadWx(); render(); } });
})();
