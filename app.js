'use strict';
{
/* ================= 定義 ================= */
const STORE_KEY = 'mukapo:v1';

const LEVELS = [
  { lv: 1, face: '😑', label: 'ちょっとイラッ', pt: 10 },
  { lv: 2, face: '😒', label: 'うざっ', pt: 20 },
  { lv: 3, face: '😤', label: 'ムカッ', pt: 40 },
  { lv: 4, face: '😡', label: 'キレそう', pt: 70 },
  { lv: 5, face: '🌋', label: '大噴火', pt: 120 },
];
const TAGS = ['家事', '言い方', '約束', '育児', 'スマホ・ゲーム', 'お金', '態度', 'その他'];

const GACHA_COST = 100;
const GACHA10_COST = 900;
const PITY = 30; // 30回でSSR確定
const RATES = { N: 60, R: 28, SR: 10, SSR: 2 };
const RARITY_ORDER = ['N', 'R', 'SR', 'SSR'];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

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

const DEFAULT_PROFILE = { name: 'わたし', avatar: '🌷', bio: 'ムカッとしたら投稿する主義。\nためたポイントで服を買う。' };

/* ================= 状態 ================= */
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
    profile: { ...DEFAULT_PROFILE },
  };
}
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = { ...freshState(), ...JSON.parse(raw) };
      s.profile = { ...DEFAULT_PROFILE, ...(s.profile || {}) };
      return s;
    }
  } catch (e) { /* 壊れていたら初期化 */ }
  return freshState();
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('保存できませんでした'); }
}

let state = load();
let selLevel = 3;
let selTag = TAGS[0];
let ticketFilter = 'unused';
let currentView = 'home';

/* ================= ユーティリティ ================= */
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function dayKey(ts) { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'たった今';
  if (s < 3600) return `${Math.floor(s / 60)}分前`;
  if (s < 86400) return `${Math.floor(s / 3600)}時間前`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}日前`;
  return fmtDate(ts);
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
function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 非対応 */ } }
const levelOf = lv => LEVELS.find(x => x.lv === lv) || LEVELS[0];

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
  const unused = state.tickets.filter(t => !t.usedAt).length;
  $('#heart-dot').hidden = !unused;
  $('#tab-avatar').textContent = state.profile.avatar;
  renderStories(); renderFeed();
  renderGacha(); renderShop(); renderProfile(); renderTickets(); renderSettings();
}

function renderStories() {
  const p = state.profile;
  const streak = streakDays();
  const unused = state.tickets.filter(t => !t.usedAt).sort((a, b) => b.ts - a.ts);
  const items = [`
    <button class="story" data-compose>
      <span class="avatar plain">${esc(p.avatar)}<span class="add">+</span></span>
      <span class="label">投稿する</span>
    </button>`];
  if (streak) items.push(`
    <button class="story" data-goto="home">
      <span class="avatar ring"><span>🔥</span></span>
      <span class="label">${streak}日連続</span>
    </button>`);
  items.push(`
    <button class="story" data-view="gacha">
      <span class="avatar ring"><span>🎰</span></span>
      <span class="label">ガチャ</span>
    </button>`);
  unused.forEach(t => items.push(`
    <button class="story" data-use="${t.id}">
      <span class="avatar ring"><span>${t.emoji}</span></span>
      <span class="label">${esc(t.name)}</span>
    </button>`));
  $('#stories').innerHTML = items.join('');
}

function postHTML(m) {
  const l = levelOf(m.level);
  const p = state.profile;
  const long = m.text.length > 40;
  return `<article class="post" data-post="${m.id}">
    <div class="post-head">
      <span class="avatar ring"><span>${esc(p.avatar)}</span></span>
      <div class="who"><b>${esc(p.name)}</b><small>${l.face} ${l.label}</small></div>
      <button class="icon-btn" data-menu="${m.id}" aria-label="メニュー"><svg><use href="#i-more"/></svg></button>
    </div>
    <div class="media lv${l.lv}" data-media="${m.id}">
      <span class="lv-label">ムカ度 ${l.lv}</span>
      <span class="t ${long ? 'long' : ''}">${esc(m.text)}</span>
      <span class="face">${l.face}</span>
    </div>
    <div class="actions">
      <button class="${m.liked ? 'liked' : ''}" data-like="${m.id}" aria-label="わかる"><svg><use href="#i-heart"/></svg></button>
      <span class="sp"></span>
      <button data-compose aria-label="もう1件投稿"><svg><use href="#i-plus"/></svg></button>
    </div>
    <div class="pts">+${m.gain}pt 獲得${m.lucky ? `<span class="lucky">ラッキー×${m.lucky}</span>` : ''}</div>
    <div class="caption"><b>${esc(p.name)}</b> <span class="tag">#${esc(m.tag)}</span> <span class="tag">#ムカポ</span></div>
    <div class="time">${ago(m.ts)}</div>
  </article>`;
}

function renderFeed() {
  const list = [...state.memos].sort((a, b) => b.ts - a.ts);
  $('#feed').innerHTML = list.length ? list.map(postHTML).join('') : `
    <div class="empty">
      <div class="em-icon"><svg><use href="#i-plus"/></svg></div>
      <b>最初の投稿をしよう</b>
      ムカッとしたことを投稿すると、ポイントがたまります。
      <br><button class="btn grad" data-compose>投稿する</button>
    </div>`;
}

function renderGacha() {
  $('#cost1').textContent = `${GACHA_COST}pt`;
  $('#cost10').textContent = `${GACHA10_COST}pt`;
  $('#btn-gacha1').disabled = state.balance < GACHA_COST || !state.prizes.length;
  $('#btn-gacha10').disabled = state.balance < GACHA10_COST || !state.prizes.length;
  $('#pity').textContent = `あと${PITY - state.pity}回でSSR確定`;
  $('#rate-table').innerHTML = RARITY_ORDER.slice().reverse().map(r => {
    const items = state.prizes.filter(p => p.rarity === r);
    return `<div class="rate-group"><span class="rar ${r}">${r}</span> <b>${RATES[r]}%</b>
      ${items.length ? items.map(p => `${p.emoji} ${esc(p.name)}`).join(' / ') : '<span class="hint">（景品なし）</span>'}</div>`;
  }).join('');
}

function renderShop() {
  const list = [...state.shop].sort((a, b) => a.cost - b.cost);
  $('#shop-list').innerHTML = list.length ? list.map(s => {
    const pct = Math.min(100, Math.round(state.balance / s.cost * 100));
    return `<div class="item">
      <div class="thumb">${s.emoji}<span class="bar"><i style="width:${pct}%"></i></span></div>
      <div class="name">${esc(s.name)}</div>
      <div class="cost">${s.cost.toLocaleString()}pt</div>
      <button class="btn ${state.balance >= s.cost ? 'grad' : 'light'}" data-buy="${s.id}" ${state.balance < s.cost ? 'disabled' : ''}>
        ${state.balance >= s.cost ? '交換する' : `あと${(s.cost - state.balance).toLocaleString()}pt`}</button>
    </div>`;
  }).join('') : '<p class="empty">商品がありません。プロフィールの設定から追加できます。</p>';
}

function renderProfile() {
  const p = state.profile;
  $('#prof-avatar').textContent = p.avatar;
  $('#prof-name').textContent = p.name;
  $('#prof-bio').textContent = p.bio;
  $('#st-posts').textContent = state.memos.length;
  $('#st-earned').textContent = state.totalEarned.toLocaleString();
  $('#st-tickets').textContent = state.tickets.length;
  const list = [...state.memos].sort((a, b) => b.ts - a.ts);
  $('#grid').innerHTML = list.length
    ? list.map(m => `<button class="tile lv${m.level}" data-open="${m.id}"><span>${esc(m.text)}</span></button>`).join('')
    : '<p class="empty" style="grid-column:1/-1">まだ投稿はありません</p>';
}

function renderTickets() {
  const list = state.tickets
    .filter(t => ticketFilter === 'used' ? t.usedAt : !t.usedAt)
    .sort((a, b) => (b.usedAt || b.ts) - (a.usedAt || a.ts));
  $('#ticket-list').innerHTML = list.length ? list.map(t => `
    <li class="ticket ${t.usedAt ? 'used' : ''}">
      <span class="avatar ${t.usedAt ? '' : 'ring'}"><span>${t.emoji}</span></span>
      <div class="info">
        <div class="name">${esc(t.name)}</div>
        <div class="meta">${t.rarity ? `<span class="rar ${t.rarity}">${t.rarity}</span> ` : ''}${t.source === 'shop' ? 'ショップ' : 'ガチャ'} ・ ${ago(t.ts)}${t.usedAt ? ` ・ 使用 ${fmtDate(t.usedAt)}` : ''}</div>
      </div>
      ${t.usedAt ? '<span class="stamp">使用済</span>' : `<button class="btn grad" data-use="${t.id}">使う</button>`}
    </li>`).join('')
    : `<li class="empty">${ticketFilter === 'used' ? '使用済みのチケットはありません' : 'チケットはまだありません。<br>ガチャかショップでゲットしよう'}</li>`;
}

function renderSettings() {
  const p = state.profile;
  $('#in-name').value = p.name;
  $('#in-avatar').value = p.avatar;
  $('#in-bio').value = p.bio.replace(/\n/g, ' ');
  $('#edit-prizes').innerHTML = RARITY_ORDER.flatMap(r => state.prizes.filter(x => x.rarity === r)).map(x => `
    <li><span class="rar ${x.rarity}">${x.rarity}</span><span>${x.emoji}</span><span class="name">${esc(x.name)}</span>
    <button data-del-prize="${x.id}">削除</button></li>`).join('');
  $('#edit-shop').innerHTML = [...state.shop].sort((a, b) => a.cost - b.cost).map(s => `
    <li><span>${s.emoji}</span><span class="name">${esc(s.name)}</span><span class="hint">${s.cost}pt</span>
    <button data-del-shop="${s.id}">削除</button></li>`).join('');
}

/* ================= 投稿 ================= */
function renderCompose() {
  $('#levels').innerHTML = LEVELS.map(l => `
    <button class="level ${l.lv === selLevel ? 'on' : ''}" data-lv="${l.lv}">
      <span class="face">${l.face}</span><span>${l.label}</span><span class="pt">+${l.pt}</span>
    </button>`).join('');
  $('#tags').innerHTML = TAGS.map(t => `<button class="chip ${t === selTag ? 'on' : ''}" data-tag="${esc(t)}">#${esc(t)}</button>`).join('');
  const text = $('#memo-text').value.trim();
  const pv = $('#compose-preview');
  pv.className = `compose-preview lv${selLevel}`;
  pv.innerHTML = text ? esc(text) : '<span class="ph">なにがあった？</span>';
  const s = streakDays();
  const todayDone = state.memos.some(m => dayKey(m.ts) === dayKey(Date.now()));
  $('#streak-hint').textContent = s > 0
    ? `🔥 ${s}日連続投稿中${todayDone ? '' : '。今日投稿すると連続ボーナス'}`
    : '毎日投稿すると連続ボーナスがつくよ';
}
function openCompose() {
  renderCompose();
  $('#compose').hidden = false;
  setTimeout(() => $('#memo-text').focus(), 250);
}
function closeCompose() { $('#compose').hidden = true; }

function saveMemo() {
  const text = $('#memo-text').value.trim();
  if (!text) { toast('なにがあったか書いてね'); $('#memo-text').focus(); return; }
  const l = levelOf(selLevel);
  const firstToday = !state.memos.some(m => dayKey(m.ts) === dayKey(Date.now()));

  // ラッキー倍率：2%で×3、10%で×2
  const r = Math.random();
  const lucky = r < 0.02 ? 3 : r < 0.12 ? 2 : 0;
  const memo = { id: uid(), text, level: l.lv, tag: selTag, ts: Date.now(), gain: l.pt * (lucky || 1), lucky };
  state.memos.push(memo);

  let bonus = 0;
  const streak = streakDays();
  if (firstToday && streak >= 2) bonus = Math.min(streak * 5, 50);
  memo.gain += bonus;

  addPoints(memo.gain);
  save();
  $('#memo-text').value = '';
  closeCompose();
  switchView('home');
  renderAll();
  showGain(memo, l, lucky, bonus, streak);
}

function showGain(memo, l, lucky, bonus, streak) {
  const lines = [];
  if (lucky === 3) lines.push('<span class="lucky">大当たり ×3！</span>');
  else if (lucky === 2) lines.push('<span class="lucky">ラッキー ×2！</span>');
  lines.push(`${l.face} ${l.label} の投稿 +${l.pt * (lucky || 1)}pt`);
  if (bonus) lines.push(`🔥 ${streak}日連続ボーナス +${bonus}pt`);
  openOverlay(`
    <div class="notif">
      <span class="bubble"><svg><use href="#i-heart"/></svg>+${memo.gain}pt</span>
      <div class="lines">${lines.join('<br>')}</div>
      <div class="msg">${comfort()}</div>
      <p class="tap">タップで閉じる</p>
    </div>`, closeOverlay);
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

function toggleLike(id, forceOn) {
  const m = state.memos.find(x => x.id === id);
  if (!m) return;
  m.liked = forceOn ? true : !m.liked;
  save();
  $$(`[data-like="${id}"]`).forEach(b => b.classList.toggle('liked', m.liked));
}
function heartBurst(media) {
  const h = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  h.setAttribute('class', 'big-heart');
  h.innerHTML = '<use href="#i-heart"/>';
  media.appendChild(h);
  setTimeout(() => h.remove(), 950);
}

/* ================= ガチャ ================= */
function rollRarity(minRarity) {
  if (state.pity + 1 >= PITY && state.prizes.some(p => p.rarity === 'SSR')) return 'SSR';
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
  const rarity = rollRarity(minRarity);
  const pool = state.prizes.filter(p => p.rarity === rarity);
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
    // SSRの半分は、最初SRの色で出して「昇格」させる
    const fake = (best.rarity === 'SSR' && Math.random() < 0.5) ? 'SR' : best.rarity;
    openOverlay(`<div class="capsule ${fake}" id="cap"></div><p class="tap">タップしてあける</p>`, () => {
      if (fake !== best.rarity) {
        $('#cap').className = `capsule ${best.rarity}`;
        $('#reveal .tap').textContent = '……！？ もう一回タップ';
        flash(); vibrate([30, 40, 30]);
        overlayTap = () => revealResults(results, best);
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
        <div class="emoji">${t.emoji}</div>
        <div class="name">${esc(t.name)}</div>
        <div class="hint">チケットに追加されました</div>
        <button class="btn grad">やった！</button>
      </div>`, null);
  } else {
    openOverlay(`
      <div style="font-weight:800;font-size:18px">10連の結果</div>
      <div class="multi">${results.map((t, i) => `
        <div class="mini ${t.rarity}" style="animation-delay:${i * 0.12}s">
          <span class="emoji">${t.emoji}</span><span class="rar ${t.rarity}">${t.rarity}</span><br>${esc(t.name)}
        </div>`).join('')}</div>
      <button class="btn grad wide">チケットを見る</button>`, null);
  }
  $('#reveal button').onclick = () => { closeOverlay(); if (results.length > 1) goto('tickets'); };
  confetti(best.rarity === 'SSR' ? 260 : big ? 140 : 50);
  vibrate(best.rarity === 'SSR' ? [80, 50, 80, 50, 200] : 40);
}

/* ================= ショップ / チケット ================= */
async function buy(id) {
  const item = state.shop.find(s => s.id === id);
  if (!item || state.balance < item.cost) return;
  if (!await ask(`${item.emoji} ${item.name}\n${item.cost.toLocaleString()}pt で交換しますか？`, '交換する')) return;
  addPoints(-item.cost);
  state.tickets.push({ id: uid(), name: item.name, emoji: item.emoji, rarity: null, ts: Date.now(), source: 'shop' });
  save(); renderAll();
  openOverlay(`
    <div class="prize-card">
      <div class="emoji">${item.emoji}</div>
      <div class="name">${esc(item.name)}</div>
      <div class="hint">交換完了！チケットに追加されました</div>
      <button class="btn grad">OK</button>
    </div>`, null);
  $('#reveal button').onclick = closeOverlay;
  confetti(90); vibrate(40);
}

async function useTicket(id) {
  const t = state.tickets.find(x => x.id === id);
  if (!t || t.usedAt) return;
  if (!await ask(`${t.emoji}「${t.name}」を使いますか？\n（夫に見せてから押してね）`, '使う')) return;
  t.usedAt = Date.now();
  save();
  ticketFilter = 'used';
  renderAll();
  goto('tickets');
  vibrate([20, 30, 60]);
  toast('ポンッ！使用済みにしました');
}

/* ================= 確認ダイアログ ================= */
function ask(msg, okLabel = 'OK') {
  return new Promise(resolve => {
    $('#dialog-msg').textContent = msg;
    $('#dialog-ok').textContent = okLabel;
    $('#dialog').hidden = false;
    const done = v => { $('#dialog').hidden = true; $('#dialog-ok').onclick = $('#dialog-cancel').onclick = null; resolve(v); };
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
function closeOverlay() { $('#overlay').hidden = true; overlayTap = null; }
function flash() {
  const f = document.createElement('div');
  f.className = 'flash';
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 700);
}

let confettiRaf = 0;
function confetti(n) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5', '#ff3040'];
  const ps = Array.from({ length: n }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .45,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 16 - 4,
    s: Math.random() * 7 + 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  let frame = 0;
  cancelAnimationFrame(confettiRaf);
  const tick = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ps.forEach(p => {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    });
    if (++frame < 150) confettiRaf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  tick();
}

/* ================= 画面切替 ================= */
function switchView(name) {
  currentView = name;
  $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
  $$('.tab[data-view]').forEach(t => t.classList.toggle('on', t.dataset.view === name));
  scrollTo(0, 0);
}
function setPtab(name) {
  $$('.ptabs button').forEach(b => b.classList.toggle('on', b.dataset.ptab === name));
  $$('.ppane').forEach(p => p.classList.toggle('on', p.id === `pane-${name}`));
}
function goto(where) {
  if (where === 'home') { switchView('home'); return; }
  switchView('profile');
  setPtab(where);
  if (where === 'tickets') {
    $$('.seg button').forEach(c => c.classList.toggle('on', c.dataset.filter === ticketFilter));
    renderTickets();
  }
  $('.ptabs').scrollIntoView({ block: 'start' });
}

/* ================= イベント ================= */
let lastTap = { id: null, t: 0 };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-lv],[data-tag],[data-menu],[data-like],[data-media],[data-open],[data-buy],[data-use],[data-view],[data-goto],[data-ptab],[data-filter],[data-del-prize],[data-del-shop],[data-compose]');
  if (!el) return;
  const d = el.dataset;
  if ('compose' in d) openCompose();
  else if (d.lv) { selLevel = +d.lv; renderCompose(); }
  else if (d.tag) { selTag = d.tag; renderCompose(); }
  else if (d.like) toggleLike(d.like);
  else if (d.media) {
    // ダブルタップで「わかる」
    const now = Date.now();
    if (lastTap.id === d.media && now - lastTap.t < 350) {
      toggleLike(d.media, true); heartBurst(el); vibrate(15);
      lastTap = { id: null, t: 0 };
    } else lastTap = { id: d.media, t: now };
  }
  else if (d.menu) {
    const m = state.memos.find(x => x.id === d.menu);
    if (m) ask(`この投稿を削除しますか？\n（もらった ${m.gain}pt も差し引かれます）`, '削除').then(ok => {
      if (!ok) return;
      state.memos = state.memos.filter(x => x.id !== d.menu);
      addPoints(-m.gain); save(); closeOverlay(); renderAll();
    });
  }
  else if (d.open) {
    const m = state.memos.find(x => x.id === d.open);
    if (m) {
      openOverlay(`<div style="background:#fff;color:#111;border-radius:12px;overflow:hidden;text-align:left">${postHTML(m)}</div>`, null);
    }
  }
  else if (d.buy) buy(d.buy);
  else if (d.use) useTicket(d.use);
  else if (d.view) switchView(d.view);
  else if (d.goto) goto(d.goto);
  else if (d.ptab) setPtab(d.ptab);
  else if (d.filter) {
    ticketFilter = d.filter;
    $$('.seg button').forEach(c => c.classList.toggle('on', c === el));
    renderTickets();
  }
  else if (d.delPrize) { state.prizes = state.prizes.filter(p => p.id !== d.delPrize); save(); renderAll(); }
  else if (d.delShop) { state.shop = state.shop.filter(s => s.id !== d.delShop); save(); renderAll(); }
});

$('#memo-text').addEventListener('input', renderCompose);
$('#btn-save').onclick = saveMemo;
$('#compose-close').onclick = closeCompose;
$('#btn-gacha1').onclick = () => spin(1);
$('#btn-gacha10').onclick = () => spin(10);
$('#overlay').onclick = e => {
  if (e.target.closest('button')) return;
  if (e.target === $('#overlay') && !overlayTap) { closeOverlay(); return; }
  if (overlayTap) overlayTap();
};

$('#btn-save-profile').onclick = () => {
  state.profile = {
    name: $('#in-name').value.trim() || DEFAULT_PROFILE.name,
    avatar: $('#in-avatar').value.trim() || DEFAULT_PROFILE.avatar,
    bio: $('#in-bio').value.trim(),
  };
  save(); renderAll(); setPtab('grid'); toast('プロフィールを保存しました');
};
$('#btn-add-prize').onclick = () => {
  const name = $('#new-prize-name').value.trim();
  if (!name) { toast('景品名を入れてね'); return; }
  state.prizes.push({ id: uid(), name, emoji: $('#new-prize-emoji').value.trim() || '🎁', rarity: $('#new-prize-rarity').value });
  $('#new-prize-name').value = ''; $('#new-prize-emoji').value = '';
  save(); renderAll(); toast('景品を追加しました');
};
$('#btn-add-shop').onclick = () => {
  const name = $('#new-shop-name').value.trim();
  const cost = parseInt($('#new-shop-cost').value, 10);
  if (!name || !(cost > 0)) { toast('商品名とポイントを入れてね'); return; }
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
    if (await ask('今のデータをバックアップの内容で置き換えますか？', '置き換える')) {
      state = { ...freshState(), ...data };
      state.profile = { ...DEFAULT_PROFILE, ...(data.profile || {}) };
      save(); renderAll(); toast('復元しました');
    }
  } catch (err) { toast('バックアップファイルを読めませんでした'); }
  e.target.value = '';
};
$('#btn-reset').onclick = async () => {
  if (!await ask('投稿・ポイント・チケットを全部消します。本当にいい？', '全部消す')) return;
  state = freshState(); save(); renderAll(); toast('リセットしました');
};

renderAll();
renderCompose();

// テスト用に一部を公開
window.__mukapo = { get state() { return state; }, set state(v) { state = v; }, save, renderAll };
}
