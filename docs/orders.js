export const money = n => new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2
}).format(n / 100) + ' ₽';

export function verify(order) {
  const {items, totalKopecks, totalCount, processedCount} = order;
  let sum = 0, count = 0;
  const ids = new Set();
  for (const item of items) {
    const {id, quantity, unitPriceKopecks: price, lineTotalKopecks: amount, status} = item;
    if (ids.has(id) || !Number.isSafeInteger(quantity) || quantity <= 0)
      throw new Error('Проверьте номера строк и количество');
    ids.add(id);
    if (status === 'pending') {
      if (price !== null || amount !== null) throw new Error('Неожиданная цена');
      continue;
    }
    if (status !== 'matched' || !item.supplierName || !Number.isSafeInteger(price) ||
        price < 0 || !Number.isSafeInteger(amount) || quantity * price !== amount)
      throw new Error('Некорректная позиция');
    sum += amount;
    count++;
  }
  if (order.currency !== 'RUB' || !Number.isSafeInteger(sum) || sum !== totalKopecks ||
      items.length !== totalCount || count !== processedCount)
    throw new Error('Контрольные суммы не совпадают');
}

export function projection(order, scene) {
  const stage = {received:0, matching:1, ready:2, paid:2}[scene];
  if (stage === undefined) throw new RangeError('Неизвестный сценарий');
  const items = order.items.map(row => {
    if (stage === 0) return { id:row.id, clientName:row.clientName, unit:row.unit,
      quantity:row.quantity, status:'pending', unitPriceKopecks:null, lineTotalKopecks:null };
    if (stage === 2 && row.status === 'pending') return {...row, status:'unavailable'};
    return row;
  });
  const matched = items.filter(i=>i.status === 'matched');
  return {
    items, stage, count:matched.length, rest:items.length - matched.length,
    payment: !matched.length ? null : scene === 'paid' ? 'paid' : order.paymentStatus,
    sum: matched.length ? matched.reduce((s,i)=>s+i.lineTotalKopecks,0) : null
  };
}

const key = s => String(s ?? '').toLowerCase().replaceAll('ё','е').replaceAll('×','x')
  .replaceAll('х','x').replace(/[\s-]/g,'');
export function filterItems(items, tab, query) {
  const term = key(query);
  return items.filter(row =>
    (tab === 'all' || (tab === 'matched') === (row.status === 'matched')) &&
    [row.clientName,row.supplierName,row.supplierSku].some(s=>key(s).includes(term)));
}
