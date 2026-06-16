'use strict';
/*
 * DataViz Studio — упрощённая демонстрационная версия к ВКР
 * «Разработка веб-приложения для визуализации и анализа больших наборов данных»
 *
 * Один стек (Node.js/JavaScript). Сервер Express отдаёт и REST API, и фронтенд.
 * Хранение — в файлах (data/), агрегация — на сервере. PostgreSQL/Redis в демо
 * заменены файловым хранилищем и движком агрегации на JS.
 */
const express = require('express');
const multer = require('multer');
const Papa = require('papaparse');
const path = require('path');

const { profile } = require('./lib/detect');
const { runQuery } = require('./lib/aggregate');
const store = require('./lib/store');

const app = express();
const PORT = process.env.PORT || 3000;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Datasets ----------

// Загрузка CSV: парсинг -> определение типов -> статистика -> сохранение
app.post('/api/datasets', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Файл не передан (поле "file")' });
    const text = req.file.buffer.toString('utf8');
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
    const rows = parsed.data;
    if (!rows.length) return res.status(400).json({ error: 'Файл пуст или не распознан' });
    const headers = parsed.meta.fields || Object.keys(rows[0]);
    const columns = profile(rows, headers);
    const name = (req.body.name || req.file.originalname || 'dataset').replace(/\.csv$/i, '');
    const meta = store.saveDataset({ name, columns }, rows);
    res.json(meta);
  } catch (e) {
    res.status(500).json({ error: 'Ошибка обработки файла: ' + e.message });
  }
});

app.get('/api/datasets', (req, res) => res.json(store.listDatasets()));

app.get('/api/datasets/:id', (req, res) => {
  const d = store.loadDataset(req.params.id);
  if (!d) return res.status(404).json({ error: 'Набор данных не найден' });
  res.json({ meta: d.meta, sample: d.rows.slice(0, 20) });
});

app.delete('/api/datasets/:id', (req, res) => {
  store.deleteDataset(req.params.id);
  res.json({ ok: true });
});

// Агрегационный запрос к набору данных
app.post('/api/datasets/:id/query', (req, res) => {
  const d = store.loadDataset(req.params.id);
  if (!d) return res.status(404).json({ error: 'Набор данных не найден' });
  try {
    const result = runQuery(d.rows, req.body || {});
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: 'Ошибка запроса: ' + e.message });
  }
});

// Уникальные значения столбца (для фильтров)
app.get('/api/datasets/:id/values/:column', (req, res) => {
  const d = store.loadDataset(req.params.id);
  if (!d) return res.status(404).json({ error: 'Набор данных не найден' });
  const set = new Set();
  for (const r of d.rows) {
    const v = r[req.params.column];
    if (v !== null && v !== undefined && String(v).trim() !== '') set.add(String(v));
    if (set.size > 200) break;
  }
  res.json([...set]);
});

// ---------- Dashboards ----------
app.get('/api/dashboards', (req, res) => res.json(store.listDashboards()));
app.get('/api/dashboards/:id', (req, res) => {
  const d = store.getDashboard(req.params.id);
  if (!d) return res.status(404).json({ error: 'Дашборд не найден' });
  res.json(d);
});
app.post('/api/dashboards', (req, res) => res.json(store.createDashboard(req.body && req.body.name)));
app.post('/api/dashboards/:id/widgets', (req, res) => {
  const w = store.addWidget(req.params.id, req.body || {});
  if (!w) return res.status(404).json({ error: 'Дашборд не найден' });
  res.json(w);
});
app.delete('/api/dashboards/:id/widgets/:wid', (req, res) => {
  store.deleteWidget(req.params.id, req.params.wid);
  res.json({ ok: true });
});

// SPA fallback
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`\n  DataViz Studio запущен:  http://localhost:${PORT}\n`);
});
