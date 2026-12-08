'use strict';

/* ================= 定義 ================= */
const STORE_KEY = 'mukapo:v1';

const LEVELS = [
  { lv: 1, face: '😑', label: 'ちょっと\nイラッ', pt: 10 },
  { lv: 2, face: '😒', label: 'うざっ', pt: 20 },
  { lv: 3, face: '😤', label: 'ムカッ', pt: 40 },
  { lv: 4, face: '😡', label: 'キレ\nそう', pt: 70 },
  { lv: 5, face: '🌋', label: '大噴火', pt: 120 },
];
const TAGS = ['家事', '言い方', '約束', '育児', 'スマホ・ゲーム', 'お金', '態度', 'その他'];

const GACHA_COST = 100;
const GACHA10_COST = 900;
const PITY = 30; // 30回でSSR確定
const RATES = { N: 60, R: 28, SR: 10, SSR: 2 };
const RARITY_ORDER = ['N', 'R', 'SR', 'SSR'];

const DEFAULT_PRIZES = [
  ['☕', '好きな飲み物1本', 'N'],
  ['🍰', 'コンビニスイーツ', 'N'],
  ['💆', '肩もみ10分', 'N'],
  ['🧺', '洗濯物たたみ1回おまかせ', 'N'],
  ['📺', 'テレビのチャンネル権1日', 'N'],
  ['🍽️', '夫がランチご馳走', 'R'],
  ['🧹', '家事1日まるごと免除', 'R'],
  ['💌', '夫から手書きの反省文', 'R'],
  ['🛁', 'ちょっといい入浴剤', 'R'],
  ['🌸', 'お花を買ってきてもらう', 'R'],
  ['👗', '服 5,000円分', 'SR'],
  ['🍷', '好きなお店でディナー', 'SR'],
  ['💅', 'ネイル代おごり', 'SR'],
  ['😴', '朝寝坊フリーパス1週間', 'SR'],
  ['🛍️', '服 20,000円分お買い物', 'SSR'],
  ['🏝️', '一人で自由な丸1日', 'SSR'],
  ['💆‍♀️', 'エステ・マッサージ', 'SSR'],
].map(([emoji, name, rarity]) => ({ id: uid(), emoji, name, rarity }));

const DEFAULT_SHOP = [
  ['💆', '肩もみ15分', 150],
  ['🍰', 'ちょっといいスイーツ', 250],
  ['🧹', '家事1日まるごと免除', 500],
  ['🍣', '外食（お店えらび権つき）', 1200],
  ['👗', '服 5,000円分', 1500],
  ['👠', '服 10,000円分', 2800],
  ['🏝️', '一人で自由な丸1日', 3000],
].map(([emoji, name, cost]) => ({ id: uid(), emoji, name, cost }));

/* ================= 状態 ================= */
let state = load();
let selLevel = 3;
let selTag = TAGS[0];
let ticketFilter = 'unused';

function freshState() {
  return {
    balance: 0,
    totalEarned: 0,
    memos: [],
    tickets: [],
    prizes: DEFAULT_PRIZES.map(p => ({ ...p })),
    shop: DEFAULT_SHOP.map(s => ({ ...s })),
    pity: 0,
    pulls: 0,
  };
}
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { ...freshState(), ...JSON.parse(raw) };
  } catch (e) { /* 壊れていたら初期化 */ }
  return freshState();
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('保存できませんでした'); }
}

/* ================= ユーティリティ ================= */
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
const $ = s => document.querySelector(s);
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function dayKey(ts) { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
function addPoints(n) {
  state.balance = Math.max(0, state.balance + n);
  if (n > 0) state.totalEarned += n;
  const w = $('#wallet');
  w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump');
}
function vibrate(p) { if (navigator.vibrate) navigator.vibrate(p); }

/* 連続記録日数（今日まで） */
function streakDays() {
  const days = new Set(state.memos.map(m => dayKey(m.ts)));
  let n = 0;
  const d = new Date();
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ================= 描画 ================= */
function renderAll() {
  $('#balance').textContent = state.balance.toLocaleString();
  renderLevels(); renderTags(); renderMemos();
  renderGacha(); renderShop(); renderTickets(); renderSettings();
}

function renderLevels() {
  $('#levels').innerHTML = LEVELS.map(l => `
    <button class="level ${l.lv === selLevel ? 'on' : ''}" data-lv="${l.lv}">
      <span class="face">${l.face}</span>
      <span>${esc(l.label).replace('\n', '<br>')}</span>
      <span class="pt">+${l.pt}</span>
    </button>`).join('');
}
function renderTags() {
  $('#tags').innerHTML = TAGS.map(t => `<button class="chip ${t === selTag ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('');
}
function renderMemos() {
  const list = [...state.memos].sort((a, b) => b.ts - a.ts);
  $('#memo-count').textContent = list.length ? `${list.length}件` : '';
  $('#memo-list').innerHTML = list.length ? list.map(m => {
    const l = LEVELS.find(x => x.lv === m.level) || LEVELS[0];
    return `<li class="memo">
      <span class="face">${l.face}</span>
      <div class="body">
        <div class="text">${esc(m.text)}</div>
        <div class="meta">
          <span>${fmtDate(m.ts)}</span><span>#${esc(m.tag)}</span>
          <span class="gain">+${m.gain}pt</span>
          ${m.lucky ? `<span class="lucky">×${m.lucky}</span>` : ''}
          <button class="del" data-del="${m.id}">削除</button>
        </div>
      </div></li>`;
  }).join('') : '<li class="empty">まだ記録はありません。<br>ムカッとしたら、ここに吐き出そう。</li>';

  const s = streakDays();
  const todayDone = state.memos.some(m => dayKey(m.ts) === dayKey(Date.now()));
  $('#streak-hint').textContent = s > 0
    ? `🔥 ${s}日連続記録中${todayDone ? '' : ' ・今日記録すると連続ボーナス'}`
    : '毎日記録すると連続ボーナスがつくよ';
}

function renderGacha() {
  $('#cost1').textContent = `${GACHA_COST}pt`;
  $('#cost10').textContent = `${GACHA10_COST}pt`;
  $('#btn-gacha1').disabled = state.balance < GACHA_COST || !state.prizes.length;
  $('#btn-gacha10').disabled = state.balance < GACHA10_COST || !state.prizes.length;
  const left = PITY - state.pity;
  const html = RARITY_ORDER.slice().reverse().map(r => {
    const items = state.prizes.filter(p => p.rarity === r);
    return `<div class="rate-group"><span class="rar ${r}">${r}</span> <b>${RATES[r]}%</b>
      ${items.length ? items.map(p => `${p.emoji} ${esc(p.name)}`).join(' / ') : '<span class="hint">（景品なし）</span>'}</div>`;
  }).join('');
  $('#rate-table').innerHTML = html + `<p class="hint">あと${left}回でSSR確定（天井）</p>`;
}

function renderShop() {
  const list = [...state.shop].sort((a, b) => a.cost - b.cost);
  $('#shop-list').innerHTML = list.length ? list.map(s => {
    const pct = Math.min(100, Math.round(state.balance / s.cost * 100));
    return `<li>
      <span class="emoji">${s.emoji}</span>
      <div class="name">${esc(s.name)}<div class="cost">${s.cost.toLocaleString()}pt</div>
        <div class="bar"><i style="width:${pct}%"></i></div></div>
      <button data-buy="${s.id}" ${state.balance < s.cost ? 'disabled' : ''}>交換</button>
    </li>`;
  }).join('') : '<li class="empty">商品がありません。設定から追加できます。</li>';
}

function renderTickets() {
  const unused = state.tickets.filter(t => !t.usedAt);
  $('#ticket-badge').textContent = unused.length || '';
  const list = state.tickets
    .filter(t => ticketFilter === 'used' ? t.usedAt : !t.usedAt)
    .sort((a, b) => (b.usedAt || b.ts) - (a.usedAt || a.ts));
  $('#ticket-list').innerHTML = list.length ? list.map(t => `
    <li class="ticket ${t.rarity || 'N'} ${t.usedAt ? 'used' : ''}">
      <span class="emoji">${t.emoji}</span>
      <div class="info">
        <div class="name">${esc(t.name)}</div>
        <div class="meta">${t.rarity ? `<span class="rar ${t.rarity}">${t.rarity}</span> ` : ''}${t.source === 'shop' ? '交換所' : 'ガチャ'} ・ ${fmtDate(t.ts)}
          ${t.usedAt ? `<br>使用 ${fmtDate(t.usedAt)}` : ''}</div>
      </div>
      ${t.usedAt ? '<span class="stamp">使用済</span>' : `<button data-use="${t.id}">使う</button>`}
    </li>`).join('')
    : `<li class="empty">${ticketFilter === 'used' ? '使用済みのチケットはありません' : 'チケットはまだありません。<br>ガチャか交換所でゲットしよう！'}</li>`;
}

function renderSettings() {
  $('#edit-prizes').innerHTML = RARITY_ORDER.flatMap(r => state.prizes.filter(p => p.rarity === r)).map(p => `
    <li><span class="rar ${p.rarity}">${p.rarity}</span><span>${p.emoji}</span><span class="name">${esc(p.name)}</span>
    <button data-del-prize="${p.id}">削除</button></li>`).join('');
  $('#edit-shop').innerHTML = [...state.shop].sort((a, b) => a.cost - b.cost).map(s => `
    <li><span>${s.emoji}</span><span class="name">${esc(s.name)}</span><span class="hint">${s.cost}pt</span>
    <button data-del-shop="${s.id}">削除</button></li>`).join('');
}

/* ================= 記録 ================= */
function saveMemo() {
  const text = $('#memo-text').value.trim();
  if (!text) { toast('なにがあったか書いてね'); $('#memo-text').focus(); return; }
  const l = LEVELS.find(x => x.lv === selLevel);
  const firstToday = !state.memos.some(m => dayKey(m.ts) === dayKey(Date.now()));

  // ラッキー倍率：2%で×3、10%で×2
  const r = Math.random();
  const lucky = r < 0.02 ? 3 : r < 0.12 ? 2 : 0;
  const base = l.pt * (lucky || 1);

  const memo = { id: uid(), text, level: l.lv, tag: selTag, ts: Date.now(), gain: base, lucky };
  state.memos.push(memo);

  let bonus = 0;
  const streak = streakDays();
  if (firstToday && streak >= 2) bonus = Math.min(streak * 5, 50);
  memo.gain += bonus;

  addPoints(memo.gain);
  save();
  $('#memo-text').value = '';
  renderAll();
  showGain(memo, l, lucky, bonus, streak);
}

function showGain(memo, l, lucky, bonus, streak) {
  const lines = [];
  if (lucky === 3) lines.push('<span class="lucky">🎉 大当たり ×3！</span>');
  else if (lucky === 2) lines.push('<span class="lucky">✨ ラッキー ×2！</span>');
  lines.push(`${l.face} ${esc(l.label.replace('\n', ''))} の記録 +${l.pt * (lucky || 1)}pt`);
  if (bonus) lines.push(`🔥 ${streak}日連続ボーナス +${bonus}pt`);
  lines.push(`<small style="opacity:.8">${comfort()}</small>`);
  openOverlay(`
    <div class="gain-pop">+${memo.gain}pt</div>
    <div class="gain-sub">${lines.join('<br>')}</div>
    <p class="tap">タップで閉じる</p>`, closeOverlay);
  confetti(lucky ? 160 : 60);
  vibrate(lucky ? [40, 60, 40, 60, 120] : 30);
}

function comfort() {
  const msgs = [
    'よく我慢したね。えらい。',
    '書いたぶんだけスッキリ。',
    'そのモヤモヤ、ちゃんとポイントになったよ。',
    '今日もおつかれさま。',
    '怒っていいやつです。',
    'ためたポイントで、いいもの買おう。',
    '夫のツケ、しっかり記録しました。',
  ];
  return msgs[Math.floor(Math.random() * msgs.length)];
}

/* ================= ガチャ ================= */
function rollRarity(minRarity) {
  if (state.pity + 1 >= PITY) return 'SSR';
  let pool = RARITY_ORDER.filter(r => state.prizes.some(p => p.rarity === r));
  if (minRarity) {
    const higher = pool.filter(r => RARITY_ORDER.indexOf(r) >= RARITY_ORDER.indexOf(minRarity));
    if (higher.length) pool = higher;
  }
  const total = pool.reduce((s, r) => s + RATES[r], 0);
  let x = Math.random() * total;
  for (const r of pool) { if ((x -= RATES[r]) < 0) return r; }
  return pool[pool.length - 1];
}
function pullOne(minRarity) {
  let rarity = rollRarity(minRarity);
  let pool = state.prizes.filter(p => p.rarity === rarity);
  if (!pool.length) { pool = state.prizes; rarity = pool[0].rarity; }
  const prize = pool[Math.floor(Math.random() * pool.length)];
  state.pulls++;
  state.pity = prize.rarity === 'SSR' ? 0 : state.pity + 1;
  const ticket = { id: uid(), name: prize.name, emoji: prize.emoji, rarity: prize.rarity, ts: Date.now(), source: 'gacha' };
  state.tickets.push(ticket);
  return ticket;
}

let spinning = false;
function spin(times) {
  const cost = times === 10 ? GACHA10_COST : GACHA_COST;
  if (spinning || state.balance < cost || !state.prizes.length) return;
  spinning = true;
  addPoints(-cost);
  const results = [];
  for (let i = 0; i < times; i++) {
    const guarantee = times === 10 && i === 9 && !results.some(t => RARITY_ORDER.indexOf(t.rarity) >= 2);
    results.push(pullOne(guarantee ? 'SR' : null));
  }
  save();
  renderAll();

  const m = $('#machine');
  m.classList.remove('spin'); void m.offsetWidth; m.classList.add('spin');
  vibrate(20);
  setTimeout(() => {
    m.classList.remove('spin');
    const best = results.reduce((a, b) => RARITY_ORDER.indexOf(b.rarity) > RARITY_ORDER.indexOf(a.rarity) ? b : a);
    // カプセル演出（一番いいレア度の色）。SRの時点で一瞬Rっぽく見せる「昇格」演出あり
    const fake = (best.rarity === 'SSR' && Math.random() < 0.5) ? 'SR' : best.rarity;
    openOverlay(`<div class="capsule ${fake}" id="cap"></div><p class="tap">タップしてあける</p>`, () => {
      if (fake !== best.rarity) {
        const c = $('#cap');
        c.className = `capsule ${best.rarity}`;
        $('#reveal .tap').textContent = '……！？ もう一回タップ';
        flash(); vibrate([30, 40, 30]);
        setOverlayTap(() => revealResults(results, best));
      } else {
        revealResults(results, best);
      }
    });
    spinning = false;
  }, 1100);
}

function revealResults(results, best) {
  flash();
  const big = RARITY_ORDER.indexOf(best.rarity) >= 2;
  if (results.length === 1) {
    const t = results[0];
    openOverlay(`
      <div class="prize-card ${t.rarity}">
        <span class="rar ${t.rarity}">${t.rarity}</span>
        <div class="emoji" style="margin-top:12px">${t.emoji}</div>
        <div class="name">${esc(t.name)}</div>
        <div class="hint">チケットに追加されました</div>
        <button class="primary">やった！</button>
      </div>`, null);
  } else {
    openOverlay(`
      <div style="font-weight:800;font-size:18px">10連の結果</div>
      <div class="multi">${results.map((t, i) => `
        <div class="mini ${t.rarity}" style="animation-delay:${i * 0.12}s">
          <span class="emoji">${t.emoji}</span><span class="rar ${t.rarity}">${t.rarity}</span><br>${esc(t.name)}
        </div>`).join('')}</div>
      <button class="primary" style="width:100%">チケットを確認</button>`, null);
  }
  $('#reveal button').onclick = () => { closeOverlay(); if (results.length > 1) switchView('tickets'); };
  confetti(best.rarity === 'SSR' ? 260 : big ? 140 : 50);
  vibrate(best.rarity === 'SSR' ? [80, 50, 80, 50, 200] : 40);
}

/* ================= 交換所 / チケット ================= */
async function buy(id) {
  const item = state.shop.find(s => s.id === id);
  if (!item || state.balance < item.cost) return;
  if (!await ask(`${item.emoji} ${item.name}\n${item.cost}pt で交換しますか？`)) return;
  addPoints(-item.cost);
  state.tickets.push({ id: uid(), name: item.name, emoji: item.emoji, rarity: null, ts: Date.now(), source: 'shop' });
  save(); renderAll();
  openOverlay(`
    <div class="prize-card">
      <div class="emoji">${item.emoji}</div>
      <div class="name">${esc(item.name)}</div>
      <div class="hint">交換完了！チケットに追加されました</div>
      <button class="primary">OK</button>
    </div>`, null);
  $('#reveal button').onclick = closeOverlay;
  confetti(90); vibrate(40);
}

async function useTicket(id) {
  const t = state.tickets.find(x => x.id === id);
  if (!t || t.usedAt) return;
  if (!await ask(`「${t.name}」を使いますか？\n（夫に見せてから押してね）`, '使う')) return;
  t.usedAt = Date.now();
  save(); renderTickets();
  ticketFilter = 'used';
  document.querySelectorAll('.filter .chip').forEach(c => c.classList.toggle('on', c.dataset.filter === 'used'));
  renderTickets();
  vibrate([20, 30, 60]);
  toast('ポンッ！使用済みにしました');
}

/* ================= 確認ダイアログ ================= */
function ask(msg, okLabel = 'OK') {
  return new Promise(resolve => {
    const d = $('#dialog');
    $('#dialog-msg').textContent = msg;
    $('#dialog-ok').textContent = okLabel;
    d.hidden = false;
    const done = v => { d.hidden = true; $('#dialog-ok').onclick = $('#dialog-cancel').onclick = null; resolve(v); };
    $('#dialog-ok').onclick = () => done(true);
    $('#dialog-cancel').onclick = () => done(false);
  });
}

/* ================= オーバーレイ・演出 ================= */
let overlayTap = null;
function openOverlay(html, onTap) {
  $('#reveal').innerHTML = html;
  $('#overlay').hidden = false;
  overlayTap = onTap;
}
function setOverlayTap(fn) { overlayTap = fn; }
function closeOverlay() { $('#overlay').hidden = true; overlayTap = null; }
function flash() {
  const f = document.createElement('div');
  f.className = 'flash';
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 700);
}

function confetti(n) {
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ['#ff7a9c', '#ffb400', '#4aa3ff', '#b46bff', '#6fd39b', '#ff9a7a'];
  const ps = Array.from({ length: n }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .45,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 16 - 4,
    s: Math.random() * 7 + 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  let frame = 0;
  cancelAnimationFrame(confetti._raf);
  (function tick() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ps.forEach(p => {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    });
    if (++frame < 150) confetti._raf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })();
}

/* ================= 画面切替 ================= */
function switchView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.view === name));
  scrollTo(0, 0);
}

/* ================= イベント ================= */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-lv],[data-tag],[data-del],[data-buy],[data-use],[data-view],[data-filter],[data-del-prize],[data-del-shop]');
  if (!el) return;
  const d = el.dataset;
  if (d.lv) { selLevel = +d.lv; renderLevels(); }
  else if (d.tag) { selTag = d.tag; renderTags(); }
  else if (d.del) {
    const m = state.memos.find(x => x.id === d.del);
    if (m) ask(`この記録を削除しますか？\n（もらった ${m.gain}pt も差し引かれます）`, '削除').then(ok => {
      if (!ok) return;
      state.memos = state.memos.filter(x => x.id !== d.del);
      addPoints(-m.gain); save(); renderAll();
    });
  }
  else if (d.buy) buy(d.buy);
  else if (d.use) useTicket(d.use);
  else if (d.view) switchView(d.view);
  else if (d.filter) {
    ticketFilter = d.filter;
    document.querySelectorAll('.filter .chip').forEach(c => c.classList.toggle('on', c === el));
    renderTickets();
  }
  else if (d.delPrize) { state.prizes = state.prizes.filter(p => p.id !== d.delPrize); save(); renderAll(); }
  else if (d.delShop) { state.shop = state.shop.filter(s => s.id !== d.delShop); save(); renderAll(); }
});

$('#btn-save').onclick = saveMemo;
$('#btn-gacha1').onclick = () => spin(1);
$('#btn-gacha10').onclick = () => spin(10);
$('#overlay').onclick = e => {
  if (e.target.closest('button')) return;
  if (overlayTap) overlayTap();
};

$('#btn-add-prize').onclick = () => {
  const name = $('#new-prize-name').value.trim();
  if (!name) return toast('景品名を入れてね');
  state.prizes.push({ id: uid(), name, emoji: $('#new-prize-emoji').value.trim() || '🎁', rarity: $('#new-prize-rarity').value });
  $('#new-prize-name').value = ''; $('#new-prize-emoji').value = '';
  save(); renderAll(); toast('景品を追加しました');
};
$('#btn-add-shop').onclick = () => {
  const name = $('#new-shop-name').value.trim();
  const cost = parseInt($('#new-shop-cost').value, 10);
  if (!name || !(cost > 0)) return toast('商品名とポイントを入れてね');
  state.shop.push({ id: uid(), name, emoji: $('#new-shop-emoji').value.trim() || '🎁', cost });
  $('#new-shop-name').value = ''; $('#new-shop-emoji').value = ''; $('#new-shop-cost').value = '';
  save(); renderAll(); toast('商品を追加しました');
};

$('#btn-export').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mukapo-backup-${dayKey(Date.now())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#file-import').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.memos) || typeof data.balance !== 'number') throw new Error('bad');
    if (!await ask('今のデータをバックアップの内容で置き換えますか？', '置き換える')) return;
    state = { ...freshState(), ...data };
    save(); renderAll(); toast('復元しました');
  } catch (err) { toast('バックアップファイルを読めませんでした'); }
  e.target.value = '';
};
$('#btn-reset').onclick = async () => {
  if (!await ask('記録・ポイント・チケットを全部消します。本当にいい？', '全部消す')) return;
  state = freshState(); save(); renderAll(); toast('リセットしました');
};

renderAll();
