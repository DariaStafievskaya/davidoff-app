/**
 * Davidoff of Tashkent — сервер приложения для гостей.
 * Живёт внутри Google-таблицы «Davidoff of Tashkent — база приложения».
 * Токен бота хранится в Свойствах скрипта (BOT_TOKEN), в коде его нет.
 */
const TZ = 'Asia/Tashkent';
const SS = SpreadsheetApp.openById('1vdSFJkgO8ozx4eUIKuQEA1XClqGIjquFamnkwW1Q8ug');
const PROPS = PropertiesService.getScriptProperties();

// ---------- таблица ----------
function rows_(name) {
  const sh = SS.getSheetByName(name);
  const v = sh.getDataRange().getDisplayValues();
  const h = v.shift();
  return v.map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j]); return o; })
          .filter(o => String(o[h[0]]).trim() !== '');
}
function head_(name) { return SS.getSheetByName(name).getRange(1, 1, 1, SS.getSheetByName(name).getLastColumn()).getValues()[0]; }
function append_(name, obj) {
  const h = head_(name), sh = SS.getSheetByName(name);
  const row = h.map(k => obj[k] === undefined ? '' : obj[k]);
  sh.appendRow(row);
  const r = sh.getLastRow();
  sh.getRange(r, 1, 1, h.length).setNumberFormat('@').setValues([row.map(String)]);
  return r;
}
function set_(name, rowNum, obj) {
  const h = head_(name), sh = SS.getSheetByName(name);
  Object.keys(obj).forEach(k => { const c = h.indexOf(k); if (c >= 0) sh.getRange(rowNum, c + 1).setNumberFormat('@').setValue(String(obj[k])); });
}
function settings_() {
  const o = {}; rows_('Настройки').forEach(r => o[r['Параметр']] = r['Значение']); return o;
}
function now_(f) { return Utilities.formatDate(new Date(), TZ, f || 'yyyy-MM-dd HH:mm'); }
function today_(off) { return Utilities.formatDate(new Date(Date.now() + (off || 0) * 864e5), TZ, 'yyyy-MM-dd'); }
function id_(p) { return p + Utilities.formatDate(new Date(), TZ, 'MMdd') + '-' + Math.floor(Math.random() * 9000 + 1000); }
function num_(x) { return Number(String(x).replace(/[^\d.]/g, '')) || 0; }
function yes_(x) { return String(x).trim().toLowerCase() !== 'нет'; }

// ---------- Telegram ----------
function token_() { const t = PROPS.getProperty('BOT_TOKEN'); if (!t) throw new Error('Нет BOT_TOKEN в свойствах скрипта'); return t; }
function tg_(method, payload) {
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + token_() + '/' + method,
    { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload || {}), muteHttpExceptions: true });
  try { return JSON.parse(r.getContentText()); } catch (e) { return { ok: false }; }
}
function staffChat_(text, buttons) {
  const s = settings_();
  const p = { chat_id: s['Рабочий чат ID'], text: text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (s['Рабочий чат тема']) p.message_thread_id = Number(s['Рабочий чат тема']);
  if (buttons) p.reply_markup = { inline_keyboard: buttons };
  return tg_('sendMessage', p);
}
function toGuest_(tgId, text, appHash, btn) {
  if (!tgId || String(tgId).indexOf('—') === 0) return;
  const p = { chat_id: tgId, text: text, parse_mode: 'HTML' };
  const url = settings_()['Адрес приложения'];
  if (url && btn) p.reply_markup = { inline_keyboard: [[{ text: btn, web_app: { url: url + (appHash ? '#' + appHash : '') } }]] };
  return tg_('sendMessage', p);
}
function esc_(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// Проверка подписи Telegram WebApp initData
function verify_(initData) {
  if (!initData) throw new Error('Откройте приложение из Telegram');
  const params = {}; initData.split('&').forEach(p => { const i = p.indexOf('='); params[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1)); });
  const hash = params.hash; delete params.hash;
  const check = Object.keys(params).sort().map(k => k + '=' + params[k]).join('\n');
  const secret = Utilities.computeHmacSha256Signature(Utilities.newBlob(token_()).getBytes(), Utilities.newBlob('WebAppData').getBytes());
  const sig = Utilities.computeHmacSha256Signature(Utilities.newBlob(check).getBytes(), secret);
  const hex = sig.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
  if (hex !== hash) throw new Error('Подпись Telegram не совпала');
  if (Date.now() / 1000 - Number(params.auth_date) > 86400 * 7) throw new Error('Сессия устарела, откройте приложение заново');
  return JSON.parse(params.user);
}

// ---------- публичные данные ----------
function publicData_() {
  const c = CacheService.getScriptCache(), hit = c.get('pub');
  if (hit) return JSON.parse(hit);
  const s = settings_();
  const cig = rows_('Сигары').filter(r => yes_(r['Показывать'])).map(r => ({
    id: r['ID'], brand: r['Бренд'], line: r['Линия'], name: r['Сигара'], fmt: r['Формат'], len: r['Длина мм'], ring: r['Кольцо'],
    time: r['Время мин'], s: num_(r['Крепость 0–5']), wrapper: r['Покровный лист'], notes: r['Вкус и аромат'], desc: r['Описание'],
    price: num_(r['Цена сум']), unit: r['Упаковка'], stock: r['Наличие'] || 'в наличии', pair: r['Пэйринг'], img: r['Фото'] }));
  const menu = rows_('Меню').filter(r => yes_(r['Показывать'])).map(r => ({ id: r['ID'], sec: r['Раздел'], name: r['Название'], desc: r['Описание'], price: r['Цена сум'] }));
  const bar = rows_('Бар').filter(r => yes_(r['Показывать'])).map(r => ({ id: r['ID'], sec: r['Раздел'], name: r['Название'], desc: r['Описание'], price: r['Цена сум'] }));
  const t = today_(0);
  const ev = rows_('События').filter(r => yes_(r['Показывать']) && r['Дата'] >= t).map(r => ({ id: r['ID'], date: r['Дата'], time: r['Начало'], name: r['Название'], desc: r['Описание'], who: r['Для кого'], seats: r['Мест'], price: r['Цена / депозит сум'], open: r['Запись открыта'] === 'да' }));
  const tables = rows_('Зал и столы').filter(r => yes_(r['Активен'])).map(r => ({ id: r['ID стола'], zone: r['Зона'], min: num_(r['Мест мин']), max: num_(r['Мест макс']), manual: r['Подтверждение'] === 'вручную' }));
  const set = {};
  ['Название', 'Адрес', 'Телефон', 'Instagram', 'Открытие вс–чт', 'Закрытие вс–чт', 'Открытие пт–сб', 'Закрытие пт–сб', 'Шаг времени брони, мин', 'Последняя бронь за, мин до закрытия', 'Бронь вперёд, дней', 'Депозит без карты до 18:00', 'Депозит без карты после 18:00', 'Минимальный возраст'].forEach(k => set[k] = s[k]);
  const out = { cigars: cig, menu: menu, bar: bar, events: ev, tables: tables, settings: set, at: now_() };
  const str = JSON.stringify(out);
  try { c.put('pub', str, 300); } catch (e) { /* больше 100 КБ — без кэша */ }
  return out;
}

// ---------- гость ----------
function staffRole_(id) {
  const r = rows_('Сотрудники').find(x => String(x['Telegram ID']).trim() === String(id) && yes_(x['Активен']));
  return r ? (r['Роль'] || 'сотрудник') : '';
}
function guest_(u) {
  const id = String(u.id);
  let g = rows_('Гости').find(r => r['Telegram ID'] === id);
  if (!g) {
    const name = [u.first_name, u.last_name].filter(Boolean).join(' ');
    append_('Гости', { 'Telegram ID': id, 'Имя': name, 'Username': u.username ? '@' + u.username : '', 'Клубная карта': '—', 'Первый визит': '' });
    g = rows_('Гости').find(r => r['Telegram ID'] === id);
  }
  return g;
}
function profile_(id) {
  const g = rows_('Гости').find(r => r['Telegram ID'] === String(id)) || {};
  const diary = rows_('Дневник').filter(r => r['Telegram ID'] === String(id)).map(r => ({ id: r['ID'], date: r['Дата'], cig: r['ID сигары'], name: r['Сигара'], drink: r['Напиток'], zone: r['Зона'], by: r['Отметил'], r: num_(r['Оценка']), tags: r['Ноты'], note: r['Заметка'] }));
  const t = today_(0);
  const bookings = rows_('Брони').filter(r => r['Telegram ID'] === String(id) && r['Дата'] >= t && ['ожидает', 'подтверждена'].indexOf(r['Статус']) >= 0)
    .map(r => ({ id: r['ID'], date: r['Дата'], time: r['Время'], guests: r['Гостей'], zone: r['Зона'], table: r['Стол'], status: r['Статус'] }));
  const reserves = rows_('Резервы').filter(r => r['Telegram ID'] === String(id) && ['ожидает', 'подтверждён'].indexOf(r['Статус']) >= 0)
    .map(r => ({ id: r['ID'], cig: r['ID сигары'], name: r['Сигара'], date: r['К дате'], status: r['Статус'] }));
  const regs = rows_('Записи на события').filter(r => r['Telegram ID'] === String(id) && r['Статус'] === 'записан').map(r => r['ID события']);
  return { id: String(id), name: g['Имя'] || '', card: g['Клубная карта'] || '—', phone: g['Телефон'] || '', birthday: g['День рождения'] || '', consent: g['Согласие 21+'] || '', notes: g['Заметки персонала'] || '', diary: diary, bookings: bookings, reserves: reserves, regs: regs };
}

// ---------- бронь ----------
function mins_(t) { const p = String(t).split(':'); let m = Number(p[0]) * 60 + Number(p[1] || 0); if (m < 6 * 60) m += 1440; return m; }
function busyTables_(date, time) {
  const dur = num_(settings_()['Длительность брони, мин']) || 120, m = mins_(time), busy = {};
  rows_('Брони').forEach(b => {
    if (b['Дата'] !== date || ['ожидает', 'подтверждена', 'пришёл'].indexOf(b['Статус']) < 0) return;
    if (Math.abs(mins_(b['Время']) - m) < dur) busy[b['Стол']] = b['Статус'];
  });
  return busy;
}
function avail_(q) {
  const busy = busyTables_(q.date, q.time);
  return rows_('Зал и столы').filter(r => yes_(r['Активен']) && (!q.zone || r['Зона'] === q.zone)).map(r => ({
    id: r['ID стола'], zone: r['Зона'], min: num_(r['Мест мин']), max: num_(r['Мест макс']), manual: r['Подтверждение'] === 'вручную',
    busy: !!busy[r['ID стола']] }));
}
function book_(q, who) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const tb = rows_('Зал и столы').find(r => r['ID стола'] === q.table);
    if (!tb) throw new Error('Стол не найден');
    if (busyTables_(q.date, q.time)[q.table]) throw new Error('Этот стол уже заняли. Выберите другой.');
    const manual = tb['Подтверждение'] === 'вручную' && who.src === 'приложение';
    const b = { 'ID': id_('B'), 'Создано': now_(), 'Telegram ID': who.id || '—', 'Имя': who.name, 'Телефон': q.phone || who.phone || '', 'Дата': q.date, 'Время': q.time,
      'Гостей': q.guests, 'Зона': tb['Зона'], 'Стол': q.table, 'Статус': manual ? 'ожидает' : 'подтверждена', 'Источник': who.src, 'Комментарий': q.comment || '', 'Напоминание': '' };
    append_('Брони', b);
    const line = '<b>' + esc_(b['Имя']) + '</b>' + (b['Телефон'] ? ' · ' + esc_(b['Телефон']) : '') + '\n' + b['Дата'] + ' в ' + b['Время'] + ' · ' + b['Гостей'] + ' гост.\n' + esc_(b['Зона']) + ' · стол ' + esc_(b['Стол']) + (b['Комментарий'] ? '\n«' + esc_(b['Комментарий']) + '»' : '') + '\nИсточник: ' + b['Источник'];
    if (manual) {
      staffChat_('🕓 Заявка на бронь — нужно решение\n' + line, [[{ text: '✅ Подтвердить', callback_data: 'bk:ok:' + b['ID'] }, { text: '✖️ Отклонить', callback_data: 'bk:no:' + b['ID'] }]]);
      toGuest_(who.id, 'Заявка на <b>' + esc_(b['Стол']) + '</b>, ' + b['Дата'] + ' в ' + b['Время'] + ' передана менеджеру. Ответ придёт сюда.');
    } else {
      staffChat_('📌 Новая бронь\n' + line);
      if (who.src === 'приложение') toGuest_(who.id, 'Стол забронирован: <b>' + esc_(b['Стол']) + '</b>, ' + esc_(b['Зона']) + '\n' + b['Дата'] + ' в ' + b['Время'] + ', гостей: ' + b['Гостей'] + '.\nНапомним за пару часов до визита.');
    }
    CacheService.getScriptCache().remove('pub');
    return { id: b['ID'], status: b['Статус'] };
  } finally { lock.releaseLock(); }
}
function setBooking_(id, status, staffName) {
  const b = rows_('Брони').find(r => r['ID'] === id); if (!b) throw new Error('Бронь не найдена');
  set_('Брони', b._row, { 'Статус': status });
  if (b['Источник'] === 'приложение') {
    if (status === 'подтверждена' && b['Статус'] === 'ожидает') toGuest_(b['Telegram ID'], 'Бронь подтверждена: <b>' + esc_(b['Стол']) + '</b>, ' + b['Дата'] + ' в ' + b['Время'] + '. Ждём вас!');
    if (status === 'отклонена') toGuest_(b['Telegram ID'], 'К сожалению, ' + esc_(b['Стол']) + ' на ' + b['Дата'] + ' в ' + b['Время'] + ' недоступен. Выберите другое время в приложении или позвоните нам.', 'book', 'Выбрать время');
  }
  return { id: id, status: status };
}

// ---------- API ----------
function doGet(e) {
  const a = (e && e.parameter && e.parameter.a) || 'data';
  if (a === 'data') return json_({ ok: true, data: publicData_() });
  return json_({ ok: false, error: 'unknown' });
}
function doPost(e) {
  let q = {};
  try { q = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  try { return json_({ ok: true, data: api_(q) }); }
  catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function api_(q) {
  if (q.a === 'data') return publicData_();
  const u = verify_(q.initData), id = String(u.id);
  const g = guest_(u), gname = g['Имя'] || u.first_name || 'Гость';
  const role = staffRole_(id);
  const staff = () => { if (!role) throw new Error('Только для сотрудников'); };
  switch (q.a) {
    case 'me': return { profile: profile_(id), role: role };
    case 'consent': set_('Гости', g._row, { 'Согласие 21+': now_() }); return true;
    case 'phone': set_('Гости', g._row, { 'Телефон': q.phone }); return true;
    case 'avail': return avail_(q);
    case 'book': return book_(q, { id: id, name: gname, phone: g['Телефон'], src: 'приложение' });
    case 'cancel': {
      const b = rows_('Брони').find(r => r['ID'] === q.id && r['Telegram ID'] === id); if (!b) throw new Error('Бронь не найдена');
      set_('Брони', b._row, { 'Статус': 'отменена' }); staffChat_('❌ Гость отменил бронь: ' + esc_(gname) + ', ' + b['Дата'] + ' ' + b['Время'] + ', стол ' + esc_(b['Стол'])); return true;
    }
    case 'reserve': {
      const c = rows_('Сигары').find(r => r['ID'] === q.cig); if (!c) throw new Error('Сигара не найдена');
      const rid = id_('R');
      append_('Резервы', { 'ID': rid, 'Создано': now_(), 'Telegram ID': id, 'Гость': gname, 'ID сигары': q.cig, 'Сигара': c['Сигара'], 'К дате': q.date || '', 'Статус': 'ожидает' });
      staffChat_('🟤 Резерв сигары\n<b>' + esc_(gname) + '</b> отложил ' + esc_(c['Сигара']) + (q.date ? ' к ' + q.date : '') + '\nПроверьте наличие:', [[{ text: '✅ Есть, отложили', callback_data: 'rs:ok:' + rid }, { text: '✖️ Нет в наличии', callback_data: 'rs:no:' + rid }]]);
      return { id: rid };
    }
    case 'unreserve': {
      const r = rows_('Резервы').find(x => x['ID'] === q.id && x['Telegram ID'] === id); if (r) set_('Резервы', r._row, { 'Статус': 'отменён' }); return true;
    }
    case 'rate': {
      const d = rows_('Дневник').find(r => r['ID'] === q.id && r['Telegram ID'] === id); if (!d) throw new Error('Запись не найдена');
      set_('Дневник', d._row, { 'Оценка': q.r, 'Ноты': (q.tags || []).join(', '), 'Заметка': q.note || '' }); return profile_(id);
    }
    case 'diaryAdd': {
      const c = rows_('Сигары').find(r => r['ID'] === q.cig);
      append_('Дневник', { 'ID': id_('D'), 'Дата': today_(0), 'Telegram ID': id, 'Гость': gname, 'ID сигары': q.cig || '', 'Сигара': c ? c['Сигара'] : (q.name || ''), 'Напиток': q.drink || '', 'Зона': q.zone || '', 'Отметил': 'гость', 'Оценка': q.r || '', 'Ноты': (q.tags || []).join(', '), 'Заметка': q.note || '', 'Запрос оценки': q.r ? 'не нужен' : '' });
      return profile_(id);
    }
    case 'event': {
      const ev = rows_('События').find(r => r['ID'] === q.id); if (!ev) throw new Error('Событие не найдено');
      append_('Записи на события', { 'ID': id_('W'), 'Создано': now_(), 'Telegram ID': id, 'Гость': gname, 'ID события': q.id, 'Событие': ev['Название'], 'Мест': q.seats || 1, 'Статус': 'записан' });
      staffChat_('🎟 Запись на событие «' + esc_(ev['Название']) + '» ' + ev['Дата'] + '\n' + esc_(gname) + ', мест: ' + (q.seats || 1));
      return true;
    }
    // ----- сотрудники -----
    case 'staffDay': {
      staff();
      const bk = rows_('Брони').filter(r => r['Дата'] === q.date).map(r => ({ id: r['ID'], time: r['Время'], name: r['Имя'], phone: r['Телефон'], guests: r['Гостей'], zone: r['Зона'], table: r['Стол'], status: r['Статус'], src: r['Источник'], tg: r['Telegram ID'], comment: r['Комментарий'] }))
        .sort((a, b) => mins_(a.time) - mins_(b.time));
      const rs = rows_('Резервы').filter(r => ['ожидает', 'подтверждён'].indexOf(r['Статус']) >= 0).map(r => ({ id: r['ID'], guest: r['Гость'], tg: r['Telegram ID'], name: r['Сигара'], date: r['К дате'], status: r['Статус'] }));
      return { bookings: bk, reserves: rs };
    }
    case 'bkStatus': staff(); return setBooking_(q.id, q.status, gname);
    case 'bkAdd': staff(); return book_(q, { id: q.tg || '—', name: q.name || 'Гость', phone: q.phone || '', src: q.src || 'телефон' });
    case 'rsStatus': {
      staff(); const r = rows_('Резервы').find(x => x['ID'] === q.id); if (!r) throw new Error('Резерв не найден');
      set_('Резервы', r._row, { 'Статус': q.status, 'Обработал': gname });
      if (q.status === 'подтверждён') toGuest_(r['Telegram ID'], 'Ваша ' + esc_(r['Сигара']) + ' отложена и ждёт вас.');
      if (q.status === 'нет в наличии') toGuest_(r['Telegram ID'], 'К сожалению, ' + esc_(r['Сигара']) + ' сейчас нет. Фумелье подберёт похожую при визите.', 'hum', 'Открыть хьюмидор');
      return true;
    }
    case 'guest': { staff(); const p = profile_(q.tg); if (!p.name) throw new Error('Гость не найден'); return p; }
    case 'mark': {
      staff();
      const c = rows_('Сигары').find(r => r['ID'] === q.cig); if (!c) throw new Error('Сигара не найдена');
      const gg = rows_('Гости').find(r => r['Telegram ID'] === String(q.tg)); if (!gg) throw new Error('Гость не найден');
      append_('Дневник', { 'ID': id_('D'), 'Дата': today_(0), 'Telegram ID': String(q.tg), 'Гость': gg['Имя'], 'ID сигары': q.cig, 'Сигара': c['Сигара'], 'Напиток': q.drink || '', 'Зона': q.zone || '', 'Отметил': gname, 'Оценка': '', 'Ноты': '', 'Заметка': '', 'Запрос оценки': '' });
      if (!gg['Первый визит']) set_('Гости', gg._row, { 'Первый визит': today_(0) });
      const rs = rows_('Резервы').find(r => r['Telegram ID'] === String(q.tg) && r['ID сигары'] === q.cig && ['ожидает', 'подтверждён'].indexOf(r['Статус']) >= 0);
      if (rs) set_('Резервы', rs._row, { 'Статус': 'выдан', 'Обработал': gname });
      return profile_(q.tg);
    }
    case 'guests': {
      staff();
      const d = today_(0), ids = {};
      rows_('Брони').filter(r => r['Дата'] === d && ['подтверждена', 'пришёл'].indexOf(r['Статус']) >= 0 && /^\d+$/.test(r['Telegram ID'])).forEach(r => ids[r['Telegram ID']] = { tg: r['Telegram ID'], name: r['Имя'], table: r['Стол'], time: r['Время'] });
      return Object.keys(ids).map(k => ids[k]);
    }
    case 'staffNote': {
      staff(); const gg = rows_('Гости').find(r => r['Telegram ID'] === String(q.tg)); if (!gg) throw new Error('Гость не найден');
      set_('Гости', gg._row, { 'Заметки персонала': q.note }); return true;
    }
  }
  throw new Error('Неизвестное действие');
}

// ---------- бот: опрос раз в минуту ----------
function poll() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    const off = Number(PROPS.getProperty('OFFSET') || 0);
    const r = tg_('getUpdates', { offset: off, timeout: 0, allowed_updates: ['message', 'callback_query'] });
    if (!r.ok) return;
    r.result.forEach(u => {
      PROPS.setProperty('OFFSET', String(u.update_id + 1));
      try { handle_(u); } catch (e) { console.error(e); }
    });
  } finally { lock.releaseLock(); }
}
function handle_(u) {
  const s = settings_(), url = s['Адрес приложения'];
  if (u.message && u.message.text) {
    const m = u.message, t = m.text.trim();
    if (t.indexOf('/myid') === 0) return tg_('sendMessage', { chat_id: m.chat.id, message_thread_id: m.message_thread_id, text: 'Ваш Telegram ID: ' + m.from.id + '\nПередайте его менеджеру, чтобы получить рабочий режим.' });
    if (m.chat.type === 'private' && t.indexOf('/start') === 0) {
      const kb = url ? { inline_keyboard: [[{ text: 'Открыть Davidoff', web_app: { url: url } }]] } : undefined;
      return tg_('sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', reply_markup: kb,
        text: 'Добро пожаловать в <b>Davidoff of Tashkent</b>.\n\nЗдесь меню и барная карта, хьюмидор с подбором сигары, бронь стола и ваш сигарный дневник.\n\n' + esc_(s['Адрес']) + ' · ' + esc_(s['Телефон']) });
    }
  }
  if (u.callback_query) {
    const c = u.callback_query, p = String(c.data).split(':'), role = staffRole_(c.from.id);
    if (!role) return tg_('answerCallbackQuery', { callback_query_id: c.id, text: 'Только для сотрудников. Узнайте свой ID: /myid', show_alert: true });
    const who = [c.from.first_name, c.from.last_name].filter(Boolean).join(' ');
    let done = '';
    if (p[0] === 'bk') { setBooking_(p[2], p[1] === 'ok' ? 'подтверждена' : 'отклонена', who); done = p[1] === 'ok' ? '✅ Подтвердил(а) ' + who : '✖️ Отклонил(а) ' + who; }
    if (p[0] === 'rs') {
      const r = rows_('Резервы').find(x => x['ID'] === p[2]);
      if (r) { const st = p[1] === 'ok' ? 'подтверждён' : 'нет в наличии'; set_('Резервы', r._row, { 'Статус': st, 'Обработал': who });
        if (st === 'подтверждён') toGuest_(r['Telegram ID'], 'Ваша ' + esc_(r['Сигара']) + ' отложена и ждёт вас.'); else toGuest_(r['Telegram ID'], 'К сожалению, ' + esc_(r['Сигара']) + ' сейчас нет. Фумелье подберёт похожую при визите.', 'hum', 'Открыть хьюмидор'); }
      done = p[1] === 'ok' ? '✅ Отложил(а) ' + who : '✖️ Нет в наличии — ' + who;
    }
    tg_('answerCallbackQuery', { callback_query_id: c.id, text: 'Готово' });
    tg_('editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, parse_mode: 'HTML', text: esc_(c.message.text) + '\n\n' + esc_(done) });
  }
}

// ---------- напоминания и оценки: раз в час ----------
function hourly() {
  const s = settings_(), before = (num_(s['Напоминание за, ч']) || 2) * 60;
  const nowM = mins_(now_('HH:mm')), d0 = today_(0);
  rows_('Брони').forEach(b => {
    if (b['Статус'] !== 'подтверждена' || b['Напоминание'] || b['Источник'] !== 'приложение') return;
    const evening = Number(now_('H')) < 6 ? today_(-1) : d0; // после полуночи вечер ещё «вчерашний»
    if (b['Дата'] !== evening) return;
    const diff = mins_(b['Время']) - nowM;
    if (diff > 0 && diff <= before) {
      toGuest_(b['Telegram ID'], 'Ждём вас сегодня в <b>' + b['Время'] + '</b>, стол ' + esc_(b['Стол']) + '.\n' + esc_(s['Адрес']));
      set_('Брони', b._row, { 'Напоминание': now_() });
    }
  });
  if (Number(now_('H')) === (num_(s['Час запроса оценки']) || 13)) {
    rows_('Дневник').forEach(d => {
      if (d['Оценка'] || d['Запрос оценки'] || d['Дата'] >= d0) return;
      toGuest_(d['Telegram ID'], 'Как вам <b>' + esc_(d['Сигара']) + '</b>? Оцените в два касания — так мы точнее подберём следующую.', 'rate=' + d['ID'], 'Оценить');
      set_('Дневник', d._row, { 'Запрос оценки': now_() });
    });
  }
}

// ---------- установка: запустить один раз ----------
function setup() {
  SS.setSpreadsheetTimeZone(TZ);
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('poll').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
  tg_('deleteWebhook', {});
  tg_('setMyCommands', { commands: [{ command: 'start', description: 'Открыть Davidoff of Tashkent' }, { command: 'myid', description: 'Мой Telegram ID (для сотрудников)' }] });
  const url = settings_()['Адрес приложения'];
  if (url) tg_('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Открыть', web_app: { url: url } } });
  const me = tg_('getMe', {});
  return 'Готово. Бот: @' + (me.result ? me.result.username : '?') + (url ? '' : ' — заполните «Адрес приложения» в Настройках и запустите setup ещё раз');
}
function testStaffChat() { return staffChat_('Проверка связи: бот Davidoff подключён к рабочей теме ✅'); }
