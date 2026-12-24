import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { verify, money, projection, filterItems } from './docs/orders.js';

const order = JSON.parse(readFileSync(new URL('./docs/order.json', import.meta.url)));
const base = projection(order,'matching');

test('Проверка всех строк, итог 131 786 рублей, девять предложений', () => {
  verify(order);
  assert.equal(base.items.length,10);
  assert.equal(base.count,9);
  assert.equal(base.rest,1);
  assert.equal(base.sum,13178600);
  assert.equal(money(base.sum).replaceAll(/\s/g,''),'131786₽');
  assert.match(money(1050),/10,50/);
  assert.equal(base.payment,'unpaid');
});
test('Ожидающий тройник не подменён бесплатным товаром', () => {
  const rest=filterItems(base.items,'rest','');
  assert.equal(rest.length,1);
  assert.equal(rest[0].id,10);
  assert.equal(rest[0].lineTotalKopecks,null);
  assert.equal(rest[0].unitPriceKopecks,null);
  assert.equal(rest[0].supplierName,null);
});
test('Поиск по обоим именам и артикулу вместе с фильтром', () => {
  for(const q of ['Ду110, 3 м','sinikon','demo 001','110x3,2'])
    assert.deepEqual(filterItems(base.items,'matched',q).map(i=>i.id),[1]);
  assert.deepEqual(filterItems(base.items,'rest','sinikon'),[]);
  assert.deepEqual(filterItems(base.items,'all','не найдено'),[]);
  assert.equal(base.sum,13178600);
});
test('До подбора неизвестны цены и оплата', () => {
  const state=projection(order,'received');
  assert.equal(state.count,0);
  assert.equal(state.sum,null);
  assert.equal(state.payment,null);
  assert.ok(state.items.every(i=>!i.supplierName && i.unitPriceKopecks===null));
});
test('Оплата не меняет подбор и не модифицирует исходный JSON', () => {
  const ready=projection(order,'ready');
  const paid=projection(order,'paid');
  assert.equal(ready.stage,paid.stage);
  assert.deepEqual(ready.items,paid.items);
  assert.equal(ready.items.at(-1).status,'unavailable');
  assert.equal(paid.payment,'paid');
  assert.equal(ready.payment,'unpaid');
  assert.equal(ready.sum,base.sum);
  assert.equal(order.items.at(-1).status,'pending');
});
test('Выявляет искажённые строки, потерянные позиции и неверные итоги', () => {
  for(const change of [o=>o.items.pop(),o=>o.items[0].quantity++,o=>o.items[1].id=1,
    o=>o.items[0].unitPriceKopecks=-1,o=>o.items[9].unitPriceKopecks=0,
    o=>o.totalKopecks++,o=>o.processedCount--]) {
    const bad=structuredClone(order);
    change(bad);
    assert.throws(()=>verify(bad));
  }
});
test('В поставке оригинальный учебный PDF, совпадает с файлом из архива', () => {
  const bytes=readFileSync(new URL('./docs/'+order.invoice.filename,import.meta.url));
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd');
});
