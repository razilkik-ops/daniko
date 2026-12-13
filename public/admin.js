'use strict';

const $ = selector => document.querySelector(selector);
const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[character]);
const media = id => id?.startsWith('media:') ? '/api?action=image&id='+encodeURIComponent(id.slice(6)) : 'assets/'+encodeURIComponent(id);
const money = value => new Intl.NumberFormat('ru', {style:'currency', currency:'BYN'}).format(value/100);
const tabs = {products:'Каталог', slides:'Слайдер', orders:'Заявки', telegram:'Telegram'};
const statusNames = {pending:'Ожидает отправки', sending:'Отправляется', sent:'Отправлено', failed:'Не отправлено', unknown:'Проверьте доставку'};
const themes = {classic:'Фиолетовая', oro:'Золотая', strong:'Графитовая'};
const tasteSymbols = {chocolate:'Шоколад', nut:'Орех', flower:'Цветы', fruit:'Фрукты', bean:'Зерно'};
const shipment = {agree:'Согласовать по телефону', courier:'Курьер', pickup:'Самовывоз', post:'Почта Беларуси'};
const payment = {agree:'Безналичная оплата по согласованию', card:'Банковская карта', transfer:'Перевод', cod:'Наложенный платёж'};
let store, csrf, active='products', selected=0, dirty=false, busy=false, offset=0, viewId=0;

function showStatus(message='', error=false) {
  const box=$('#status');
  box.textContent=message;
  box.classList.toggle('error',error);
}

async function request(action, {method='GET', body}={}) {
  const headers={};
  if(body!==undefined && !(body instanceof FormData)) {
    headers['Content-Type']='application/json';
    body=JSON.stringify(body);
  }
  if(method!=='GET' && csrf) headers['X-CSRF-Token']=csrf;
  const response=await fetch('/api?action='+action,{method,headers,body,cache:'no-store',signal:AbortSignal.timeout(24000)});
  if(!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Сервер недоступен. Попробуйте позже.');
  }
  const value=await response.json();
  if(!response.ok) {
    const error=new Error(value.error||'Ошибка сервера.');
    error.status=response.status;
    throw error;
  }
  return value;
}

function setStore(value) {
  csrf=value.csrf;
  store={revision:value.revision,products:value.products,slides:value.slides};
  dirty=false;
}

async function begin() {
  try {
    setStore(await request('admin'));
    $('#login').hidden=true;
    $('#workspace').hidden=false;
    $('#logout').hidden=false;
    render();
  } catch(error) {
    $('#login').hidden=false;
    if(error.status!==401) showStatus(error.message,true);
  }
}

function field(title, name, value, settings='') {
  return `<label>${title}<input name="${name}" value="${escapeHtml(value)}" ${settings}></label>`;
}
function area(title,name,value,rows,max,required=false) {
  return `<label class="full">${title}<textarea name="${name}" rows="${rows}" maxlength="${max}" ${required?'required':''}>${escapeHtml(value)}</textarea></label>`;
}
function options(items, selectedValue) {
  return Object.entries(items).map(([id,name])=>`<option value="${escapeHtml(id)}" ${id===String(selectedValue)?'selected':''}>${escapeHtml(name)}</option>`).join('');
}
function select(title,name,value,items) {
  return `<label>${title}<select name="${name}">${options(items,value)}</select></label>`;
}
function check(label,checked,name='enabled') {
  return `<label class="check full"><input type="checkbox" name="${name}" ${checked?'checked':''}>${label}</label>`;
}

function gallery(values, limit) {
  return `<fieldset class="full">
    <legend>${limit===1?'Изображение слайда':'Фотографии'}</legend>
    <div class="gallery-edit">${values.map((id,i)=>`<figure>
      <img src="${media(id)}" alt="">
      <div>${limit>1?`<button class="quiet" type="button" data-image-move="-1" data-index="${i}" aria-label="Переместить фото влево" ${i===0?'disabled':''}>←</button>
      <button class="quiet" type="button" data-image-move="1" data-index="${i}" aria-label="Переместить фото вправо" ${i===values.length-1?'disabled':''}>→</button>`:''}
      <button type="button" class="danger" data-image-remove="${i}">Убрать</button></div>
    </figure>`).join('')}</div>
    <label>${limit>1?'Загрузить фотографии':'Заменить изображение'}<input data-upload type="file" accept="image/png,image/jpeg,image/webp" ${limit>1?'multiple':''} ${limit>1&&values.length>=limit?'disabled':''}></label>
    <small>${limit>1?'Первое фото используется в каталоге. ':''}JPG, PNG или WebP до 4 МБ.</small>
  </fieldset>`;
}

function productEditor(p) {
  return `<form id="editor" class="form-grid">
    ${field('Название','name',p.name,'required maxlength="35"')}
    ${field('Цена за 1 кг, BYN','price',p.price===null?'':p.price/100,'type="number" step="0.01" min="0.01" max="99999.99" required')}
    ${field('Адрес карточки','id',p.id,'required maxlength="48" pattern="[a-z0-9][a-z0-9\\-]{0,47}"')}
    ${select('Цвет карточки','theme',p.theme,themes)}
    ${field('Подзаголовок товара','note',p.note,'required maxlength="110"')}
    ${field('Фасовки, г (через запятую)','weights',p.weights.join(', '),'required maxlength="65"')}
    ${area('Короткий текст в каталоге','card',p.card,2,100,true)}
    ${area('Полное описание','desc',p.desc,5,2500,true)}
    ${select('Степень обжарки','roast',p.roast,{1:'1 из 5',2:'2 из 5',3:'3 из 5',4:'4 из 5',5:'5 из 5'})}
    ${field('Подпись обжарки','roastName',p.roastName,'required maxlength="36"')}
    ${area('Состав (один компонент на строку)','blend',p.blend.join('\n'),3,282)}
    <fieldset class="full">
      <legend>Вкусовой профиль</legend>
      <div class="form-grid">${Array.from({length:6},(_,i)=>
        select('Значок '+(i+1),'taste-icon-'+i,p.taste[i]?.[0]||'bean',tasteSymbols)
        +field('Нота '+(i+1),'taste-name-'+i,p.taste[i]?.[1]||'','maxlength="36"')
      ).join('')}</div>
    </fieldset>
    ${gallery(p.photos,6)}
    ${check('Показывать в каталоге',p.enabled)}
  </form>`;
}

function slideEditor(s) {
  const targets={catalog:'Каталог'};
  store.products.filter(p=>p.enabled).forEach(p=>{targets['coffee/'+p.id]=p.name||p.id;});
  return `<form id="editor" class="form-grid">
    ${field('Строка над заголовком','eyebrow',s.eyebrow,'maxlength="72"')}
    ${field('Подпись кнопки','label',s.label,'required maxlength="36"')}
    ${area('Заголовок (можно разбить на строки)','title',s.title,2,74,true)}
    ${area('Описание','description',s.description,3,220)}
    ${select('Куда ведёт кнопка','target',s.target,targets)}
    ${gallery(s.photo?[s.photo]:[],1)}
    ${check('Показывать первые три упаковки на слайде каталога',s.showCatalogPhotos,'showCatalogPhotos')}
    ${check('Показывать на главной',s.enabled)}
  </form>`;
}

function fromEditor() {
  const editor=$('#editor'), row=store?.[active]?.[selected];
  if(!editor||!row)return;
  const get=key=>editor.elements.namedItem(key)?.value ?? '';
  if(active==='slides') {
    ['eyebrow','title','description','label','target'].forEach(key=>row[key]=get(key));
    row.showCatalogPhotos=editor.elements.showCatalogPhotos.checked;
  } else {
    ['id','name','note','card','desc','roastName','theme'].forEach(key=>row[key]=get(key));
    row.price=get('price')===''?null:Math.round(Number(get('price'))*100);
    row.weights=get('weights').split(/[,;]+/).map(x=>x.trim()).filter(Boolean).map(Number);
    row.roast=Number(get('roast'));
    row.blend=get('blend').split('\n').map(x=>x.trim()).filter(Boolean);
    row.taste=Array.from({length:6},(_,i)=>[get('taste-icon-'+i),get('taste-name-'+i).trim()]).filter(entry=>entry[1]);
  }
  row.enabled=editor.elements.enabled.checked;
}

function markDirty() {
  dirty=true;
  const save=$('[data-save]');
  if(save) save.disabled=false;
  showStatus('Есть несохранённые изменения.');
}

function renderManage() {
  const rows=store[active], plural=active==='products', row=rows[selected];
  $('#workspace-content').innerHTML=`<div class="section-head">
    <h1>${tabs[active]}</h1>
    <div class="toolbar">
      <button type="button" class="quiet" data-add>${plural?'Добавить кофе':'Добавить слайд'}</button>
      <button type="button" data-save ${dirty?'':'disabled'}>Опубликовать изменения</button>
    </div></div>
    <div class="management"><div class="sidebar">${rows.map((entry,i)=>{
      const name=(plural?entry.name:entry.title.replaceAll('\n',' '))||'Без названия';
      const image=plural?entry.photos[0]:entry.photo;
      return `<div class="entry ${i===selected?'selected':''}">
        <button type="button" class="entry-name" data-select="${i}" aria-pressed="${i===selected}">
          ${image?`<img src="${media(image)}" alt="">`:''}
          <span>${escapeHtml(name)}${entry.enabled?'':'<br><small>Скрыто</small>'}</span>
        </button>
        <div class="entry-actions">
          <button type="button" class="quiet" data-move="-1" data-index="${i}" aria-label="Поднять" ${i===0?'disabled':''}>↑</button>
          <button type="button" class="quiet" data-move="1" data-index="${i}" aria-label="Опустить" ${i===rows.length-1?'disabled':''}>↓</button>
        </div></div>`;
    }).join('')}</div>
    <div class="panel">${row? (plural?productEditor(row):slideEditor(row))+
      `<div class="section-nav"><button type="button" class="danger" data-remove>${plural?'Удалить позицию':'Удалить слайд'}</button></div>`:
      `<p class="empty">${plural?'В каталоге пока нет позиций.':'Слайды пока не добавлены.'}</p>`}</div></div>`;
}

function newEntry() {
  if(active==='slides')return {title:'',eyebrow:'',description:'',label:'Выбрать кофе',target:'catalog',photo:'',enabled:true};
  let number=1;
  while(store.products.some(p=>p.id==='coffee-'+number))number++;
  return {id:'coffee-'+number,name:'',note:'',card:'',desc:'',price:null,roast:3,roastName:'Средняя обжарка',blend:[],taste:[],
    weights:[250,500,1000],theme:'classic',photos:[],enabled:true};
}

function moveItem(list,from,to) {
  if(to<0||to>=list.length)return;
  const [entry]=list.splice(from,1);
  list.splice(to,0,entry);
}

async function publish(button) {
  const form=$('#editor');
  if(form&&!form.reportValidity())return;
  fromEditor();
  button.disabled=true;
  busy=true;
  const inputs=[...(form?.querySelectorAll('input:not(:disabled), textarea:not(:disabled), select:not(:disabled)')||[])];
  inputs.forEach(input=>input.disabled=true);
  try {
    setStore(await request('admin',{method:'PUT',body:store}));
    renderManage();
    showStatus('Изменения опубликованы.');
  } catch(error) {
    button.disabled=false;
    inputs.forEach(input=>input.disabled=false);
    showStatus(error.message,true);
  } finally {busy=false;}
}

async function renderOrders(id) {
  $('#workspace-content').innerHTML='<div class="section-head"><h1>Заявки</h1></div><p>Загружаем заявки…</p>';
  const list=await request('orders&offset='+offset);
  if(id!==viewId)return;
  $('#workspace-content').innerHTML=`<div class="section-head"><h1>Заявки</h1><button type="button" class="quiet" data-reload>Обновить</button></div>
  <div class="orders">${list.orders.map(record=>{
    const p=record.payload;
    const when=new Date(record.created).toLocaleString('ru-RU',{timeZone:'Europe/Minsk'});
    return `<details><summary>${record.kind==='order'?'Заказ':'Обращение'} ${escapeHtml(record.number)} · ${when} · ${record.paid?'Оплачено · ':''}${statusNames[record.telegram]||''}</summary>
    ${record.kind==='order'?`<div>${[p.contact.name || 'Быстрый заказ',p.contact.phone,p.contact.email,p.contact.company,p.contact.unp && 'УНП '+p.contact.unp,p.contact.legalAddress].filter(Boolean).map(escapeHtml).join(' · ')}</div>
      <div>${p.items.map(i=>escapeHtml(i.name)+' · '+i.weight+' г × '+i.qty+' · '+money(i.unit*i.qty)).join('<br>')}</div>
      <div>Товары: ${money(p.subtotal??p.total)}${p.discount?'<br>Скидка '+p.rate+'% · −'+money(p.discount)+'<br>За кофе '+money(p.total):''}<br>${shipment[p.delivery]} · ${escapeHtml(p.shipping)}<br>${payment[p.payment]}${p.address?'<br>'+escapeHtml(p.address)+(p.zip?' · '+escapeHtml(p.zip):''):''}</div>`:
      `<div>${escapeHtml(p.email)}</div><div>${escapeHtml(p.message).replaceAll('\n','<br>')}</div>`}
    ${record.kind==='order'?'<button type="button" class="quiet" data-paid="'+escapeHtml(record.id)+'" data-state="'+record.paid+'">'+(record.paid?'Оплачено · отменить отметку':'Отметить оплату')+'</button>':''}
    ${['pending','failed','unknown'].includes(record.telegram)?`<button type="button" class="quiet" data-retry="${escapeHtml(record.id)}" data-unknown="${record.telegram==='unknown'}">Отправить в Telegram</button>`:''}
    </details>`;
  }).join('')||'<p class="empty">Заявок пока нет.</p>'}</div>
  <div class="section-nav">
    <button type="button" class="quiet" data-page="-1" ${offset===0?'disabled':''}>Назад</button>
    <button type="button" class="quiet" data-page="1" ${list.hasMore?'':'disabled'}>Дальше</button>
  </div>`;
}

async function renderTelegram(id) {
  $('#workspace-content').innerHTML='<div class="section-head"><h1>Telegram</h1></div><p>Проверяем настройки…</p>';
  const info=await request('telegram');
  if(id!==viewId)return;
  $('#workspace-content').innerHTML=`<div class="section-head"><h1>Telegram</h1></div>
  <form id="telegram-form" class="panel telegram">
    ${info.configured?`<p>Подключён ${info.username?'@'+escapeHtml(info.username):'бот'}. Группа ${escapeHtml(info.group||'ещё не задана')}.</p>`:'<p>Уведомления о заказах и обращениях будут приходить в закрытую группу.</p>'}
    ${field(info.configured?'Новый токен, если меняете бота':'Токен бота','token','','type="password" autocomplete="off"')}
    ${field('ID группы','group',info.group,'inputmode="numeric" pattern="-[0-9]{4,20}"')}
    <div class="toolbar">
      <button type="button" class="quiet" data-groups>Найти группу бота</button>
      <button type="submit">Подключить</button>
      ${info.group?'<button type="button" class="quiet" data-test-telegram>Отправить тест</button>':''}
    </div>
    <div id="telegram-groups"></div>
  </form>`;
}

async function render() {
  const id=++viewId;
  document.querySelectorAll('[data-tab]').forEach(button=>{
    if(button.dataset.tab===active)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  try {
    if(active==='orders')await renderOrders(id);
    else if(active==='telegram')await renderTelegram(id);
    else renderManage();
  } catch(error) {
    if(id===viewId)showStatus(error.message,true);
  }
}

document.addEventListener('input',event=>{
  if(event.target.form?.id==='editor'&&!event.target.matches('[data-upload]'))markDirty();
});
document.addEventListener('change',async event=>{
  const input=event.target;
  if(!input.matches('[data-upload]')||!input.files.length)return;
  fromEditor();
  const row=store[active][selected], slider=active==='slides';
  const files=Array.from(input.files).slice(0,slider?1:6-row.photos.length);
  input.form.querySelectorAll('input, textarea, select').forEach(control=>control.disabled=true);
  busy=true;
  try {
    for(const file of files) {
      const body=new FormData();
      body.append('image',file);
      const {image}=await request('image',{method:'POST',body});
      if(slider)row.photo=image;else row.photos.push(image);
      markDirty();
    }
    renderManage();
  } catch(error) {
    renderManage();
    showStatus(error.message,true);
  } finally {busy=false;}
});

document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  if(busy) {showStatus('Дождитесь окончания операции.');return;}
  const d=button.dataset;
  if(d.tab) {
    fromEditor();
    active=d.tab;selected=0;offset=0;
    render();return;
  }
  if(button.id==='logout') {
    if(dirty&&!confirm('Выйти и сбросить несохранённые изменения?'))return;
    try {await request('logout',{method:'POST',body:{}});location.reload();}catch(error){showStatus(error.message,true);}
    return;
  }
  if(d.save!==undefined) {await publish(button);return;}
  const rows=store?.[active];
  if(rows && (d.select!==undefined||d.add!==undefined||d.move||d.remove!==undefined||d.imageMove||d.imageRemove!==undefined)) {
    fromEditor();
    if(d.select!==undefined)selected=Number(d.select);
    else {
      if(d.add!==undefined) {rows.push(newEntry());selected=rows.length-1;}
      if(d.move) {const index=Number(d.index);moveItem(rows,index,index+Number(d.move));selected=index+Number(d.move);}
      if(d.remove!==undefined) {
        if(!confirm('Убрать запись из списка? Изменение вступит в силу после публикации.'))return;
        rows.splice(selected,1);selected=Math.max(0,Math.min(selected,rows.length-1));
      }
      if(d.imageMove) {const index=Number(d.index);moveItem(rows[selected].photos,index,index+Number(d.imageMove));}
      if(d.imageRemove!==undefined) {
        if(active==='slides')rows[selected].photo='';
        else rows[selected].photos.splice(Number(d.imageRemove),1);
      }
      markDirty();
    }
    renderManage();return;
  }
  try {
    if(d.reload!==undefined||d.page) {
      if(d.page)offset=Math.max(0,offset+Number(d.page)*50);
      await render();
    }
    if(d.paid) {
      const paid=d.state!=='true';
      if(!confirm(paid?'Подтвердить оплату? Заказ из кабинета будет учтён в накопительной скидке.':'Снять отметку оплаты и пересчитать накопления?'))return;
      button.disabled=true;
      await request('paid',{method:'POST',body:{id:d.paid,paid}});
      await render();
      showStatus(paid?'Оплата отмечена.':'Отметка оплаты снята.');
      return;
    }
    if(d.retry) {
      if(d.unknown==='true'&&!confirm('Сначала проверьте группу. Повторить отправку этой заявки?'))return;
      button.disabled=true;
      const result=await request('retry',{method:'POST',body:{id:d.retry}});
      showStatus(statusNames[result.status]||'Статус обновлён.',result.status!=='sent');
      await render();
    }
    if(d.groups!==undefined) {
      button.disabled=true;
      const token=$('#telegram-form').elements.token.value.trim();
      const {groups}=await request('telegram-groups',{method:'POST',body:{token}});
      $('#telegram-groups').innerHTML=groups.length?groups.map(group=>
        `<p><button type="button" class="quiet" data-group="${escapeHtml(group.id)}">${escapeHtml(group.title)} · ${escapeHtml(group.id)}</button></p>`).join(''):
        '<p>Отправьте в закрытой группе команду /start боту и попробуйте снова.</p>';
    }
    if(d.group)$('#telegram-form').elements.group.value=d.group;
    if(d.testTelegram!==undefined) {
      button.disabled=true;
      await request('telegram-test',{method:'POST',body:{}});
      showStatus('Тестовое сообщение отправлено.');
    }
  } catch(error) {showStatus(error.message,true);}
  finally {if(button.isConnected)button.disabled=false;}
});

document.addEventListener('submit',async event=>{
  const form=event.target;
  event.preventDefault();
  if(form.id==='editor')return;
  const button=form.querySelector('button[type="submit"]');
  button.disabled=true;
  try {
    if(form.id==='login') {
      const value=await request('login',{method:'POST',body:{password:form.elements.password.value}});
      csrf=value.csrf;
      form.reset();
      await begin();
      return;
    }
    if(form.id==='telegram-form') {
      const {token,group}=Object.fromEntries(new FormData(form));
      await request('telegram',{method:'POST',body:{token:token.trim(),group:group.trim()}});
      showStatus('Настройки Telegram сохранены.');
      await render();
    }
  } catch(error) {
    if(form.id==='login') {
      const feedback=form.querySelector('.feedback');
      feedback.textContent=error.message;
      feedback.classList.add('error');
    } else showStatus(error.message,true);
  } finally {button.disabled=false;}
});

window.addEventListener('beforeunload',event=>{
  if(dirty) {event.preventDefault();event.returnValue='';}
});
begin();

// Общая навигация витрины на странице управления.
document.addEventListener('click',event=>{
 const button=event.target.closest('button,a');
 if(!button||button.closest('.admin-area'))return;
 if(button.matches('.menu-btn')){
  const open=button.getAttribute('aria-expanded')!=='true';
  button.setAttribute('aria-expanded',String(open));
  $('#mobile-menu').inert=!open;
  button.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');
 }else if(button.dataset.panel){
  location.href='/#'+(button.dataset.panel==='cart'?'cart-panel':button.dataset.panel);
 }else if(button.matches('a[href^="#"]:not(.skip)')){
  event.preventDefault();location.href='/'+button.getAttribute('href');
 }
});
try{$('.badge').textContent=JSON.parse(localStorage.getItem('daniko.cart')||'[]').reduce((n,i)=>n+i.qty,0)}catch{}
