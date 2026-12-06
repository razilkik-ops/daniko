'use strict';

const $ = selector => document.querySelector(selector);
const assets = name => 'assets/' + name;
const phpStore = document.querySelector('meta[name="daniko-mode"]')?.content === 'php';
let catalog = Object.create(null);
let slides = [];
const processSteps = [
 ['leaf','Отбор зерна','Выбираем качественные зёрна с лучших плантаций'],
 ['search','Контроль качества','Проверяем каждую партию на чистоту и свежесть'],
 ['fire','Обжарка','Обжариваем небольшими партиями, раскрывая уникальный вкус'],
 ['wind','Охлаждение','Быстро охлаждаем для сохранения аромата'],
 ['pack','Упаковка','Герметичная упаковка сохраняет свежесть и вкус']
];
const perks = [['gem','Премиальное зерно','Отборные арабика и робуста'],['map','Сделано в Беларуси','Собственная обжарка и контроль качества'],['truck','Удобная доставка','По всей Беларуси в краткие сроки'],['cup','Свежая обжарка','Обжариваем регулярно небольшими партиями']];
const brewing = [['espresso','Эспрессо'],['moka','Гейзерная кофеварка'],['filter','Фильтр'],['press','Френч-пресс'],['cezve','Турка']];
const nav = [['home','Главная'],['catalog','Каталог'],['about','О нас'],['process','Процесс обжарки'],['delivery','Доставка и оплата'],['contacts','Контакты']];
const shipmentOptions = [['courier','truck','Доставка<br>курьером','1–3 дня'],['pickup','box','Самовывоз','Сегодня'],['post','pin','Почта Беларуси','2–5 дней']];
const paymentOptions = [['card','card','Банковская<br>карта'],['transfer','transfer','Перевод<br>по номеру'],['cod','box','Наложенный<br>платёж']];
const localCache = new Map();
function readLocal(key, fallback) {
  if(localCache.has(key))return localCache.get(key);
  try { const raw=localStorage.getItem('daniko.'+key); if(raw!==null) return JSON.parse(raw); } catch {}
  return localCache.get(key) ?? fallback;
}
function saveLocal(key, value) {
  localCache.set(key,value);
  try {localStorage.setItem('daniko.'+key,JSON.stringify(value)); localCache.delete(key); return true;} catch {return false;}
}
const validItem = item => item && Object.hasOwn(catalog,item.id) && catalog[item.id].weights.includes(item.weight) && Number.isInteger(item.qty) && item.qty>0 && item.qty<=99;
const loadCart = () => { const rows=readLocal('cart',[]); return Array.isArray(rows)?rows.filter(validItem):[]; };
let cart=[];
let cartVolatile=false;
let productState={id:'classic',weight:1000,qty:1,picture:0};
let draft={name:'',phone:'',email:'',address:'',zip:'',method:'courier',payment:'card'};
let slide=0;
let lastRoute='';
let dialogMode='';
let toastTimer;
const pendingRequests = new Map();
const main=$('#content'), panel=$('#panel');
const money = cents => (cents/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' BYN';
const price = (id,weight) => Math.round(catalog[id].price*weight/1000);
const total = () => cart.reduce((sum,i)=>sum+price(i.id,i.weight)*i.qty,0);
const count = () => cart.reduce((sum,i)=>sum+i.qty,0);
const shipping = () => draft.method==='pickup'||total()>=5000?'Бесплатно':'При подтверждении';
const escapeText = text => String(text).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const lines = text => escapeText(text).replace(/\r?\n/g,'<br>');
const photoUrl = name => name.startsWith('media:') ? 'api.php?action=image&id='+encodeURIComponent(name.slice(6)) : assets(name);
const storePhoto = (name,cls='',alt='') => '<img class="'+cls+'" src="'+escapeText(photoUrl(name))+'" alt="'+escapeText(alt)+'" draggable="false">';
const photo = (name,cls='',alt='') => storePhoto(name+'.webp',cls,alt);
const productPhoto = (id,cls='',alt='') => storePhoto(catalog[id].photos[0],cls,alt);

async function callApi(action, body) {
 const response = await fetch('api.php?action='+action, body === undefined ? {cache:'no-store'} : {
  method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:AbortSignal.timeout(16000)
 });
 if (!response.headers.get('content-type')?.includes('application/json')) {
  throw new Error('Сервис заявок недоступен. Попробуйте позже.');
 }
 const result = await response.json();
 if (!response.ok) throw new Error(result.error||'Не удалось выполнить запрос.');
 return result;
}

async function startStore() {
 try {
  const state = globalThis.DANIKO_DEFAULTS || (phpStore ? await callApi('store') :
   await fetch('catalog.json',{cache:'no-cache'}).then(response=>{
    if(!response.ok) throw new Error('Каталог недоступен.');
    return response.json();
   }));
  catalog=Object.create(null);
  for(const entry of state.products) if(entry.enabled) catalog[entry.id]=entry;
  slides=state.slides.filter(entry=>entry.enabled);
  cart=loadCart();
  renderRoute();
 } catch {
  main.innerHTML='<section class="wrap empty-state"><h1>Каталог временно недоступен</h1><p>Обновите страницу через несколько минут.</p></section>';
  header('');footer();
 }
}
const belarusIcon = () => photo('belarus-map','icon belarus-map');
function headerBrand() {
  return '<a class="brand header-brand" href="#home" aria-label="DANIKO — главная"><img src="'+assets('daniko-lockup.svg')+'" width="144" height="108" alt=""></a>';
}
function footerBrand() {
  const shape='<path d="M10 3h47C87 3 103 20 103 43c0 18-8 32-19 38-4 2-8 1-12-3 15-11 20-23 20-38C92 19 79 7 59 7H40c-8 0-11 3-12 11l-5 55c-1 6 1 9 8 10l2 .2v4H0l.5-4 5-.5c6-.5 8-4 8.5-10l5.5-58c.4-5-1-8-7-8h-3z"/><path d="M53 22h31l-.3 4c-6 0-11 2-17 7L42 54l23 24c4 4 7 5 14 5v4H45l.4-4c7-.2 9-3 5-7L30 55l27-23c4-4 3-6-4-6z"/>';
  return '<a class="brand" href="#home" aria-label="DANIKO — главная"><svg class="brand-symbol" viewBox="0 0 104 90" fill="currentColor" aria-hidden="true">'+shape+'</svg><span class="brand-text"><b>DANIKO</b><small>PREMIUM COFFEE CLUB</small></span></a>';
}
function navLink(id,text,active='') {
  const cls='navlink'+(active===id?' active':'');
  if(['delivery','contacts'].includes(id)) return '<button class="'+cls+'" data-panel="'+id+'">'+text+'</button>';
  return '<a href="#'+id+'" class="'+cls+'"'+(id===active?' aria-current="page"':'')+'>'+text+'</a>';
}
function utility(name,label,action,cls='') {
  return '<button type="button" class="icon-btn '+cls+'" aria-label="'+label+'" data-panel="'+action+'">'+icon(name)+'</button>';
}
function header(active) {
  $('#site-header').innerHTML='<div class="wrap site-bar">'+headerBrand()+'<nav class="primary-nav" aria-label="Основное меню">'+nav.map(n=>navLink(...n,active)).join('')+'</nav><div class="utilities">'+utility('search','Поиск кофе','search')+'<button class="icon-btn basket" data-panel="cart" aria-label="Корзина, товаров: '+count()+'">'+icon('bag')+'<span class="badge">'+count()+'</span></button>'+utility('menu','Открыть меню','menu','menu-btn')+'</div></div>';
}
function footer() {
  $('#site-footer').innerHTML='<div class="foot"><div class="wrap foot-inner"><div class="foot-brand">'+footerBrand()+'<p class="copyright">© 2026 DANIKO. Все права защищены.</p></div><nav class="foot-links" aria-label="Меню в подвале"><a href="#catalog">Каталог</a><a href="#about">О нас</a><a href="#process">Процесс обжарки</a><button data-panel="delivery">Доставка и оплата</button><button data-panel="contacts">Контакты</button></nav><div class="foot-end"><div class="foot-buttons">'+utility('search','Найти кофе','search')+utility('bag','Открыть корзину','cart')+'</div><div class="made">'+belarusIcon()+'Сделано в Беларуси</div></div></div></div>';
}
function roast(level) {
  return '<span class="beans" aria-label="Интенсивность '+level+' из 5">'+Array.from({length:5},(_,i)=>'<svg class="roastbean" viewBox="0 0 18 23" aria-hidden="true"><ellipse cx="9" cy="11.5" rx="7.5" ry="10" transform="rotate(13 9 11.5)" fill="'+(i<level?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.25"/><path d="M9.8 1.8c4.3 7-5.3 11.7-.9 19.5" fill="none" stroke="'+(i<level?'var(--bean-cut,var(--cream))':'currentColor')+'" stroke-width="1.6"/></svg>').join('')+'</span>';
}
function sectionHead(title,sub){return '<div class="section-head"><h2>'+title+'</h2><p>'+sub+'</p></div>';}
function heroCopy(){
  const item=slides[slide];
  const originalTitle=item.title==='Премиальный\nкофе в зернах';
  const heading=originalTitle?item.title.split('\n').map(line=>'<span>'+escapeText(line)+'</span>').join(''):lines(item.title);
  return (item.eyebrow?'<p class="eyebrow">'+escapeText(item.eyebrow)+'</p>':'')+
    '<h1'+(originalTitle?' class="original-hero-title"':'')+'>'+heading+'</h1>'+
    (item.description?'<p class="hero-desc">'+lines(item.description)+'</p>':'')+
    '<a class="pill" href="#'+escapeText(item.target)+'">'+escapeText(item.label)+' '+icon('arrow')+'</a>'+
    (slides.length>1?'<div class="dots" aria-label="Баннеры">'+slides.map((_,i)=>'<button class="dot '+(i===slide?'selected':'')+'" data-slide="'+i+'" aria-pressed="'+(i===slide)+'" aria-label="Баннер '+(i+1)+'"></button>').join('')+'</div>':'');
}
function hero(){
  if(!slides.length)return '';
  const item=slides[slide];
  return '<section class="hero"><div class="wrap hero-inner"><div class="hero-copy">'+heroCopy()+'</div>'+
    storePhoto(item.photo,'hero-art')+'</div></section>';
}
function coffeeCard(id) {
  const p=catalog[id];
  const packType = p.photos[0]===id+'.webp' && ['classic','oro','strong'].includes(id) ? ' original-pack' : '';
  return '<a class="coffee-card '+p.theme+packType+'" href="#coffee/'+id+'" aria-label="Кофе '+escapeText(p.name)+', подробнее"><div class="card-art">'+
    productPhoto(id,'card-pack','Упаковка кофе DANIKO '+p.name)+'</div><div class="card-copy"><h3>'+escapeText(p.name.toUpperCase())+'</h3><p>'+
    lines(p.card)+'</p>'+roast(p.roast)+'<span class="roast-name">'+escapeText(p.roastName)+'</span><div class="card-price"><strong>от '+
    money(p.price)+'<small> / кг</small></strong><span class="circle-arrow">'+icon('arrow')+'</span></div></div></a>';
}

const aboutStory = '<p>«Данико» — семейная ростерия. Наша история началась в 2012 году. Десять лет спустя, <time datetime="2022-05-22">22.05.2022</time>, мы запустили собственную обжарку. Эта дата стала днём рождения бренда.</p><p>Сегодня мы обжариваем кофе для более чем ста заведений Минска.</p>';

function home(){
  return hero()+'<section id="catalog" class="wrap catalog">'+sectionHead('Наш кофе','Три авторских купажа с разным характером — выберите свой идеальный вкус.')+'<div class="cards">'+(Object.keys(catalog).map(coffeeCard).join('')||'<p class="catalog-empty">Кофе скоро появится в каталоге.</p>')+'</div></section><section id="process" class="wrap process">'+sectionHead('Как мы создаём наш кофе','Полный цикл под нашим контролем — от зелёного зерна до ароматной чашки.')+'<div class="steps">'+processSteps.map(([i,t,p])=>'<div class="step"><div class="step-mark">'+icon(i)+'</div><h3>'+t+'</h3><p>'+p+'</p></div>').join('')+'</div></section><section id="about" class="wrap about">'+storePhoto('about-engraving.png','about-art')+'<div class="about-content"><p class="smallcaps">О нас</p><h2>Собственная<br>обжарка в Беларуси</h2>'+aboutStory+'<button class="pill light" data-panel="about">Узнать больше '+icon('arrow')+'</button></div></section><div class="wrap benefits">'+perks.map(([i,t,p])=>'<div class="benefit">'+(i==='map'?belarusIcon():icon(i))+'<div><h3>'+t+'</h3><p>'+p+'</p></div></div>').join('')+'</div>';
}
function crumbs(parts){return '<nav class="crumbs" aria-label="Путь на сайте">'+parts.map(([url,text],i)=>(i?' <span aria-hidden="true">/</span> ':'')+(url?'<a href="#'+url+'">'+text+'</a>':'<span aria-current="page">'+escapeText(text)+'</span>')).join('')+'</nav>';}
function qtyControl(q,context,idx=''){
  return '<div class="quantity" aria-label="Количество"><button type="button" data-qty="-1" data-context="'+context+'" data-index="'+idx+'" aria-label="Уменьшить количество" '+(q<=1?'disabled':'')+'>'+icon('minus')+'</button><span>'+q+'</span><button type="button" data-qty="1" data-context="'+context+'" data-index="'+idx+'" aria-label="Увеличить количество" '+(q>=99?'disabled':'')+'>'+icon('plus')+'</button></div>';
}
function gallery(id){
  const cur=productState.picture,p=catalog[id],pictures=p.photos;
  const names=pictures.map((source,index)=>index===0?'Упаковка '+p.name:({ 'coffee-beans.webp':'Обжаренные зёрна','coffee-cup.webp':'Чашка кофе' }[source]||'Фото '+(index+1)));
  return '<div class="gallery '+p.theme+'"><div class="thumbs"><button class="round-control" data-gallery-step="-1" aria-label="Предыдущее фото">'+icon('up')+'</button>'+pictures.map((src,i)=>'<button class="thumb '+(i===cur?'is-current':'')+'" data-picture="'+i+'" aria-label="'+names[i]+'" aria-pressed="'+(i===cur)+'">'+storePhoto(src,i===0?'pack-thumb':'','')+'</button>').join('')+'<button class="round-control" data-gallery-step="1" aria-label="Следующее фото">'+icon('down')+'</button></div><div class="studio">'+storePhoto(pictures[cur],cur===0?'mainpack':'cover',names[cur])+'</div></div>';
}
function stripItems(list){return '<div class="strip-items">'+list.map(([i,t])=>'<div class="strip-item">'+icon(i)+'<span>'+escapeText(t)+'</span></div>').join('')+'</div>';}
function buyRow(){
 const {id,weight,qty}=productState;
 return qtyControl(qty,'product')+'<strong class="product-price">'+money(price(id,weight)*qty)+'</strong><button class="pill" data-add>'+icon('cart')+' В корзину</button>';
}
function weightButtons(){
 return catalog[productState.id].weights.map(w=>'<button class="weight '+(w===productState.weight?'active':'')+'" data-weight="'+w+'" aria-pressed="'+(w===productState.weight)+'">'+w+' г</button>').join('');
}
function product(id){
 const p=catalog[id];
 return '<div class="wrap">'+crumbs([['home','Главная'],['catalog','Каталог'],['',p.name]])+'<div class="product-layout"><div id="gallery-slot">'+gallery(id)+'</div><div class="product-info"><p class="eyebrow">Кофе в зернах</p><h1>'+escapeText(p.name.toUpperCase())+'</h1><p class="subtitle">'+escapeText(p.note)+'</p><p class="product-desc">'+lines(p.desc)+'</p><div class="profile-roast"><div>'+roast(p.roast)+'<p>'+escapeText(p.roastName)+'</p></div><div class="composition">'+p.blend.map(escapeText).join('<br>')+'</div></div><p class="option-label">Вес упаковки</p><div class="weight-options">'+weightButtons()+'</div><div class="buy-row">'+buyRow()+'</div></div></div></div><div class="detail-strips">'+photo('branch','taste-art')+'<div class="wrap"><section class="strip taste"><h2>Вкусовой <br>профиль</h2>'+stripItems(p.taste)+'</section><section class="strip"><h2>Рекомендации <br>по приготовлению</h2>'+stripItems(brewing)+'</section></div></div><section class="reco"><h2>Попробуйте также</h2><div class="reco-grid">'+Object.keys(catalog).filter(k=>k!==id).map(k=>'<a class="reco-link" href="#coffee/'+k+'">'+productPhoto(k,'','DANIKO '+catalog[k].name)+'<div><h3>'+escapeText(catalog[k].name.toUpperCase())+'</h3><p>'+escapeText(catalog[k].note)+'</p><b>'+money(catalog[k].price)+' <small>/ кг</small></b></div></a>').join('')+'</div></section>';
}
function cartItems(){
 return cart.map((i,n)=>'<div class="cart-item"><a href="#coffee/'+i.id+'" class="cart-thumb '+catalog[i.id].theme+'">'+productPhoto(i.id,'','Кофе '+catalog[i.id].name)+'</a><div><div class="cart-item-title"><a href="#coffee/'+i.id+'">Кофе Daniko<br>'+escapeText(catalog[i.id].name)+', '+i.weight+' г</a><button type="button" class="icon-btn" data-remove="'+n+'" aria-label="Удалить '+escapeText(catalog[i.id].name)+'">'+icon('close')+'</button></div><div class="line-controls">'+qtyControl(i.qty,'cart',n)+'<b>'+money(price(i.id,i.weight)*i.qty)+'</b></div></div></div>').join('');
}
function choices(key,options){
 return '<div class="choice-row">'+options.map(([value,ic,label,time])=>'<label class="choice"><input type="radio" name="'+key+'" value="'+value+'" '+(draft[key]===value?'checked':'')+'><span class="choice-body">'+icon(ic)+'<span>'+label+'</span>'+(time?'<small>'+time+'</small>':'')+'</span></label>').join('')+'</div>';
}
function inputField(key,type,placeholder,ic,attrs,cls=''){
 return '<label class="field '+cls+'">'+icon(ic)+'<input type="'+type+'" name="'+key+'" aria-label="'+placeholder+'" placeholder="'+placeholder+'" value="'+escapeText(draft[key])+'" '+attrs+'></label>';
}
function addressFields(){
 if(draft.method==='pickup') return '<p class="small-note pickup-note">Адрес и время самовывоза уточняются при подтверждении заказа.</p>';
 const label=draft.method==='post'?'Населённый пункт, улица, дом, квартира':'Город, улица, дом, квартира';
 return '<div class="address">Адрес доставки'+inputField('address','text',label,'pin','autocomplete="street-address" maxlength="240" required')+(draft.method==='post'?inputField('zip','text','Почтовый индекс','mail','autocomplete="postal-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required title="Введите индекс из шести цифр"'):'')+'</div>';
}
function summary(){
 return '<div class="summary-heading"><h2>Ваш заказ</h2><button class="text-button" type="button" data-panel="cart">'+icon('edit')+'Редактировать</button></div><div class="summary-items">'+cartItems()+'</div><div class="summary-line"><span>Товары</span><span>'+money(total())+'</span></div><div class="summary-line"><span>Доставка</span><span>'+shipping()+'</span></div><div class="total-line"><span>Итого</span><span>'+money(total())+'</span></div>'+(shipping()!=='Бесплатно'?'<p class="small-note pending-rate">Без учёта доставки</p>':'');
}
function emptyCart(page=false){
 return (page?'<section class="wrap empty-state">'+icon('bag')+'<h1>Корзина пока пуста</h1>':'<p>Корзина пока пуста.</p>')+'<p>Выберите купаж и вес упаковки в каталоге.</p><a class="pill" href="#catalog">Выбрать кофе '+icon('arrow')+'</a>'+(page?'</section>':'');
}
function checkout(){
 if(!cart.length)return emptyCart(true);
 return '<div class="checkout-page">'+photo('branch','checkout-branch')+'<div class="wrap">'+crumbs([['home','Главная'],['cart','Корзина'],['','Оформление заказа']])+'<div class="checkout-heading"><h1>Оформление<br>заказа</h1><p>Заполните данные, чтобы мы могли<br>оформить ваш заказ</p></div><div class="checkout-grid"><form id="checkout-form"><div class="checkout-form-sections"><fieldset class="form-section"><legend><span>1</span>Контактные данные</legend><div class="fields">'+inputField('name','text','Ваше имя','user','autocomplete="name" maxlength="80" required')+inputField('phone','tel','+375 (__) ___-__-__','phone','autocomplete="tel" maxlength="30" required')+inputField('email','email','E-mail для подтверждения заказа','mail','autocomplete="email" maxlength="160" required','full')+'</div></fieldset><fieldset class="form-section"><legend><span>2</span>Доставка</legend>'+choices('method',shipmentOptions)+'<div id="address-slot">'+addressFields()+'</div></fieldset><fieldset class="form-section"><legend><span>3</span>Оплата</legend>'+choices('payment',paymentOptions)+'</fieldset></div><div class="submit-line"><button class="pill" type="submit">Оформить заказ '+icon('arrow')+'</button><small class="local-note">'+icon('lock')+(phpStore?'Оплата при подтверждении':'Локальный заказ без списания')+'</small></div><p id="checkout-feedback" class="feedback" aria-live="polite"></p></form><aside class="order-side"><section class="summary-card">'+summary()+'</section><form class="promo-card" id="promo-form"><label for="promo">'+icon('tag')+'Промокод</label><div class="promo-input"><input class="plain-input" id="promo" placeholder="Введите промокод" maxlength="40" required><button class="pill" type="submit">Применить</button></div><p class="feedback" aria-live="polite" id="promo-message"></p></form><div class="ship-card">'+photo('delivery-beans','','')+'<span>Бесплатная доставка<br>при заказе от 50 BYN</span>'+icon('heart')+'</div></aside></div></div></div>';
}
function getOrders(){const rows=readLocal('orders',[]);return Array.isArray(rows)?rows.filter(o=>o&&typeof o.id==='string'&&Array.isArray(o.items)&&o.items.every(item=>item&&typeof item.id==='string'&&Number.isInteger(item.weight)&&Number.isInteger(item.qty))):[];}
function success(id){
 const order=getOrders().find(o=>o.id===id);
 if(!order)return '<section class="wrap empty-state"><h1>Заказ не найден</h1><a class="pill" href="#home">На главную</a></section>';
 return '<section class="wrap success-page">'+icon('check')+'<p class="smallcaps">DANIKO · Premium coffee club</p><h1>Заказ сохранён</h1><p>Заказ № '+escapeText(order.id)+' '+(order.accepted?'принят. Мы свяжемся с вами для подтверждения.':(order.volatile?'доступен в этом сеансе.':'сохранён в этом браузере.')+' Это локальное оформление. Оплата и отправка заявки магазину не выполняются.')+'</p><div class="receipt">'+order.items.map(i=>'<p><span>'+escapeText(i.name||catalog[i.id]?.name||i.id)+' · '+i.weight+' г × '+i.qty+'</span><b>'+money((i.unit??(catalog[i.id]?price(i.id,i.weight):0))*i.qty)+'</b></p>').join('')+'<p><span>Доставка</span><span>'+escapeText(order.shipping)+'</span></p><strong><span>Итого'+(order.shipping==='Бесплатно'?'':' за кофе')+'</span><span>'+money(order.total)+'</span></strong></div><a class="pill" href="#catalog">Вернуться в каталог</a></section>';
}
function searchResults(q){
 const term=q.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
 const aliases={classic:'классик классический',oro:'оро золотой',strong:'стронг крепкий'};
 const list=Object.keys(catalog).filter(k=>[k,aliases[k],catalog[k].note,...catalog[k].blend,catalog[k].roastName,...catalog[k].taste.map(t=>t[1])].join(' ').toLowerCase().replaceAll('ё','е').includes(term));
 return list.map(k=>'<a class="search-result" href="#coffee/'+k+'">'+productPhoto(k,'','')+'<span><strong>'+escapeText(catalog[k].name.toUpperCase())+'</strong><small>'+escapeText(catalog[k].note)+'</small></span></a>').join('')||'<p>Купаж не найден. Попробуйте «арабика» или «Classic».</p>';
}
function dialogContent(mode) {
 if(mode==='cart')return ['Корзина',cart.length?cartItems()+'<div class="panel-bottom"><b>'+money(total())+'</b><a href="#checkout" class="pill">К оформлению '+icon('arrow')+'</a></div>':emptyCart()];
 if(mode==='search')return ['Найти кофе','<label class="field">'+icon('search')+'<input id="search-input" autofocus type="search" aria-label="Поиск по названию или вкусу" placeholder="Название, вкус или состав"></label><div class="search-list" id="search-results">'+searchResults('')+'</div>'];
 if(mode==='menu')return ['Меню','<nav class="menu-list">'+nav.map(n=>navLink(...n)).join('')+'</nav>'];
 if(mode==='delivery')return ['Доставка и оплата','<p>Доставляем кофе по Беларуси. При заказе от 50 BYN доставка бесплатна.</p><div class="info-lines"><div><b>Доставка курьером</b><small>1–3 дня · стоимость для заказов до 50 BYN уточняется при подтверждении.</small></div><div><b>Самовывоз</b><small>Бесплатно · адрес и время согласуются при подтверждении.</small></div><div><b>Почта Беларуси</b><small>2–5 дней · укажите почтовый индекс и полный адрес.</small></div><div><b>Способы оплаты</b><small>Банковская карта, перевод по номеру или наложенный платёж.</small></div></div><a class="pill" href="#catalog">Выбрать кофе</a>'];
 if(mode==='about')return ['О нас',aboutStory+'<p>Мы отбираем зелёное зерно, обжариваем его небольшими партиями и сразу охлаждаем. Затем герметично упаковываем кофе, чтобы сохранить аромат.</p><a class="pill" href="#catalog">Познакомиться с купажами</a>'];
 return ['Контакты','<p>Вопрос о кофе или заказе?</p><form class="message-box" id="contact-form"><label>Ваш e-mail<input class="plain-input" name="reply" autocomplete="email" type="email" required maxlength="160"></label><label>Сообщение<textarea name="message" required maxlength="1200"></textarea></label>'+(phpStore?'':'<p class="small-note">В локальной версии обращение сохраняется в этом браузере.</p>')+'<button class="pill" type="submit">'+(phpStore?'Отправить обращение':'Сохранить обращение')+'</button><p class="feedback" id="contact-feedback" aria-live="polite"></p></form>'];
}
function openPanel(mode,restore=true){
 const [title,body]=dialogContent(mode);dialogMode=mode;
 panel.innerHTML='<div class="panel-title"><h2 id="dialog-heading">'+title+'</h2><button class="icon-btn" data-close aria-label="Закрыть">'+icon('close')+'</button></div><div class="panel-body">'+body+'</div>';
 if(!panel.open)panel.showModal();
 if(mode==='search')$('#search-input').focus();
 else if(restore)panel.querySelector('[data-close]').focus();
}
function closePanel(){if(panel.open)panel.close();dialogMode='';}
function toast(message){clearTimeout(toastTimer);const node=$('#toast');node.textContent=message;node.classList.add('toast-visible');toastTimer=setTimeout(()=>node.classList.remove('toast-visible'),2500);}
function activeRoute(){return location.hash.slice(1)||'home';}
function renderRoute(){
 let route=activeRoute();
 if(route==='cart'){history.replaceState(null,'','#checkout');route='checkout';}
 const seg=route.split('/'),id=seg[1];
 closePanel();
 let active='';let title='';
 if(seg[0]==='coffee'&&Object.hasOwn(catalog,id)){
  if(lastRoute!==route)productState={id,weight:catalog[id].weights.includes(1000)?1000:catalog[id].weights[0],qty:1,picture:0};
  main.innerHTML=product(id);active='catalog';title=catalog[id].name+' — кофе в зёрнах';
 }else if(route==='checkout'){main.innerHTML=checkout();title='Оформление заказа';}
 else if(seg[0]==='order'){main.innerHTML=success(id);title='Ваш заказ';}
 else{active=['home','catalog','about','process'].includes(route)?route:'home';main.innerHTML=home();title='Премиальный кофе в зёрнах';}
 header(active);footer();document.title=title+' — DANIKO';
 const target=['catalog','about','process'].includes(route)?document.getElementById(route):null;
 if(target)target.scrollIntoView({behavior:'instant'});else window.scrollTo({top:0,behavior:'instant'});
 lastRoute=route;
}
function updateCart(){
 cartVolatile=!saveLocal('cart',cart);
 document.querySelectorAll('.basket').forEach(b=>{b.setAttribute('aria-label','Корзина, товаров: '+count());b.querySelector('.badge').textContent=count();});
 if(activeRoute()==='checkout'){
  if(!cart.length||!$('.summary-card'))main.innerHTML=checkout();
  else $('.summary-card').innerHTML=summary();
 }
 if(dialogMode==='cart'&&panel.open)openPanel('cart',false);
}
function updateBuy(){$('.buy-row').innerHTML=buyRow();$('.weight-options').innerHTML=weightButtons();}
function refreshPhoto(n){
 const size=catalog[productState.id].photos.length;
 productState.picture=(n+size)%size;
 $('#gallery-slot').innerHTML=gallery(productState.id);
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button,a');
 if(!button){if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();}return;}
 const d=button.dataset;
 if(button.matches('a[href^="#"]')){
  const target=button.getAttribute('href');
  if(target==='#content'){e.preventDefault();main.focus();return;}
  if(panel.open)closePanel();
  if(target==='#cart'){e.preventDefault();openPanel('cart');return;}
  if(target===location.hash||(!location.hash&&target==='#home')){e.preventDefault();renderRoute();}
  return;
 }
 if(d.panel){openPanel(d.panel);return;}
 if(button.hasAttribute('data-close')){closePanel();return;}
 if(d.slide!==undefined){slide=Number(d.slide);$('.hero-art').src=photoUrl(slides[slide].photo);$('.hero-copy').innerHTML=heroCopy();$('.dot.selected').focus();return;}
 if(d.picture!==undefined||d.galleryStep!==undefined){refreshPhoto(d.picture!==undefined?Number(d.picture):productState.picture+Number(d.galleryStep));return;}
 if(d.weight){productState.weight=Number(d.weight);updateBuy();return;}
 if(d.qty){
  const step=Number(d.qty);
  if(d.context==='product'){productState.qty=Math.max(1,Math.min(99,productState.qty+step));updateBuy();}
  else{const i=cart[Number(d.index)];if(i){i.qty=Math.max(1,Math.min(99,i.qty+step));updateCart();}}
  return;
 }
 if(d.remove!==undefined){cart.splice(Number(d.remove),1);updateCart();return;}
 if(button.hasAttribute('data-add')){
  const {id,weight,qty}=productState;const item=cart.find(x=>x.id===id&&x.weight===weight);
  if(item&&item.qty+qty>99){toast('Для одной фасовки доступно до 99 пачек');return;}
  if(item)item.qty+=qty;else cart.push({id,weight,qty});
  updateCart();openPanel('cart');return;
 }
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='search-input'){$('#search-results').innerHTML=searchResults(el.value);return;}
 if(el.id==='promo'){$('#promo-message').textContent='';return;}
 if(el.form?.id==='checkout-form'&&Object.hasOwn(draft,el.name)) {draft[el.name]=el.value;el.setCustomValidity('');}
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.form?.id!=='checkout-form')return;
 if(el.name==='method'){draft.method=el.value;$('#address-slot').innerHTML=addressFields();$('.summary-card').innerHTML=summary();}
 if(el.name==='payment')draft.payment=el.value;
});
async function submitRequest(kind, payload) {
 const fingerprint=JSON.stringify(payload);
 let pending=pendingRequests.get(kind);
 if(pending?.fingerprint!==fingerprint) {
  pending={fingerprint,id:crypto.randomUUID()};
  pendingRequests.set(kind,pending);
 }
 const result=await callApi(kind,{id:pending.id,...payload});
 pendingRequests.delete(kind);
 return result;
}
document.addEventListener('submit',async e=>{
 const f=e.target;e.preventDefault();
 if(f.id==='promo-form'){$('#promo-message').textContent='Промокод не найден.';return;}
 if(f.id==='contact-form'){
  const data=new FormData(f);
  const email=String(data.get('reply')).trim(),message=String(data.get('message')).trim();
  const feedback=$('#contact-feedback'), button=f.querySelector('button[type="submit"],button:not([type])');
  if(phpStore) {
   button.disabled=true;
   feedback.textContent='Отправляем…';
   try {
    await submitRequest('contact',{email,message});
    f.reset();
    feedback.textContent='Спасибо! Обращение отправлено.';
   } catch(error) {
    feedback.textContent=error.message||'Не удалось отправить обращение. Повторите попытку.';
   } finally {button.disabled=false;}
  } else {
   const messages=readLocal('messages',[]);
   const persisted=saveLocal('messages',[...(Array.isArray(messages)?messages:[]),{reply:email,message,date:new Date().toISOString()}]);
   f.reset();feedback.textContent=persisted?'Обращение сохранено в этом браузере.':'Обращение сохранено на время этого сеанса.';
  }
  return;
 }
 if(f.id!=='checkout-form'||!cart.length)return;
 const data=new FormData(f);
 for(const key of Object.keys(draft))if(data.has(key))draft[key]=String(data.get(key)).trim();
 if(!draft.name){f.elements.name.setCustomValidity('Укажите имя.');f.elements.name.reportValidity();return;}
 const digits=draft.phone.replace(/\D/g,'');
 if(digits.length<7||digits.length>15||!/^[+0-9\s()\-]+$/.test(draft.phone)){f.elements.phone.setCustomValidity('Укажите номер телефона с кодом страны.');f.elements.phone.reportValidity();return;}
 if(draft.method!=='pickup'&&!draft.address){f.elements.address.setCustomValidity('Укажите адрес доставки.');f.elements.address.reportValidity();return;}
 const payload={items:cart.map(i=>({...i})),total:total(),delivery:draft.method,payment:draft.payment,
  contact:{name:draft.name,phone:draft.phone,email:draft.email},address:draft.method==='pickup'?'':draft.address,zip:draft.method==='post'?draft.zip:''};
 const order={date:new Date().toISOString(),total:payload.total,shipping:shipping(),
  items:payload.items.map(i=>({...i,name:catalog[i.id].name,unit:price(i.id,i.weight)}))};
 if(phpStore) {
  const button=f.querySelector('button[type="submit"]'),feedback=$('#checkout-feedback');
  button.disabled=true;
  feedback.textContent='Отправляем заказ…';
  try {
   const result=await submitRequest('order',payload);
   order.id=result.id;
   order.accepted=true;
  } catch(error) {
   feedback.textContent=error.message||'Не удалось отправить заказ. Повторите попытку.';
   return;
  } finally {button.disabled=false;}
 } else {
  order.id='DK-'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,4).toUpperCase();
 }
 const orders=[...getOrders(),order];if(!saveLocal('orders',orders)){order.volatile=true;localCache.set('orders',orders);}
 cart=[];updateCart();draft={name:'',phone:'',email:'',address:'',zip:'',method:'courier',payment:'card'};location.hash='order/'+order.id;
});
panel.addEventListener('close',()=>{if(!panel.open)dialogMode='';});
window.addEventListener('hashchange',renderRoute);
window.addEventListener('storage',e=>{if(e.key==='daniko.cart'){cart=loadCart();header(activeRoute().startsWith('coffee/')?'catalog':activeRoute());if(activeRoute()==='checkout')main.innerHTML=checkout();if(panel.open&&dialogMode==='cart')openPanel('cart',false);}});
startStore();
