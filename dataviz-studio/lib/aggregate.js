'use strict';
// Движок агрегации (аналог QueryBuilder / агрегационных запросов из 3.1.5, 3.3)
const { toNumber, parseDate } = require('./detect');

// Применение фильтров к строкам
function applyFilters(rows, filters) {
  if (!filters || !filters.length) return rows;
  return rows.filter((row) =>
    filters.every((f) => {
      const cell = row[f.column];
      const v = f.value;
      switch (f.op) {
        case '=': return String(cell) === String(v);
        case '!=': return String(cell) !== String(v);
        case '>': return toNumber(cell) > Number(v);
        case '<': return toNumber(cell) < Number(v);
        case '>=': return toNumber(cell) >= Number(v);
        case '<=': return toNumber(cell) <= Number(v);
        case 'in': return (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim()).includes(String(cell));
        case 'contains': return String(cell).toLowerCase().includes(String(v).toLowerCase());
        default: return true;
      }
    })
  );
}

// Значение группировки: для дат поддерживаются гранулярности day/month/year
function groupKey(row, groupBy, granularity) {
  const raw = row[groupBy];
  if (granularity && granularity !== 'none') {
    const d = parseDate(raw);
    if (!isNaN(d)) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      if (granularity === 'year') return `${y}`;
      if (granularity === 'month') return `${y}-${m}`;
      if (granularity === 'day') return `${y}-${m}-${day}`;
    }
  }
  return raw === null || raw === undefined || raw === '' ? '—' : String(raw);
}

// Одна агрегатная функция над массивом значений
function aggregate(values, fn) {
  const nums = values.map(toNumber).filter((n) => !isNaN(n));
  switch (fn) {
    case 'count': return values.length;
    case 'sum': return +nums.reduce((a, b) => a + b, 0).toFixed(2);
    case 'avg': return nums.length ? +(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : 0;
    case 'min': return nums.length ? Math.min(...nums) : 0;
    case 'max': return nums.length ? Math.max(...nums) : 0;
    case 'count_distinct': return new Set(values.map((v) => String(v))).size;
    default: return values.length;
  }
}

/**
 * Выполняет агрегационный запрос.
 * spec = { groupBy, granularity, aggregations:[{column, fn, alias}], filters, orderBy, desc, limit }
 * Возвращает { columns, rows }.
 */
function runQuery(rows, spec = {}) {
  const filtered = applyFilters(rows, spec.filters);
  const aggs = (spec.aggregations && spec.aggregations.length)
    ? spec.aggregations
    : [{ column: '*', fn: 'count', alias: 'count' }];

  // Без группировки — единая сводка (для KPI)
  if (!spec.groupBy) {
    const out = {};
    aggs.forEach((a) => {
      const vals = a.column === '*' ? filtered.map(() => 1) : filtered.map((r) => r[a.column]);
      out[a.alias || `${a.fn}_${a.column}`] = aggregate(vals, a.fn);
    });
    return { columns: Object.keys(out), rows: [out] };
  }

  // Группировка
  const groups = new Map();
  for (const row of filtered) {
    const key = groupKey(row, spec.groupBy, spec.granularity);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  let result = [];
  for (const [key, groupRows] of groups.entries()) {
    const rec = { [spec.groupBy]: key };
    aggs.forEach((a) => {
      const vals = a.column === '*' ? groupRows.map(() => 1) : groupRows.map((r) => r[a.column]);
      rec[a.alias || `${a.fn}_${a.column}`] = aggregate(vals, a.fn);
    });
    result.push(rec);
  }

  // Сортировка
  const orderBy = spec.orderBy || spec.groupBy;
  result.sort((p, q) => {
    const av = p[orderBy], bv = q[orderBy];
    const an = Number(av), bn = Number(bv);
    let cmp;
    if (!isNaN(an) && !isNaN(bn)) cmp = an - bn;
    else cmp = String(av).localeCompare(String(bv), 'ru');
    return spec.desc ? -cmp : cmp;
  });

  if (spec.limit && spec.limit > 0) result = result.slice(0, spec.limit);
  const columns = [spec.groupBy, ...aggs.map((a) => a.alias || `${a.fn}_${a.column}`)];
  return { columns, rows: result };
}

module.exports = { runQuery, applyFilters, aggregate };
