// ── Storage helpers ───────────────────────────────────────
const S = {
  get: (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

// ── State ─────────────────────────────────────────────────
let transactions  = S.get('budget_tx', []);
let customCats    = S.get('budget_cats', []);
let spendingLimit = S.get('budget_limit', null);   // number or null
let theme         = S.get('budget_theme', 'light');
let sortMode      = 'date';

// Month navigation: track offset from current month (0 = this month)
const now = new Date();
let viewYear  = now.getFullYear();
let viewMonth = now.getMonth(); // 0-indexed

// ── Built-in categories ───────────────────────────────────
const BASE_CATS = ['Food','Transport','Housing','Health','Entertainment','Shopping','Other'];

const BASE_COLORS = {
  Food:'#f97316', Transport:'#3b82f6', Housing:'#8b5cf6',
  Health:'#22c55e', Entertainment:'#ec4899', Shopping:'#eab308', Other:'#64748b',
};

// Palette for custom categories
const EXTRA_PALETTE = ['#06b6d4','#a855f7','#10b981','#f43f5e','#0ea5e9','#d97706','#84cc16'];

function catColor(name) {
  if (BASE_COLORS[name]) return BASE_COLORS[name];
  const idx = customCats.indexOf(name);
  return EXTRA_PALETTE[idx % EXTRA_PALETTE.length] ?? '#94a3b8';
}

function allCats() { return [...BASE_CATS, ...customCats]; }

// ── DOM refs ──────────────────────────────────────────────
const balanceEl       = document.getElementById('balance');
const totalIncomeEl   = document.getElementById('total-income');
const totalExpenseEl  = document.getElementById('total-expense');
const themeToggle     = document.getElementById('theme-toggle');
const form            = document.getElementById('transaction-form');
const descEl          = document.getElementById('desc');
const amountEl        = document.getElementById('amount');
const typeEl          = document.getElementById('type');
const categoryEl      = document.getElementById('category');
const newCatInput     = document.getElementById('new-category-input');
const addCatBtn       = document.getElementById('add-category-btn');
const listEl          = document.getElementById('transaction-list');
const noTxMsg         = document.getElementById('no-tx-msg');
const noExpenseMsg    = document.getElementById('no-expense-msg');
const clearBtn        = document.getElementById('clear-btn');
const sortSelect      = document.getElementById('sort-select');
const canvas          = document.getElementById('chart');
const legendEl        = document.getElementById('chart-legend');
const editLimitBtn    = document.getElementById('edit-limit-btn');
const limitForm       = document.getElementById('limit-form');
const limitInput      = document.getElementById('limit-input');
const saveLimitBtn    = document.getElementById('save-limit-btn');
const removeLimitBtn  = document.getElementById('remove-limit-btn');
const limitBar        = document.getElementById('limit-bar');
const limitSpentLabel = document.getElementById('limit-spent-label');
const limitCapLabel   = document.getElementById('limit-cap-label');
const prevMonthBtn    = document.getElementById('prev-month');
const nextMonthBtn    = document.getElementById('next-month');
const monthLabel      = document.getElementById('month-label');
const monthlySummary  = document.getElementById('monthly-summary');

// ── Helpers ───────────────────────────────────────────────
const fmt = n => '$' + Math.abs(n).toFixed(2);

function escHtml(str) {
  return str.replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function todayStr() {
  return new Date().toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
}

function monthKey(y, m) { return `${y}-${String(m+1).padStart(2,'0')}`; }

function txMonth(t) {
  // t.date is like "Apr 4, 2026" — parse it
  const d = new Date(t.date);
  return isNaN(d) ? null : monthKey(d.getFullYear(), d.getMonth());
}

// ── Theme ─────────────────────────────────────────────────
function applyTheme() {
  document.documentElement.setAttribute('data-theme', theme);
  themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
}

themeToggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  S.set('budget_theme', theme);
  applyTheme();
  renderChart(); // canvas needs redraw with new bg colour
});

// ── Category select ───────────────────────────────────────
function populateCategorySelect() {
  const prev = categoryEl.value;
  categoryEl.innerHTML = allCats()
    .map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`)
    .join('');
  if (prev && allCats().includes(prev)) categoryEl.value = prev;
}

addCatBtn.addEventListener('click', () => {
  const name = newCatInput.value.trim();
  if (!name) return;
  if (allCats().map(c => c.toLowerCase()).includes(name.toLowerCase())) {
    newCatInput.value = '';
    return;
  }
  customCats.push(name);
  S.set('budget_cats', customCats);
  populateCategorySelect();
  categoryEl.value = name;
  newCatInput.value = '';
});

// ── Spending limit ────────────────────────────────────────
editLimitBtn.addEventListener('click', () => {
  limitForm.classList.toggle('hidden');
  if (!limitForm.classList.contains('hidden') && spendingLimit) {
    limitInput.value = spendingLimit;
  }
});

saveLimitBtn.addEventListener('click', () => {
  const val = parseFloat(limitInput.value);
  if (isNaN(val) || val <= 0) return;
  spendingLimit = val;
  S.set('budget_limit', spendingLimit);
  limitForm.classList.add('hidden');
  renderLimit();
});

removeLimitBtn.addEventListener('click', () => {
  spendingLimit = null;
  S.set('budget_limit', null);
  limitInput.value = '';
  limitForm.classList.add('hidden');
  renderLimit();
});

function renderLimit() {
  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);

  limitSpentLabel.textContent = fmt(totalExpense) + ' spent';

  if (!spendingLimit) {
    limitBar.style.width = '0%';
    limitBar.className = 'limit-bar';
    limitCapLabel.textContent = 'Limit: —';
    return;
  }

  const pct = Math.min((totalExpense / spendingLimit) * 100, 100);
  limitBar.style.width = pct + '%';
  limitCapLabel.textContent = 'Limit: ' + fmt(spendingLimit);

  limitBar.className = 'limit-bar' +
    (pct >= 100 ? ' over' : pct >= 80 ? ' warn' : '');
}

// ── Monthly summary ───────────────────────────────────────
function renderMonthlySummary() {
  const key = monthKey(viewYear, viewMonth);
  const label = new Date(viewYear, viewMonth, 1)
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  monthLabel.textContent = label;

  const monthTx = transactions.filter(t => txMonth(t) === key);
  const income  = monthTx.filter(t => t.type === 'income').reduce((s,t) => s+t.amount, 0);
  const expense = monthTx.filter(t => t.type === 'expense').reduce((s,t) => s+t.amount, 0);
  const net     = income - expense;

  // Category breakdown for expenses
  const catTotals = {};
  monthTx.filter(t => t.type === 'expense').forEach(t => {
    catTotals[t.category] = (catTotals[t.category] || 0) + t.amount;
  });

  if (monthTx.length === 0) {
    monthlySummary.innerHTML = '<p class="empty-msg">No transactions this month.</p>';
    return;
  }

  const overLimit = spendingLimit && expense > spendingLimit;

  let html = `
    <div class="summary-row"><span class="s-label">Income</span><span class="s-val income">+${fmt(income)}</span></div>
    <div class="summary-row"><span class="s-label">Expenses</span><span class="s-val expense${overLimit?' over':''}">-${fmt(expense)}${overLimit?' ⚠️':''}</span></div>
    <div class="summary-row"><span class="s-label">Net</span><span class="s-val ${net>=0?'income':'expense'}">${net>=0?'+':'-'}${fmt(net)}</span></div>`;

  Object.entries(catTotals)
    .sort((a,b) => b[1]-a[1])
    .forEach(([cat, amt]) => {
      html += `<div class="summary-row">
        <span class="s-label" style="display:flex;align-items:center;gap:6px;">
          <span style="width:8px;height:8px;border-radius:50%;background:${catColor(cat)};display:inline-block;"></span>${escHtml(cat)}
        </span>
        <span class="s-val expense">${fmt(amt)}</span>
      </div>`;
    });

  monthlySummary.innerHTML = html;
}

prevMonthBtn.addEventListener('click', () => {
  viewMonth--;
  if (viewMonth < 0) { viewMonth = 11; viewYear--; }
  renderMonthlySummary();
});

nextMonthBtn.addEventListener('click', () => {
  viewMonth++;
  if (viewMonth > 11) { viewMonth = 0; viewYear++; }
  renderMonthlySummary();
});

// ── Summary (header) ──────────────────────────────────────
function renderSummary() {
  const income  = transactions.filter(t => t.type==='income').reduce((s,t)=>s+t.amount,0);
  const expense = transactions.filter(t => t.type==='expense').reduce((s,t)=>s+t.amount,0);
  const balance = income - expense;
  balanceEl.textContent     = (balance < 0 ? '-' : '') + fmt(balance);
  totalIncomeEl.textContent  = fmt(income);
  totalExpenseEl.textContent = fmt(expense);
}

// ── Transaction list ──────────────────────────────────────
function sortedTransactions() {
  const arr = [...transactions];
  if (sortMode === 'amount-desc') return arr.sort((a,b) => b.amount - a.amount);
  if (sortMode === 'amount-asc')  return arr.sort((a,b) => a.amount - b.amount);
  if (sortMode === 'category')    return arr.sort((a,b) => a.category.localeCompare(b.category));
  return arr.reverse(); // date (newest first)
}

function renderList() {
  listEl.innerHTML = '';
  noTxMsg.style.display = transactions.length ? 'none' : 'block';

  sortedTransactions().forEach(t => {
    const isOver = spendingLimit && t.type === 'expense' && t.amount > spendingLimit * 0.5;
    const li = document.createElement('li');
    li.className = 'tx-item' + (isOver ? ' over-limit' : '');
    li.innerHTML = `
      <div class="tx-left">
        <span class="tx-desc">${escHtml(t.desc)}</span>
        <span class="tx-meta">${escHtml(t.category)} · ${t.date}</span>
      </div>
      <div class="tx-right">
        ${isOver ? '<span class="over-badge">HIGH</span>' : ''}
        <span class="tx-amount ${t.type}">${t.type==='income'?'+':'-'}${fmt(t.amount)}</span>
        <button class="tx-delete" data-id="${t.id}" aria-label="Delete">✕</button>
      </div>`;
    listEl.appendChild(li);
  });
}

// ── Chart ─────────────────────────────────────────────────
function renderChart() {
  const expenses = transactions.filter(t => t.type === 'expense');
  const hasData  = expenses.length > 0;

  noExpenseMsg.style.display = hasData ? 'none' : 'block';
  canvas.style.display       = hasData ? 'block' : 'none';
  legendEl.style.display     = hasData ? 'flex'  : 'none';
  if (!hasData) return;

  const totals = {};
  expenses.forEach(t => { totals[t.category] = (totals[t.category]||0) + t.amount; });

  const labels = Object.keys(totals);
  const values = labels.map(l => totals[l]);
  const colors = labels.map(l => catColor(l));
  const total  = values.reduce((s,v) => s+v, 0);

  const ctx  = canvas.getContext('2d');
  const size = 180;
  canvas.width = canvas.height = size;
  const cx = size/2, cy = size/2, r = 72, inner = 44;

  // Background fill for dark mode hole
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  ctx.clearRect(0, 0, size, size);

  let start = -Math.PI / 2;
  values.forEach((val, i) => {
    const slice = (val / total) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, start + slice);
    ctx.closePath();
    ctx.fillStyle = colors[i];
    ctx.fill();
    start += slice;
  });

  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, 2 * Math.PI);
  ctx.fillStyle = isDark ? '#1e293b' : '#ffffff';
  ctx.fill();

  ctx.fillStyle = isDark ? '#f1f5f9' : '#1e293b';
  ctx.font = 'bold 13px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fmt(total), cx, cy);

  legendEl.innerHTML = labels.map((l, i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${colors[i]}"></span>
      <span>${escHtml(l)} (${Math.round((values[i]/total)*100)}%)</span>
    </div>`).join('');
}

// ── Master render ─────────────────────────────────────────
function render() {
  renderSummary();
  renderLimit();
  renderMonthlySummary();
  renderList();
  renderChart();
}

// ── Events ────────────────────────────────────────────────
form.addEventListener('submit', e => {
  e.preventDefault();
  const desc   = descEl.value.trim();
  const amount = parseFloat(amountEl.value);
  if (!desc || isNaN(amount) || amount <= 0) return;

  transactions.push({
    id: Date.now(), desc, amount,
    type: typeEl.value,
    category: categoryEl.value,
    date: todayStr(),
  });

  S.set('budget_tx', transactions);
  render();
  form.reset();
  populateCategorySelect();
  descEl.focus();
});

listEl.addEventListener('click', e => {
  const btn = e.target.closest('.tx-delete');
  if (!btn) return;
  transactions = transactions.filter(t => t.id !== Number(btn.dataset.id));
  S.set('budget_tx', transactions);
  render();
});

clearBtn.addEventListener('click', () => {
  if (!transactions.length) return;
  if (confirm('Clear all transactions?')) {
    transactions = [];
    S.set('budget_tx', transactions);
    render();
  }
});

sortSelect.addEventListener('change', () => {
  sortMode = sortSelect.value;
  renderList();
});

// ── Init ──────────────────────────────────────────────────
applyTheme();
populateCategorySelect();
render();
