'use strict';
// Простое файловое хранилище (заменяет PostgreSQL/Redis в демо-версии)
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DS_DIR = path.join(DATA_DIR, 'datasets');
const DASH_FILE = path.join(DATA_DIR, 'dashboards.json');

function ensure() {
  fs.mkdirSync(DS_DIR, { recursive: true });
  if (!fs.existsSync(DASH_FILE)) fs.writeFileSync(DASH_FILE, JSON.stringify({ dashboards: [] }, null, 2));
}
ensure();

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// ---------- Datasets ----------
function saveDataset(meta, rows) {
  ensure();
  const id = meta.id || genId('ds');
  const record = { ...meta, id, rowCount: rows.length, createdAt: new Date().toISOString() };
  fs.writeFileSync(path.join(DS_DIR, `${id}.json`), JSON.stringify({ meta: record, rows }));
  return record;
}

function listDatasets() {
  ensure();
  return fs
    .readdirSync(DS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(DS_DIR, f), 'utf8')).meta)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function loadDataset(id) {
  const p = path.join(DS_DIR, `${id}.json`);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function getDatasetMeta(id) {
  const d = loadDataset(id);
  return d ? d.meta : null;
}

function deleteDataset(id) {
  const p = path.join(DS_DIR, `${id}.json`);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

// ---------- Dashboards ----------
function readDash() {
  ensure();
  return JSON.parse(fs.readFileSync(DASH_FILE, 'utf8'));
}
function writeDash(obj) {
  fs.writeFileSync(DASH_FILE, JSON.stringify(obj, null, 2));
}
function listDashboards() {
  return readDash().dashboards;
}
function getDashboard(id) {
  return readDash().dashboards.find((d) => d.id === id) || null;
}
function createDashboard(name) {
  const db = readDash();
  const dash = { id: genId('dash'), name: name || 'Новый дашборд', widgets: [], createdAt: new Date().toISOString() };
  db.dashboards.push(dash);
  writeDash(db);
  return dash;
}
function addWidget(dashId, widget) {
  const db = readDash();
  const dash = db.dashboards.find((d) => d.id === dashId);
  if (!dash) return null;
  const w = { id: genId('w'), ...widget };
  dash.widgets.push(w);
  writeDash(db);
  return w;
}
function deleteWidget(dashId, widgetId) {
  const db = readDash();
  const dash = db.dashboards.find((d) => d.id === dashId);
  if (!dash) return false;
  dash.widgets = dash.widgets.filter((w) => w.id !== widgetId);
  writeDash(db);
  return true;
}

module.exports = {
  saveDataset, listDatasets, loadDataset, getDatasetMeta, deleteDataset,
  listDashboards, getDashboard, createDashboard, addWidget, deleteWidget,
};
