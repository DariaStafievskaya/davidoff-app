{
const tg = window.Telegram && window.Telegram.WebApp;
const IN_TG = !!(tg && tg.initData);
const API = (window.CFG && window.CFG.API) || '';
const $ = s => document.querySelector(s);
const scr = $('#scr'), nav = $('#nav');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const money = n => (typeof n === 'number' ? n.toLocaleString('ru-RU').replace(/\s/g, ' ') : String(n || '').trim()) + (n ? ' сум' : '');
const fixS = v => { v = Number(String(v).replace(',', '.')) || 0; while (v > 5) v /= 10; return v; };
const dots = s => { s = Math.round(s * 2) / 2; const f = Math.floor(s), h = s % 1 ? 1 : 0; return '●'.repeat(f) + (h ? '◐' : '') + '○'.repeat(Math.max(0, 5 - f - h)); };
const strW = s => s <= 1.5 ? 'лёгкая' : s <= 2.5 ? 'лёгкая–средняя' : s <= 3 ? 'средняя' : s <= 4 ? 'средняя–крепкая' : 'крепкая';
const stCls = st => st === 'нет' ? 'st-out' : st === 'мало' ? 'st-low' : 'st-in';
const stTxt = st => st === 'нет' ? 'нет в наличии' : st === 'мало' ? 'осталось мало' : st || 'в наличии';
const img = c => c.img ? (/^https?:/.test(c.img) ? c.img : 'img/' + c.img) : 'img/logo.png';
const notesOf = c => String(c.notes || '').toLowerCase().split(/[,;→]/).map(x => x.replace(/^(мягкий|ароматная|самая насыщенная из трёх):?/, '').trim()).filter(Boolean);
const pad = n => String(n).padStart(2, '0');
const dkey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = n => { const d = new Date(); d.setHours(12, 0, 0, 0); if (new Date().getHours() < 6) d.setDate(d.getDate() - 1); d.setDate(d.getDate() + n); return d; };
const dlabel = (k) => { const t = dkey(addDays(0)), m = dkey(addDays(1)); if (k === t) return 'Сегодня'; if (k === m) return 'Завтра'; const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' }); };
let ls = {}; try { ls = window.localStorage; } catch (e) { ls = {}; }
const lsGet = k => { try { return ls.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { ls.setItem(k, v); } catch (e) { } };

const S = { tab: 'hum', sub: null, data: null, me: null, role: '', menuMode: 'kitchen', menuSec: '', q: '', f: 'all', brand: '',
  bk: { date: '', time: '', guests: 2, zone: '', table: '', tables: null, err: '' }, qz: { i: 0, a: [] }, rt: { r: 0, tags: [], note: '' },
  wk: { mode: 'gs', date: '', day: null, guests: null, card: null, pick: { q: '', c: '', drink: '' }, add: { name: '', phone: '', time: '', guests: 2, zone: '', table: '', tables: null } }, busy: false };

function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }
async function post(a, body) {
  if (!API) throw new Error('Приложение ещё не подключено к таблице');
  if (!IN_TG) throw new Error('Откройте приложение через бота в Telegram');
  const r = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ a, initData: tg.initData }, body || {})) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Ошибка'); return j.data;
}
const loaderHtml = (t, sub) => `<div class="loader"><div class="ring"></div><p class="lt">${esc(t)}</p>${sub ? `<p class="ls">${esc(sub)}</p>` : ''}</div>`;
function prepData(d) { (d.cigars || []).forEach(c => { c.s = fixS(c.s); }); return d; }
async function loadData() {
  try { if (API) { const r = await fetch(API + '?a=data'); const j = await r.json(); if (j.ok) return j.data; } } catch (e) { }
  const r = await fetch('data.json?v=1'); return r.json();
}
async function loadMe() { if (!API || !IN_TG) return; try { const d = await post('me'); S.me = d.profile; S.role = d.role; } catch (e) { console.warn(e); } }
const C = id => S.data.cigars.find(c => c.id === id);
const cfg = k => (S.data.settings || {})[k] || '';

// ---------- вкус и подбор ----------
function prof() {
  const D = (S.me && S.me.diary) || [], rated = D.filter(e => e.r), like = rated.filter(e => e.r >= 4), bad = rated.filter(e => e.r <= 3);
  const ls_ = like.map(e => C(e.cig)).filter(Boolean);
  const avgS = ls_.length ? ls_.reduce((a, c) => a + c.s, 0) / ls_.length : 0;
  const cnt = {}; ls_.forEach(c => notesOf(c).forEach(n => cnt[n] = (cnt[n] || 0) + 1));
  like.forEach(e => String(e.tags || '').split(',').map(x => x.trim()).filter(x => x && !x.startsWith('слишком')).forEach(n => cnt[n] = (cnt[n] || 0) + 1));
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  const avg = rated.length ? (rated.reduce((a, e) => a + e.r, 0) / rated.length).toFixed(1).replace('.', ',') : '—';
  return { avgS, top, bad: bad.map(e => e.cig), like: like.map(e => e.cig), avg, n: D.length };
}
function picks() {
  const P = prof(); if (!P.like.length) return [];
  const tried = ((S.me && S.me.diary) || []).map(e => e.cig);
  return S.data.cigars.filter(c => c.stock !== 'нет' && c.s > 0 && !P.bad.includes(c.id) && !tried.includes(c.id) && c.price < 3000000 && !c.unit)
    .map(c => { const ov = notesOf(c).filter(n => P.top.some(t => n.includes(t) || t.includes(n))); return { c, ov, sc: ov.length * 2 - Math.abs(c.s - P.avgS) * 2 }; })
    .sort((a, b) => b.sc - a.sc).slice(0, 3);
}
function quiz(a) {
  const tm = [35, 60, 110][a[0]], s = [1.75, 3, 4][a[1]];
  const fl = [['сливк', 'кедр', 'орех', 'миндал', 'ванил'], ['перец', 'специ', 'пряност', 'корица', 'кож'], ['шоколад', 'кофе', 'какао', 'капучино', 'эспрессо']][a[3]];
  const dr = [['виски', 'бурбон', 'whisky'], ['ром', 'rum'], ['коньяк', 'вино', 'шампан', 'херес', 'портвейн'], ['кофе', 'эспрессо', 'капучино', 'чай', 'американо']][a[2]];
  const tOf = c => { const n = String(c.time).match(/\d+/g); return n ? n.reduce((x, y) => x + +y, 0) / n.length : 50; };
  return S.data.cigars.filter(c => c.stock !== 'нет' && c.s > 0 && !c.unit && c.price < 3000000).map(c => {
    const nt = notesOf(c).join(' '), pr = String(c.pair || '').toLowerCase();
    return { c, sc: -Math.abs(c.s - s) * 2 - Math.abs(tOf(c) - tm) / 25 + fl.filter(f => nt.includes(f)).length + (dr.some(d => pr.includes(d)) ? 1.5 : 0) };
  }).sort((x, y) => y.sc - x.sc).slice(0, 3);
}

// ---------- карточки ----------
function cigCard(c, extra) {
  return `<button class="card cg" data-a="cig" data-id="${esc(c.id)}"><img src="${esc(img(c))}" alt="" loading="lazy"><span class="t"><span class="row"><b style="font-size:14.5px">${esc(c.name)}</b></span><span class="mute">${esc(c.fmt)}${c.time ? ' · ' + esc(c.time) + ' мин' : ''}</span><span class="row"><span class="dots">${c.s ? dots(c.s) : ''}</span><span class="${stCls(c.stock)}">${esc(stTxt(c.stock))}</span></span><span class="price" style="font-size:18px">${money(c.price)}${c.unit ? ' <small class="mute">· ' + esc(c.unit) + '</small>' : ''}</span>${extra || ''}</span></button>`;
}

// ---------- экраны гостя ----------
function vMenu() {
  const list = S.menuMode === 'bar' ? S.data.bar : S.data.menu;
  const secs = [...new Set(list.map(x => x.sec))];
  if (!secs.includes(S.menuSec)) S.menuSec = '';
  const shown = S.menuSec ? list.filter(x => x.sec === S.menuSec) : list;
  const by = {}; shown.forEach(x => (by[x.sec] = by[x.sec] || []).push(x));
  return `<h2>Меню</h2><div class="seg"><button aria-pressed="${S.menuMode === 'kitchen'}" data-a="mm" data-v="kitchen">Кухня</button><button aria-pressed="${S.menuMode === 'bar'}" data-a="mm" data-v="bar">Бар</button></div>
  <div class="hs"><button class="chip" aria-pressed="${!S.menuSec}" data-a="ms" data-v="">Всё</button>${secs.map(s => `<button class="chip" aria-pressed="${S.menuSec === s}" data-a="ms" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
  <p class="hint" style="margin:0">Цены в сумах</p>
  ${Object.entries(by).map(([s, it]) => `<div class="lab ${/новогодн/i.test(s) ? 'ny' : ''}">${/новогодн/i.test(s) ? '✦ ' : ''}${esc(s)}</div><div class="card mlist ${/новогодн/i.test(s) ? 'nyc' : ''}">${it.map(x => `<div class="mi${foodImg(x.id) ? ' wp' : ''}">${foodImg(x.id) ? `<button class="mth" data-a="ph" data-v="${foodImg(x.id)}" data-t="${esc(x.name)}" aria-label="Фото: ${esc(x.name)}"><img src="${foodImg(x.id)}" alt="" loading="lazy"></button>` : ''}<span class="mn">${esc(x.name)}${x.desc ? `<span class="md">${esc(x.desc)}</span>` : ''}</span><span class="mp">${x.price ? esc(mprice(x.price)) : ''}</span></div>`).join('')}</div>`).join('')}
  ${S.menuMode === 'kitchen' ? '<p class="hint">Пожалуйста, сообщите официанту о пищевой аллергии.<br>При обслуживании более 6 персон сервис 15%.</p>' : ''}`;
}
function vCig(c) {
  const r = S.me && S.me.reserves.find(x => x.cig === c.id);
  const days = [0, 1, 2, 3, 4, 5, 6].map(n => dkey(addDays(n)));
  S.resDate = S.resDate || days[0];
  return `<button class="back" data-a="back">← Хьюмидор</button><img class="hero" src="${esc(img(c))}" alt="${esc(c.name)}">
  <div class="lab">${esc(c.brand)} · ${esc(c.line)}</div><h2>${esc(c.name)}</h2>
  <div class="card"><div class="row"><span class="mute">Формат</span><span>${esc(c.fmt)}${c.len ? ' · ' + esc(c.len) + ' × ' + esc(c.ring) : ''}</span></div>${c.time ? `<div class="row"><span class="mute">Время курения</span><span>${esc(c.time)} мин</span></div>` : ''}${c.s ? `<div class="row"><span class="mute">Крепость</span><span><span class="dots">${dots(c.s)}</span> ${strW(c.s)}</span></div>` : ''}${c.wrapper ? `<div class="row"><span class="mute">Покровный лист</span><span>${esc(c.wrapper)}</span></div>` : ''}<div class="row"><span class="mute">Наличие</span><span class="${stCls(c.stock)}">${esc(stTxt(c.stock))}</span></div></div>
  ${c.notes ? `<div class="lab">Вкус и аромат</div><p style="margin:0">${esc(c.notes)}</p>` : ''}
  ${c.desc ? `<p class="mute">${esc(c.desc)}</p>` : ''}
  ${c.pair ? `<div class="lab">С чем курить</div><div class="chips">${String(c.pair).split(';').map(x => `<span class="tag">${esc(x.trim())}</span>`).join('')}</div>` : ''}
  <div class="row"><span class="price" style="font-size:28px">${money(c.price)}</span><span class="mute">${esc(c.unit || 'за штуку')}</span></div>
  ${r ? `<div class="btn done ${S.resJust === c.id ? 'pop' : ''}" role="status"><span class="ck">✓</span>${r.status === 'подтверждён' ? 'Сигара ждёт вас' : 'Отправлено консультанту'}</div><div class="card"><b>Отложено к ${esc(dlabel(r.date || days[0]).toLowerCase())}</b><span class="mute">${r.status === 'подтверждён' ? 'Консультант подтвердил наличие — сигара ждёт вас.' : 'Консультант проверит наличие и подтвердит. Статус — во вкладке «Дневник».'}</span><button class="btn2 q" data-a="unres" data-id="${esc(r.id)}">Отменить резерв</button></div>`
    : c.stock === 'нет' ? '<button class="btn" disabled>Нет в наличии</button>'
    : `<div class="lab">Отложить к визиту</div><div class="hs">${days.map(d => `<button class="chip" aria-pressed="${S.resDate === d}" data-a="rd" data-v="${d}" ${S.resSending ? 'disabled' : ''}>${esc(dlabel(d))}</button>`).join('')}</div>${S.resSending === c.id ? '<button class="btn sending" disabled><span class="spin"></span>Отправляем консультанту…</button>' : `<button class="btn" data-a="res" data-id="${esc(c.id)}">Отложить к визиту</button>`}<p class="hint">Резерв подтверждает консультант. Оплата — на месте, в бутике.</p>`}`;
}
function vQuiz() {
  const Q = [['Сколько у вас времени?', ['до 40 минут', 'около часа', 'весь вечер']], ['Какую крепость любите?', ['мягче', 'среднюю', 'покрепче']], ['Что будете пить?', ['виски или бурбон', 'ром', 'коньяк, вино, шампанское', 'кофе или чай']], ['Какой вкус ближе?', ['сливочный, ореховый', 'пряный, перечный', 'шоколад и кофе']]];
  if (S.qz.i < 4) { const [q, o] = Q[S.qz.i]; return `<button class="back" data-a="back">← Хьюмидор</button><div class="lab">Вопрос ${S.qz.i + 1} из 4</div><h2>${q}</h2><div style="display:flex;flex-direction:column;gap:8px">${o.map((x, i) => `<button class="card" style="min-height:54px;font-size:15px" data-a="qa" data-i="${i}">${x}</button>`).join('')}</div>`; }
  return `<button class="back" data-a="back">← Хьюмидор</button><h2>Вам подойдут</h2><p class="mute">Только из того, что сейчас есть в хьюмидоре. Фумелье поможет выбрать окончательно.</p>${quiz(S.qz.a).map(x => cigCard(x.c)).join('')}<button class="btn2" data-a="quiz">Пройти заново</button>`;
}
function hum() {
  if (S.sub && S.sub.k === 'cig') { const c = C(S.sub.id); if (c) return vCig(c); }
  if (S.sub && S.sub.k === 'quiz') return vQuiz();
  const brands = [...new Set(S.data.cigars.map(c => c.brand))];
  return `<h2>Хьюмидор</h2><button class="card" style="border-color:var(--gold)" data-a="quiz"><b>Подобрать сигару за 4 вопроса</b><span class="mute">Время, крепость, напиток и вкус</span></button>
  <input class="in" id="srch" type="search" placeholder="Поиск по названию" value="${esc(S.q)}" aria-label="Поиск сигары">
  <div class="hs">${[['all', 'Все'], ['soft', 'Мягкие'], ['mid', 'Средние'], ['strong', 'Крепкие'], ['gift', 'Наборы и пачки']].map(([k, v]) => `<button class="chip" aria-pressed="${S.f === k}" data-a="flt" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="hs"><button class="chip" aria-pressed="${!S.brand}" data-a="br" data-v="">Все бренды</button>${brands.map(b => `<button class="chip" aria-pressed="${S.brand === b}" data-a="br" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div>
  <div id="clist" style="display:flex;flex-direction:column;gap:10px">${humList()}</div>`;
}
function humList() {
  const F = { all: () => 1, soft: c => c.s && c.s <= 2, mid: c => c.s > 2 && c.s <= 3, strong: c => c.s > 3, gift: c => !!c.unit };
  const q = S.q.toLowerCase();
  const L = S.data.cigars.filter(F[S.f]).filter(c => !S.brand || c.brand === S.brand).filter(c => !q || (c.name + ' ' + c.brand + ' ' + c.line).toLowerCase().includes(q));
  return L.map(c => cigCard(c)).join('') || '<p class="mute">Ничего не найдено</p>';
}

function times(dateKey, all) {
  const [y, m, d] = dateKey.split('-').map(Number), wd = new Date(y, m - 1, d).getDay(), fs = wd === 5 || wd === 6;
  const toM = t => { const [h, mm] = String(t || '00:00').split(':').map(Number); let v = h * 60 + (mm || 0); if (v < 360) v += 1440; return v; };
  const op = toM(cfg(fs ? 'Открытие пт–сб' : 'Открытие вс–чт') || '12:00'), cl = toM(cfg(fs ? 'Закрытие пт–сб' : 'Закрытие вс–чт') || '01:00');
  const step = Number(cfg('Шаг времени брони, мин')) || 30, last = cl - (Number(cfg('Последняя бронь за, мин до закрытия')) || 120);
  let from = op;
  if (!all && dateKey === dkey(addDays(0))) { const n = new Date(), nm = n.getHours() * 60 + n.getMinutes() + (n.getHours() < 6 ? 1440 : 0) + 30; from = Math.max(op, Math.ceil(nm / step) * step); }
  const out = []; for (let t = from; t <= last; t += step) out.push(pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60)); return out;
}
function deposit(zone) {
  if (/VIP/.test(zone)) return 'Депозит кабинета — 10 млн сум. В него входят меню бара и кухни, а также товары бутика: сигары, аксессуары и алкоголь.';
  return '';
}

// ---------- схема зала (по плану iiko) ----------
const PLAN = {
  f1: { ar: 0.7, k: 1.35, deco: [{ x: 85, y: 20, w: 24, h: 30, t: 'Бар' }], t: {
    '101': [20, 20, 'r'], '102': [42, 20, 'r'], '105': [24, 66, 's'], '104': [44, 66, 's'], '103': [64, 66, 's'] } },
  f2: { ar: 0.98, deco: [], t: {
    '203': [10, 6, 'h'], '204': [34, 6, 'h'], '205': [58, 6, 'h'], '202': [7, 30, 'v'], '207': [41, 24, 'r'], '206': [65, 24, 'r'], '208': [26, 35, 'r'],
    '209': [41, 47, 'v'], '210': [60, 47, 'v'], '211': [91, 46, 'v'], '212': [91, 63, 'v'], '214': [41, 65, 'r'], '213': [60, 65, 'r'], '215': [60, 86, 'o'] } },
  f3: { ar: 0.55, deco: [], t: { 'Zino': [27, 50, 'room'], 'Churchill': [73, 50, 'room'] } }
};
const SH = { r: [12, 12], s: [13, 16], h: [17, 10], v: [9, 15], o: [19, 26], room: [40, 72] };
function floorOf(zone) { return /1 этаж/.test(zone) ? 'f1' : /2 этаж/.test(zone) ? 'f2' : /3 этаж/.test(zone) ? 'f3' : ''; }
function planHtml(tbl, zone, sel, guests, act) {
  const F = PLAN[floorOf(zone)], placed = F ? tbl.filter(t => F.t[t.id]) : [], rest = tbl.filter(t => !placed.includes(t));
  const btn = t => { const small = t.max < guests, dis = t.busy || small; return { dis, cls: (sel === t.id ? ' sel' : '') + (t.busy ? ' busy' : small ? ' small' : '') }; };
  let h = '';
  if (placed.length) {
    h += `<div class="plan" style="padding-top:${F.ar * 100}%">` + F.deco.map(d => `<span class="pdeco" style="left:${d.x - d.w / 2}%;top:${d.y - d.h / 2}%;width:${d.w}%;height:${d.h}%">${esc(d.t)}</span>`).join('') +
      placed.map(t => { const [x, y, f] = F.t[t.id], k = F.k || 1, w = SH[f][0] * k, hh = (f === 'r' || f === 's') ? w / F.ar : SH[f][1] * k, b = btn(t); return `<button class="ptb ${f}${b.cls}" style="left:${x - w / 2}%;top:${y - hh / 2}%;width:${w}%;height:${hh}%" data-a="${act}" data-v="${esc(t.id)}" ${b.dis ? 'disabled' : ''} aria-label="Стол ${esc(t.id)}, до ${t.max} гостей${t.busy ? ', занят' : ''}">${esc(t.id)}</button>`; }).join('') + '</div>';
    h += '<div class="legend"><span><i class="lg free"></i>свободен</span><span><i class="lg selc"></i>выбран</span><span><i class="lg busyc"></i>занят</span><span><i class="lg smallc"></i>мало мест</span></div>';
  }
  if (rest.length) h += `<div class="grid3">${rest.map(t => { const b = btn(t); return `<button class="tbl${b.cls}" data-a="${act}" data-v="${esc(t.id)}" ${b.dis ? 'disabled' : ''}>${esc(t.id)}<small>${t.busy ? 'занят' : t.max < guests ? 'мало мест' : 'до ' + t.max + ' гост.'}</small></button>`; }).join('')}</div>`;
  const s = tbl.find(t => t.id === sel);
  if (s) h += `<p class="hint">Стол ${esc(s.id)} · до ${s.max} гостей${s.manual ? ' · подтверждает менеджер' : ''}</p>`;
  else if (placed.length) h += '<p class="mute" style="margin:0;font-size:13px">Нажмите на стол на схеме.</p>';
  return h;
}
function mprice(p) {
  const fmt = n => n.toLocaleString('ru-RU');
  if (typeof p === 'number') return fmt(p);
  const parts = String(p).split('/').map(x => Number(x.replace(/\D/g, ''))).filter(Boolean);
  return parts.length ? parts.map(fmt).join(' / ') : String(p);
}
function book() {
  const k = S.bk, days = Number(cfg('Бронь вперёд, дней')) || 30, D = Array.from({ length: Math.min(days, 21) }, (_, i) => dkey(addDays(i)));
  if (!k.date) k.date = D[0];
  let T = times(k.date);
  if (!T.length && k.date === D[0] && !k.userDate) { k.date = D[1]; T = times(k.date); }
  if (!T.includes(k.time)) k.time = T.find(t => t >= '19:00') || T[0] || '';
  const zones = [...new Set((S.data.tables || []).map(t => t.zone))]; if (!zones.includes(k.zone)) k.zone = zones.find(z => /Lounge/.test(z)) || zones[0] || '';
  const mine = (S.me && S.me.bookings) || [];
  if (!API || !IN_TG) return `<h2>Бронь стола</h2><div class="card"><b>Бронь работает внутри Telegram</b><span class="mute">Откройте приложение через бота Davidoff of Tashkent. Или позвоните: ${esc(cfg('Телефон'))}</span></div>`;
  const tbl = k.tables ? k.tables.filter(t => t.zone === k.zone) : null;
  return `<h2>Бронь стола</h2>
  ${mine.length ? `<div class="card"><span class="lab">Мои брони</span>${mine.map(b => `<div class="row"><span>${esc(dlabel(b.date))}, ${esc(b.time)} · ${esc(b.table)}</span><span class="${b.status === 'подтверждена' ? 'st-in' : 'st-low'}">${b.status === 'подтверждена' ? 'подтверждена' : 'ждёт менеджера'}</span></div><button class="btn2 q" data-a="bcancel" data-id="${esc(b.id)}">Отменить</button>`).join('')}</div>` : ''}
  <div class="lab">Дата</div><div class="hs">${D.map(d => `<button class="chip" aria-pressed="${k.date === d}" data-a="bd" data-v="${d}">${esc(dlabel(d))}</button>`).join('')}</div>
  <div class="row"><span class="lab">Гостей</span><span style="display:flex;align-items:center;gap:10px"><button class="chip" data-a="bg" data-v="-1" aria-label="Меньше гостей">−</button><b>${k.guests}</b><button class="chip" data-a="bg" data-v="1" aria-label="Больше гостей">+</button></span></div>
  <div class="lab">Время</div><div class="chips">${T.map(t => `<button class="chip" aria-pressed="${k.time === t}" data-a="bt" data-v="${t}">${t}</button>`).join('') || '<p class="mute">На эту дату свободного времени нет.</p>'}</div>
  <div class="lab">Зона</div><div class="chips">${zones.map(z => `<button class="chip" aria-pressed="${k.zone === z}" data-a="bz" data-v="${esc(z)}">${esc(z)}</button>`).join('')}</div>
  <div class="lab">Столы на ${esc(k.time)}</div>
  ${tbl ? planHtml(tbl, k.zone, k.table, k.guests, 'btb') : '<p class="mute">Проверяем свободные столы…</p>'}
  ${deposit(k.zone, k.time) ? `<p class="hint">${esc(deposit(k.zone, k.time))}</p>` : ''}
  ${k.err ? `<p class="err">${esc(k.err)}</p>` : ''}
  <button class="btn" data-a="book" ${k.table && !S.busy ? '' : 'disabled'}>${tbl && k.table && (tbl.find(t => t.id === k.table) || {}).manual ? 'Отправить заявку менеджеру' : 'Забронировать'}</button>`;
}
async function refreshTables() {
  const k = S.bk; if (!API || !IN_TG || !k.time) return; k.tables = null; k.table = ''; render(true);
  try { k.tables = await post('avail', { date: k.date, time: k.time }); } catch (e) { k.err = e.message; k.tables = []; }
  render(true);
}
const IC = {
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/></svg>'
};
const GAL = [['l4', 'Lounge · 2 этаж'], ['l2', 'Lounge · 2 этаж'], ['l1', 'Lounge · 2 этаж'], ['l3', 'Кафе · 1 этаж'], ['b2', 'Бутик Davidoff · 1 этаж'], ['b1', 'Бутик Davidoff · 1 этаж'], ['w1', 'Бутик элитного алкоголя · 1 этаж'], ['l5', 'Приватная зона'], ['z1', 'VIP-кабинет Zino · 3 этаж'], ['c2', 'VIP-кабинет Churchill · 3 этаж'], ['c1', 'VIP-кабинет Churchill · 3 этаж']];
const FOOD = new Set(['M006', 'M008', 'M010', 'M013', 'M014', 'M016', 'M018', 'M019', 'M020', 'M022', 'M024', 'M025', 'M026', 'M027', 'M028', 'M031', 'M032', 'M033', 'M039', 'M040', 'M042']);
const foodImg = id => FOOD.has(id) ? 'img/food/' + id + '.jpg' : '';
function galleryHtml() {
  return `<div class="gal">${GAL.map(([k, c]) => `<button class="gi" data-a="ph" data-v="img/int/${k}.jpg" data-t="${esc(c)}"><img src="img/int/${k}.jpg" alt="${esc(c)}" loading="lazy"><span>${esc(c)}</span></button>`).join('')}</div>`;
}
function openPhoto(src, cap) {
  const o = document.createElement('div'); o.className = 'pv';
  o.innerHTML = `<img src="${esc(src)}" alt=""><p>${esc(cap || '')}</p><button aria-label="Закрыть">✕</button>`;
  const close = () => { o.remove(); if (tg && tg.BackButton && !S.sub) try { tg.BackButton.hide(); } catch (e) { } };
  o.addEventListener('click', close); document.body.appendChild(o);
}
function events() {
  const E = S.data.events || [], regs = (S.me && S.me.regs) || [];
  return `<h2>Davidoff of Tashkent</h2><p class="mute" style="margin:-6px 0 2px">Бутик, лаунж и VIP-кабинеты на трёх этажах</p>${galleryHtml()}<div class="lab" style="margin-top:10px">Живая музыка</div>${E.length ? E.map(e => { const dt = new Date(e.date + 'T12:00:00'), M = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'], W = ['вс','пн','вт','ср','чт','пт','сб']; return `<div class="card evc"><div class="evd"><span class="evn">${dt.getDate()}</span><span class="evm">${M[dt.getMonth()].slice(0, 3)}</span><span class="evw">${W[dt.getDay()]}</span></div><div class="evb"><span class="evt">${esc(e.time)}${dlabel(e.date) === 'Сегодня' ? ' · сегодня' : ''}</span><b class="evh">${esc(e.name)}</b>${e.desc ? `<span class="mute" style="font-size:13.5px;line-height:1.45">${esc(e.desc)}</span>` : ''}${e.who && e.who !== 'Все гости' ? `<span class="st-low">${esc(e.who)}</span>` : ''}${e.price && Number(String(e.price).replace(/\D/g, '')) ? `<span class="mute">${esc(money(Number(String(e.price).replace(/\D/g, ''))))}</span>` : ''}
   ${e.open ? (regs.includes(e.id) ? '<span class="st-in">Вы записаны</span>' : `<button class="btn2" data-a="ev" data-id="${esc(e.id)}">Записаться</button>`) : ''}</div></div>`; }).join('') : '<p class="mute">Ближайшие события появятся здесь.</p>'}
  <div class="card contact"><b>${esc(cfg('Название'))}</b>
  <span class="ci">${IC.pin}<span>${esc(cfg('Адрес'))}</span></span>
  <span class="ci">${IC.clock}<span>Вс–чт ${esc(cfg('Открытие вс–чт'))}–${esc(cfg('Закрытие вс–чт'))} · пт–сб ${esc(cfg('Открытие пт–сб'))}–${esc(cfg('Закрытие пт–сб'))}</span></span>
  <a class="ci lk" href="tel:${esc(String(cfg('Телефон')).replace(/[^\d+]/g, ''))}">${IC.phone}<span>${esc(cfg('Телефон'))}</span></a>
  <button class="ci lk" data-a="ig">${IC.ig}<span>${esc(cfg('Instagram'))}</span></button></div>
  <p class="credit">Создано для Davidoff of Tashkent<br><button class="link" data-a="dev">@daria_stafievskaya</button></p>`;
}
function vRate() {
  const e = S.me.diary.find(x => x.id === S.sub.id); if (!e) { S.sub = null; return diary(); }
  const c = C(e.cig) || { name: e.name, notes: '', s: 0, fmt: '' }, R = S.rt;
  const tags = [...new Set([...notesOf(c).slice(0, 7), 'слишком крепкая', 'слишком лёгкая'])];
  return `<button class="back" data-a="back">← Дневник</button><div class="lab">${esc(dlabel(e.date))}${e.zone ? ' · ' + esc(e.zone) : ''}</div><h2>Как вам ${esc(c.name)}?</h2>
  <div class="card cg"><img src="${esc(img(c))}" alt=""><span class="t"><b>${esc(c.name)}</b><span class="mute">${esc(c.fmt)}${c.s ? ' · ' + dots(c.s) : ''}</span>${e.drink ? `<span class="mute">Напиток: ${esc(e.drink)}</span>` : ''}</span></div>
  <div class="lab">Оценка</div><div class="stars">${[1, 2, 3, 4, 5].map(n => `<button class="${n <= R.r ? 'on' : ''}" data-a="rs" data-v="${n}" aria-label="Оценка ${n}">★</button>`).join('')}</div>
  <div class="lab">Что почувствовали</div><div class="chips">${tags.map(n => `<button class="chip" aria-pressed="${R.tags.includes(n)}" data-a="rtag" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>
  <label class="lab" for="rno">Заметка для себя</label><textarea class="in" id="rno" rows="3" placeholder="Например: взять на день рождения">${esc(R.note)}</textarea>
  <button class="btn" data-a="rsave" ${R.r && !S.busy ? '' : 'disabled'}>Сохранить в дневник</button>
  <button class="btn2" data-a="rlater" ${S.busy ? 'disabled' : ''}>Оценить завтра</button>
  <p class="hint" style="text-align:center">Лучше оценить сегодня, пока вкус свежий. Если не до этого — напомним завтра.</p>`;
}
function vAdd() {
  const K = S.add || (S.add = { q: '', c: '', drink: '', r: 0 });
  const q = K.q.toLowerCase(), L = S.data.cigars.filter(c => !q || c.name.toLowerCase().includes(q)).slice(0, 8);
  return `<button class="back" data-a="back">← Дневник</button><h2>Добавить сигару</h2><p class="mute">Обычно её отмечает фумелье при подаче. Если курили не у нас или запись пропустили — добавьте сами.</p>
  <input class="in" id="asrch" type="search" placeholder="Найти сигару" value="${esc(K.q)}" aria-label="Найти сигару"><div style="display:flex;flex-direction:column;gap:6px">${L.map(c => `<button class="chip" style="min-height:44px;border-radius:10px;text-align:left" aria-pressed="${K.c === c.id}" data-a="ac" data-v="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>
  <div class="lab">Оценка</div><div class="stars">${[1, 2, 3, 4, 5].map(n => `<button class="${n <= K.r ? 'on' : ''}" data-a="ar" data-v="${n}" aria-label="Оценка ${n}">★</button>`).join('')}</div>
  <button class="btn" data-a="asave" ${K.c && !S.busy ? '' : 'disabled'}>Сохранить</button>`;
}
function diary() {
  if (S.sub && S.sub.k === 'rate') return vRate();
  if (S.sub && S.sub.k === 'add') return vAdd();
  if (S.sub && S.sub.k === 'qr') return `<button class="back" data-a="back">← Дневник</button><h2>Ваша карта гостя</h2><p class="mute">Покажите QR-код фумелье — он отметит сигару в вашем дневнике.</p><div class="qr" id="qrbox"></div>`;
  if (S.meLoading && !S.me) return loaderHtml('Загружаем ваш кабинет', 'Дневник, оценки и отложенные сигары');
  if (!API || !IN_TG || !S.me) return `<h2>Сигарный дневник</h2><div class="card"><b>Дневник работает внутри Telegram</b><span class="mute">Откройте приложение через бота: здесь появятся выкуренные сигары, ваши оценки и подбор по вкусу.</span></div>`;
  const P = prof(), D = S.me.diary, pend = D.filter(e => !e.r), pk = picks();
  return `<h2>Мой сигарный дневник</h2>
  <div class="card"><div class="row"><b>${esc(S.me.name)}</b>${S.me.card && S.me.card !== '—' ? `<span class="badge">${esc(S.me.card)} Card</span>` : ''}</div>
  <div class="grid3" style="margin-top:6px"><div><div class="price" style="font-size:28px">${D.length}</div><div class="mute">сигар</div></div><div><div class="price" style="font-size:28px">${new Set(D.map(e => e.date)).size}</div><div class="mute">визитов</div></div><div><div class="price" style="font-size:28px">${P.avg}</div><div class="mute">ср. оценка</div></div></div>
  <button class="btn2" data-a="qr">Показать QR-код фумелье</button></div>
  ${pend.map(e => `<button class="card" style="border-color:var(--gold)" data-a="rate" data-id="${esc(e.id)}"><span class="lab" style="color:var(--gold)">Ждёт вашей оценки</span><b>${esc(e.name)}</b><span class="mute">${esc(dlabel(e.date))}</span></button>`).join('')}
  ${P.like.length ? `<div class="lab">Ваш вкус</div><p style="margin:0;font-size:14px">Любимая крепость: ${strW(P.avgS)} <span class="dots">${dots(P.avgS)}</span></p><div class="chips">${P.top.map(n => `<span class="tag">${esc(n)}</span>`).join('')}</div>` : ''}
  ${S.me.reserves.length ? `<div class="lab">Отложено к визиту</div>${S.me.reserves.map(r => `<div class="card"><div class="row"><b>${esc(r.name)}</b><span class="${r.status === 'подтверждён' ? 'st-in' : 'st-low'}">${r.status === 'подтверждён' ? 'ждёт вас' : 'проверяем'}</span></div>${r.date ? `<span class="mute">${esc(dlabel(r.date))}</span>` : ''}</div>`).join('')}` : ''}
  ${pk.length ? `<div class="lab">Подобрано по дневнику</div>${pk.map(x => cigCard(x.c, `<span style="font-size:12.5px">${x.ov.length ? 'Общее с любимыми: ' + esc(x.ov.slice(0, 3).join(', ')) : 'Похожая крепость'}</span>`)).join('')}` : ''}
  <div class="row"><span class="lab">История</span><button class="btn2 q" data-a="add">+ Добавить</button></div>
  ${D.length ? D.slice().reverse().map(e => { const c = C(e.cig) || { name: e.name }; return `<div class="card cg"><img src="${esc(img(c))}" alt=""><span class="t"><span class="row"><b style="font-size:14px">${esc(e.name)}</b><span class="dots" style="font-size:13px">${e.r ? '★'.repeat(e.r) + '<span style="color:#4A4036">' + '★'.repeat(5 - e.r) + '</span>' : '<span class="st-low">без оценки</span>'}</span></span><span class="mute">${esc(dlabel(e.date))}${e.zone ? ' · ' + esc(e.zone) : ''}${e.drink ? ' · ' + esc(e.drink.toLowerCase()) : ''}</span>${e.note ? `<i style="font-size:12.5px;color:#DCD3C6">«${esc(e.note)}»</i>` : ''}</span></div>`; }).join('') : '<p class="mute">Пока пусто. Когда фумелье подаст вам сигару, он отметит её здесь, а на следующий день бот попросит её оценить.</p>'}`;
}

// ---------- рабочий режим ----------
function work() {
  const W = S.wk, D = [0, 1, 2, 3, 4, 5, 6].map(n => dkey(addDays(n))); if (!W.date) W.date = D[0];
  const seg = `<div class="seg"><button aria-pressed="${W.mode === 'gs'}" data-a="wm" data-v="gs">Гости</button><button aria-pressed="${W.mode === 'rs'}" data-a="wm" data-v="rs">Резервы</button></div>`;
  if (W.card) return vGuestCard();
  if (W.mode === 'gs') {
    return `<h2>Рабочий режим</h2>${seg}<button class="btn" data-a="scan">Сканировать QR гостя</button>
    <p class="hint">Попросите гостя открыть «Дневник» → «Показать QR-код фумелье» и отсканируйте его: откроется карточка гостя, где можно отметить сигару.</p>`;
  }
  const day = W.day;
  if (W.mode === 'rs') return `<h2>Рабочий режим</h2>${seg}${day ? (day.reserves.map(r => `<div class="card"><div class="row"><b>${esc(r.name)}</b><span class="${r.status === 'подтверждён' ? 'st-in' : 'st-low'}">${esc(r.status)}</span></div><span class="mute">${esc(r.guest)}${r.date ? ' · к ' + esc(dlabel(r.date)).toLowerCase() : ''}</span>${r.status === 'ожидает' ? `<div class="row" style="justify-content:flex-start"><button class="btn2" data-a="rsst" data-id="${esc(r.id)}" data-v="подтверждён">Есть, отложили</button><button class="btn2 q" data-a="rsst" data-id="${esc(r.id)}" data-v="нет в наличии">Нет в наличии</button></div>` : `<button class="btn2 q" data-a="rsst" data-id="${esc(r.id)}" data-v="выдан">Выдан</button>`}</div>`).join('') || '<p class="mute">Резервов нет.</p>') : '<p class="mute">Загрузка…</p>'}`;
  const A = W.add, T = times(W.date, true); if (!T.includes(A.time)) A.time = T.find(t => t >= '19:00') || T[0] || '';
  const zones = [...new Set((S.data.tables || []).map(t => t.zone))]; if (!zones.includes(A.zone)) A.zone = zones[0] || '';
  const st = { 'ожидает': 'st-low', 'подтверждена': 'st-in', 'пришёл': 'st-in' };
  return `<h2>Рабочий режим</h2>${seg}<div class="hs">${D.map(d => `<button class="chip" aria-pressed="${W.date === d}" data-a="wd" data-v="${d}">${esc(dlabel(d))}</button>`).join('')}</div>
  ${day ? (day.bookings.map(b => `<div class="card"><div class="row"><b>${esc(b.time)} · ${esc(b.table)}</b><span class="${st[b.status] || 'st-out'}">${esc(b.status)}</span></div><span class="mute">${esc(b.name)}${b.phone ? ' · ' + esc(b.phone) : ''} · ${esc(b.guests)} гост. · ${esc(b.src)}</span>${b.comment ? `<span class="mute">«${esc(b.comment)}»</span>` : ''}
    ${b.status === 'ожидает' ? `<div class="row" style="justify-content:flex-start"><button class="btn2" data-a="bst" data-id="${esc(b.id)}" data-v="подтверждена">Подтвердить</button><button class="btn2 q" data-a="bst" data-id="${esc(b.id)}" data-v="отклонена">Отклонить</button></div>` : b.status === 'подтверждена' ? `<div class="row" style="justify-content:flex-start"><button class="btn2" data-a="bst" data-id="${esc(b.id)}" data-v="пришёл">Пришёл</button><button class="btn2 q" data-a="bst" data-id="${esc(b.id)}" data-v="не пришёл">Не пришёл</button>${/^\d+$/.test(b.tg) ? `<button class="btn2 q" data-a="gcard" data-v="${esc(b.tg)}">Карточка</button>` : ''}</div>` : ''}</div>`).join('') || '<p class="mute">Броней нет.</p>') : '<p class="mute">Загрузка…</p>'}
  <div class="lab">Бронь по телефону, из Instagram, от консьержа</div>
  <div class="card"><label class="mute" for="wn">Имя гостя</label><input class="in" id="wn" value="${esc(A.name)}"><label class="mute" for="wp">Телефон</label><input class="in" id="wp" type="tel" value="${esc(A.phone)}">
  <div class="row"><span class="mute">Время</span><select class="in" id="wt" style="width:auto">${T.map(t => `<option ${A.time === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div class="row"><span class="mute">Гостей</span><select class="in" id="wg" style="width:auto">${Array.from({ length: 15 }, (_, i) => i + 1).map(g => `<option ${A.guests === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
  <div class="row"><span class="mute">Источник</span><select class="in" id="ws" style="width:auto">${['телефон', 'Instagram', 'консьерж', 'на месте'].map(s => `<option ${A.src === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
  <div class="chips">${zones.map(z => `<button class="chip" aria-pressed="${A.zone === z}" data-a="wz" data-v="${esc(z)}">${esc(z)}</button>`).join('')}</div>
  ${A.tables ? planHtml(A.tables.filter(t => t.zone === A.zone), A.zone, A.table, A.guests, 'wtb') : '<button class="btn2" data-a="wavail">Показать свободные столы</button>'}
  <button class="btn" data-a="wadd" ${A.table && A.name && !S.busy ? '' : 'disabled'}>Внести бронь</button></div>`;
}
function vGuestCard() {
  const W = S.wk, g = W.card, D = g.diary, rated = D.filter(e => e.r), like = rated.filter(e => e.r >= 4), bad = rated.filter(e => e.r <= 3);
  if (W.picking) {
    const K = W.pick, q = K.q.toLowerCase(), L = S.data.cigars.filter(c => !q || c.name.toLowerCase().includes(q)).slice(0, 8);
    const drinks = ['Выдержанный ром', 'Бурбон', 'Виски', 'Коньяк', 'Шампанское', 'Вино', 'Эспрессо', 'Чай', 'Без напитка'];
    return `<button class="back" data-a="wpickx">← Карточка гостя</button><h2>Что курит ${esc(g.name)}?</h2><input class="in" id="psrch" type="search" placeholder="Найти сигару" value="${esc(K.q)}" aria-label="Найти сигару">
    ${g.reserves.length ? `<div class="lab">Отложено гостем</div>${g.reserves.map(r => `<button class="chip" style="min-height:44px;border-radius:10px" aria-pressed="${K.c === r.cig}" data-a="pc" data-v="${esc(r.cig)}">${esc(r.name)}</button>`).join('')}` : ''}
    <div style="display:flex;flex-direction:column;gap:6px">${L.map(c => `<button class="chip" style="min-height:44px;border-radius:10px;text-align:left" aria-pressed="${K.c === c.id}" data-a="pc" data-v="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>
    <div class="lab">Напиток</div><div class="chips">${drinks.map(n => `<button class="chip" aria-pressed="${K.drink === n}" data-a="pd" data-v="${n}">${n}</button>`).join('')}</div>
    <button class="btn" data-a="psave" ${K.c && !S.busy ? '' : 'disabled'}>Сохранить в дневник гостя</button>`;
  }
  return `<button class="back" data-a="wcardx">← Рабочий режим</button><div class="card light"><span class="lab">Гость</span><h2 style="color:#1F1A17">${esc(g.name)}</h2><span class="mute">${g.card && g.card !== '—' ? esc(g.card) + ' Card · ' : ''}${D.length} сигар в дневнике${g.phone ? ' · ' + esc(g.phone) : ''}</span></div>
  ${g.reserves.length ? `<div class="card" style="border-color:var(--gold)"><span class="lab" style="color:var(--gold)">Отложил к визиту</span>${g.reserves.map(r => `<b>${esc(r.name)}</b>`).join('')}</div>` : ''}
  <div class="card"><span class="lab">Что любит</span>${like.slice(-4).reverse().map(e => `<div class="row"><span>${esc(e.name)}</span><span class="dots">★ ${e.r}</span></div>`).join('') || '<span class="mute">Оценок пока нет</span>'}</div>
  ${bad.length ? `<div class="card"><span class="lab">Не предлагать</span>${bad.map(e => `<span>${esc(e.name)} — ★ ${e.r}${e.tags ? ' · ' + esc(e.tags) : ''}</span>`).join('')}</div>` : ''}
  ${D.filter(e => e.note).length ? `<div class="card"><span class="lab">Заметки гостя</span>${D.filter(e => e.note).slice(-3).map(e => `<i style="font-size:13px">«${esc(e.note)}»</i>`).join('')}</div>` : ''}
  <label class="lab" for="snote">Заметка персонала (гость не видит)</label><textarea class="in" id="snote" rows="2">${esc(g.notes)}</textarea><button class="btn2 q" data-a="snote">Сохранить заметку</button>
  <button class="btn" data-a="wpick">Отметить сигару этого визита</button>`;
}
async function loadWork() {
  const W = S.wk;
  try {
    if (W.mode === 'gs') return;
    else { W.day = null; render(true); W.day = await post('staffDay', { date: W.date }); }
  } catch (e) { toast(e.message); }
  render(true);
}

// ---------- каркас ----------
function gate() {
  return `<div class="gate"><h2>Добро пожаловать</h2><p class="mute">Приложение содержит информацию о табачной и алкогольной продукции. Подтвердите, что вам исполнился ${esc(cfg('Минимальный возраст') || '21')} год.</p><button class="btn" data-a="age">Мне есть ${esc(cfg('Минимальный возраст') || '21')} год</button><p class="hint">Нажимая кнопку, вы соглашаетесь на обработку данных Telegram-профиля для брони и сигарного дневника.</p></div>`;
}
function render(keep) {
  const y = keep ? scr.scrollTop : 0;
  const tabs = [['menu', 'Меню'], ['hum', 'Хьюмидор'], ['ev', 'О нас'], ['diary', 'Дневник']]; if (S.role) tabs.push(['work', 'Работа']);
  const aged = lsGet('age21') || (S.me && S.me.consent);
  if (!aged) { scr.innerHTML = gate(); nav.innerHTML = ''; return; }
  const V = { menu: vMenu, hum: hum, book: book, ev: events, diary: diary, work: work }[S.tab] || hum;
  scr.innerHTML = V();
  nav.innerHTML = tabs.map(([k, v]) => `<button data-a="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${v}</button>`).join('');
  const b = $('#badge'); if (S.me && S.me.card && S.me.card !== '—') { b.textContent = S.me.card; b.hidden = false; } else b.hidden = true;
  scr.scrollTop = y;
  if (S.sub && S.sub.k === 'qr' && window.QRCode && S.me) new QRCode($('#qrbox'), { text: 'DVG:' + S.me.id, width: 220, height: 220 });
  if (tg && tg.BackButton) { (S.sub || S.wk.card) ? tg.BackButton.show() : tg.BackButton.hide(); }
}
async function act(a, el) {
  const v = el.dataset.v, id = el.dataset.id;
  const run = async (fn, ok) => { if (S.busy) return; S.busy = true; render(true); try { await fn(); if (ok) toast(ok); if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success'); } catch (e) { toast(e.message); } S.busy = false; render(true); };
  const askWrite = () => new Promise(res => { if (tg && tg.requestWriteAccess && !lsGet('wa')) tg.requestWriteAccess(ok => { if (ok) lsSet('wa', '1'); res(); }); else res(); });
  switch (a) {
    case 'age': lsSet('age21', '1'); render(); if (IN_TG && API) post('consent').catch(() => { }); return;
    case 'tab': S.tab = v; S.sub = null; S.wk.card = null; render(); if (v === 'book' && !S.bk.tables) refreshTables(); if (v === 'work') loadWork(); return;
    case 'back': S.sub = null; return render();
    case 'mm': S.menuMode = v; S.menuSec = ''; return render();
    case 'ms': S.menuSec = v; return render(true);
    case 'cig': S.tab = 'hum'; S.sub = { k: 'cig', id }; S.resDate = ''; return render();
    case 'flt': S.f = v; return render(true);
    case 'br': S.brand = v; return render(true);
    case 'quiz': S.qz = { i: 0, a: [] }; S.sub = { k: 'quiz' }; return render();
    case 'qa': S.qz.a.push(+el.dataset.i); S.qz.i++; return render();
    case 'rd': S.resDate = v; return render(true);
    case 'res': await askWrite(); S.resSending = id; S.resJust = ''; return run(async () => { try { await post('reserve', { cig: id, date: S.resDate }); await loadMe(); S.resJust = id; } finally { S.resSending = ''; } }, 'Готово: сигара отложена');
    case 'unres': return run(async () => { await post('unreserve', { id }); await loadMe(); }, 'Резерв отменён');
    case 'bd': S.bk.date = v; S.bk.userDate = true; S.bk.err = ''; render(true); return refreshTables();
    case 'bt': S.bk.time = v; S.bk.err = ''; return refreshTables();
    case 'bg': S.bk.guests = Math.max(1, Math.min(Math.max(12, ...(S.data.tables || []).map(t => t.max || 0)), S.bk.guests + +v)); S.bk.table = ''; return render(true);
    case 'bz': S.bk.zone = v; S.bk.table = ''; return render(true);
    case 'btb': S.bk.table = v; return render(true);
    case 'book': await askWrite(); return run(async () => { const r = await post('book', { date: S.bk.date, time: S.bk.time, guests: S.bk.guests, table: S.bk.table }); await loadMe(); S.bk.table = ''; await refreshTables(); toast(r.status === 'ожидает' ? 'Заявка отправлена менеджеру' : 'Стол забронирован. Подтверждение — в чате с ботом.'); });
    case 'bcancel': if (tg && tg.showConfirm) { const ok = await new Promise(r => tg.showConfirm('Отменить бронь?', r)); if (!ok) return; } return run(async () => { await post('cancel', { id }); await loadMe(); refreshTables(); }, 'Бронь отменена');
    case 'ig': { const u = 'https://instagram.com/' + String(cfg('Instagram')).replace(/^@/, ''); if (tg && tg.openLink) tg.openLink(u); else window.open(u, '_blank'); return; }
    case 'ph': return openPhoto(v, el.dataset.t);
    case 'dev': { const u = 'https://t.me/daria_stafievskaya'; if (tg && tg.openTelegramLink) tg.openTelegramLink(u); else window.open(u, '_blank'); return; }
    case 'ev': await askWrite(); return run(async () => { await post('event', { id }); await loadMe(); }, 'Вы записаны');
    case 'rate': S.sub = { k: 'rate', id }; S.rt = { r: 0, tags: [], note: '' }; return render();
    case 'rs': S.rt.r = +v; return render(true);
    case 'rtag': { const t = S.rt.tags; t.includes(v) ? t.splice(t.indexOf(v), 1) : t.push(v); return render(true); }
    case 'rlater': return run(async () => { S.me = await post('rateLater', { id: S.sub.id }); S.sub = null; }, 'Хорошо, напомним завтра');
    case 'rsave': return run(async () => { S.me = await post('rate', { id: S.sub.id, r: S.rt.r, tags: S.rt.tags, note: S.rt.note }); S.sub = null; }, 'Сохранено в дневник');
    case 'add': S.add = { q: '', c: '', r: 0 }; S.sub = { k: 'add' }; return render();
    case 'ac': S.add.c = v; return render(true);
    case 'ar': S.add.r = +v; return render(true);
    case 'asave': return run(async () => { S.me = await post('diaryAdd', { cig: S.add.c, r: S.add.r }); S.sub = null; }, 'Добавлено');
    case 'qr': S.sub = { k: 'qr' }; return render();
    // работа
    case 'wm': S.wk.mode = v; render(); return loadWork();
    case 'wd': S.wk.date = v; S.wk.add.tables = null; S.wk.add.table = ''; render(true); return loadWork();
    case 'bst': return run(async () => { await post('bkStatus', { id, status: v }); S.wk.day = await post('staffDay', { date: S.wk.date }); }, 'Статус обновлён');
    case 'rsst': return run(async () => { await post('rsStatus', { id, status: v }); S.wk.day = await post('staffDay', { date: S.wk.date }); }, 'Готово');
    case 'wz': S.wk.add.zone = v; S.wk.add.table = ''; return render(true);
    case 'wavail': return run(async () => { S.wk.add.tables = await post('avail', { date: S.wk.date, time: S.wk.add.time }); });
    case 'wtb': S.wk.add.table = v; return render(true);
    case 'wadd': { const A = S.wk.add; return run(async () => { await post('bkAdd', { name: A.name, phone: A.phone, date: S.wk.date, time: A.time, guests: A.guests, table: A.table, src: A.src || 'телефон' }); S.wk.add = { name: '', phone: '', time: A.time, guests: 2, zone: A.zone, table: '', tables: null, src: A.src }; S.wk.day = await post('staffDay', { date: S.wk.date }); }, 'Бронь внесена'); }
    case 'scan':
      if (!(tg && tg.showScanQrPopup)) return toast('Сканер доступен в Telegram на телефоне');
      tg.showScanQrPopup({ text: 'Наведите на QR-код из дневника гостя' }, t => { if (/^DVG:\d+$/.test(t)) { tg.closeScanQrPopup(); openCard(t.slice(4)); return true; } });
      return;
    case 'gcard': return openCard(v);
    case 'wcardx': S.wk.card = null; S.wk.picking = false; return render();
    case 'wpick': S.wk.picking = true; S.wk.pick = { q: '', c: '', drink: '' }; return render();
    case 'wpickx': S.wk.picking = false; return render();
    case 'pc': S.wk.pick.c = v; return render(true);
    case 'pd': S.wk.pick.drink = v; return render(true);
    case 'psave': return run(async () => { S.wk.card = await post('mark', { tg: S.wk.card.id, cig: S.wk.pick.c, drink: S.wk.pick.drink }); S.wk.picking = false; }, 'Отмечено. Завтра бот попросит гостя оценить.');
    case 'snote': return run(async () => { await post('staffNote', { tg: S.wk.card.id, note: $('#snote').value }); S.wk.card.notes = $('#snote').value; }, 'Заметка сохранена');
  }
}
async function openCard(tgId) { S.busy = true; try { S.wk.card = await post('guest', { tg: tgId }); S.wk.picking = false; } catch (e) { toast(e.message); } S.busy = false; render(); }

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; act(b.dataset.a, b); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'srch') { S.q = t.value; $('#clist').innerHTML = humList(); }
  if (t.id === 'rno') S.rt.note = t.value;
  if (t.id === 'asrch' || t.id === 'psrch') { const K = t.id === 'asrch' ? S.add : S.wk.pick; K.q = t.value; const p = t.selectionStart; render(true); const i = $('#' + t.id); i.focus(); i.setSelectionRange(p, p); }
  if (t.id === 'wn') { S.wk.add.name = t.value; const b = $('[data-a=wadd]'); if (b) b.disabled = !(S.wk.add.table && t.value); }
  if (t.id === 'wp') S.wk.add.phone = t.value;
});
document.addEventListener('change', e => {
  const t = e.target, A = S.wk.add;
  if (t.id === 'wt') { A.time = t.value; A.tables = null; A.table = ''; render(true); }
  if (t.id === 'wg') { A.guests = +t.value; A.table = ''; render(true); }
  if (t.id === 'ws') A.src = t.value;
});

(async function start() {
  if (tg) { try { tg.ready(); tg.expand(); tg.setHeaderColor('#14110F'); tg.setBackgroundColor('#14110F'); tg.BackButton.onClick(() => { if (S.wk.picking) S.wk.picking = false; else if (S.wk.card) S.wk.card = null; else S.sub = null; render(); }); } catch (e) { } }
  const h = (location.hash || '').slice(1), sp = tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param;
  const route = h || sp || '';
  const msgs = [['Загружаем актуальные остатки', 'Хьюмидор, меню и барная карта'], ['Открываем ваш кабинет', 'Дневник и отложенные сигары'], ['Почти готово', '']];
  let mi = 0; scr.innerHTML = loaderHtml(...msgs[0]);
  const tick = setInterval(() => { mi = Math.min(mi + 1, msgs.length - 1); const l = scr.querySelector('.loader'); if (l) l.outerHTML = loaderHtml(...msgs[mi]); }, 2200);
  let cached = null; try { cached = JSON.parse(lsGet('dataCache') || 'null'); } catch (e) { }
  S.meLoading = !!(API && IN_TG);
  const pData = loadData().then(d => { lsSet('dataCache', JSON.stringify(d)); return d; });
  const pMe = loadMe().finally(() => { S.meLoading = false; });
  const applyRoute = () => {
    if (/^rate=/.test(route) && S.me) { S.tab = 'diary'; S.sub = { k: 'rate', id: route.slice(5) }; }
    else if (['menu', 'hum', 'ev', 'diary', 'work'].includes(route)) S.tab = route;
  };
  let shown = false;
  if (cached && cached.cigars) {
    S.data = prepData(cached); clearInterval(tick); applyRoute(); render(); shown = true;
  }
  try { S.data = prepData(await pData); }
  catch (e) { clearInterval(tick); if (!shown) { scr.innerHTML = '<div class="loader"><p class="lt">Не удалось загрузить данные</p><p class="ls">Проверьте интернет и откройте приложение снова.</p></div>'; return; } }
  if (!shown) { clearInterval(tick); applyRoute(); render(); shown = true; } else render(true);
  await pMe;
  if (/^rate=/.test(route) && S.me && !(S.sub && S.sub.k === 'rate')) applyRoute();
  render(true);
  if (S.tab === 'work') loadWork();
})();
}
