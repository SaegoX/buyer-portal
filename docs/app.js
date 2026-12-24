import { verify, money, projection, filterItems } from './orders.js';

const $ = s => document.querySelector(s);
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon = path => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const download = icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5');
const company = icon('M3 21h18M5 21V4h10v17m0-12h5v12M8 8h.5m3 0h.5M8 12h.5m3 0h.5M9 21v-5h2v5');
const check = icon('m5 12 4 4L19 6');
const arrow = icon('m9 6 6 6-6 6');
const clock = icon('M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2');
let order, model;
let tab = 'all';
const scenes = $('#scenario');
const search = $('#q');
const dialog = $('dialog');

function renderPayer() {
  const payer = order.payer;
  $('#intro').innerHTML = `<h1>Заявка № ${escape(order.number)}</h1>
    <button id="payer" aria-haspopup="dialog">${company}<span>${escape(payer.name)}</span>${arrow}</button>`;
  const fields = [['Плательщик',payer.name],['ИНН',payer.inn],['КПП',payer.kpp],
    ['Адрес',payer.address],['Эл. почта',payer.email]];
  $('#details').innerHTML = `<div class="heading"><h2 id="payerTitle">Реквизиты покупателя</h2>
    <button id="close" aria-label="Закрыть" autofocus>×</button></div>
    <dl>${fields.map(([name,value])=>`<dt>${name}</dt><dd>${escape(value)}</dd>`).join('')}</dl>
    <small>${escape(payer.note)}</small>`;
  $('#payer').onclick = () => dialog.showModal();
  $('#close').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
}

function renderStatus() {
  const {stage, payment, count, items, sum} = model;
  const paid = payment === 'paid';
  const titles = ['Заявка принята', `Подобрано ${count} из ${items.length} позиций`, 'Предложение готово'];
  const help = [
    'Проверяем список. Затем подберём товары и уточним цены. Пока от вас ничего не требуется.',
    'Уточняем цену и срок отгрузки последней позиции. Дождитесь полного предложения.',
    paid ? 'Оплата по счёту за 9 позиций получена. Дальше согласуем отгрузку. Для одной позиции нет предложения.' :
    'Для одной позиции нет предложения. Проверьте 9 подобранных товаров и скачайте счёт на них.'
  ];
  const steps = ['Принята','Подбор товаров','Предложение готово'];
  const step = (s,i) => `<li class="${i < stage?'past': i===stage?'now':''}" ${i===stage?'aria-current="step"':''}>
    <i>${i<stage || (i===2 && stage===2)?check:i+1}</i>${s}</li>`;
  const subtitle = paid ? 'Оплачено' : 'Сумма по счёту';
  $('#summary').innerHTML = `<section class="progress card">
    <ol>${steps.map(step).join('')}</ol>
    <div class="message"><h2>${titles[stage]}</h2><p>${help[stage]}</p>
      ${stage ? `<button id="pending">${stage===1?'Что ещё подбирают':'Что не вошло в счёт'} ${arrow}</button>` : ''}
    </div><img src="pipes.svg" alt="">
    </section>
    <section class="bill card">
      <div class="billHead"><h2>Счёт ${payment?'№ '+escape(order.invoice.number):''}</h2>
      <span class="badge ${paid?'green':''}">${paid?'Оплачен':payment?'Не оплачен':'Готовится'}</span></div>
      ${payment ? `<div class="sum">${money(sum)}</div>
       <p>${stage===1?'Пока за '+count+' позиций. После подбора сумма может измениться.':subtitle+' за '+count+' позиций.'}</p>
       <a download="${escape(order.invoice.filename)}" href="./invoice-demo.pdf">${download} Скачать счёт <span>PDF</span></a>
       <small>Учебный счёт · не для оплаты</small>` :
       '<div class="sum">Цены уточняются</div><p>Здесь появится PDF, когда поставщик подтвердит цены.</p>'}
    </section>`;
  if ($('#pending')) $('#pending').onclick = ()=>{
    search.value='';
    setTab('rest');
    $('#tabs [aria-pressed=true]').focus({preventScroll:true});
    $('.list').scrollIntoView({block:'start'});
  };
}

function renderTabs(){
  const {count, rest, stage, items} = model;
  const tabs = [['all','Все',items.length],['matched','Подобраны',count],
    ['rest',stage===2?'Без предложения':'В подборе',rest]];
  $('#tabs').innerHTML = tabs.map(([key,label,n])=>`<button data-tab="${key}" aria-pressed="${tab===key}" ${!n?'disabled':''}>${label} <b>${n}</b></button>`).join('');
}
function setTab(key) {
  tab = key;
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  renderRows();
}
function row(item) {
  const ok = item.status === 'matched';
  const waiting = item.status === 'pending';
  const pendingText = waiting?'В подборе':'Нет предложения';
  const eta = item.shippingEta?.split(' после оплаты')[0].replace(/(\d)-(\d)/,'$1–$2');
  const label = (title, value) => `<td data-label="${title}">${value}</td>`;
  return `<tr class="${ok?'':'open'}">
    <td class="idx">${escape(item.id)}</td>
    <th scope="row" data-label="Ваша заявка">${escape(item.clientName)}</th>
    <td data-label="Предложение поставщика">${ok?
      escape(item.supplierName)+'<small>'+escape(item.supplierSku)+'</small>':
      `<span class="pending">${clock}${pendingText}</span>`}</td>
    ${label('Кол-во',item.quantity+' '+escape(item.unit))}
    ${ok?label('Цена',money(item.unitPriceKopecks))+label('Сумма',money(item.lineTotalKopecks))+
      label('Отгрузка',eta ? escape(eta)+(item.shippingEta.includes('после оплаты')?'<small>после оплаты</small>':'') : 'Уточняется'):
      `<td colspan="3">${waiting?'Цена и срок уточняются':'В счёт не включено'}</td>`}
  </tr>`;
}
function renderRows() {
  const visible = filterItems(model.items,tab,search.value);
  $('#results').innerHTML = visible.map(row).join('');
  $('#count').textContent = 'Показано позиций — ' + visible.length;
  $('table').hidden = !visible.length;
  $('#empty').hidden = !!visible.length;
  $('#total').innerHTML = model.sum===null ? 'Стоимость уточняется' :
    `<span>${model.stage===1?'Предварительный итог':'Итого по счёту'} · за все ${model.count} позиций</span><strong>${money(model.sum)}</strong>`;
}
function update() {
  model = projection(order,scenes.value);
  tab='all';
  search.value='';
  renderStatus();
  renderTabs();
  renderRows();
}
async function init() {
  try {
    scenes.value='matching';
    const response = await fetch('./order.json');
    if (!response.ok) throw new Error('Нет данных');
    order = await response.json();
    verify(order);
    document.title = 'Заявка № ' + order.number + ' · Линия';
    renderPayer();
    update();
    $('.list').hidden=false;
    scenes.disabled=false;
  } catch {
    $('#summary').innerHTML = '<div class="card error" role="alert">Не удалось загрузить или проверить заявку. <button id="retry">Повторить</button></div>';
    $('#retry').onclick = init;
  }
}
$('#tabs').onclick = e => {
  const button = e.target.closest('[data-tab]');
  if (button) setTab(button.dataset.tab);
};
$('#clear').onclick = () => {search.value=''; setTab('all'); search.focus();};
search.oninput = renderRows;
scenes.onchange = update;
init();
