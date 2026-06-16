'use strict';
/* DataViz Studio — фронтенд (vanilla JS). Маршрутизация, загрузка данных,
   конструктор виджетов с живым предпросмотром, дашборды. Графики — ECharts. */

// ---------- API ----------
const api = {
  async get(u) { const r = await fetch(u); if (!r.ok) throw new Error((await r.json()).error || r.statusText); return r.json(); },
  async post(u, body) { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error((await r.json()).error || r.statusText); return r.json(); },
  async del(u) { const r = await fetch(u, { method: 'DELETE' }); return r.json(); },
  async upload(file, name) { const fd = new FormData(); fd.append('file', file); if (name) fd.append('name', name); const r = await fetch('/api/datasets', { method: 'POST', body: fd }); if (!r.ok) throw new Error((await r.json()).error || r.statusText); return r.json(); },
};

const PALETTE = ['#2e6fb0', '#2c8c7c', '#c9792b', '#16335b', '#7aa6d6', '#5bb1a0'];
const FN_LABEL = { sum: 'Сумма', avg: 'Среднее', count: 'Количество', min: 'Минимум', max: 'Максимум', count_distinct: 'Уникальных' };
const TYPE_LABEL = { bar: 'Столбцы', line: 'Линия', pie: 'Круговая', kpi: 'KPI', table: 'Таблица' };

const state = { route: 'datasets', dataset: null };
const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.add('hidden'), 2600);
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function fmt(n) { return typeof n === 'number' ? n.toLocaleString('ru-RU') : esc(n); }

// ---------- Навигация ----------
document.querySelectorAll('.nav-item').forEach((el) => {
  el.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
    el.classList.add('active');
    state.route = el.dataset.route; state.dataset = null;
    render();
  });
});

function render() {
  if (state.route === 'datasets') return state.dataset ? renderDatasetDetail() : renderDatasets();
  if (state.route === 'dashboards') return renderDashboards();
}

// ---------- Наборы данных ----------
async function renderDatasets() {
  view.innerHTML = `
    <h1>Наборы данных</h1>
    <p class="sub">Загрузите CSV — система определит типы столбцов и посчитает статистику.</p>
    <div id="drop" class="upload">
      <p><b>Перетащите CSV-файл</b> сюда или нажмите для выбора</p>
      <p class="muted">Например, sample/sales_sample.csv из комплекта</p>
      <input id="file" type="file" accept=".csv" hidden />
    </div>
    <h3 style="margin-top:26px;color:var(--navy)">Загруженные наборы</h3>
    <div id="ds-list" class="list"><p class="muted">Загрузка…</p></div>`;

  const drop = $('#drop'), file = $('#file');
  drop.addEventListener('click', () => file.click());
  file.addEventListener('change', () => file.files[0] && doUpload(file.files[0]));
  ['dragover', 'dragenter'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', (ev) => { const f = ev.dataTransfer.files[0]; if (f) doUpload(f); });

  await loadDatasetList();
}

async function loadDatasetList() {
  const box = $('#ds-list'); if (!box) return;
  const items = await api.get('/api/datasets');
  if (!items.length) { box.innerHTML = '<p class="muted">Пока нет наборов. Загрузите первый CSV.</p>'; return; }
  box.innerHTML = items.map((d) => `
    <div class="card tile" data-id="${d.id}">
      <h3>${esc(d.name)}</h3>
      <div class="meta">${fmt(d.rowCount)} строк · ${d.columns.length} столбцов</div>
      <div style="margin-top:8px">${d.columns.slice(0, 5).map((c) => `<span class="pill ${c.type}">${esc(c.name)}</span>`).join('')}${d.columns.length > 5 ? '<span class="pill text">…</span>' : ''}</div>
    </div>`).join('');
  box.querySelectorAll('.tile').forEach((t) => t.addEventListener('click', () => { state.dataset = t.dataset.id; render(); }));
}

async function doUpload(f) {
  if (!/\.csv$/i.test(f.name)) return toast('Нужен файл .csv');
  toast('Загрузка и обработка…');
  try { const meta = await api.upload(f); toast(`Готово: «${meta.name}», ${fmt(meta.rowCount)} строк`); await loadDatasetList(); }
  catch (e) { toast('Ошибка: ' + e.message); }
}

async function renderDatasetDetail() {
  view.innerHTML = '<p class="muted">Загрузка…</p>';
  const { meta, sample } = await api.get('/api/datasets/' + state.dataset);
  const cols = meta.columns;
  view.innerHTML = `
    <div class="flex-between">
      <div><h1>${esc(meta.name)}</h1>
      <p class="sub">${fmt(meta.rowCount)} строк · ${cols.length} столбцов</p></div>
      <div>
        <button class="btn btn-ghost" id="back">← К списку</button>
        <button class="btn btn-teal" id="build">+ Создать виджет</button>
      </div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h3 style="margin-top:0;color:var(--navy)">Столбцы и статистика</h3>
      <table><thead><tr><th>Столбец</th><th>Тип</th><th>Статистика</th></tr></thead><tbody>
      ${cols.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td><span class="pill ${c.type}">${c.type}</span></td><td class="muted">${statText(c)}</td></tr>`).join('')}
      </tbody></table>
    </div>
    <div class="card">
      <h3 style="margin-top:0;color:var(--navy)">Предпросмотр данных (20 строк)</h3>
      <div style="overflow-x:auto"><table><thead><tr>${cols.map((c) => `<th>${esc(c.name)}</th>`).join('')}</tr></thead>
      <tbody>${sample.map((r) => `<tr>${cols.map((c) => `<td>${esc(r[c.name])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    </div>`;
  $('#back').addEventListener('click', () => { state.dataset = null; render(); });
  $('#build').addEventListener('click', () => openBuilder(meta));
}

function statText(c) {
  const s = c.stats || {};
  if (c.type === 'number') return `min ${fmt(s.min)} · max ${fmt(s.max)} · avg ${fmt(s.avg)} · пустых ${s.nullCount}`;
  if (c.type === 'date') return `с ${s.min} по ${s.max} · пустых ${s.nullCount}`;
  return `уникальных ${fmt(s.uniqueCount)} · пустых ${s.nullCount}`;
}

// ---------- Конструктор виджета ----------
function openBuilder(meta, dashId) {
  const modal = $('#modal'), body = $('#modal-body');
  $('#modal-title').textContent = 'Конструктор виджета — ' + meta.name;
  modal.classList.remove('hidden');
  $('#modal-close').onclick = () => modal.classList.add('hidden');

  const cols = meta.columns;
  const numCols = cols.filter((c) => c.type === 'number');
  const dimCols = cols.filter((c) => c.type !== 'number');
  const cfg = {
    type: 'bar', datasetId: meta.id, title: '',
    groupBy: (dimCols[0] || cols[0]).name,
    granularity: 'none',
    agg: { column: numCols[0] ? numCols[0].name : '*', fn: numCols[0] ? 'sum' : 'count' },
    filters: [], orderBy: '', desc: false, limit: 20,
  };

  body.innerHTML = `
    <div class="builder">
      <div>
        <label class="fld">Тип визуализации</label>
        <div class="chips" id="types">
          ${Object.keys(TYPE_LABEL).map((t) => `<div class="chip ${t === cfg.type ? 'sel' : ''}" data-t="${t}">${TYPE_LABEL[t]}</div>`).join('')}
        </div>
        <div id="ctrls"></div>
        <label class="fld">Название виджета</label>
        <input id="w-title" type="text" placeholder="(необязательно)" />
        <div style="margin-top:18px;display:flex;gap:8px">
          <button class="btn btn-teal" id="save-w">Добавить на дашборд</button>
        </div>
      </div>
      <div>
        <label class="fld">Предпросмотр</label>
        <div class="preview"><div id="prev" style="height:340px"></div></div>
      </div>
    </div>`;

  const ctrls = $('#ctrls');
  function renderCtrls() {
    const isKpi = cfg.type === 'kpi';
    ctrls.innerHTML = `
      ${isKpi ? '' : `
      <label class="fld">Группировка (ось X)</label>
      <select id="grp">${cols.map((c) => `<option value="${esc(c.name)}" ${c.name === cfg.groupBy ? 'selected' : ''}>${esc(c.name)} (${c.type})</option>`).join('')}</select>
      <div id="gran-wrap"></div>`}
      <label class="fld">Показатель (агрегация)</label>
      <div style="display:flex;gap:8px">
        <select id="fn" style="flex:0 0 130px">${Object.keys(FN_LABEL).map((f) => `<option value="${f}" ${f === cfg.agg.fn ? 'selected' : ''}>${FN_LABEL[f]}</option>`).join('')}</select>
        <select id="acol">${[{ name: '*' }].concat(numCols).map((c) => `<option value="${esc(c.name)}" ${c.name === cfg.agg.column ? 'selected' : ''}>${c.name === '*' ? '— (строки)' : esc(c.name)}</option>`).join('')}</select>
      </div>
      <label class="fld">Фильтр (необязательно)</label>
      <div style="display:flex;gap:6px">
        <select id="f-col" style="flex:1"><option value="">— нет —</option>${cols.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}</select>
        <select id="f-op" style="flex:0 0 64px"><option value="=">=</option><option value="!=">≠</option><option value=">">&gt;</option><option value="<">&lt;</option><option value="contains">≈</option></select>
        <input id="f-val" type="text" placeholder="значение" style="flex:1" />
      </div>`;
    if (!isKpi) {
      const grp = $('#grp');
      grp.onchange = () => { cfg.groupBy = grp.value; updateGran(); refresh(); };
      updateGran();
    }
    $('#fn').onchange = (e) => { cfg.agg.fn = e.target.value; refresh(); };
    $('#acol').onchange = (e) => { cfg.agg.column = e.target.value; refresh(); };
    ['f-col', 'f-op', 'f-val'].forEach((id) => { const el = $('#' + id); el && (el.onchange = el.oninput = applyFilter); });
  }
  function updateGran() {
    const col = cols.find((c) => c.name === cfg.groupBy);
    const wrap = $('#gran-wrap'); if (!wrap) return;
    if (col && col.type === 'date') {
      wrap.innerHTML = `<label class="fld">Гранулярность даты</label>
        <select id="gran"><option value="month">по месяцам</option><option value="day">по дням</option><option value="year">по годам</option><option value="none">без группировки</option></select>`;
      cfg.granularity = 'month';
      $('#gran').value = 'month';
      $('#gran').onchange = (e) => { cfg.granularity = e.target.value; refresh(); };
    } else { wrap.innerHTML = ''; cfg.granularity = 'none'; }
  }
  function applyFilter() {
    const c = $('#f-col').value, op = $('#f-op').value, v = $('#f-val').value;
    cfg.filters = c && v !== '' ? [{ column: c, op, value: v }] : [];
    refresh();
  }

  $('#types').querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => {
    $('#types').querySelectorAll('.chip').forEach((x) => x.classList.remove('sel'));
    ch.classList.add('sel'); cfg.type = ch.dataset.t; renderCtrls(); refresh();
  }));
  $('#w-title').oninput = (e) => { cfg.title = e.target.value; };
  $('#save-w').onclick = () => saveWidget(cfg, meta, dashId, modal);

  renderCtrls();
  refresh();

  async function refresh() {
    const dom = $('#prev'); if (!dom) return;
    try {
      const result = await api.post(`/api/datasets/${cfg.datasetId}/query`, queryFromCfg(cfg));
      renderWidgetInto(dom, cfg, result);
    } catch (e) { dom.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  }
}

function queryFromCfg(cfg) {
  const q = {
    aggregations: [{ column: cfg.agg.column, fn: cfg.agg.fn, alias: 'value' }],
    filters: cfg.filters, limit: cfg.type === 'pie' ? 12 : cfg.limit, desc: cfg.type === 'bar',
  };
  if (cfg.type !== 'kpi') { q.groupBy = cfg.groupBy; q.granularity = cfg.granularity; }
  return q;
}

// Универсальный рендер виджета (в предпросмотр и на дашборд)
function renderWidgetInto(dom, cfg, result) {
  if (window.__NO_ECHARTS__ && ['bar', 'line', 'pie'].includes(cfg.type)) {
    dom.innerHTML = '<p class="hint">Библиотека графиков (ECharts) не загрузилась — нужен интернет или файл public/vendor/echarts.min.js. Таблица и KPI работают офлайн.</p>';
    return;
  }
  if (cfg.type === 'kpi') {
    const v = result.rows[0] ? result.rows[0].value : 0;
    dom.innerHTML = `<div class="kpi"><div class="big">${fmt(v)}</div><div class="lbl">${esc(FN_LABEL[cfg.agg.fn])}${cfg.agg.column !== '*' ? ' · ' + esc(cfg.agg.column) : ''}</div></div>`;
    return;
  }
  if (cfg.type === 'table') {
    const keyCol = cfg.groupBy;
    dom.innerHTML = `<div style="max-height:320px;overflow:auto"><table><thead><tr><th>${esc(keyCol)}</th><th class="num">${esc(FN_LABEL[cfg.agg.fn])}</th></tr></thead>
      <tbody>${result.rows.map((r) => `<tr><td>${esc(r[keyCol])}</td><td class="num">${fmt(r.value)}</td></tr>`).join('')}</tbody></table></div>`;
    return;
  }
  // ECharts
  if (typeof echarts === 'undefined') { dom.innerHTML = '<p class="muted">График загружается, повторите выбор…</p>'; return; }
  const labels = result.rows.map((r) => r[cfg.groupBy]);
  const values = result.rows.map((r) => r.value);
  let option;
  if (cfg.type === 'pie') {
    option = {
      tooltip: { trigger: 'item' }, color: PALETTE,
      legend: { bottom: 0, type: 'scroll' },
      series: [{ type: 'pie', radius: ['42%', '70%'], center: ['50%', '46%'],
        data: result.rows.map((r) => ({ name: String(r[cfg.groupBy]), value: r.value })),
        label: { formatter: '{b}: {d}%' } }],
    };
  } else {
    option = {
      tooltip: { trigger: 'axis' }, color: PALETTE,
      grid: { left: 50, right: 20, top: 20, bottom: 60 },
      xAxis: { type: 'category', data: labels, axisLabel: { rotate: labels.length > 6 ? 35 : 0 } },
      yAxis: { type: 'value' },
      series: [{
        type: cfg.type === 'line' ? 'line' : 'bar',
        data: values, smooth: true, areaStyle: cfg.type === 'line' ? {} : undefined,
        itemStyle: { color: PALETTE[0] }, barMaxWidth: 46,
      }],
    };
  }
  let chart = echarts.getInstanceByDom(dom);
  if (!chart) chart = echarts.init(dom);
  chart.setOption(option, true);
}

async function saveWidget(cfg, meta, dashId, modal) {
  try {
    if (!dashId) {
      let dashboards = await api.get('/api/dashboards');
      let dash = dashboards[0];
      if (!dash) dash = await api.post('/api/dashboards', { name: 'Мой дашборд' });
      dashId = dash.id;
    }
    const widget = {
      title: cfg.title || `${TYPE_LABEL[cfg.type]} · ${meta.name}`,
      type: cfg.type, datasetId: cfg.datasetId, config: cfg,
    };
    await api.post(`/api/dashboards/${dashId}/widgets`, widget);
    modal.classList.add('hidden');
    toast('Виджет добавлен на дашборд');
  } catch (e) { toast('Ошибка: ' + e.message); }
}

// ---------- Дашборды ----------
async function renderDashboards() {
  view.innerHTML = '<p class="muted">Загрузка…</p>';
  const list = await api.get('/api/dashboards');
  if (!list.length) {
    view.innerHTML = `<h1>Дашборды</h1><p class="sub">Дашбордов пока нет.</p>
      <button class="btn btn-teal" id="new-dash">+ Создать дашборд</button>
      <div class="hint" style="margin-top:16px">Откройте набор данных и нажмите «Создать виджет» — он добавится сюда.</div>`;
    $('#new-dash').onclick = async () => { await api.post('/api/dashboards', { name: 'Мой дашборд' }); renderDashboards(); };
    return;
  }
  const dash = list[0];
  view.innerHTML = `
    <div class="flex-between">
      <div><h1>${esc(dash.name)}</h1><p class="sub">${dash.widgets.length} виджет(ов)</p></div>
      <button class="btn btn-ghost" id="new-dash">+ Новый дашборд</button>
    </div>
    ${dash.widgets.length === 0 ? '<div class="hint">Дашборд пуст. Откройте набор данных и создайте виджет.</div>' : ''}
    <div class="grid" id="grid"></div>`;
  $('#new-dash').onclick = async () => { await api.post('/api/dashboards', { name: 'Дашборд ' + (list.length + 1) }); renderDashboards(); };

  const grid = $('#grid');
  for (const w of dash.widgets) {
    const isFull = w.type === 'table';
    const cell = document.createElement('div');
    cell.className = 'card widget' + (isFull ? ' full' : '');
    cell.innerHTML = `<button class="btn btn-danger btn-sm wdel">Удалить</button><h4>${esc(w.title)}</h4><div class="chart"></div>`;
    grid.appendChild(cell);
    cell.querySelector('.wdel').onclick = async () => { await api.del(`/api/dashboards/${dash.id}/widgets/${w.id}`); renderDashboards(); };
    try {
      const result = await api.post(`/api/datasets/${w.datasetId}/query`, queryFromCfg(w.config));
      renderWidgetInto(cell.querySelector('.chart'), w.config, result);
    } catch (e) { cell.querySelector('.chart').innerHTML = `<p class="muted">Источник недоступен: ${esc(e.message)}</p>`; }
  }
}

// resize charts
window.addEventListener('resize', () => {
  document.querySelectorAll('.chart, #prev').forEach((d) => { const c = window.echarts && echarts.getInstanceByDom(d); if (c) c.resize(); });
});

render();
