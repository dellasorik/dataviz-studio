'use strict';
// Генератор демонстрационного CSV (продажи, как в сценарии 5.2 работы)
const fs = require('fs');
const path = require('path');

const regions = ['ЦФО', 'СЗФО', 'ПФО', 'ЮФО', 'УФО', 'СФО'];
const categories = ['Электроника', 'Одежда', 'Дом и быт', 'Спорт', 'Книги'];
const statuses = ['completed', 'completed', 'completed', 'pending', 'cancelled'];
const channels = ['web', 'mobile', 'retail', 'partner'];

function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function pad(n) { return String(n).padStart(2, '0'); }

const rows = [['order_id', 'order_date', 'region', 'category', 'channel', 'status', 'amount', 'customer_id']];
const N = 1200;
for (let i = 1; i <= N; i++) {
  const month = 4 + Math.floor(Math.random() * 3); // апрель–июнь (Q2)
  const day = 1 + Math.floor(Math.random() * 28);
  const date = `2026-${pad(month)}-${pad(day)}`;
  const cat = pick(categories);
  // электроника дороже, рост к концу квартала
  const base = cat === 'Электроника' ? 12000 : cat === 'Дом и быт' ? 5000 : 2500;
  const amount = Math.round((base * (0.4 + Math.random() * 1.6)) * (1 + (month - 4) * 0.12));
  rows.push([
    `ORD-${100000 + i}`,
    date,
    pick(regions),
    cat,
    pick(channels),
    pick(statuses),
    amount,
    `CUST-${1000 + Math.floor(Math.random() * 600)}`,
  ]);
}

const csv = rows.map((r) => r.join(',')).join('\n');
const out = path.join(__dirname, 'sales_sample.csv');
fs.writeFileSync(out, csv);
console.log(`Создан ${out} (${N} строк)`);
