'use strict';
// Определение типов столбцов и расчёт статистики (аналог 3.1.5 в работе)

const DATE_RE = [
  /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/, // ISO 2026-06-15
  /^\d{2}\.\d{2}\.\d{4}$/,                          // 15.06.2026
  /^\d{2}\/\d{2}\/\d{4}$/,                          // 06/15/2026
];

function isNumber(v) {
  if (v === null || v === undefined || v === '') return false;
  const s = String(v).trim().replace(',', '.').replace(/\s/g, '');
  return s !== '' && !isNaN(Number(s)) && isFinite(Number(s));
}
function toNumber(v) {
  return Number(String(v).trim().replace(',', '.').replace(/\s/g, ''));
}
function isDate(v) {
  if (v === null || v === undefined || v === '') return false;
  return DATE_RE.some((re) => re.test(String(v).trim()));
}
function parseDate(v) {
  const s = String(v).trim();
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(s)) {
    const [d, m, y] = s.split('.');
    return new Date(`${y}-${m}-${d}`);
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [m, d, y] = s.split('/');
    return new Date(`${y}-${m}-${d}`);
  }
  return new Date(s);
}

// Определяет тип столбца по выборке значений: 'number' | 'date' | 'text'
function detectType(values) {
  const sample = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '').slice(0, 200);
  if (sample.length === 0) return 'text';
  const numShare = sample.filter(isNumber).length / sample.length;
  if (numShare >= 0.9) return 'number';
  const dateShare = sample.filter(isDate).length / sample.length;
  if (dateShare >= 0.9) return 'date';
  return 'text';
}

// Считает статистику столбца в зависимости от типа
function columnStats(values, type) {
  const nonNull = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  const nullCount = values.length - nonNull.length;
  const base = { count: values.length, nullCount };
  if (type === 'number') {
    const nums = nonNull.map(toNumber);
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      ...base,
      min: nums.length ? Math.min(...nums) : null,
      max: nums.length ? Math.max(...nums) : null,
      avg: nums.length ? +(sum / nums.length).toFixed(2) : null,
    };
  }
  if (type === 'date') {
    const dates = nonNull.map(parseDate).filter((d) => !isNaN(d));
    return {
      ...base,
      min: dates.length ? new Date(Math.min(...dates)).toISOString().slice(0, 10) : null,
      max: dates.length ? new Date(Math.max(...dates)).toISOString().slice(0, 10) : null,
    };
  }
  const uniq = new Set(nonNull.map((v) => String(v)));
  return { ...base, uniqueCount: uniq.size };
}

// Профилирование всего набора: список столбцов с типами и статистикой
function profile(rows, headers) {
  return headers.map((name) => {
    const values = rows.map((r) => r[name]);
    const type = detectType(values);
    return { name, type, stats: columnStats(values, type) };
  });
}

module.exports = { profile, detectType, columnStats, isNumber, toNumber, isDate, parseDate };
