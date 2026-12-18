'use strict';
/* 스케줄러 — 식단·건강·메모·경제·채널·운동 탭과 달력 테마. app.js의 도우미(S, UI, upsert, esc …)를 그대로 써요.
   이 파일은 app.js보다 먼저 읽히고, 함수는 화면을 그릴 때 불려요. 개인 데이터는 들어 있지 않아요. */

// ---------- small shared helpers ----------
const jcfg = (k, d) => { try { const v = cfg(k, ''); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const setJ = (k, v) => setCfg(k, JSON.stringify(v));
const B = (act, label, opt = {}) => `<button type="button" class="${opt.cls || 'mini'}"${opt.style ? ` style="${opt.style}"` : ''} data-act="${act}"${opt.v != null ? ` data-v="${esc(opt.v)}"` : ''}${opt.id != null ? ` data-id="${esc(opt.id)}"` : ''}${opt.j != null ? ` data-j="${esc(opt.j)}"` : ''}${opt.aria ? ` aria-label="${esc(opt.aria)}"` : ''}>${label}</button>`;
const chip = (on, act, v, label, extra = {}) => B(act, label, Object.assign({ cls: `chip sm line ${on ? 'on' : ''}`, v }, extra));
const tabsRow = (list, cur, act) => `<div class="chips">${list.map(([k, l]) => `<button type="button" class="chip ${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
const ckBtn = (on, act, id, label, sub, cls = '') => `<button type="button" class="check ${cls} ${on ? 'on' : ''}" data-act="${act}" data-id="${esc(id)}"><span class="box">${on ? '✓' : ''}</span><span class="t grow">${label}${sub ? ` <span class="s12 muted">${sub}</span>` : ''}</span></button>`;
const dayLabel = s => { const d = parse(s); return `${d.getMonth() + 1}/${d.getDate()} ${DOW[d.getDay()]}`; };
const dday = s => { const n = Math.round((parse(s) - parse(today())) / 864e5); return n === 0 ? 'D-day' : n > 0 ? `D-${n}` : `D+${-n}`; };
const mondayOf = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
const del = (type, id) => { S[type] = S[type].filter(x => x.id !== id); removeRow(type, id); };
const put = (type, obj) => { const i = S[type].findIndex(x => x.id === obj.id); if (i >= 0) S[type][i] = obj; else S[type].push(obj); upsert(type, obj); };
function downloadCsv(name, header, rows) {
  const csv = '﻿' + [header].concat(rows).map(r => r.map(c => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast('엑셀로 열 수 있는 파일을 저장했어요');
}
const stampHtml = (txt, size, extra = '') => `<span class="stamp" style="${extra}width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px;line-height:${size - 3}px">${txt}</span>`;

// ================= 식단 =================
const proteins = () => jcfg('단백질', ['닭가슴살', '두부', '삶은 계란', '훈제연어', '참치']);
const vegs = () => jcfg('채소', ['양상추', '방울토마토', '오이', '파프리카']);
const mealsOn = (s, slot) => S.meals.filter(m => m.date === s && (!slot || m.slot === slot));
const recipeOf = name => S.recipes.find(r => r.id === name);
const ingsOf = name => { const r = recipeOf(name); return r && r.ings ? r.ings.split(' | ').filter(Boolean) : []; };
function addBuys(date, names, from) {
  names.forEach(n => { if (!n || S.buys.some(b => b.name === n && b.date === date && !b.got)) return; put('buys', { id: uid(), name: n, date, from, got: false }); });
}
function addMeal(date, slot, name, ingText) {
  name = name.trim(); if (!name) return;
  const m = { id: uid(), date, slot, name, made: false, shot: false }; put('meals', m);
  let ings = ingText != null && ingText.trim() ? ingText.split(/[,，]/).map(x => x.trim()).filter(Boolean) : ingsOf(name);
  put('recipes', { id: name, ings: ings.join(' | '), last: date });
  addBuys(date, ings, name);
  return m;
}
function removeMeal(m) {
  dropMealPlan(m);
  del('meals', m.id);
  S.buys.filter(b => b.date === m.date && b.from === m.name && !b.got).forEach(b => del('buys', b.id));
}
function setSalad(date, protein) {
  mealsOn(date, '아점').forEach(m => removeMeal(m));
  S.buys.filter(b => b.date === date && b.from === '샐러드' && !b.got).forEach(b => del('buys', b.id));
  if (!protein) return;
  put('meals', { id: uid(), date, slot: '아점', name: protein, made: false, shot: false });
  addBuys(date, vegs().concat([protein]), '샐러드');
}
const favMenus = () => S.recipes.slice().sort((a, b) => (a.last || '').localeCompare(b.last || '')).map(r => r.id).slice(0, 10);

function mealRows(s, slot) {
  return mealsOn(s, slot).map(m => { const st = m.shot ? 2 : mealPlan(m) ? 1 : 0;
    return `<div class="row">${ckBtn(m.made, 'mMade', m.id, esc(m.name), st === 2 ? '· 찍음' : st === 1 ? '· 촬영용' : '', 'mk')}${B('mShot', st === 2 ? '촬 ✓' : '촬', { id: m.id, aria: '촬영 표시 바꾸기', style: st === 2 ? 'background:var(--red);color:#fff;border-color:var(--red)' : st === 1 ? 'border-color:var(--red);color:var(--red)' : '' })}${B('mDel', '빼기', { id: m.id })}</div>`; }).join('');
}
function mealAddForm(s) {
  const slot = UI.mSlot || '저녁';
  return `<div style="background:var(--soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px">
  <div class="chips">${chip(slot === '저녁', 'mSlot', '저녁', '메인 (저녁)')}${chip(slot === '밑반찬', 'mSlot', '밑반찬', '밑반찬')}${chip(slot === '간식', 'mSlot', '간식', '간식')}</div>
  <input class="input" id="mName" placeholder="메뉴 (예: 수육)" list="menuList"><datalist id="menuList">${S.recipes.map(r => `<option value="${esc(r.id)}">`).join('')}</datalist>
  <input class="input" id="mIngs" placeholder="재료 (쉼표로 · 비우면 지난번 재료)">
  <div class="row">${B('mShootNew', `${CAM(16)} 촬영용`, { cls: 'chip sm', style: UI.mShootNew ? 'background:var(--red);color:#fff;border-color:var(--red)' : 'background:transparent;border:1.5px solid var(--line2)' })}<span class="s12 muted">${UI.mShootNew ? '추가하면 채널 촬영 계획에도 들어가요' : '찍을 메뉴면 눌러요'}</span></div>
  <div class="row"><button type="button" class="btn grow" data-act="mAdd" data-v="${s}">추가</button>${B('mAddClose', '닫기')}</div></div>`;
}
function saladRow(s) {
  const sal = mealsOn(s, '아점')[0];
  let h = `<div class="row" style="min-height:36px"><span class="label">샐러드</span>${sal ? `<div class="grow">${ckBtn(sal.made, 'mMade', sal.id, '샐러드 · ' + esc(sal.name), '', 'mk')}</div>` : `<span class="grow s13 muted">아직 안 정했어요</span>`}${B('mSalOpen', sal ? '바꾸기' : '고르기', { v: s })}</div>`;
  if (UI.mSalad === s) h += `<div class="chips">${proteins().map(p => chip(sal && sal.name === p, 'mSalPick', p, p, { id: s })).join('')}${sal ? chip(false, 'mSalPick', '', '빼기', { id: s }) : ''}</div>`;
  return h;
}
const BG = [['now', '먼저 살 것', '먼저'], ['online', '인터넷 (쿠팡 등)', '인터넷'], ['later', '나중에 사도 됨', '나중']];
const bMeta = () => jcfg('구매정리', {});
const gOf = (b, m = bMeta()) => (m[b.id] && m[b.id].g) || 'now';
function sortBuys(list) {
  const m = bMeta(), gi = b => BG.findIndex(g => g[0] === gOf(b, m)), o = b => (m[b.id] && m[b.id].o != null ? m[b.id].o : 999);
  return list.slice().sort((a, b) => gi(a) - gi(b) || o(a) - o(b) || (a.date || '9').localeCompare(b.date || '9'));
}
function buyEditRows(list) {
  const m = bMeta();
  return list.map((b, j) => `<div class="row" style="min-height:44px"><span class="grow">${esc(b.name)}</span>${B('bMove', '▲', { id: b.id, v: -1, aria: '위로', style: j === 0 ? 'opacity:.3' : '' })}${B('bMove', '▼', { id: b.id, v: 1, aria: '아래로', style: j === list.length - 1 ? 'opacity:.3' : '' })}</div><div class="chips" style="padding-bottom:6px">${BG.map(([k, , s]) => chip(gOf(b, m) === k, 'bGroup', k, s, { id: b.id })).join('')}</div>`).join('');
}
function buyRows(list, tag = true) {
  const m = bMeta();
  return list.map(b => `<div class="row">${ckBtn(b.got, 'bGot', b.id, esc(b.name))}${tag && gOf(b, m) !== 'now' ? `<span class="s11 b" style="white-space:nowrap">${BG.find(g => g[0] === gOf(b, m))[2]}</span>` : ''}<span class="pill">${esc(b.from || '직접')}${b.date ? ' · ' + md(b.date) : ''}</span>${B('bDel', '빼기', { id: b.id })}</div>`).join('');
}
function vMeals() {
  const tab = UI.mTab || 'week';
  let h = `<h1 style="margin-top:8px">Meals</h1>${tabsRow([['week', '이번 주'], ['salad', '샐러드'], ['side', '밑반찬'], ['buy', '구매 리스트']], tab, 'mTab')}`;
  if (tab === 'week') {
    const t = today(), mon = UI.mWeek || mondayOf(t), favs = favMenus();
    if (favs.length) h += `<div class="card"><div class="between"><h2>오늘 뭐 먹지?</h2><span class="s11 muted">오래 안 먹은 순 · 다시 누르면 취소</span></div><div class="chips">${favs.map(f => { const on = mealsOn(t, '저녁').some(m => m.name === f); return `<button type="button" class="chip sm ${on ? 'on' : 'y'}" data-act="mFav" data-v="${esc(f)}">${on ? '✓ ' : ''}${esc(f)}</button>`; }).join('')}</div></div>`;
    h += `<div class="top"><button type="button" class="circle" data-act="mWeek" data-v="-7" aria-label="지난주">${ICON.left}</button><span class="s14" style="font-weight:500">${md(mon)} ~ ${md(addDays(mon, 6))}</span><button type="button" class="circle" data-act="mWeek" data-v="7" aria-label="다음주">${ICON.right}</button></div><div class="card">`;
    for (let i = 0; i < 7; i++) {
      const s = addDays(mon, i), w = parse(s).getDay();
      h += `<div class="sec"><div class="between"><span class="s14 ${s === t ? 'b' : ''}">${dayLabel(s)}${s === t ? ' · 오늘' : ''}</span>${B('mAddOpen', '+ 메뉴', { v: s })}</div>${saladRow(s)}`;
      if (w === 0 || w === 6 || mealsOn(s, '간식').length) h += `<div class="s12 muted">간식</div>${mealRows(s, '간식') || '<div class="s12 muted">—</div>'}`;
      h += `<div class="s12 muted">저녁</div>${mealRows(s, '저녁') || '<div class="s12 muted">—</div>'}`;
      if (mealsOn(s, '밑반찬').length) h += `<div class="s12 muted">밑반찬</div>${mealRows(s, '밑반찬')}`;
      if (UI.mAdd === s) h += mealAddForm(s);
      h += `</div>`;
    }
    h += `<div class="s11 muted">체크 = 만듦 · 촬 = 궁상 촬영함 (채널·달력과 연동)</div></div>`;
  } else if (tab === 'salad') {
    const list = (arr, kind) => `<div class="chips">${arr.map((x, j) => `<span class="chip sm line" style="display:inline-flex;align-items:center;gap:6px">${esc(x)}<button type="button" data-act="salDel" data-v="${kind}" data-j="${j}" aria-label="${esc(x)} 빼기" style="border:0;background:transparent;padding:0;color:var(--sub)">×</button></span>`).join('')}</div>`;
    h += `<div class="card"><div class="between"><h2>샐러드 재료 (아점)</h2><span class="s11 muted">날짜마다 골라요</span></div>${list(proteins(), 'p')}<div class="row"><input class="input grow" id="salP" placeholder="재료 추가 (예: 소고기)"><button type="button" class="btn" data-act="salAdd" data-v="p">추가</button></div></div>
    <div class="card"><div class="between"><h2>기본 채소</h2><span class="s11 muted">매번 구매 리스트에 같이 들어가요</span></div>${list(vegs(), 'v')}<div class="row"><input class="input grow" id="salV" placeholder="채소 추가 (예: 케일)"><button type="button" class="btn" data-act="salAdd" data-v="v">추가</button></div></div>`;
  } else if (tab === 'side') {
    const LV = ['넉넉', '조금', '없음'];
    h += `<div class="card"><div class="between"><h2>집에 있는 밑반찬</h2><span class="s11 muted">상태를 눌러 바꾸기</span></div>`;
    h += S.sides.length ? S.sides.map(x => `<div class="sec"><div class="row"><div class="grow"><div style="${x.level === 2 ? 'text-decoration:line-through;color:var(--sub)' : ''}">${esc(x.name)}</div><div class="s12 muted">${typeof x.madeOn === 'string' && x.madeOn ? md(x.madeOn) + ' 만듦' : ''}</div></div><button type="button" class="chip sm ${x.level === 1 ? '' : x.level === 2 ? 'on' : 'line'}" style="${x.level === 1 ? 'background:var(--red);color:#fff' : ''}" data-act="sideLv" data-id="${x.id}">${LV[x.level] || '넉넉'}</button></div>${x.level === 2 ? `<div class="row"><span class="s12 muted grow">다시 만들까요?</span>${B('sideBuy', '재료 사기', { id: x.id, cls: 'chip sm y' })}${B('sideDel', '목록에서 빼기', { id: x.id })}</div>` : ''}</div>`).join('') : '<div class="s13 muted">아직 없어요</div>';
    h += `<div class="row" style="margin-top:6px"><input class="input grow" id="sideName" placeholder="만든 밑반찬 (예: 멸치볶음)"><button type="button" class="btn" data-act="sideAdd">추가</button></div></div>`;
  } else {
    const todo = sortBuys(S.buys.filter(b => !b.got)), got = S.buys.filter(b => b.got), ed = !!UI.bEdit, ng = UI.bNewG || 'now', m = bMeta();
    h += `<div class="card"><div class="between"><h2>구매 리스트</h2>${B('bEditMode', ed ? '편집 끝' : '순서 편집', { cls: `chip sm ${ed ? 'on' : 'y'}` })}</div>${ed ? '<div class="s12 muted2">▲▼로 순서, 아래 칩으로 묶음을 바꿔요</div>' : `<div class="row"><input class="input grow" id="buyName" placeholder="직접 추가 (예: 우유)"><button type="button" class="btn" data-act="buyAdd" data-v="">추가</button></div><div class="chips">${BG.map(([k, , s]) => chip(ng === k, 'bNewG', k, s)).join('')}</div>`}</div>`;
    BG.forEach(([k, label]) => {
      const l = todo.filter(b => gOf(b, m) === k); if (!l.length && k !== 'now') return;
      h += `<div class="card"><div class="between"><h2>${label}</h2><span class="s11 muted">${l.length}개</span></div>${ed ? buyEditRows(l) : buyRows(l, false) || '<div class="s13 muted">살 게 없어요</div>'}</div>`;
    });
    if (got.length) h += `<div class="card"><div class="between"><h2>산 것 ${got.length}개</h2>${B('buyClear', '비우기')}</div>${buyRows(got)}</div>`;
  }
  return h;
}
function mealCell(s, inM) {
  if (!inM) return { bg: '', html: '' };
  const din = mealsOn(s, '저녁').concat(mealsOn(s, '간식')), sal = mealsOn(s, '아점')[0];
  let html = din.slice(0, 3).map(m => `<span class="tt" style="position:relative;font-size:10px;line-height:1.25;word-break:keep-all;max-width:100%;font-weight:${m.made ? 700 : 400}">${esc(m.name)}${m.shot ? stampHtml('촬', 15) : mealPlan(m) ? CAM(15, 'display:block;margin:1px auto 0') : ''}</span>`).join('');
  html += mealsOn(s, '밑반찬').slice(0, 2).map(m => `<span class="tt" style="font-size:9px;line-height:1.2;color:var(--sub);font-weight:${m.made ? 700 : 400}">+${esc(m.name)}</span>`).join('');
  if (sal) html += `<span class="band" style="${sal.made ? 'font-weight:700;color:var(--ink)' : ''}">${SALAD(13)}${esc(sal.name)}</span>`;
  return { bg: din.some(m => m.made) || (sal && sal.made) ? 'var(--yellow)' : '', html };
}
function mealPanel(s) {
  let h = `<div class="sec">${saladRow(s)}</div><div class="sec"><div class="between"><span class="s12 muted">저녁 · 만들었으면 체크</span>${B('mAddOpen', '+ 메뉴', { v: s })}</div>${mealRows(s, '저녁') || '<div class="s13 muted">아직 메뉴가 없어요</div>'}${mealsOn(s, '밑반찬').length ? '<div class="s12 muted">밑반찬</div>' + mealRows(s, '밑반찬') : ''}${mealsOn(s, '간식').length ? '<div class="s12 muted">간식</div>' + mealRows(s, '간식') : ''}${UI.mAdd === s ? mealAddForm(s) : ''}</div>`;
  const favs = favMenus().filter(f => !mealsOn(s).some(m => m.name === f));
  if (s >= today() && favs.length) h += `<div class="sec"><div class="s12 muted">추천 메뉴 · 누르면 이날 저녁에 추가</div><div class="chips">${favs.map(f => `<button type="button" class="chip sm y" data-act="mFavOn" data-v="${esc(f)}" data-id="${s}">+ ${esc(f)}</button>`).join('')}</div></div>`;
  if (S.sides.length) h += `<div class="sec"><div class="between"><span class="s12 muted">집에 있는 밑반찬 · 눌러서 상태 바꾸기</span>${B('mGoSide', '목록 ›')}</div><div class="chips">${S.sides.map(x => `<button type="button" class="chip sm ${x.level === 1 ? '' : x.level === 2 ? 'on' : 'line'}" style="${x.level === 1 ? 'background:var(--red);color:#fff' : x.level === 2 ? 'text-decoration:line-through' : ''}" data-act="sideLv" data-id="${x.id}">${esc(x.name)} · ${['넉넉', '조금', '없음'][x.level] || '넉넉'}</button>`).join('')}</div></div>`;
  const buys = sortBuys(S.buys.filter(b => b.date === s));
  h += `<div class="sec"><div class="s12 muted">구매 리스트 · 식단 탭과 같은 목록</div>${buyRows(buys)}<div class="row"><input class="input grow" id="buyName" placeholder="직접 추가 (예: 우유)"><button type="button" class="btn" data-act="buyAdd" data-v="${s}">추가</button></div></div>`;
  return h;
}

// ================= 건강 =================
const hLimits = () => Object.assign({ s: 135, di: 85, f: 100, p: 140 }, jcfg('건강기준', {}));
const hRec = s => S.health.find(h => h.id === s);
const hOver = h => { const L = hLimits(); return { am: (h.s >= L.s || h.di >= L.di) && h.s > 0, pm: (h.es >= L.s || h.edi >= L.di) && h.es > 0, f: h.f >= L.f && h.f > 0, p: h.p >= L.p && h.p > 0 }; };
const nz = (a, b) => (a ? a + (b !== undefined ? '/' + b : '') : '—');
function healthCell(s, inM) {
  const h = inM && hRec(s); if (!h) return { bg: '', html: '' };
  const o = hOver(h), hot = o.am || o.pm || o.f || o.p;
  return { bg: '', html: `<span class="tt" style="font-size:10px;line-height:1.3;white-space:pre-line;${hot ? 'color:var(--red);font-weight:700' : 'font-weight:500'}">${nz(h.s, h.di)}\n${nz(h.f)}</span>` };
}
function healthPart(s, h, part) {
  const am = part === 'am', done = h && (am ? h.s : (h.p || h.es)) && UI.hEdit !== s + part;
  const inp = (id, ph, v) => `<input class="input" inputmode="numeric" id="${id}" placeholder="${ph}" value="${v ? v : ''}" style="width:64px;text-align:center;padding:0 6px" aria-label="${ph}">`;
  let x = `<div style="background:var(--soft);border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px"><div class="between"><span class="s14 b">${am ? '아침' : '저녁'}</span>${done ? B('hEdit', '고치기', { v: s + part }) : ''}</div>`;
  if (done) x += `<div style="font-weight:600">✓ ${am ? `${nz(h.s, h.di)} · 공복 ${nz(h.f)}` : `식후 ${nz(h.p)} · ${nz(h.es, h.edi)}`}</div>`;
  else if (am) x += `<div class="row"><span class="s13 muted2" style="width:62px">혈압</span>${inp('hS', '수축', h && h.s)}<span class="muted">/</span>${inp('hDi', '이완', h && h.di)}</div><div class="row"><span class="s13 muted2" style="width:62px">공복 혈당</span>${inp('hF', '혈당', h && h.f)}</div><button type="button" class="btn" data-act="hSave" data-v="am">저장</button>`;
  else x += `<div class="row"><span class="s13 muted2" style="width:62px">식후 혈당</span>${inp('hP', '혈당', h && h.p)}</div><div class="row"><span class="s13 muted2" style="width:62px">혈압</span>${inp('hEs', '수축', h && h.es)}<span class="muted">/</span>${inp('hEdi', '이완', h && h.edi)}</div><button type="button" class="btn" data-act="hSave" data-v="pm">저장</button>`;
  return x + '</div>';
}
function healthPanel(s) {
  const h = hRec(s);
  let x = s > today() ? `<div class="sec"><div class="s13 muted">아직 오지 않은 날이에요</div></div>` : `<div class="sec"><div class="s12 muted">서방 기록 · 잰 다음 숫자만 적어요</div>${healthPart(s, h, 'am')}${healthPart(s, h, 'pm')}</div>`;
  const n = UI.hRange || 7, rows = S.health.filter(r => r.id <= s).sort((a, b) => b.id.localeCompare(a.id)).slice(0, n === 999 ? 9999 : n);
  const R = 'color:var(--red);font-weight:700';
  x += `<div class="sec"><div class="between"><span class="s12 muted">혈압·혈당 수첩</span><div class="chips">${[[7, '7일'], [30, '30일'], [999, '전체']].map(([k, l]) => chip(n === k, 'hRange', k, l)).join('')}</div></div>
  <div style="display:grid;grid-template-columns:40px 56px 34px 34px 56px minmax(0,1fr);gap:6px;font-size:11px;color:var(--sub)"><span>날짜</span><span>아침 혈압</span><span>공복</span><span>식후</span><span>저녁 혈압</span><span>저녁 메뉴</span></div>`;
  x += rows.map(r => { const o = hOver(r); return `<div style="display:grid;grid-template-columns:40px 56px 34px 34px 56px minmax(0,1fr);gap:6px;font-size:13px;align-items:center;min-height:26px"><span class="s12 muted">${md(r.id)}</span><span style="${o.am ? R : ''}">${nz(r.s, r.di)}</span><span style="${o.f ? R : ''}">${nz(r.f)}</span><span style="${o.p ? R : ''}">${nz(r.p)}</span><span style="${o.pm ? R : ''}">${nz(r.es, r.edi)}</span><span class="s11">${esc(mealsOn(r.id, '저녁').map(m => m.name).join(' · '))}</span></div>`; }).join('') || '<div class="s13 muted">아직 기록이 없어요</div>';
  x += `<div class="s11 muted">빨간 숫자 = 기준 넘음 · 기준은 설정에서</div>${B('hCsv', '엑셀로 내보내기 · 전체 기록', { cls: 'btn' })}</div>`;
  return x;
}

// ---------- 오늘 루틴에서 바로 서방 수치 적기 ----------
function hKind(r) {
  if (!/서방/.test(r.name)) return '';
  if (/혈압/.test(r.name)) return r.slot === '아침' ? 'bpam' : 'bppm';
  if (/혈당/.test(r.name)) return /식후/.test(r.name) || r.slot !== '아침' ? 'p' : 'f';
  return '';
}
function hVal(s, k) {
  const h = hRec(s); if (!h) return '';
  return k === 'bpam' ? (h.s ? `${h.s}/${h.di}` : '') : k === 'bppm' ? (h.es ? `${h.es}/${h.edi}` : '') : h[k] ? String(h[k]) : '';
}
function hrForm(s, items) {
  const r = items.find(x => x.id === UI.hrOpen); if (!r) return '';
  const k = hKind(r), h = hRec(s) || {}, on = isOn(`r:${s}:${r.id}`), L = hLimits();
  const inp = (id, ph, v) => `<input class="input" inputmode="numeric" id="${id}" placeholder="${ph}" value="${v || ''}" style="width:72px;text-align:center;padding:0 6px" aria-label="${ph}">`;
  const bp = k === 'bpam' || k === 'bppm', a = k === 'bpam' ? ['s', 'di'] : ['es', 'edi'];
  return `<div style="background:var(--soft);border-radius:16px;padding:10px 12px;margin-top:8px;display:flex;flex-direction:column;gap:8px">
  <div class="s13 b">${esc(r.name)}</div>
  <div class="row">${bp ? `${inp('hrA', '수축', h[a[0]])}<span class="muted">/</span>${inp('hrB', '이완', h[a[1]])}<span class="s12 muted">기준 ${L.s}/${L.di}</span>` : `${inp('hrA', '혈당', h[k])}<span class="s12 muted">기준 ${k === 'f' ? L.f : L.p}</span>`}</div>
  <div class="row"><button type="button" class="btn grow" data-act="hrSave" data-v="${r.id}">저장하고 체크</button>${on ? B('hrUncheck', '체크 빼기', { v: r.id }) : ''}${B('hrClose', '닫기')}</div></div>`;
}

// ================= 운동 =================
const exKinds = () => jcfg('운동종류', ['유산소', '근력', '스트레칭']);
const exWeekly = () => jcfg('운동요일', {});
const exList = s => { const r = S.exdays.find(x => x.id === s); if (r) return r.list ? r.list.split(' | ').filter(Boolean) : []; const w = parse(s).getDay(), from = jcfg('운동요일시작', {})[w]; return from && s >= from ? exWeekly()[w] || [] : []; };
// ---------- 날씨: 운동 시간에 비·눈 오는지만 (Open-Meteo, 키 없이 무료 · 최대 16일 앞까지) ----------
let WX = null, wxAt = 0;
const wxPlace = () => jcfg('날씨위치', { name: '포천', lat: 37.894, lon: 127.200 });
function exWindow() { const b = (jcfg('시간표', []) || []).find(x => x[0] === '운동'); return b ? [b[1], b[2]] : [19.5, 20.5]; }
async function loadWx() {
  if (Date.now() - wxAt < 30 * 60e3) return; wxAt = Date.now();
  const c = store.get('planner.wx', null);
  if (c && Date.now() - c.at < 3 * 3600e3 && c.key === JSON.stringify(wxPlace())) { WX = c.data; return; }
  try {
    const p = wxPlace(), u = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=precipitation_probability,precipitation,snowfall,weather_code&timezone=Asia%2FSeoul&forecast_days=16`;
    const r = await fetch(u); if (!r.ok) return; const j = await r.json(); if (!j.hourly) return;
    WX = j.hourly; store.set('planner.wx', { at: Date.now(), key: JSON.stringify(p), data: WX }); if (UI.view === 'calendar' && UI.theme === 'ex') render();
  } catch (e) { /* 오프라인이면 날씨 없이 */ }
}
// 그날 운동 시간대에 비(rain)·눈(snow)이 오는지. 아니면 null
function wxAtEx(s) {
  if (!WX || !WX.time) return null;
  const [a, b] = exWindow(), h0 = Math.floor(a), h1 = Math.max(h0, Math.ceil(b) - 1);
  let pr = 0, mm = 0, snow = false, rain = false;
  for (let h = h0; h <= h1; h++) {
    const i = WX.time.indexOf(`${s}T${pad(h)}:00`); if (i < 0) return null;
    const p = WX.precipitation_probability[i] || 0, q = WX.precipitation[i] || 0, sn = WX.snowfall[i] || 0, c = WX.weather_code[i] || 0;
    pr = Math.max(pr, p); mm += q;
    if (sn > 0 || (c >= 71 && c <= 77) || c === 85 || c === 86) snow = true;
    else if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) rain = true;
  }
  if (!(pr >= 50 || mm >= 0.3 || snow || rain)) return null;
  return { kind: snow ? 'snow' : 'rain', pr, mm: Math.round(mm * 10) / 10 };
}
const wxImg = (k, px) => `<img src="icons/wx-${k}.png" alt="${k === 'snow' ? '눈' : '비'}" style="width:${px}px;height:${px}px;vertical-align:middle">`;
const wxIcon = (w, px = 20) => wxImg(w.kind === 'snow' ? 'snow' : 'rain', px);
function wxBadge(s) { const w = wxAtEx(s); return w ? `<span style="display:block;line-height:1;margin:1px auto 0">${wxIcon(w, 22)}</span>` : ''; }

function exCell(s, inM) {
  const wb = inM && s >= today() ? wxBadge(s) : '';
  const l = inM ? exList(s) : []; if (!l.length) return { bg: '', html: wb };
  const done = l.filter(x => isOn(`ex:${s}:${x}`));
  return { bg: done.length ? 'var(--yellow)' : '', html: wb + `<span class="tt" style="font-size:10px;white-space:pre-line;line-height:1.25">${l.map(x => isOn(`ex:${s}:${x}`) ? `<b>${esc(x)}</b>` : `<span style="font-weight:400">${esc(x)}</span>`).join('\n')}</span>` };
}
function exPanel(s) {
  const l = exList(s), w = parse(s).getDay(), wk = exWeekly(), same = JSON.stringify(wk[w] || []) === JSON.stringify(l) && l.length;
  const wx = s >= today() ? wxAtEx(s) : null, [wa, wb2] = exWindow(), hm = v => `${pad(Math.floor(v))}:${pad(Math.round((v % 1) * 60))}`;
  let x = wx ? `<div class="sec"><div class="row" style="background:var(--soft);border-radius:14px;padding:10px 12px">${wxIcon(wx, 30)}<span class="grow s14"><b>${hm(wa)}–${hm(wb2)} ${wx.kind === 'snow' ? '눈' : '비'} 소식</b> · 확률 ${wx.pr}%${wx.mm ? ` · ${wx.mm}mm` : ''}</span></div><div class="s11 muted">${esc(wxPlace().name)} 예보 · 실내 운동으로 바꿀지 볼 때 참고해요</div></div>` : '';
  x += l.length ? `<div class="sec"><div class="s12 muted">운동 · 했으면 체크</div>${l.map(n => { const k = `ex:${s}:${n}`; return `<button type="button" class="check mk ${isOn(k) ? 'on' : ''}" data-act="check" data-k="${esc(k)}"><span class="box">${isOn(k) ? '✓' : ''}</span><span class="t grow">${esc(n)}</span></button>`; }).join('')}</div>` : '';
  x += `<div class="sec"><div class="s12 muted">운동 계획 · 여러 개 고를 수 있어요</div><div class="chips">${exKinds().map(k => chip(l.includes(k), 'exPick', k, k, { id: s })).join('')}${chip(!l.length, 'exPick', '', '쉬는 날', { id: s })}</div>
  <div class="row">${B('exWeekly', same ? `✓ 매주 ${DOW[w]}요일 반복 중` : `매주 ${DOW[w]}요일에 똑같이`, { id: s, cls: same ? 'chip sm y' : 'chip sm line' })}</div>
  <div class="row"><input class="input grow" id="exNew" placeholder="운동 종류 추가 (예: 요가)"><button type="button" class="btn" data-act="exKindAdd" data-v="${s}">추가</button></div></div>`;
  return x;
}

// ================= 메모 =================
const PROJ = ['궁상', '집', '돈 · 경제', '건강', '기타'];
function vMemo() {
  const tab = UI.memoTab || 'inbox';
  let h = `<h1 style="margin-top:8px">Memo</h1><div class="row"><input class="input grow" id="memoText" placeholder="생각난 거 바로 적기"><button type="button" class="btn" data-act="memoAdd">추가</button></div>${tabsRow([['inbox', '메모함'], ['proj', '프로젝트별']], tab, 'memoTab')}`;
  if (tab === 'inbox') {
    const list = S.memos.filter(m => !m.proj && !m.done).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    h += `<div class="card"><div class="between"><h2>메모함</h2><span class="s11 muted">정리 안 된 것 ${list.length}개</span></div>`;
    h += list.map(m => {
      const pk = UI.memoPick && UI.memoPick.id === m.id ? UI.memoPick.kind : '';
      let x = `<div class="sec"><div class="between"><span style="line-height:1.4">${esc(m.text)}</span><span class="s11 muted">${m.at ? md(m.at) : ''}</span></div><div class="chips">${B('memoOpen', m.date ? md(m.date) + ' 달력에 들어감' : '날짜 정하기', { id: m.id, v: 'date', cls: `chip sm ${m.date ? 'on' : 'line'}` })}${B('memoOpen', '프로젝트', { id: m.id, v: 'proj', cls: 'chip sm line' })}${B('memoDel', '빼기', { id: m.id, cls: 'chip sm line' })}</div>`;
      if (pk === 'date') x += `<div style="background:var(--soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:6px"><div class="s12 muted2">${m.date ? '지금 ' + md(m.date) + ' · 바꾸거나 빼기' : '언제 할까요? → 달력에 들어가요'}</div><div class="chips">${[[0, '오늘'], [1, '내일'], [(6 - parse(today()).getDay() + 7) % 7 || 7, '이번 주말'], [7, '다음 주']].map(([n, l]) => B('memoDate', `${l} ${md(addDays(today(), n))}`, { id: m.id, v: addDays(today(), n), cls: 'chip sm y' })).join('')}${m.date ? B('memoDate', '날짜 빼기', { id: m.id, v: '', cls: 'chip sm line' }) : ''}</div><div class="row"><span class="s12 muted2">직접 고르기</span><input class="input" type="date" id="memoDateIn" value="${m.date || ''}">${B('memoDateIn', '넣기', { id: m.id, cls: 'btn' })}</div></div>`;
      if (pk === 'proj') x += `<div class="chips">${PROJ.map(p => B('memoProj', p, { id: m.id, v: p, cls: 'chip sm y' })).join('')}</div>`;
      return x + '</div>';
    }).join('') || '<div class="s13 muted">메모함이 비었어요 · 다 정리했어요</div>';
    h += '</div>';
  } else {
    PROJ.forEach(p => {
      const list = S.memos.filter(m => m.proj === p), open = (UI.memoOpenP || {})[p];
      h += `<div class="card"><button type="button" class="check" data-act="memoFold" data-v="${p}" style="justify-content:space-between"><span class="b">${p}</span><span class="s13 muted2">${list.filter(m => !m.done).length}개 남음 ${open ? '▴' : '▾'}</span></button>${open ? list.map(m => `<div class="row">${ckBtn(m.done, 'memoDone', m.id, esc(m.text), m.date ? md(m.date) : '')}${B('memoDel', '빼기', { id: m.id })}</div>`).join('') || '<div class="s13 muted">비어 있어요</div>' : ''}</div>`;
    });
  }
  return h;
}
const memosOn = s => S.memos.filter(m => m.date === s);
function memoSection(s) {
  const l = memosOn(s); if (!l.length) return '';
  return `<div class="sec"><div class="s12 muted">메모에서 온 할 일</div>${l.map(m => ckBtn(m.done, 'memoDone', m.id, esc(m.text), m.proj ? m.proj : '')).join('')}</div>`;
}

// ================= 경제 =================
const KINDS = [['cpi', 'CPI'], ['fomc', 'FOMC'], ['earn', '실적'], ['check', '점검'], ['etc', '기타']];
const DEF_BRIEFS = [
  { id: 'cpi', title: 'CPI 브리핑', lines: ['물가 예상보다 [높음] → 금리 부담 커짐(추가 인상 우려) → 반도체 ↓, 달러 ↑', '물가 예상보다 [낮음] → 금리 부담 완화 기대 → 반도체 ↑', 'SOXL 같은 3배 레버리지는 [하루 3배]로 흔들림 → 발표 당일 변동 큼'] },
  { id: 'fomc', title: 'FOMC 브리핑', lines: ['결과가 [예상대로] → 이미 반영돼서 영향 작을 수 있음', '앞으로 금리 [더 높게·오래] 시사 → 성장주·반도체 ↓, 달러 ↑ / [덜 올리거나 내림] 시사 → 반도체 반등 가능', '발표보다 [기자회견] 말에 시장이 더 크게 움직이기도 함'] },
  { id: 'earn', title: '실적 브리핑', lines: ['[실적·전망 둘 다 좋음] → 상승', '실적 좋아도 [기대만큼 아님]·전망 나쁨 → 하락 가능 (재료 소멸)', '대형 반도체 실적 → [반도체 ETF 전체]에 영향'] },
  { id: 'check', title: '점검 브리핑', lines: ['[손절선] 넘음 → 정한 기준대로', '한 종목 [비중] 너무 큼 → 나눠 담기 고려', '레버리지 오래 보유 → [변동성 손실] 쌓일 수 있음'] },
];
const briefList = () => DEF_BRIEFS.map(d => { const r = S.briefs.find(b => b.id === d.id); return r ? { id: r.id, title: r.title || d.title, lines: r.lines ? r.lines.split('\n').filter(Boolean) : [] } : d; }).concat(S.briefs.filter(b => !DEF_BRIEFS.some(d => d.id === b.id)).map(b => ({ id: b.id, title: b.title, lines: (b.lines || '').split('\n').filter(Boolean) })));
const hl = line => esc(line).replace(/\[([^\]]+)\]/g, '<b style="background:linear-gradient(transparent 55%,var(--yellow) 55%)">$1</b>');
const kindName = k => (KINDS.find(x => x[0] === k) || [k, k])[1];
const tradesOn = s => S.trades.filter(t => t.date === s);
const ecTimes = () => jcfg('경제시간', {});
const ecTime = e => e.time_kst != null ? e.time_kst : (ecTimes()[e.id] || '');
function briefCard(e) {
  const b = briefList().find(x => x.id === e.kind); if (!b) return '';
  return `<div style="background:var(--soft);border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:6px"><div class="row"><span class="chip sm y" style="display:inline-flex;align-items:center">${esc(b.title)}</span>${ecTime(e) ? `<span class="chip sm y" style="display:inline-flex;align-items:center">한국 시간 ${esc(ecTime(e))}</span>` : ''}<span class="s12 muted">떠올릴 것</span></div>${b.lines.map(l => `<div class="s14" style="line-height:1.45">• ${hl(l)}</div>`).join('')}<div class="row" style="padding-top:4px"><span class="label">방향</span><div class="chips">${['유지', '줄이기', '늘리기', '관망'].map(d => chip(e.dir === d, 'ecDir', d, d, { id: e.id })).join('')}</div></div></div>`;
}
function tradeRow(t) {
  let x = `<div class="sec"><div class="row"><span class="s12 muted" style="width:40px">${md(t.date)}</span><span class="pill" style="${t.side === '매수' ? 'background:var(--dark);color:var(--card);border-color:var(--dark)' : ''}">${esc(t.side)}</span><span class="grow b">${esc(t.name)}</span>${t.logged ? stampHtml('완', 26) : ''}${B('trDel', '빼기', { id: t.id })}</div>`;
  if (t.logged && UI.trEdit !== t.id) x += `<div class="s13" style="padding-left:48px;line-height:1.5"><span class="muted">이유</span> ${esc(t.why || '—')}<br><span class="muted">계획</span> ${esc(t.plan || '—')}<br><span class="muted">기분</span> ${esc(t.mood || '—')} ${B('trOpen', '고치기', { id: t.id })}</div>`;
  else if (UI.trEdit === t.id) x += `<div style="background:var(--soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;margin-left:48px"><input class="input" id="trWhy" placeholder="왜 샀(팔았)나 · 한 줄" value="${esc(t.why)}"><input class="input" id="trPlan" placeholder="계획 · 손절 / 익절" value="${esc(t.plan)}"><div class="chips">${['확신', '불안', '충동', '계획대로'].map(m => chip((UI.trMood || t.mood) === m, 'trMood', m, m)).join('')}</div><button type="button" class="btn" data-act="trSave" data-id="${t.id}">저장</button></div>`;
  else x += `<div class="row" style="padding-left:48px"><span class="s13 b grow">아직 기록 안 했어요</span>${B('trOpen', '기록하기', { id: t.id, cls: 'btn' })}</div>`;
  return x + '</div>';
}
function vEcon() {
  const tab = UI.ecTab || 'plan', t = today();
  let h = `<h1 style="margin-top:8px">Economy</h1>${tabsRow([['plan', '일정'], ['watch', '관심종목'], ['log', '매매일지'], ['rule', '브리핑 규칙']], tab, 'ecTab')}`;
  if (tab === 'plan') {
    h += mapCard();
    const up = S.econ.filter(e => e.date >= t).sort((a, b) => a.date.localeCompare(b.date));
    if (up[0]) h += `<div class="banner" style="cursor:default"><div class="grow"><div class="s12 muted2">다음 일정</div><div style="font-weight:600;font-size:17px;margin-top:2px">${md(up[0].date)} ${esc(up[0].title)}</div>${ecTime(up[0]) ? `<div class="s13 muted2">한국 시간 ${esc(ecTime(up[0]))}</div>` : ''}</div><span style="font-size:22px;font-weight:600">${dday(up[0].date)}</span></div>`;
    h += `<div class="card"><h2>다가오는 일정</h2>${up.map(e => `<div class="sec"><div class="row"><span class="b" style="width:48px">${dday(e.date)}</span><div class="grow"><div class="b">${esc(e.title)}</div><div class="s12 muted">${dayLabel(e.date)}${ecTime(e) ? ' · 한국 시간 ' + esc(ecTime(e)) : ''}${e.alert ? ' · 알림 켬' : ''}</div></div><span class="pill">${kindName(e.kind)}</span>${B('ecEditOn', '고치기', { id: e.id })}${B('ecDel', '빼기', { id: e.id })}</div>${UI.ecEdit === e.id ? econForm('', e) : ''}</div>`).join('') || '<div class="s13 muted">아직 없어요</div>'}${UI.ecEdit ? '' : econForm('')}</div>`;
    h += `<div class="card"><h2>보유 중 · 다시 볼 날</h2>${S.holds.map(x => `<div class="sec"><div class="between"><span class="b">${esc(x.name)}</span><div class="row"><span class="chip sm y" style="display:inline-flex;align-items:center">${x.check ? md(x.check) + ' 점검' : '점검일 없음'}</span>${B('holdDel', '빼기', { id: x.id })}</div></div><div class="s13 muted2">손절 <b>${esc(x.stop || '—')}</b> · 익절 <b>${esc(x.take || '—')}</b></div></div>`).join('') || '<div class="s13 muted">아직 없어요</div>'}
    <div class="sec"><div class="row"><input class="input grow" id="hdName" placeholder="종목"><input class="input" type="date" id="hdCheck" style="width:150px" aria-label="점검일"></div><div class="row"><input class="input grow" id="hdStop" placeholder="손절 기준"><input class="input grow" id="hdTake" placeholder="익절 기준"><button type="button" class="btn" data-act="holdAdd">추가</button></div></div></div>`;
  } else if (tab === 'watch') {
    h += vWatch();
  } else if (tab === 'log') {
    const pend = S.trades.filter(x => !x.logged).length;
    h += `<div class="card"><div class="between"><h2>매매 추가</h2><span class="s11 muted">매매한 날은 달력에 노랗게</span></div><div class="row"><input class="input" type="date" id="trDate" value="${t}" style="width:150px" aria-label="매매 날짜"><input class="input grow" id="trName" placeholder="종목"></div><div class="row">${['매수', '매도', '일부 매도'].map(x => chip((UI.trSide || '매수') === x, 'trSide', x, x)).join('')}<span class="grow"></span><button type="button" class="btn" data-act="trAdd">추가</button></div></div>
    <div class="card"><div class="between"><h2>매매일지</h2><span class="s11 muted">기록 전 ${pend}건</span></div>${S.trades.slice().sort((a, b) => b.date.localeCompare(a.date)).map(tradeRow).join('') || '<div class="s13 muted">아직 없어요</div>'}${S.trades.length ? B('trCsv', '엑셀로 내보내기', { cls: 'btn' }) : ''}</div>`;
  } else {
    h += briefList().map(b => UI.brEdit === b.id ? `<div class="card"><input class="input" id="brTitle" value="${esc(b.title)}"><textarea class="input" id="brLines" rows="5" style="height:auto;padding:10px 12px;line-height:1.5">${esc(b.lines.join('\n'))}</textarea><div class="s12 muted">한 줄에 하나 · 강조할 단어는 [대괄호]로</div><div class="row"><button type="button" class="btn grow" data-act="brSave" data-id="${b.id}">저장</button>${B('brCancel', '취소')}</div></div>` : `<div class="card"><div class="between"><span class="chip sm y" style="display:inline-flex;align-items:center">${esc(b.title)}</span>${B('brEdit', '고치기', { id: b.id })}</div>${b.lines.map(l => `<div class="s14" style="line-height:1.45">• ${hl(l)}</div>`).join('')}</div>`).join('');
    h += `<div class="card s13 muted2" style="line-height:1.5">새 일정 종류가 생기면 Claude에게 브리핑을 부탁해서 [고치기]로 붙여 넣어요. 일정을 추가할 때 종류를 고르면 해당 브리핑이 달력에 떠요.</div>`;
  }
  return h;
}
function econForm(date, e) {
  const k = UI.ecKind || (e && e.kind) || 'cpi', al = UI.ecAlert != null ? !!UI.ecAlert : !!(e && e.alert);
  return `<div class="sec"><div class="s12 muted">${e ? '일정 고치기' : '일정 추가'}</div><div class="row">${date && !e ? '' : `<input class="input" type="date" id="ecDate" value="${e ? e.date : ''}" style="width:150px" aria-label="날짜">`}<input class="input grow" id="ecTitle" value="${e ? esc(e.title) : ''}" placeholder="예: 미국 CPI 발표"></div><div class="row"><span class="s13 muted2">한국 시간</span><input class="input" type="time" id="ecTime" value="${e ? esc(ecTime(e)) : ''}" style="width:130px" aria-label="한국 시간"><span class="s11 muted">정해져 있으면</span></div><div class="chips">${KINDS.map(([v, l]) => chip(k === v, 'ecKind', v, l)).join('')}</div><div class="row"><button type="button" class="check" data-act="ecAlert" style="width:auto;min-height:36px"><span class="switch ${al ? 'on' : ''}"></span><span class="s13">전날 알림</span></button><span class="grow"></span>${e ? B('ecEditOff', '취소') : ''}<button type="button" class="btn" data-act="ecAdd" data-v="${date}" data-id="${e ? e.id : ''}">${e ? '저장' : '추가'}</button></div></div>`;
}
function econCell(s, inM) {
  if (!inM) return { bg: '', html: '' };
  const ev = S.econ.filter(e => e.date === s).concat(mapOn(s).filter(m => !S.econ.some(e => e.date === s && (e.title === m.title || e.kind === m.kind)))), tr = tradesOn(s);
  let html = ev.slice(0, 2).map(e => `${ecTime(e) ? `<span class="tm" style="font-size:9px;color:var(--sub);line-height:1.1">${esc(ecTime(e))}</span>` : ''}<span class="tt" style="font-size:10px;font-weight:500;line-height:1.25;word-break:keep-all">${esc(e.title)}</span>`).join('');
  html += S.watch.filter(w => w.check === s && w.state !== '보유로 옮김').concat(S.holds.filter(x => x.check === s)).slice(0, 2).map(w => `<span class="tt" style="font-size:9px;line-height:1.2;color:var(--sub)">👀${esc(w.name)}</span>`).join('');
  if (tr.length) html += tr.every(x => x.logged) ? `<span class="tt" style="font-size:10px">매매</span>${stampHtml('완', 16)}` : `<span class="tt" style="font-size:10px;font-weight:800">기록 전</span>`;
  return { bg: tr.length ? 'var(--yellow)' : '', html };
}
function econPanel(s) {
  const ev = S.econ.filter(e => e.date === s), tr = tradesOn(s);
  let x = mapOn(s).map(mapEventCard).join('') + ev.map(e => `<div class="sec"><div class="row"><span class="pill">${kindName(e.kind)}</span><span class="grow b">${esc(e.title)}</span>${B('ecEditOn', '고치기', { id: e.id })}${B('ecDel', '빼기', { id: e.id })}</div>${UI.ecEdit === e.id ? econForm(s, e) : mapOn(s).some(m => m.kind === e.kind) ? '<div class="s12 muted">위 시장 지도 카드와 같은 일정이에요</div>' : briefCard(e)}</div>`).join('');
  if (tr.length) x += `<div class="sec"><div class="s12 muted">이날 매매 · 기록했는지</div>${tr.map(t => `<div class="row"><span class="pill">${esc(t.side)}</span><span class="grow">${esc(t.name)}</span>${t.logged ? stampHtml('완', 24) : B('goLog', '기록하러 가기', { id: t.id, cls: 'chip sm y' })}</div>`).join('')}</div>`;
  const wl = S.watch.filter(w => w.check === s && w.state !== '보유로 옮김'), hl2 = S.holds.filter(h => h.check === s);
  if (wl.length || hl2.length) x += `<div class="sec"><div class="s12 muted">이날 다시 볼 종목</div>${wl.map(w => `<div class="row"><span class="b grow">${esc(w.name)}</span><span class="s12 muted2">타점 ${esc(w.entry || '—')} · 목표 ${esc(w.target || '—')}</span>${B('wGo', '자세히', { id: w.id, cls: 'chip sm y' })}</div>`).join('')}${hl2.map(h => `<div class="row"><span class="b grow">${esc(h.name)}</span><span class="s12 muted2">보유 · 손절 ${esc(h.stop || '—')} · 익절 ${esc(h.take || '—')}</span></div>`).join('')}</div>`;
  return x + (UI.ecEdit ? '' : econForm(s));
}

// ---------- 다음 주 시장 지도 (매주 일요일 저녁 예약 작업이 data/market-map.json 을 새로 써요) ----------
let MAP = null, mapAt = 0;
async function loadMap() {
  if (Date.now() - mapAt < 60e3) return; mapAt = Date.now();
  try {
    const r = await fetch('data/market-map.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json(); if (!j || !Array.isArray(j.events)) return;
    const changed = !MAP || MAP.generated_at !== j.generated_at; MAP = j; if (changed) render();
  } catch (e) { /* 파일이 없거나 오프라인이면 조용히 넘어가요 */ }
}
const mapOn = s => (MAP && MAP.events || []).filter(e => e.date === s);
const mapDirs = () => jcfg('지도방향', {});
const relPills = e => (e.related || []).map(n => `<span class="pill" style="border-color:var(--red);color:var(--red)">보유 ${esc(n)}</span>`).join('');
function mapEventCard(e) {
  const dir = mapDirs()[e.id] || '';
  return `<div class="sec"><div class="row" style="flex-wrap:wrap"><span class="pill">${esc(kindName(e.kind || 'etc'))}</span><span class="grow b">${esc(e.title)}</span>${relPills(e)}</div>
  <div style="background:var(--soft);border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:6px">
  <div class="row"><span class="chip sm y" style="display:inline-flex;align-items:center">한국 시간 ${esc(e.time_kst || '종일')}</span><span class="s12 muted">떠올릴 것</span></div>
  ${(e.lines || []).slice(0, 3).map(l => `<div class="s14" style="line-height:1.45">• ${hl(l)}</div>`).join('')}
  <div class="row" style="padding-top:4px"><span class="label">방향</span><div class="chips">${['유지', '줄이기', '늘리기', '관망'].map(d => chip(dir === d, 'mapDir', d, d, { id: e.id })).join('')}</div></div></div></div>`;
}
function mapCard() {
  if (!MAP || !MAP.events) return '';
  const open = !!UI.mapOpen, t = today();
  let h = `<div class="card"><div class="between"><h2>다음 주 시장 지도</h2><span class="s11 muted">${MAP.week_start ? md(MAP.week_start) + ' ~ ' + md(MAP.week_end || MAP.week_start) : ''}</span></div>`;
  if (MAP.theme) h += `<div class="s14" style="line-height:1.5">${hl(MAP.theme)}</div>`;
  h += MAP.events.map(e => `<button type="button" class="check" data-act="goDate" data-v="${esc(e.date)}" data-th="econ" style="align-items:flex-start"><span class="b" style="width:48px;flex-shrink:0">${e.date >= t ? dday(e.date) : '지남'}</span><span class="grow" style="display:flex;flex-direction:column;gap:2px"><span class="b">${esc(e.title)}</span><span class="s12 muted">${dayLabel(e.date)} · 한국 시간 ${esc(e.time_kst || '종일')}${mapDirs()[e.id] ? ' · ' + esc(mapDirs()[e.id]) : ''}</span></span>${relPills(e)}</button>`).join('');
  if (open) {
    const sec = (title, arr) => arr && arr.length ? `<div class="sec"><div class="s12 muted">${title}</div>${arr.map(x => `<div class="s14" style="line-height:1.5">• ${hl(typeof x === 'string' ? x : `${x.date ? md(x.date) + ' ' : ''}${x.title || ''}${x.note ? ' — ' + x.note : ''}`)}</div>`).join('')}</div>` : '';
    h += sec('지나가도 되는 것', MAP.skip) + sec('분위기', MAP.mood) + sec('스윙 관점 체크', MAP.swing);
    if (MAP.holdings && MAP.holdings.length) h += `<div class="s12 muted">스윙 노트 보유 중: ${esc(MAP.holdings.join(', '))}</div>`;
    if (MAP.sources && MAP.sources.length) h += `<div class="sec"><div class="s12 muted">출처</div>${MAP.sources.map(x => `<a class="s12" style="color:var(--sub);word-break:break-all" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a>`).join('')}</div>`;
  }
  return h + `<div class="row">${B('mapMore', open ? '접기' : '지나가도 되는 것 · 분위기 · 체크 보기', { cls: 'chip sm line' })}<span class="grow"></span><span class="s11 muted">${MAP.generated_at ? String(MAP.generated_at).slice(5, 10).replace('-', '/') + ' 업데이트' : ''}</span></div></div>`;
}

// ---------- 관심종목 ----------
const WSTATE = ['지켜보기', '매수 대기'];
// 매수 타점 가격 + 퍼센트 → 목표가·손절가 자동 계산 (증권사 '감시 주문'처럼)
const numOf = t => { const m = String(t || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
const fmtP = n => !isFinite(n) ? '' : n >= 1000 ? Math.round(n).toLocaleString('ko-KR') : n.toFixed(2);
const pctOf = t => { const m = String(t || '').match(/\(([+-]?\d+(\.\d+)?)%\)/); return m ? m[1].replace('+', '') : ''; };
function pctBlock(w) {
  const [ep, ...rest] = String(w.entry || '').split(' · '), cond = rest.join(' · ');
  const tp = pctOf(w.target), sp = pctOf(w.stop);
  const row = (kind, label, picks, pct, val) => `<div style="display:flex;flex-direction:column;gap:6px;padding:8px 0;border-top:1px solid var(--line2)">
    <div class="row"><span class="s13 b" style="width:70px;flex-shrink:0">${label}</span><input class="input grow" inputmode="decimal" id="w${kind}" value="${esc(String(val || '').replace(/\s*\([^)]*%\)/, ''))}" placeholder="퍼센트를 고르면 자동"></div>
    <div class="chips">${picks.map(p => `<button type="button" class="chip sm line ${String(p) === String(pct) ? 'on' : ''}" data-pct="${p}" data-k="${kind}">${p > 0 ? '+' : ''}${p}%</button>`).join('')}<span class="row" style="gap:4px"><input class="input" inputmode="decimal" id="w${kind}Pct" value="${pct}" placeholder="직접" style="width:64px;height:32px;text-align:center;padding:0 4px"><span class="s13">%</span></span></div></div>`;
  return `<div class="row"><span class="s13 b" style="width:70px;flex-shrink:0">매수 타점</span><input class="input grow" inputmode="decimal" id="wEntry" value="${esc(ep)}" placeholder="가격 (예: 25.4)"></div>
  <div class="row"><span class="s13 muted2" style="width:70px;flex-shrink:0">조건</span><input class="input grow" id="wCond" value="${esc(cond)}" placeholder="예: 20일선 터치하면 (선택)"></div>
  ${row('Target', '목표가', [5, 10, 15, 20, 30], tp, w.target)}${row('Stop', '손절가', [-3, -5, -7, -10, -15], sp, w.stop)}
  <div class="s11 muted">매수 타점 가격을 적고 %를 누르면 금액이 계산돼요</div>`;
}
function wCalc(kind) {
  const e = numOf(readVal('#wEntry')), p = parseFloat(readVal(`#w${kind}Pct`)), out = document.getElementById('w' + kind);
  if (out && isFinite(e) && isFinite(p)) out.value = fmtP(e * (1 + p / 100));
}
document.addEventListener('click', ev => {
  const c = ev.target.closest('[data-pct]'); if (!c) return;
  const k = c.dataset.k, i = document.getElementById(`w${k}Pct`); if (!i) return;
  i.value = c.dataset.pct; c.parentElement.querySelectorAll('[data-pct]').forEach(x => x.classList.toggle('on', x === c)); wCalc(k);
});
document.addEventListener('input', ev => {
  const id = ev.target.id;
  if (id === 'wEntry') { wCalc('Target'); wCalc('Stop'); }
  if (id === 'wTargetPct') wCalc('Target'); if (id === 'wStopPct') wCalc('Stop');
});
const withPct = (kind) => { const v = readVal('#w' + kind).trim(), p = readVal(`#w${kind}Pct`).trim(); if (!v) return ''; return p && isFinite(parseFloat(p)) ? `${v} (${parseFloat(p) > 0 ? '+' : ''}${parseFloat(p)}%)` : v; };

function watchForm(w) {
  const f = (id, label, v, ph, type) => `<div class="row"><span class="s13 muted2" style="width:70px;flex-shrink:0">${label}</span><input class="input grow" ${type ? `type="${type}"` : ''} id="${id}" value="${esc(v || '')}" placeholder="${ph}"></div>`;
  const st = UI.wState || w.state || '지켜보기';
  return `<div style="background:var(--soft);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:8px">
  ${f('wName', '종목', w.name, '예: SOXL')}
  <div class="chips">${WSTATE.map(x => chip(st === x, 'wState', x, x)).join('')}</div>
  ${pctBlock(w)}
  ${f('wWhy', '관심 이유', w.why, '왜 보고 있나 · 한 줄')}${f('wEvent', '볼 것', w.event, '예: 12/10 CPI, 실적 발표')}${f('wCheck', '다시 볼 날', w.check, '', 'date')}
  ${f('wMemo', '메모', w.memo, '차트 모양, 뉴스 등')}
  <div class="row"><button type="button" class="btn grow" data-act="wSave" data-id="${w.id || ''}">저장</button>${B('wCancel', '닫기')}</div></div>`;
}
function vWatch() {
  const t = today(), list = S.watch.filter(w => w.state !== '보유로 옮김').sort((a, b) => (a.check || '9').localeCompare(b.check || '9'));
  let h = `<div class="card"><div class="between"><h2>관심종목</h2>${UI.wEdit === 'new' ? '' : B('wNew', '+ 종목 추가', { cls: 'chip sm y' })}</div>${UI.wEdit === 'new' ? watchForm({}) : ''}`;
  h += list.map(w => {
    const due = w.check && w.check <= t, open = UI.wOpen === w.id;
    let x = `<div class="sec"><button type="button" class="check" data-act="wOpen" data-id="${w.id}" style="align-items:flex-start"><span class="grow" style="display:flex;flex-direction:column;gap:3px"><span class="row" style="gap:6px"><span class="b" style="font-size:16px">${esc(w.name)}</span><span class="pill" style="${w.state === '매수 대기' ? 'background:var(--yellow);border-color:transparent' : ''}">${esc(w.state || '지켜보기')}</span>${due ? '<span class="s12 b" style="color:var(--red)">오늘 확인</span>' : ''}</span><span class="s13 muted2">타점 <b style="color:var(--ink)">${esc(w.entry || '—')}</b> · 목표 <b style="color:var(--ink)">${esc(w.target || '—')}</b></span></span><span class="s13 muted2">${open ? '▴' : '▾'}</span></button>`;
    if (open && UI.wEdit === w.id) x += watchForm(w);
    else if (open) x += `<div style="background:var(--soft);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.5">${[['손절가', w.stop], ['관심 이유', w.why], ['볼 것', w.event], ['다시 볼 날', w.check ? dayLabel(w.check) + ' · ' + dday(w.check) : ''], ['메모', w.memo], ['추가한 날', w.at ? md(w.at) : '']].filter(r => r[1]).map(([k, v]) => `<div class="row" style="align-items:flex-start"><span class="s13 muted2" style="width:70px;flex-shrink:0">${k}</span><span class="grow">${esc(v)}</span></div>`).join('')}<div class="chips" style="padding-top:4px">${B('wEditOpen', '고치기', { id: w.id, cls: 'chip sm line' })}${B('wBuy', '샀어요 → 보유로', { id: w.id, cls: 'chip sm y' })}${B('wDel', '빼기', { id: w.id, cls: 'chip sm line' })}</div></div>`;
    return x + '</div>';
  }).join('') || (UI.wEdit === 'new' ? '' : '<div class="s13 muted">관심 있는 종목을 적어 두면 다시 볼 날에 달력에 떠요</div>');
  return h + `<div class="s11 muted">다시 볼 날이 가까운 순 · 누르면 자세히</div></div>`;
}

// ================= 채널 =================
// 영상 하나 = 업로드 행 하나. 촬영날과 업로드날을 따로 가져요.
//  · 식단 메뉴에서 만든 계획: id 가 'm:<메뉴 id>' → 촬영날 = 그 메뉴 날짜, 찍었는지 = 메뉴의 '촬 ✓'
//  · 채널에서 따로 만든 계획: 촬영날은 설정 '촬영일' {id: 날짜} 에 (시트 열을 바꾸지 않으려고)
//  · 예전 기록: 촬영날 = 업로드날
//  u.date = 업로드날 ('' = 아직 안 정함)
const STEPS = ['재료 준비', '촬영', '편집', '업로드'];
const shootMap = () => jcfg('촬영일', {});
const linkedMeal = u => u.id.startsWith('m:') ? S.meals.find(m => m.id === u.id.slice(2)) || null : null;
const shootOf = u => { const m = linkedMeal(u); if (m) return m.date; return shootMap()[u.id] || u.date || ''; };
const mealPlan = m => S.uploads.find(u => u.id === 'm:' + m.id);
const shotOn = s => mealsOn(s).some(m => m.shot);
const allBought = s => { const b = S.buys.filter(x => x.date === s); return b.length > 0 && b.every(x => x.got); };
const isShot = u => { const m = linkedMeal(u); return (u.steps || '')[1] === 'Y' || (m ? !!m.shot : (!u.id.startsWith('m:') && shotOn(shootOf(u)))); };
const stepOn = (u, j) => (u.steps || '')[j] === 'Y' || (j === 1 && isShot(u)) || (j === 0 && (allBought(shootOf(u)) || isShot(u)));
const stepCount = u => STEPS.filter((_, j) => stepOn(u, j)).length;
const titleOf = u => u.title || (linkedMeal(u) || {}).name || mealsOn(shootOf(u), '저녁').map(m => m.name).join(' · ') || '제목 없음';
const SALAD = px => `<img src="icons/salad.png" alt="샐러드" style="width:${px}px;height:${px}px;vertical-align:-2px;margin-right:1px">`;
const CAM = (px, extra = '') => `<img src="icons/cam.png" alt="촬영" style="width:${px}px;height:${px}px;vertical-align:middle;${extra}">`;
const ICONIMG = h => `<img src="icons/gungsang.png" alt="궁상" style="height:${h}px;width:auto${cfg('다크모드', '') === 'Y' ? ';filter:invert(1)' : ''}">`;
function stepBar(u, w = '100%', hgt = 5) { return `<span style="display:flex;gap:3px;width:${w}">${STEPS.map((_, j) => `<span style="flex:1;height:${hgt}px;border-radius:3px;background:${stepOn(u, j) ? '#E0A93E' : 'var(--line2)'}"></span>`).join('')}</span>`; }
// 계획을 지워도 되는지 (진행이 없을 때만)
const blankPlan = u => !/Y/.test((u.steps || '').slice(2)) && !u.date && (!u.cuts || u.cuts === '[]') && !u.edit && !u.memo && !u.views;
function newPlan(id, shoot, upload, title) {
  const u = { id, date: upload || '', title: title || '', steps: 'NNNN', views: '', memo: '', cuts: '[]', edit: '' };
  if (!id.startsWith('m:')) { const sm = shootMap(); sm[id] = shoot; setJ('촬영일', sm); }
  put('uploads', u); return u;
}
// 메뉴가 사라지거나 '촬영용'을 끌 때: 진행이 없으면 계획도 지우고, 있으면 채널 계획으로 남겨요
function dropMealPlan(m) {
  const u = mealPlan(m); if (!u) return;
  if (blankPlan(u)) { del('uploads', u.id); return; }
  del('uploads', u.id); newPlan(uid(), m.date, u.date, u.title || m.name).steps = u.steps;
  const k = S.uploads[S.uploads.length - 1]; Object.assign(k, { cuts: u.cuts, edit: u.edit, memo: u.memo, views: u.views, steps: u.steps }); put('uploads', k);
  toast('채널에서 진행 중이라 계획은 채널에 남겨 뒀어요');
}
function planCard(u) {
  const n = stepCount(u), sh = shootOf(u), lm = linkedMeal(u);
  const when = u.date && u.date !== sh ? `${md(sh)} 촬영 → ${md(u.date)} 업로드` : u.date ? `${dayLabel(u.date)} 촬영·업로드` : `${dayLabel(sh)} 촬영`;
  const upRow = UI.upPick === u.id
    ? `<div class="row"><span class="s13 muted2" style="width:52px">업로드</span><input class="input" type="date" id="upPickDate" value="${u.date || addDays(sh, 2)}" style="width:150px" aria-label="업로드 날">${B('upDateSet', '넣기', { id: u.id, cls: 'btn' })}${u.date ? B('upDateClear', '빼기', { id: u.id }) : ''}</div>`
    : `<div class="row"><span class="s13 muted2" style="width:52px">업로드</span>${u.date ? B('upPickOpen', `${dayLabel(u.date)} · 바꾸기`, { id: u.id, cls: 'chip sm line' }) : `${B('upPickOpen', '업로드 날 정하기', { id: u.id, cls: 'chip sm y' })}<span class="s12 muted">나중에 골라도 돼요</span>`}</div>`;
  return `<div class="sec"><div class="between"><div><div class="s12 muted"><b style="color:var(--ink)">${when}</b>${lm ? ' · 식단에서 자동' : ''}</div><div class="b" style="font-size:16px">${esc(titleOf(u))}</div></div><span class="pill" style="${n === 4 ? 'background:var(--yellow);border-color:transparent' : n ? 'background:var(--dark);color:var(--card);border-color:var(--dark)' : ''}">${n === 4 ? '업로드 완료' : n ? n + ' / 4' : '시작 전'}</span></div>
  ${n < 4 ? upRow : ''}<div class="chips">${STEPS.map((l, j) => B('upStep', (stepOn(u, j) ? '✓ ' : '') + l, { id: u.id, v: j, cls: `chip sm ${stepOn(u, j) ? 'on' : 'line'}` })).join('')}${B('upDel', '빼기', { id: u.id, cls: 'chip sm line' })}</div></div>`;
}
function vChannel() {
  const tab = UI.chTab || 'week', t = today();
  let h = `<div class="row" style="padding:8px 4px 0;align-items:flex-end"><h1 style="padding:0">Channel</h1>${ICONIMG(30)}</div>${tabsRow([['week', '이번 주'], ['plan', '기획'], ['idea', '아이디어'], ['done', '올린 영상']], tab, 'chTab')}`;
  const key = u => shootOf(u) || u.date || '9';
  const up = S.uploads.slice().sort((a, b) => key(a).localeCompare(key(b)));
  if (tab === 'week') {
    const mon = mondayOf(t), wk = up.filter(u => u.date >= mon && u.date <= addDays(mon, 6)), mo = up.filter(u => (u.date || '').slice(0, 7) === t.slice(0, 7) && stepCount(u) === 4);
    h += `<div class="chips" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr))">${[['이번 주 업로드', `${wk.filter(u => stepCount(u) === 4).length} / ${wk.length}`], ['이번 달 완료', mo.length], ['아이디어', S.ideas.filter(i => !i.date).length]].map(([k, v]) => `<div class="card" style="padding:12px;border-radius:20px;gap:2px"><div class="s11 muted">${k}</div><div style="font-size:22px;font-weight:600">${v}</div></div>`).join('')}</div>`;
    const waitUp = up.filter(u => isShot(u) && stepCount(u) < 4), waitShot = up.filter(u => !isShot(u) && stepCount(u) < 4);
    h += `<div class="card"><div class="between"><h2>업로드 전</h2><span class="s11 muted">${waitUp.length}개</span></div>${waitUp.map(planCard).join('') || '<div class="s13 muted">밀린 편집이 없어요</div>'}</div>`;
    h += `<div class="card"><div class="between"><h2>촬영 전</h2><span class="s11 muted">${waitShot.length}개</span></div>${waitShot.map(planCard).join('') || `<div class="s13 muted">식단에서 메뉴를 넣을 때 ${CAM(14)} 촬영용을 누르면 여기 생겨요</div>`}</div>`;
    h += `<div class="card"><h2>촬영 계획 추가 <span class="s12 muted" style="font-weight:400">식단 말고 따로 넣을 때</span></h2><div class="row"><span class="s13 muted2" style="width:52px">촬영날</span><input class="input" type="date" id="upShoot" value="${t}" style="width:150px" aria-label="촬영날"></div><div class="row"><span class="s13 muted2" style="width:52px">업로드</span><input class="input" type="date" id="upDate" style="width:150px" aria-label="업로드 날 (비워도 돼요)"><span class="s11 muted">비워 두면 나중에</span></div><div class="row"><input class="input grow" id="upTitle" placeholder="메뉴 (적으면 그날 식단에도 들어가요)"><button type="button" class="btn" data-act="upAdd">추가</button></div></div>`;
  } else if (tab === 'plan') {
    const list = up.filter(u => key(u) >= addDays(t, -7) || stepCount(u) < 4);
    const cur = list.find(u => u.id === UI.chVid) || list.find(u => key(u) >= t) || list[0];
    if (!cur) return h + `<div class="card"><div class="s13 muted">먼저 촬영 계획을 넣어요 (식단의 ${CAM(14)} 촬영용, 또는 이번 주 탭)</div></div>`;
    let cuts = []; try { cuts = JSON.parse(cur.cuts || '[]'); } catch (e) {}
    const shot = UI.chShot || '항공샷';
    h += `<div class="chips">${list.map(u => `<button type="button" class="chip sm ${u.id === cur.id ? 'y' : 'line'}" style="${u.id === cur.id ? 'font-weight:600' : ''}" data-act="chVid" data-v="${u.id}">${md(key(u))} ${esc(titleOf(u).slice(0, 8))}</button>`).join('')}</div>`;
    h += `<div class="card"><div class="between"><h2>스토리보드</h2><span class="s11 muted">컷 ${cuts.length}개</span></div>${cuts.map((c, j) => `<div class="sec"><div class="row" style="align-items:flex-start"><span style="width:26px;height:26px;border-radius:13px;background:var(--dark);color:var(--card);font-size:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0">${j + 1}</span><div class="grow"><span class="pill" style="background:var(--yellow);border-color:transparent">${esc(c[0])}</span><div style="margin-top:4px">${esc(c[1])}</div>${c[2] ? `<div class="s12 muted2">자막 · ${esc(c[2])}</div>` : ''}</div>${B('cutDel', '빼기', { id: cur.id, j })}</div></div>`).join('')}
    <div style="background:var(--soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px"><div class="s12 muted2">컷 추가 · 구도 고르고 내용 적기</div><div class="chips">${['항공샷', '손 클로즈업', '클로즈업', '측면', '타임랩스'].map(x => chip(shot === x, 'chShot', x, x)).join('')}</div><input class="input" id="cutWhat" placeholder="예: 완성된 상 위에서 젓가락 들기"><input class="input" id="cutCap" placeholder="자막 (선택)"><button type="button" class="btn" data-act="cutAdd" data-id="${cur.id}">추가</button></div></div>
    <div class="card"><h2>편집 메모</h2><textarea class="input" id="editMemo" rows="4" style="height:auto;padding:10px 12px;line-height:1.5" placeholder="길이, BGM, 썸네일 문구, 자막 톤…">${esc(cur.edit || '')}</textarea><button type="button" class="btn" data-act="editSave" data-id="${cur.id}">저장</button></div>`;
  } else if (tab === 'idea') {
    h += `<div class="card"><div class="between"><h2>아이디어</h2><span class="s11 muted">떠오르면 바로 적기</span></div><div class="row"><input class="input grow" id="ideaText" placeholder="예: 만원으로 이틀 저녁"><button type="button" class="btn" data-act="ideaAdd">추가</button></div>`;
    h += S.ideas.map(i => `<div class="sec"><div class="row"><div class="grow"><div>${esc(i.title)}</div><div class="s12 muted">${i.date ? md(i.date) + ' 촬영 계획에 들어감' : ''}</div></div>${i.date ? B('ideaUn', '빼기', { id: i.id }) : B('ideaOpen', UI.idPick === i.id ? '닫기' : '달력에 넣기', { id: i.id, cls: 'chip sm y' })}${B('ideaDel', '×', { id: i.id, aria: '아이디어 지우기' })}</div>${UI.idPick === i.id ? `<div class="row"><span class="s12 muted2">언제 찍을까요?</span><input class="input" type="date" id="ideaDate" value="${today()}" style="width:150px"><button type="button" class="btn" data-act="ideaPut" data-id="${i.id}">넣기</button></div>` : ''}</div>`).join('');
    h += '</div>';
  } else {
    const done = up.filter(u => stepCount(u) === 4).sort((a, b) => key(b).localeCompare(key(a)));
    h += `<div class="card"><div class="between"><h2>올린 영상</h2><span class="s11 muted">${done.length}개</span></div>${done.map(u => `<div class="sec"><div class="row"><span class="s12 muted" style="width:40px">${md(u.date || key(u))}</span><div class="grow"><div>${esc(titleOf(u))}</div><div class="s12 muted">${u.views || u.memo ? `조회수 ${esc(u.views || '—')} · ${esc(u.memo || '')}` : '아직 메모 없음'}</div></div>${B('upMemoOpen', UI.upMemo === u.id ? '닫기' : (u.views || u.memo ? '고치기' : '메모 추가'), { id: u.id })}</div>${UI.upMemo === u.id ? `<div class="row"><input class="input" id="upViews" inputmode="numeric" placeholder="조회수" value="${esc(u.views)}" style="width:90px"><input class="input grow" id="upMemoT" placeholder="한 줄 메모 (반응, 배운 점)" value="${esc(u.memo)}"><button type="button" class="btn" data-act="upMemoSave" data-id="${u.id}">저장</button></div>` : ''}</div>`).join('') || '<div class="s13 muted">아직 없어요</div>'}</div>`;
  }
  return h;
}
const shootsOn = s => S.uploads.filter(u => shootOf(u) === s);
const postsOn = s => S.uploads.filter(u => u.date === s);
function chCell(s, inM) {
  if (!inM) return { bg: '', html: '' };
  const sh = shootsOn(s).filter(u => u.date !== s), po = postsOn(s);
  let html = '';
  if (sh.length) html += `${CAM(20, 'display:block;margin:1px auto 0')}<span class="tt" style="font-size:10px;font-weight:700;line-height:1.2">촬영</span><span class="tt" style="font-size:9px;color:var(--sub);line-height:1.2">${esc(sh.map(titleOf).join(' · ').slice(0, 12))}</span>`;
  if (po.length) html += ICONIMG(18) + (po.some(u => stepCount(u) < 4) ? stepBar(po.find(u => stepCount(u) < 4), '80%', 4) : '');
  return { bg: po.length && po.every(u => stepCount(u) === 4) ? 'var(--yellow)' : '', html };
}
function chPanel(s) {
  const list = S.uploads.filter(u => shootOf(u) === s || u.date === s);
  let x = list.map(u => {
    const sh = shootOf(u), tag = sh === s && u.date === s ? '촬영·업로드날' : sh === s ? `${CAM(16)} 촬영날` : '업로드날';
    return `<div class="sec"><div class="between"><span class="s12 muted">${tag}${linkedMeal(u) ? ' · 식단에서 자동' : ''}</span>${B('upDel', '빼기', { id: u.id })}</div><div class="b" style="font-size:16px">${esc(titleOf(u))}</div>${STEPS.map((l, j) => `<button type="button" class="check mk ${stepOn(u, j) ? 'on' : ''}" data-act="upStep" data-id="${u.id}" data-v="${j}"><span class="box">${stepOn(u, j) ? '✓' : ''}</span><span class="t grow">${l}</span></button>`).join('')}${stepCount(u) < 4 ? `<div class="row"><span class="s13 muted2">업로드</span>${UI.upPick === u.id ? `<input class="input" type="date" id="upPickDate" value="${u.date || addDays(sh, 2)}" style="width:150px">${B('upDateSet', '넣기', { id: u.id, cls: 'btn' })}` : B('upPickOpen', u.date ? `${dayLabel(u.date)} · 바꾸기` : '업로드 날 정하기', { id: u.id, cls: `chip sm ${u.date ? 'line' : 'y'}` })}</div>` : ''}</div>`;
  }).join('');
  const buys = S.buys.filter(b => b.date === s);
  if (shootsOn(s).length) x += `<div class="sec"><div class="s12 muted">재료 준비 · 다 사면 자동 체크</div>${buyRows(buys) || '<div class="s13 muted">식단에 메뉴를 넣으면 재료가 여기 모여요</div>'}</div>`;
  return x + `<div class="sec">${B('upAddDay', '이날 촬영 계획 추가', { v: s, cls: 'chip sm y' })}</div>`;
}

// ================= 달력 테마 연결 =================
function themeCell(th, s, inM) { return ({ meal: mealCell, econ: econCell, ex: exCell, ch: chCell, health: healthCell }[th] || (() => ({ bg: '', html: '' })))(s, inM); }
function themePanel(th, s) {
  const d = parse(s), hol = holidayOn(s);
  const body = ({ meal: mealPanel, econ: econPanel, ex: exPanel, ch: chPanel, health: healthPanel }[th] || (() => ''))(s);
  const evs = eventsOn(s).filter(e => !isBday(e));
  const evLine = evs.length ? `<div class="row" style="flex-wrap:wrap;gap:6px"><span class="s12 muted">일정</span>${evs.map(e => `<button type="button" class="chip sm line" data-act="pickTheme" data-v="plan">${e.time ? esc(e.time) + ' ' : ''}${esc(e.title)}</button>`).join('')}</div>` : '';
  return `<div class="card"><div class="between"><h2>${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일</h2><span class="s11 muted">각 탭과 연동</span></div>${evLine}${hol ? `<div class="row"><span class="pill" style="color:var(--red);border-color:var(--red)">공휴일</span><span class="s14">${esc(hol)}</span></div>` : ''}${body}</div>`;
}
function themeLegend(th) {
  const L = { meal: [['var(--yellow)', '만든 날 (굵은 글씨)'], ['', `${SALAD(14)} = 서방 샐러드`], ['', `${CAM(14)} = 촬영용 · 촬 도장 = 찍음`]], econ: [['var(--yellow)', '매매한 날'], ['', '완 = 기록 완료']], ex: [['var(--yellow)', '운동한 날 (굵은 글씨)'], ['', `${wxImg('rain', 14)}${wxImg('snow', 14)} = 운동 시간에 비·눈`]], ch: [['', `${CAM(14)} = 촬영날`], ['#E0A93E', '궁상 + 막대 = 업로드날'], ['var(--yellow)', '업로드 완료']], health: [['var(--red)', '빨간 숫자 = 기준 넘음'], ['', '위 혈압 · 아래 공복혈당']] }[th] || [];
  return L.map(([c, t]) => `<span>${c ? `<i style="background:${c}"></i>` : ''}${t}</span>`).join('') + `<span><i style="background:var(--ink);border-radius:5px"></i>일정 있는 날</span>`;
}
function allDots(s) {
  const c = [];
  if (S.econ.some(e => e.date === s) || tradesOn(s).length) c.push('var(--red)');
  if (S.uploads.some(u => u.date === s || shootOf(u) === s)) c.push('#F5B83D');
  if (memosOn(s).length) c.push('var(--sub)');
  return c.length ? `<span class="dots">${c.map(x => `<i style="background:${x}"></i>`).join('')}</span>` : '';
}
function allLegend() { return `<span><i style="background:var(--red);border-radius:5px"></i>경제</span><span><i style="background:#F5B83D;border-radius:5px"></i>채널</span><span><i style="background:var(--sub);border-radius:5px"></i>메모</span>`; }

// ---------- 생일: 일정 탭이 아닌 달력에도 🎂 로 간단히 ----------
const isBday = e => /생일/.test(e.title || '');
function bdayMark(s, inM) {
  if (!inM) return '';
  const b = eventsOn(s).filter(e => /생일/.test(e.title));
  return b.length ? `<img src="icons/bday-cake.png" alt="${esc(b.map(e => e.title).join(', '))}" style="width:20px;height:20px;display:block;margin:1px auto 0">` : '';
}
function dinnerChip(s) {
  const din = mealsOn(s, '저녁');
  return `<button type="button" class="chip ${din.length ? 'y' : ''}" data-act="calTheme" data-v="meal">${din.length ? '저녁 · ' + esc(din.map(m => m.name).join(' · ')) : '저녁 메뉴 정하기'} ›</button>`;
}

// ---------- 달력 '전체' 탭: 무엇을 넣을지 고르면 그 탭으로 ----------
function addChooser(s) {
  const L = [['plan', '일정'], ['meal', '식단'], ['econ', '경제'], ['ex', '운동'], ['ch', '채널'], ['health', '건강']];
  let h = `<div class="sec"><div class="s12 muted">이날 무엇을 넣을까요? · 고르면 그 탭으로 넘어가요</div><div class="chips">${L.map(([k, l]) => `<button type="button" class="chip sm y" data-act="pickTheme" data-v="${k}">+ ${l}</button>`).join('')}<button type="button" class="chip sm ${UI.memoDay === s ? 'on' : 'y'}" data-act="memoDayOpen" data-v="${s}">+ 메모</button></div>`;
  if (UI.memoDay === s) h += `<div class="row"><input class="input grow" id="memoDayText" placeholder="이날 할 일 (메모 탭에도 들어가요)"><button type="button" class="btn" data-act="memoDayAdd" data-v="${s}">추가</button></div>`;
  return h + '</div>';
}

// ---------- 오늘 화면 · 설정에 붙는 것 ----------
function todayExtra(s) {
  let x = memoSection(s);
  const din = mealsOn(s, '저녁'), sal = mealsOn(s, '아점')[0], u = S.uploads.find(v => v.date === s || shootOf(v) === s), ec = S.econ.filter(e => e.date === s), tr = tradesOn(s).filter(t => !t.logged);
  const bits = [];
  if (sal) bits.push(`샐러드 ${esc(sal.name)}`);
  if (u) bits.push(shootOf(u) === s && !isShot(u) ? `${CAM(16)} 촬영 ${esc(titleOf(u))}` : `업로드 ${stepCount(u)}/4`); ec.forEach(e => bits.push(esc(e.title))); if (tr.length) bits.push(`<b>매매일지 기록 전 ${tr.length}건</b>`);
  if (bits.length) x = `<div class="sec"><div class="s12 muted">식단·채널·경제</div><div class="s14" style="line-height:1.6">${bits.join(' · ')}</div></div>` + x;
  return x;
}
function settingsExtra() {
  const L = hLimits();
  const inp = (k, v, label) => `<div class="row"><span class="s14 grow">${label}</span><input class="input" inputmode="numeric" id="lim_${k}" value="${v}" style="width:84px;text-align:center"></div>`;
  return `<div class="card"><div class="between"><h2>건강 기준</h2><span class="s11 muted">병원에서 들은 숫자로</span></div>${inp('s', L.s, '혈압 수축기')}${inp('di', L.di, '혈압 이완기')}${inp('f', L.f, '공복 혈당')}${inp('p', L.p, '식후 혈당')}<button type="button" class="btn" data-act="limSave">저장</button></div>
  <div class="card"><h2>내보내기</h2><div class="row">${B('hCsv', '혈압·혈당 수첩', { cls: 'chip sm line' })}${B('trCsv', '매매일지', { cls: 'chip sm line' })}</div><div class="s12 muted">엑셀로 열 수 있는 파일(CSV)로 저장돼요</div></div>`;
}

// ---------- actions for these tabs ----------
const ACT2 = {
  // 식단
  mTab: v => { UI.mTab = v; }, mGoSide: () => { UI.view = 'meals'; UI.mTab = 'side'; window.scrollTo(0, 0); }, mWeek: v => { UI.mWeek = addDays(UI.mWeek || mondayOf(today()), Number(v)); },
  mAddOpen: v => { UI.mAdd = UI.mAdd === v ? null : v; }, mAddClose: () => { UI.mAdd = null; }, mSlot: v => { UI.mSlot = v; },
  mAdd: v => { const n = readVal('#mName'); if (!n.trim()) { toast('메뉴를 적어주세요'); return; } const m = addMeal(v, UI.mSlot || '저녁', n, readVal('#mIngs')); if (m && UI.mShootNew) newPlan('m:' + m.id, v, '', ''); UI.mAdd = null; toast(UI.mShootNew ? '추가했어요 · 채널 촬영 계획에도 넣었어요' : '추가했어요 · 재료는 구매 리스트로'); UI.mShootNew = false; },
  mShootNew: () => { UI.mShootNew = !UI.mShootNew; },
  mMade: (v, el) => { const m = S.meals.find(x => x.id === el.dataset.id); if (!m) return; m.made = !m.made; put('meals', m);
    if (m.made && m.slot === '밑반찬') { const x = S.sides.find(y => y.name === m.name) || { id: uid(), name: m.name }; Object.assign(x, { madeOn: m.date, level: 0 }); put('sides', x); toast('밑반찬 목록에도 넣었어요'); } },
  mShot: (v, el) => { // 촬 → 촬(촬영용) → 촬 ✓(찍음) → 처음으로
    const m = S.meals.find(x => x.id === el.dataset.id); if (!m) return;
    if (m.shot) { m.shot = false; put('meals', m); dropMealPlan(m); toast('촬영 표시를 뺐어요'); }
    else if (mealPlan(m)) { m.shot = true; put('meals', m); toast('찍었어요 · 채널에 재료 준비·촬영 체크'); }
    else { newPlan('m:' + m.id, m.date, '', ''); toast('촬영용 · 채널 촬영 계획에 넣었어요'); } },
  mDel: (v, el) => { const m = S.meals.find(x => x.id === el.dataset.id); if (m) removeMeal(m); },
  mFav: v => { const t = today(), ex = mealsOn(t, '저녁').find(m => m.name === v); if (ex) removeMeal(ex); else addMeal(t, '저녁', v); },
  mFavOn: (v, el) => addMeal(el.dataset.id, '저녁', v),
  mSalOpen: v => { UI.mSalad = UI.mSalad === v ? null : v; }, mSalPick: (v, el) => { setSalad(el.dataset.id, v); UI.mSalad = null; },
  salAdd: v => { const key = v === 'p' ? '단백질' : '채소', val = readVal(v === 'p' ? '#salP' : '#salV').trim(); if (!val) return; setJ(key, (v === 'p' ? proteins() : vegs()).concat([val])); },
  salDel: (v, el) => { const key = v === 'p' ? '단백질' : '채소', l = (v === 'p' ? proteins() : vegs()).slice(); l.splice(Number(el.dataset.j), 1); setJ(key, l); },
  sideAdd: () => { const n = readVal('#sideName').trim(); if (n) put('sides', { id: uid(), name: n, madeOn: today(), level: 0 }); },
  sideLv: (v, el) => { const x = S.sides.find(y => y.id === el.dataset.id); if (x) { x.level = ((x.level || 0) + 1) % 3; if (x.level === 0) x.madeOn = today(); put('sides', x); } },
  sideBuy: (v, el) => { const x = S.sides.find(y => y.id === el.dataset.id); if (x) { addBuys('', [x.name + ' 재료'], x.name); UI.view = 'meals'; UI.mTab = 'buy'; toast('구매 리스트에 넣었어요 · 재료 이름은 고쳐도 돼요'); } },
  sideDel: (v, el) => del('sides', el.dataset.id),
  buyAdd: v => { const n = readVal('#buyName').trim(); if (!n) return; const id = uid(); put('buys', { id, name: n, date: v || '', from: '직접', got: false }); if (!v && (UI.bNewG || 'now') !== 'now') { const m = bMeta(); m[id] = { g: UI.bNewG, o: 999 }; setJ('구매정리', m); } },
  bEditMode: () => { UI.bEdit = !UI.bEdit; }, bNewG: v => { UI.bNewG = v; },
  bGroup: (v, el) => { const m = bMeta(); m[el.dataset.id] = { g: v, o: 999 }; setJ('구매정리', m); },
  bMove: (v, el) => {
    const m = bMeta(), b = S.buys.find(x => x.id === el.dataset.id); if (!b) return;
    const l = sortBuys(S.buys.filter(x => !x.got && gOf(x, m) === gOf(b, m))), i = l.indexOf(b), j = i + Number(v);
    if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]];
    l.forEach((x, k) => { m[x.id] = { g: gOf(x, m), o: k }; }); setJ('구매정리', m);
  },
  bGot: (v, el) => { const b = S.buys.find(x => x.id === el.dataset.id); if (b) { b.got = !b.got; put('buys', b); } },
  bDel: (v, el) => del('buys', el.dataset.id),
  buyClear: () => S.buys.filter(b => b.got).forEach(b => del('buys', b.id)),
  // 건강
  hSave: v => {
    const s = UI.sel || today(), h = Object.assign({ id: s, s: 0, di: 0, f: 0, p: 0, es: 0, edi: 0 }, hRec(s)), n = id => Number(readVal(id)) || 0;
    if (v === 'am') Object.assign(h, { s: n('#hS'), di: n('#hDi'), f: n('#hF') }); else Object.assign(h, { p: n('#hP'), es: n('#hEs'), edi: n('#hEdi') });
    put('health', h); UI.hEdit = null; toast('저장했어요');
  },
  hEdit: v => { UI.hEdit = v; }, hRange: v => { UI.hRange = Number(v); },
  hCsv: () => downloadCsv('혈압혈당수첩.csv', ['날짜', '아침 수축', '아침 이완', '공복 혈당', '식후 혈당', '저녁 수축', '저녁 이완', '저녁 메뉴'], S.health.slice().sort((a, b) => a.id.localeCompare(b.id)).map(h => [h.id, h.s || '', h.di || '', h.f || '', h.p || '', h.es || '', h.edi || '', mealsOn(h.id, '저녁').map(m => m.name).join(' · ')])),
  limSave: () => { const g = k => Number(readVal('#lim_' + k)) || hLimits()[k]; setJ('건강기준', { s: g('s'), di: g('di'), f: g('f'), p: g('p') }); toast('저장했어요'); },
  hrOpen: v => { UI.hrOpen = UI.hrOpen === v ? null : v; }, hrClose: () => { UI.hrOpen = null; },
  hrSave: v => {
    const r = S.routines.find(x => x.id === v); if (!r) return; const s = today(), k = hKind(r), n = id => Number(readVal(id)) || 0;
    const h = Object.assign({ id: s, s: 0, di: 0, f: 0, p: 0, es: 0, edi: 0 }, hRec(s));
    if (k === 'bpam') Object.assign(h, { s: n('#hrA'), di: n('#hrB') }); else if (k === 'bppm') Object.assign(h, { es: n('#hrA'), edi: n('#hrB') }); else h[k] = n('#hrA');
    put('health', h); if (!isOn(`r:${s}:${v}`)) toggle(`r:${s}:${v}`); UI.hrOpen = null; toast('저장했어요 · 건강 달력에도 들어가요');
  },
  hrUncheck: v => { const k = `r:${today()}:${v}`; if (isOn(k)) toggle(k); UI.hrOpen = null; },
  // 운동
  exPick: (v, el) => { const s = el.dataset.id, l = exList(s); const nl = !v ? [] : l.includes(v) ? l.filter(x => x !== v) : l.concat([v]); put('exdays', { id: s, list: nl.join(' | ') }); },
  exWeekly: (v, el) => { const s = el.dataset.id, w = exWeekly(), d = parse(s).getDay(), f = jcfg('운동요일시작', {}); w[d] = exList(s); f[d] = s; setJ('운동요일', w); setJ('운동요일시작', f); toast(`매주 ${DOW[parse(s).getDay()]}요일에 들어가요`); },
  exKindAdd: v => { const n = readVal('#exNew').trim(); if (!n) return; if (!exKinds().includes(n)) setJ('운동종류', exKinds().concat([n])); put('exdays', { id: v, list: exList(v).concat([n]).join(' | ') }); },
  pickTheme: v => { UI.theme = v; UI.form = null; setTimeout(() => { const c = document.querySelectorAll('#view .card'); const p = c[c.length - 1]; if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); const t = v === 'plan' && document.getElementById('evTitle'); if (t) t.focus({ preventScroll: true }); }, 60); },
  memoDayOpen: v => { UI.memoDay = UI.memoDay === v ? null : v; },
  memoDayAdd: v => { const t = readVal('#memoDayText').trim(); if (!t) return; put('memos', { id: uid(), text: t, proj: '', date: v, done: false, at: today() }); UI.memoDay = null; toast(md(v) + ' 메모를 넣었어요'); },
  // 메모
  memoTab: v => { UI.memoTab = v; },
  memoAdd: () => { const t = readVal('#memoText').trim(); if (!t) return; put('memos', { id: uid(), text: t, proj: '', date: '', done: false, at: today() }); UI.memoTab = 'inbox'; },
  memoOpen: (v, el) => { const cur = UI.memoPick; UI.memoPick = cur && cur.id === el.dataset.id && cur.kind === v ? null : { id: el.dataset.id, kind: v }; },
  memoDate: (v, el) => { const m = S.memos.find(x => x.id === el.dataset.id); if (m) { m.date = v; put('memos', m); UI.memoPick = null; if (v) toast(md(v) + ' 달력에 넣었어요'); } },
  memoDateIn: (v, el) => { const d = readVal('#memoDateIn'); if (d) ACT2.memoDate(d, el); },
  memoProj: (v, el) => { const m = S.memos.find(x => x.id === el.dataset.id); if (m) { m.proj = v; put('memos', m); UI.memoPick = null; } },
  memoDone: (v, el) => { const m = S.memos.find(x => x.id === el.dataset.id); if (m) { m.done = !m.done; put('memos', m); } },
  memoDel: (v, el) => del('memos', el.dataset.id),
  memoFold: v => { UI.memoOpenP = Object.assign({}, UI.memoOpenP); UI.memoOpenP[v] = !UI.memoOpenP[v]; },
  // 경제
  ecTab: v => { UI.ecTab = v; }, ecKind: v => { UI.ecKind = v; }, ecAlert: () => { UI.ecAlert = !(UI.ecAlert != null ? UI.ecAlert : !!(S.econ.find(x => x.id === UI.ecEdit) || {}).alert); },
  ecEditOn: (v, el) => { UI.ecEdit = UI.ecEdit === el.dataset.id ? null : el.dataset.id; UI.ecKind = null; UI.ecAlert = null; },
  ecEditOff: () => { UI.ecEdit = null; UI.ecKind = null; UI.ecAlert = null; },
  ecAdd: (v, el) => { const old = S.econ.find(x => x.id === el.dataset.id); const date = readVal('#ecDate') || v, title = readVal('#ecTitle').trim(); if (!date || !title) { toast('날짜와 내용을 적어주세요'); return; }
    const id = old ? old.id : uid(); put('econ', Object.assign({}, old || { dir: '' }, { id, date, title, kind: UI.ecKind || (old && old.kind) || 'cpi', alert: UI.ecAlert != null ? !!UI.ecAlert : !!(old && old.alert) }));
    const tm = ecTimes(); const tv = readVal('#ecTime'); if (tv) tm[id] = tv; else delete tm[id]; setJ('경제시간', tm); UI.ecEdit = null; UI.ecKind = null; UI.ecAlert = null; syncAlerts(); toast('추가했어요'); },
  ecDel: (v, el) => { unsendAlerts(el.dataset.id); del('econ', el.dataset.id); },
  ecDir: (v, el) => { const e = S.econ.find(x => x.id === el.dataset.id); if (e) { e.dir = e.dir === v ? '' : v; put('econ', e); } },
  wNew: () => { UI.wEdit = 'new'; UI.wState = ''; }, wCancel: () => { UI.wEdit = null; UI.wState = ''; },
  wState: v => { UI.wState = v; },
  wOpen: (v, el) => { UI.wOpen = UI.wOpen === el.dataset.id ? null : el.dataset.id; UI.wEdit = null; },
  wEditOpen: (v, el) => { UI.wEdit = el.dataset.id; UI.wState = ''; },
  wSave: (v, el) => {
    const name = readVal('#wName').trim(); if (!name) { toast('종목을 적어주세요'); return; }
    const old = S.watch.find(x => x.id === el.dataset.id) || { id: uid(), at: today() };
    put('watch', Object.assign(old, { name, state: UI.wState || old.state || '지켜보기', entry: [readVal('#wEntry').trim(), readVal('#wCond').trim()].filter(Boolean).join(' · '), target: withPct('Target'), stop: withPct('Stop'), why: readVal('#wWhy').trim(), event: readVal('#wEvent').trim(), check: readVal('#wCheck'), memo: readVal('#wMemo').trim() }));
    UI.wEdit = null; UI.wState = ''; UI.wOpen = old.id; toast('저장했어요');
  },
  wBuy: (v, el) => { const w = S.watch.find(x => x.id === el.dataset.id); if (!w) return; put('holds', { id: uid(), name: w.name, check: w.check, stop: w.stop, take: w.target }); w.state = '보유로 옮김'; put('watch', w); UI.wOpen = null; UI.ecTab = 'plan'; toast('보유 중으로 옮겼어요 · 매매일지도 적어요'); },
  wDel: (v, el) => del('watch', el.dataset.id),
  wGo: (v, el) => { UI.view = 'econ'; UI.ecTab = 'watch'; UI.wOpen = el.dataset.id; UI.wEdit = null; window.scrollTo(0, 0); },
  mapDir: (v, el) => { const d = mapDirs(); d[el.dataset.id] = d[el.dataset.id] === v ? '' : v; setJ('지도방향', d); },
  mapMore: () => { UI.mapOpen = !UI.mapOpen; },
  holdAdd: () => { const n = readVal('#hdName').trim(); if (!n) return; put('holds', { id: uid(), name: n, check: readVal('#hdCheck'), stop: readVal('#hdStop'), take: readVal('#hdTake') }); },
  holdDel: (v, el) => del('holds', el.dataset.id),
  trSide: v => { UI.trSide = v; },
  trAdd: () => { const n = readVal('#trName').trim(), d = readVal('#trDate') || today(); if (!n) { toast('종목을 적어주세요'); return; } const t = { id: uid(), date: d, side: UI.trSide || '매수', name: n, why: '', plan: '', mood: '', logged: false }; put('trades', t); UI.trEdit = t.id; UI.trMood = ''; },
  trOpen: (v, el) => { UI.trEdit = UI.trEdit === el.dataset.id ? null : el.dataset.id; UI.trMood = ''; },
  trMood: v => { UI.trMood = v; },
  trSave: (v, el) => { const t = S.trades.find(x => x.id === el.dataset.id); if (!t) return; Object.assign(t, { why: readVal('#trWhy').trim(), plan: readVal('#trPlan').trim(), mood: UI.trMood || t.mood, logged: true }); put('trades', t); UI.trEdit = null; toast('기록했어요'); },
  trDel: (v, el) => del('trades', el.dataset.id),
  goLog: (v, el) => { UI.view = 'econ'; UI.ecTab = 'log'; UI.trEdit = el.dataset.id; window.scrollTo(0, 0); },
  trCsv: () => downloadCsv('매매일지.csv', ['날짜', '구분', '종목', '이유', '계획', '기분', '기록'], S.trades.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, t.side, t.name, t.why, t.plan, t.mood, t.logged ? 'Y' : ''])),
  brEdit: (v, el) => { UI.brEdit = el.dataset.id; }, brCancel: () => { UI.brEdit = null; },
  brSave: (v, el) => { put('briefs', { id: el.dataset.id, title: readVal('#brTitle').trim(), lines: readVal('#brLines').split('\n').map(x => x.trim()).filter(Boolean).join('\n') }); UI.brEdit = null; toast('저장했어요'); },
  // 채널
  chTab: v => { UI.chTab = v; }, chVid: v => { UI.chVid = v; }, chShot: v => { UI.chShot = v; },
  upAdd: () => {
    const sh = readVal('#upShoot'), upd = readVal('#upDate'), title = readVal('#upTitle').trim(); if (!sh) { toast('촬영날을 골라주세요'); return; }
    if (title) { // 메뉴를 적으면 그날 식단에도 넣고 서로 연결해요
      const m = mealsOn(sh).find(x => x.name === title) || addMeal(sh, '저녁', title);
      const u = mealPlan(m) || newPlan('m:' + m.id, sh, '', ''); if (upd) { u.date = upd; put('uploads', u); }
      toast(`${md(sh)} 촬영 계획 · 식단에도 넣었어요`); return;
    }
    newPlan(uid(), sh, upd, ''); toast(`${md(sh)} 촬영 계획을 넣었어요`);
  },
  upAddDay: v => { newPlan(uid(), v, '', ''); toast(`${md(v)} 촬영 계획을 넣었어요 · 메뉴는 식단에서`); },
  upPickOpen: (v, el) => { UI.upPick = UI.upPick === el.dataset.id ? null : el.dataset.id; },
  upDateSet: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id), d = readVal('#upPickDate'); if (!u || !d) return; u.date = d; put('uploads', u); UI.upPick = null; toast(`${md(d)} 업로드로 정했어요`); },
  upDateClear: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id); if (!u) return; u.date = ''; put('uploads', u); UI.upPick = null; },
  upStep: (v, el) => {
    const u = S.uploads.find(x => x.id === el.dataset.id); if (!u) return; const j = Number(v), on = stepOn(u, j), st = (u.steps || 'NNNN').padEnd(4, 'N').split('');
    const lm = linkedMeal(u);
    if (j === 1 && lm) { lm.shot = !on; put('meals', lm); st[1] = 'N'; }
    else if (j === 1 && on) { mealsOn(shootOf(u)).filter(m => m.shot && !mealPlan(m)).forEach(m => { m.shot = false; put('meals', m); }); st[1] = 'N'; }
    else { if (j === 1) st[0] = 'Y'; st[j] = on ? 'N' : 'Y'; }
    if (j === 3 && !on && !u.date) u.date = today();
    u.steps = st.join(''); put('uploads', u);
  },
  upDel: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id); if (!u) return; const lm = linkedMeal(u); if (lm && lm.shot) { lm.shot = false; put('meals', lm); } del('uploads', u.id); toast(lm ? '촬영 계획을 뺐어요 · 식단 메뉴는 그대로' : '뺐어요'); },
  cutAdd: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id); const w = readVal('#cutWhat').trim(); if (!u || !w) return; let c = []; try { c = JSON.parse(u.cuts || '[]'); } catch (e) {} c.push([UI.chShot || '항공샷', w, readVal('#cutCap').trim()]); u.cuts = JSON.stringify(c); put('uploads', u); },
  cutDel: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id); if (!u) return; let c = []; try { c = JSON.parse(u.cuts || '[]'); } catch (e) {} c.splice(Number(el.dataset.j), 1); u.cuts = JSON.stringify(c); put('uploads', u); },
  editSave: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id); if (u) { u.edit = readVal('#editMemo'); put('uploads', u); toast('저장했어요'); } },
  ideaAdd: () => { const t = readVal('#ideaText').trim(); if (t) put('ideas', { id: uid(), title: t, memo: '', date: '' }); },
  ideaOpen: (v, el) => { UI.idPick = UI.idPick === el.dataset.id ? null : el.dataset.id; },
  ideaPut: (v, el) => { const i = S.ideas.find(x => x.id === el.dataset.id), d = readVal('#ideaDate'); if (!i || !d) return; i.date = d; put('ideas', i); newPlan('u' + i.id, d, '', i.title); UI.idPick = null; toast(md(d) + ' 촬영 계획에 넣었어요'); },
  ideaUn: (v, el) => { const i = S.ideas.find(x => x.id === el.dataset.id); if (!i) return; i.date = ''; put('ideas', i); if (S.uploads.some(u => u.id === 'u' + i.id)) del('uploads', 'u' + i.id); },
  ideaDel: (v, el) => del('ideas', el.dataset.id),
  upMemoOpen: (v, el) => { UI.upMemo = UI.upMemo === el.dataset.id ? null : el.dataset.id; },
  upMemoSave: (v, el) => { const u = S.uploads.find(x => x.id === el.dataset.id); if (u) { u.views = readVal('#upViews').trim(); u.memo = readVal('#upMemoT').trim(); put('uploads', u); UI.upMemo = null; } },
};
