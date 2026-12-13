'use strict';

const $ = selector => document.querySelector(selector);
const assets = name => 'assets/' + name + (['oro.webp','strong.webp'].includes(name) ? '?v=white-1213' : '');
const phpStore = document.querySelector('meta[name="daniko-mode"]')?.content === 'php';
let catalog = Object.create(null);
let slides = [];
let approvedOffer='';
const processSteps = [
 ['leaf','Отбор зерна','Выбираем качественные зёрна с лучших плантаций'],
 ['search','Контроль качества','Проверяем каждую партию на чистоту и свежесть'],
 ['fire','Обжарка','Обжариваем небольшими партиями, раскрывая уникальный вкус'],
 ['wind','Охлаждение','Быстро охлаждаем для сохранения аромата'],
 ['pack','Упаковка','Герметичная упаковка сохраняет свежесть и вкус']
];
const perks = [['gem','Премиальное зерно','Отборные арабика и робуста'],['map','Сделано в Беларуси','Собственная обжарка и контроль качества'],['pack','Три фасовки','250 г, 500 г или 1 кг'],['cup','Свежая обжарка','Обжариваем регулярно небольшими партиями']];
const brewing = [['espresso','Эспрессо'],['moka','Гейзерная кофеварка'],['filter','Фильтр'],['press','Френч-пресс'],['cezve','Турка']];
const shipmentOptions = [['courier','truck','Доставка<br>курьером'],['pickup','box','Самовывоз'],['post','pin','Почта Беларуси']];
const paymentOptions = [['card','card','Банковская<br>карта'],['transfer','transfer','Перевод<br>по номеру']];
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
const slideDuration=6000;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let slideProgress;
let slideTouch;
let lastRoute='';
let accountFrom='home';
const accountRoutes=['account','signin','register'];
let toastTimer;
const pendingRequests = new Map();
const main=$('#content'), panel=$('#panel');
const money = cents => (cents/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' BYN';
const price = (id,weight) => Math.round(catalog[id].price*weight/1000);
const subtotal = () => cart.reduce((sum,i)=>sum+price(i.id,i.weight)*i.qty,0);
const discountRate = () => subtotal()>=40000 ? 10 : (buyer?.rate||0);
const discount = () => Math.round(subtotal()*discountRate()/100);
const total = () => subtotal()-discount();
const count = () => cart.reduce((sum,i)=>sum+i.qty,0);
const shipping = () => checkoutMode==='full'&&draft.method==='pickup'?'Бесплатно':'При подтверждении';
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
   await fetch('catalog.json?v=daniko-1213',{cache:'no-cache'}).then(response=>{
    if(!response.ok) throw new Error('Каталог недоступен.');
    return response.json();
   }));
  catalog=Object.create(null);
  for(const entry of state.products) if(entry.enabled) catalog[entry.id]=entry;
  slides=state.slides.filter(entry=>entry.enabled);
  approvedOffer=state.offer||'';
  setBuyer(state.buyer||null);
  cart=loadCart();
  renderRoute();
 } catch {
  main.innerHTML='<section class="wrap empty-state"><h1>Каталог временно недоступен</h1><p>Обновите страницу через несколько минут.</p></section>';
  header('');
 }
}
const belarusIcon = () => photo('belarus-map','icon belarus-map');
function updateBadge(){
  const basket=$('.basket');
  basket.setAttribute('aria-label','Корзина, товаров: '+count());
  basket.querySelector('.badge').textContent=count();
}
function header(active) {
  document.querySelectorAll('#site-header a.navlink').forEach(link=>{
    const current=link.hash==='#'+active;
    link.classList.toggle('active',current);
    if(current)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  setMobileMenu(false);
  updateBadge();
}
function setMobileMenu(open){
  const button=$('.menu-btn');
  if(!button||button.getAttribute('aria-expanded')===String(open))return;
  const menu=$('#mobile-menu');
  button.setAttribute('aria-expanded',String(open));
  button.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');
  if(!open&&menu.contains(document.activeElement))button.focus({preventScroll:true});
  menu.inert=!open;
}
function roast(level) {
  return '<span class="beans" aria-label="Интенсивность '+level+' из 5">'+Array.from({length:5},(_,i)=>'<svg class="roastbean" viewBox="0 0 18 23" aria-hidden="true"><ellipse cx="9" cy="11.5" rx="7.5" ry="10" transform="rotate(13 9 11.5)" fill="'+(i<level?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.25"/><path d="M9.8 1.8c4.3 7-5.3 11.7-.9 19.5" fill="none" stroke="'+(i<level?'var(--bean-cut,var(--cream))':'currentColor')+'" stroke-width="1.6"/></svg>').join('')+'</span>';
}
function sectionHead(title,sub){return '<div class="section-head"><h2>'+title+'</h2><p>'+sub+'</p></div>';}
function heroCopy(item){
  const isBlend=item.target.startsWith('coffee/');
  const originalTitle=item.title==='Премиальный\nкофе в зернах';
  const heading=originalTitle?item.title.split('\n').map(line=>'<span>'+escapeText(line)+'</span>').join(''):lines(item.title);
  const paragraphs=(item.description||'').split('\n').filter(Boolean);
  const description=item.target==='catalog'&&!item.photo&&paragraphs.length>1
    ? '<ul class="hero-blends">'+paragraphs.map(line=>{
      const separator=line.indexOf(' — ');
      return '<li>'+(separator<0?escapeText(line):
        '<strong>'+escapeText(line.slice(0,separator))+'</strong>'+escapeText(line.slice(separator+3)))+'</li>';
    }).join('')+'</ul>'
    : item.description?'<p class="hero-desc">'+lines(item.description)+'</p>':'';
  return (item.eyebrow?'<p class="eyebrow">'+escapeText(item.eyebrow)+'</p>':'')+
    (isBlend ? '<p class="hero-intro"><strong>«DANIKO»</strong> — бренд, созданный <time datetime="2022-05-22">22.05.2022 года</time> семейной мануфактурой по обжарке кофе.</p>' : '')+
    '<h1'+(originalTitle?' class="original-hero-title"':'')+'>'+heading+'</h1>'+
    description+
    (isBlend ? '<p class="hero-story">Кофейные зёрна от влюблённых в кофе — для истинных любителей кофейных напитков!</p>' : '')+
    '<a class="pill" href="#'+escapeText(item.target)+'">'+escapeText(item.label)+' '+icon('arrow')+'</a>';
}
function heroPhotos(item){
  if(item.showCatalogPhotos&&item.target==='catalog'){
    return Object.values(catalog).slice(0,3).map(product=>product.photos[0]);
  }
  return item.photo?[item.photo]:[];
}
function hero(){
  if(!slides.length)return '';
  const copy=slides.map((item,i)=>'<div class="hero-layer'+(i===slide?' is-active':'')+'"'+
    (i===slide?'':' inert')+'>'+heroCopy(item)+'</div>').join('');
  const progress=slides.length>1?'<div class="hero-progress" role="group" aria-label="Слайды">'+slides.map((_,i)=>
    '<button type="button"'+(i<slide?' class="is-complete"':'')+' data-slide="'+i+'" aria-pressed="'+(i===slide)+
    '" aria-label="Показать слайд '+(i+1)+'"><span aria-hidden="true"></span></button>').join('')+'</div>':'';
  const photos=slides.map(heroPhotos);
  const art=photos.some(items=>items.length)?'<div class="hero-art" aria-hidden="true">'+photos.map((items,i)=>
    '<div data-blend="'+escapeText(slides[i].target)+'" class="hero-layer'+(i===slide?' is-active':'')+(items.length>1?' is-assortment':'')+'">'+
    items.map(name=>storePhoto(name)).join('')+'</div>').join('')+'</div>':'';
  return '<section class="hero"><div class="wrap hero-inner'+(art?'':' is-text-only')+'"><div class="hero-copy"><div class="hero-copy-stack">'+copy+'</div></div>'+
    art+progress+'</div></section>';
}
function selectSlide(index){
  if(index===slide||!slides[index])return;
  const hero=$('.hero');
  const layers=hero.querySelectorAll('.hero-copy-stack > .hero-layer');
  layers[slide].inert=true;
  layers[slide].classList.remove('is-active');
  slide=index;
  layers[slide].inert=false;
  layers[slide].classList.add('is-active');
  hero.querySelectorAll('[data-slide]').forEach((button,i)=>{
    button.setAttribute('aria-pressed',String(i===slide));
    button.classList.toggle('is-complete',i<slide);
  });
  hero.querySelectorAll('.hero-art > .hero-layer').forEach((layer,i)=>{
    layer.classList.toggle('is-active',i===slide);
  });
}
function updateSlidePlayback(focused=document.activeElement){
  if(!slideProgress||slideProgress.playState==='finished')return;
  if(document.hidden||slideTouch||focused?.matches('.hero-copy-stack a'))slideProgress.pause();
  else slideProgress.play();
}
function startSlideProgress(){
  slideProgress?.cancel();
  slideProgress=null;
  const fill=$('.hero-progress [aria-pressed="true"] span');
  if(!fill)return;
  const animation=fill.animate(
    [{transform:reducedMotion.matches?'scaleX(1)':'scaleX(0)'},{transform:'scaleX(1)'}],
    {duration:slideDuration,fill:'forwards'}
  );
  slideProgress=animation;
  animation.onfinish=()=>{
    if(animation!==slideProgress)return;
    stepSlide(1);
  };
  updateSlidePlayback();
}
function stepSlide(direction){
  selectSlide((slide+direction+slides.length)%slides.length);
  startSlideProgress();
}
function bindSlideSwipes(hero){
  hero.addEventListener('touchstart',event=>{
    slideTouch=event.touches.length===1?event.touches[0]:null;
    updateSlidePlayback();
  },{passive:true});
  hero.addEventListener('touchend',event=>{
    const start=slideTouch;
    slideTouch=null;
    const end=event.changedTouches[0];
    if(start&&end.identifier===start.identifier&&event.cancelable){
      const dx=end.clientX-start.clientX;
      const dy=end.clientY-start.clientY;
      if(Math.abs(dx)>=45&&Math.abs(dx)>Math.abs(dy)*1.4){
        event.preventDefault();
        stepSlide(dx<0?1:-1);
        return;
      }
    }
    updateSlidePlayback();
  },{passive:false});
  hero.addEventListener('touchcancel',()=>{
    slideTouch=null;
    updateSlidePlayback();
  },{passive:true});
}
function coffeeCard(id) {
  const p=catalog[id];
  return '<a class="coffee-card '+p.theme+'" href="#coffee/'+id+'" aria-label="Кофе '+escapeText(p.name)+', подробнее"><div class="card-art">'+
    productPhoto(id,'card-pack','Упаковка кофе DANIKO '+p.name)+'</div><div class="card-copy"><h3>'+escapeText(p.name.toUpperCase())+'</h3><p>'+
    lines(p.card)+'</p>'+roast(p.roast)+'<span class="roast-name">'+escapeText(p.roastName)+'</span><div class="card-price"><strong>от '+
    money(p.price)+'<small> / кг</small></strong><span class="circle-arrow">'+icon('arrow')+'</span></div></div></a>';
}

const aboutStory = '<p>«Данико» — небольшая семейная компания, история которой началась в 2012 году. Десять лет спустя, накопив достаточно знаний, мы запустили собственную обжарку и создали свои бленды кофе из отборных зёрен разных стран.</p><p><time datetime="2022-05-22">22.05.2022</time> стало днём рождения бренда и началом нового этапа в развитии компании.</p>';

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
function discountLine(){
 return discount()?'<div class="summary-line discount"><span>Скидка '+discountRate()+'%</span><strong>−'+money(discount())+'</strong></div>':'';
}
function loyaltyCard(){
 const rate=buyer?.rate||0,spent=buyer?.spent||0;
 return '<div class="loyalty-card"><h2>'+(buyer?'Ваша скидка · '+rate+'%':'Накопительная скидка')+'</h2>'+
  (buyer?'<p>Покупки за всё время · '+money(spent)+'</p>'+(rate<10?'<p>До скидки '+(rate+1)+'% осталось '+money((rate+1)*5000-spent)+'.</p>':'<p>У вас максимальная скидка.</p>'):
  '<p>Каждые 50 BYN в личном кабинете дают 1% на следующие покупки. При заказе от 400 BYN скидка 10% действует сразу.</p>')+
  '<button type="button" class="text-button" data-panel="loyalty">Условия скидки</button></div>';
}
function summary(){
 return '<div class="summary-heading"><h2>Ваш заказ</h2><button class="text-button" type="button" data-panel="cart">'+icon('edit')+'Редактировать</button></div><div class="summary-items">'+cartItems()+'</div><div class="summary-line"><span>Товары</span><span>'+money(subtotal())+'</span></div>'+discountLine()+'<div class="summary-line"><span>Доставка</span><span>'+shipping()+'</span></div><div class="total-line"><span>Итого</span><span>'+money(total())+'</span></div>'+(shipping()!=='Бесплатно'?'<p class="small-note pending-rate">Без учёта доставки</p>':'');
}
function emptyCart(page=false){
 return (page?'<section class="wrap empty-state">'+icon('bag')+'<h1>Корзина пока пуста</h1>':'<p>Корзина пока пуста.</p>')+'<p>Выберите купаж и вес упаковки в каталоге.</p><a class="pill" href="#catalog">Выбрать кофе '+icon('arrow')+'</a>'+(page?'</section>':'');
}
let buyer=null, checkoutMode='quick';
const demoBuyers=new Map();
let demoChallenge;
const cashNotice='<p class="cash-note">'+icon('card')+'При доставке наличные не принимаем.</p>';
const demoNote=phpStore?'':'<p class="demo-info">Деморежим. SMS и заказы не отправляются. Используйте вымышленные данные. Профиль действует до перезагрузки страницы.</p>';
function setBuyer(value){
 buyer=value;
 $('.profile-link').title=buyer?'Личный кабинет':'Вход или регистрация';
 checkoutMode=buyer?'full':'quick';
 draft={name:buyer?.name||'',phone:buyer?.phone||'',email:buyer?.email||'',address:'',zip:'',method:'courier',payment:'card'};
}
function buyerSummary(){
 return '<div class="buyer-info"><b>'+escapeText(buyer.company||buyer.name)+'</b><p>'+
  (buyer.type==='business'?'Юридическое лицо · УНП '+escapeText(buyer.unp)+'<br>'+escapeText(buyer.legalAddress)+'<br>'+escapeText(buyer.name):'Физическое лицо')+
  '</p><p>'+escapeText(buyer.phone)+' · '+escapeText(buyer.email)+'</p><button class="text-button" type="button" data-signout>Выйти</button></div>';
}
function switcher(current,values){
 return '<div class="order-switch">'+values.map(([id,text])=>'<button type="button" data-mode="'+id+'" aria-pressed="'+(id===current)+'">'+text+'</button>').join('')+'</div>';
}
function otpForm(mode){
 const registering=mode==='register';
 return '<form class="buyer-form" data-purpose="'+mode+'">'+
  (registering?'<fieldset class="buyer-types"><legend>Кто будет заказывать кофе?</legend>'+
  '<label><input type="radio" name="type" value="person" checked> Физическое лицо</label>'+
  '<label><input type="radio" name="type" value="business"> Юридическое лицо</label></fieldset>'+
  '<fieldset class="company-fields" hidden disabled>'+
  '<label>Название организации<input class="plain-input" name="company" maxlength="160" autocomplete="organization" required></label>'+
  '<label>УНП<input class="plain-input" name="unp" maxlength="9" pattern="[0-9]{9}" inputmode="numeric" title="9 цифр" required></label>'+
  '<label>Юридический адрес<input class="plain-input" name="legalAddress" maxlength="240" required></label></fieldset>'+
  '<label><span class="buyer-name">Ваше имя</span><input class="plain-input" name="name" maxlength="80" autocomplete="name" required></label>'+
  '<label>Электронная почта<input type="email" class="plain-input" name="email" maxlength="160" autocomplete="email" required></label>':'')+
  (mode==='quick'?'<p class="quick-total">За кофе <strong>'+money(total())+'</strong> без учёта доставки</p>':'')+
  '<label>Телефон<input class="plain-input" type="tel" name="phone" placeholder="+375 (__) ___-__-__" autocomplete="tel" maxlength="30" required></label>'+
  '<label hidden>Код из SMS<input class="plain-input" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6 цифр" required disabled></label>'+
  '<p class="code-hint" role="status"></p><button class="pill" type="submit">Получить код '+icon('arrow')+'</button>'+
  '<button class="text-button" type="button" data-resend hidden>Получить новый код</button>'+
  '<p class="feedback" role="alert"></p></form>';
}
function account(authMode,title){
 return '<section class="wrap account-page"><div class="account-box"><a class="account-back" href="#'+escapeText(accountFrom)+'">'+icon('arrow')+'Назад</a><h1>'+title+'</h1>'+demoNote+
  (buyer?buyerSummary()+loyaltyCard()+'<a class="pill" href="'+(cart.length?'#checkout':'#catalog')+'">'+(cart.length?'К оформлению заказа':'Выбрать кофе')+'</a>':
  switcher(authMode,[['signin','Вход'],['register','Регистрация']])+otpForm(authMode)+(cart.length?'<a class="text-button" href="#checkout">Вернуться к заказу</a>':''))+'</div></section>';
}
function checkoutEntry(){
 const mode=buyer?buyerSummary():switcher(checkoutMode,[['quick','По телефону'],['full','Заполнить данные']]);
 const details=checkoutMode==='quick'?'<h2>Быстрый заказ</h2><p>Подтвердите телефон кодом из SMS. Мы перезвоним, чтобы согласовать доставку и оплату.</p>'+otpForm('quick'):fullCheckout();
 return mode+(checkoutMode==='quick'?cashNotice:'')+demoNote+details+(buyer?'':'<a class="text-button account-link" href="#account">Войти или зарегистрироваться</a>');
}
function showCodeStep(form,hint){
 const code=form.elements.code;
 code.disabled=false;
 code.parentElement.hidden=false;
 form.querySelector('[data-resend]').hidden=false;
 form.querySelector('.code-hint').textContent=hint+' Код действует 5 минут.';
 form.querySelector('[type=submit]').textContent={quick:'Подтвердить заказ',register:'Зарегистрироваться',signin:'Войти'}[form.dataset.purpose];
 code.value='';
 code.focus();
}
async function handleCode(form,resend=false){
 const purpose=form.dataset.purpose, data=Object.fromEntries(new FormData(form));
 const feedback=form.querySelector('.feedback'), button=form.querySelector('[type=submit]');
 const digits=data.phone.replace(/\D/g,'');
 feedback.textContent='';
 if(!/^375\d{9}$/.test(digits)||!/^\+?[\d ()-]+$/.test(data.phone.trim())){
  feedback.textContent='Укажите номер в формате +375 (XX) XXX-XX-XX.';return;
 }
 data.phone='+'+digits;
 button.disabled=true;
 try{
  if(resend||form.elements.code.disabled){
   let hint='Отправили SMS на '+data.phone+'.';
   if(phpStore)await callApi('sms',{phone:data.phone,purpose});
   else{
    const code=String(100000+Math.floor(Math.random()*900000));
    demoChallenge={purpose,phone:data.phone,code,expires:Date.now()+300000};
    hint='Тестовый код — '+code+'.';
   }
   showCodeStep(form,hint);
   return;
  }
  if(!phpStore){
   if(!demoChallenge||demoChallenge.expires<Date.now()||['phone','code'].some(k=>demoChallenge[k]!==data[k])||demoChallenge.purpose!==purpose)throw Error('Неверный или просроченный код.');
   demoChallenge=null;
  }
  if(purpose==='quick'){
   if(!cart.length)return;
   await placeOrder(form,{quick:true,code:data.code,contact:{phone:data.phone},items:cart.map(i=>({...i})),total:total()});
   return;
  }
  if(phpStore)setBuyer((await callApi('buyer',{purpose,...data})).buyer);
  else{
   if(purpose==='register'){
    if(demoBuyers.has(data.phone))throw Error('Номер уже зарегистрирован. Выберите «Вход».');
    delete data.code;
    demoBuyers.set(data.phone,data);
   }
   if(!demoBuyers.has(data.phone))throw Error('Профиль не найден. Зарегистрируйтесь.');
   setBuyer(demoBuyers.get(data.phone));
  }
  if(cart.length&&accountFrom==='checkout')location.hash='checkout';else renderRoute();
 }catch(error){feedback.textContent=error.message;}
 finally{button.disabled=false;}
}
function fullCheckout(){
 return '<form id="checkout-form"><div class="checkout-form-sections"><fieldset class="form-section"><legend><span>1</span>Контактные данные</legend>'+(buyer?'Данные из вашего профиля': '<div class="fields">'+inputField('name','text','Ваше имя','user','autocomplete="name" maxlength="80" required')+inputField('phone','tel','+375 (__) ___-__-__','phone','autocomplete="tel" maxlength="30" required')+inputField('email','email','E-mail для подтверждения заказа','mail','autocomplete="email" maxlength="160" required','full')+'</div>')+'</fieldset><fieldset class="form-section"><legend><span>2</span>Доставка</legend>'+choices('method',shipmentOptions)+'<div id="address-slot">'+addressFields()+'</div>'+'</fieldset><fieldset class="form-section"><legend><span>3</span>Оплата</legend>'+choices('payment',paymentOptions)+cashNotice+'</fieldset></div><div class="submit-line"><button class="pill" type="submit">Оформить заказ '+icon('arrow')+'</button><small class="local-note">'+icon('lock')+(phpStore?'Оплата при подтверждении':'Локальный заказ без списания')+'</small></div><p id="checkout-feedback" class="feedback" aria-live="polite"></p></form>';
}
function checkout(){
 if(!cart.length)return emptyCart(true);
 return '<div class="checkout-page">'+photo('branch','checkout-branch')+'<div class="wrap">'+crumbs([['home','Главная'],['cart','Корзина'],['','Оформление заказа']])+'<div class="checkout-heading"><h1>Оформление<br>заказа</h1><button class="text-button guide-link" data-panel="guide">Как оформить заказ</button><button type="button" class="text-button guide-link" data-panel="offer">Договор оферты</button></div><div class="checkout-grid"><div class="order-entry">'+checkoutEntry()+'</div><aside class="order-side"><section class="summary-card">'+summary()+'</section>'+loyaltyCard()+'</aside></div></div></div>';
}
function getOrders(){const rows=readLocal('orders',[]);return Array.isArray(rows)?rows.filter(o=>o&&typeof o.id==='string'&&Array.isArray(o.items)&&o.items.every(item=>item&&typeof item.id==='string'&&Number.isInteger(item.weight)&&Number.isInteger(item.qty))):[];}
function success(id){
 const order=getOrders().find(o=>o.id===id);
 if(!order)return '<section class="wrap empty-state"><h1>Заказ не найден</h1><a class="pill" href="#home">На главную</a></section>';
 return '<section class="wrap success-page">'+icon('check')+'<p class="smallcaps">DANIKO · Premium coffee club</p><h1>Заказ сохранён</h1><p>Заказ № '+escapeText(order.id)+' '+(order.accepted?'принят. Мы свяжемся с вами для подтверждения.':(order.volatile?'доступен в этом сеансе.':'сохранён в этом браузере.')+' Это локальное оформление. Оплата и отправка заявки магазину не выполняются.')+'</p><div class="receipt">'+order.items.map(i=>'<p><span>'+escapeText(i.name||catalog[i.id]?.name||i.id)+' · '+i.weight+' г × '+i.qty+'</span><b>'+money((i.unit??(catalog[i.id]?price(i.id,i.weight):0))*i.qty)+'</b></p>').join('')+(order.discount?'<p><span>Скидка '+escapeText(order.rate)+'%</span><b>−'+money(order.discount)+'</b></p>':'')+'<p><span>Доставка</span><span>'+escapeText(order.shipping)+'</span></p><strong><span>Итого'+(order.shipping==='Бесплатно'?'':' за кофе')+'</span><span>'+money(order.total)+'</span></strong></div><a class="pill" href="#catalog">Вернуться в каталог</a></section>';
}
function cartPanelContent(){
 if(!cart.length)return emptyCart();
 return '<div class="cart-panel-items">'+cartItems()+'</div><div class="panel-bottom">'+
  discountLine()+'<div class="cart-panel-total"><span>Итого</span><strong>'+money(total())+'</strong></div>'+
  '<button class="text-button" data-panel="guide">Как оформить заказ</button><a href="#checkout" class="pill">К оформлению '+icon('arrow')+'</a></div>';
}
const contactDetails = '<dl class="contact-details">'+
 '<div><dt>Телефон</dt><dd><a href="tel:+375293865777">+375 29 386-57-77</a></dd></div>'+
 '<div><dt>Мессенджеры</dt><dd class="contact-messengers">'+
 '<a href="viber://chat?number=%2B375293865777">Viber</a> '+
 '<a href="https://wa.me/375293865777">WhatsApp</a> '+
 '<a href="https://t.me/+375293865777">Telegram</a> '+
 '<span>MAX (по номеру телефона)</span></dd></div>'+
 '<div><dt>Instagram</dt><dd>'+$('.foot .instagram').outerHTML+'</dd></div>'+
 '<div><dt>Адрес</dt><dd>Республика Беларусь, г. Минск, ул. Аэродромная, 125, пом. 10б</dd></div>'+
 '<div><dt>E-mail</dt><dd><a href="mailto:Mail@DaniKo.pro">Mail@DaniKo.pro</a></dd></div></dl>';
function offerContent(){
 if(approvedOffer)return '<div class="offer-copy">'+lines(approvedOffer)+'</div>';
 if(phpStore)return '<p>Текст оферты пока не опубликован. Уточнить условия заказа можно по телефону <a href="tel:+375293865777">+375 29 386-57-77</a>.</p>';
 return '<p class="demo-info">Черновик для согласования. Действующая оферта пока не опубликована.</p>'+
  '<div class="info-lines"><div><b>1. Товары и цены</b><small>DANIKO предлагает кофе в зёрнах. Вес, количество упаковок и стоимость кофе в белорусских рублях указаны в корзине.</small></div>'+
  '<div><b>2. Оформление</b><small>Покупатель оставляет заявку по телефону с кодом из SMS или заполняет форму заказа. Зарегистрированные покупатели могут использовать данные из личного кабинета.</small></div>'+
  '<div><b>3. Получение заказа</b><small>Доступны самовывоз, доставка курьером и отправка почтой. Срок, стоимость доставки и итоговую сумму согласуем при подтверждении заказа.</small></div>'+
  '<div><b>4. Оплата</b><small>Банковской картой или переводом. При доставке наличные не принимаем.</small></div>'+
  '<div><b>5. Контакты DANIKO</b><small>УНП 193678044<br>г. Минск, ул. Аэродромная, 125, пом. 10б<br>+375 29 386-57-77<br>Mail@DaniKo.pro</small></div></div>';
}
function dialogContent(mode) {
 if(mode==='loyalty')return ['Накопительная скидка','<p>Скидка действует только в интернет-магазине DANIKO.</p><div class="info-lines">'+
  '<div><b>1% за каждые 50 BYN</b><small>Заказывайте через личный кабинет. Суммы покупок за всё время складываются после подтверждения оплаты. Учитываем стоимость кофе до скидки, без доставки. Остаток переходит на следующие покупки.</small></div>'+
  '<div><b>Как это работает</b><small>После покупок на 60 и 50 BYN накопится 110 BYN. На третий заказ положена скидка 2%.</small></div>'+
  '<div><b>Максимальная скидка — 10%</b><small>При покупке кофе на 400 BYN и больше за один раз сразу действует скидка 10%, даже без регистрации. В личном кабинете она сохранится после подтверждения оплаты. Скидки не складываются.</small></div></div>'+
  '<a href="#account" class="pill">'+(buyer?'В личный кабинет':'Войти или зарегистрироваться')+'</a>'];
 if(mode==='offer')return ['Договор оферты',offerContent()];
 if(mode==='cart')return ['Корзина',cartPanelContent()];
 if(mode==='guide')return ['Как оформить заказ',demoNote+'<div class="info-lines"><div><b>1. Выберите кофе</b><small>Укажите вес и количество пачек, добавьте кофе в корзину и нажмите «К оформлению».</small></div>'+
  '<div><b>2. Оформите заказ по телефону</b><small>Регистрация не нужна. Введите номер, получите код из SMS и нажмите «Подтвердить заказ». Мы перезвоним, чтобы согласовать детали.</small></div>'+
  '<div><b>Или используйте личный кабинет</b><small><a class="text-button" href="#account">Войдите или зарегистрируйтесь</a> как физическое или юридическое лицо. Подтвердите телефон, выберите доставку и способ оплаты, затем нажмите «Оформить заказ». Без SMS можно оформить заказ через «Заполнить данные».</small></div>'+
  '<div><b>3. Согласуйте получение и оплату</b><small>Мы уточним срок, стоимость доставки и итоговую сумму. Оплатить можно картой или переводом.</small></div></div>'+cashNotice+'<a class="pill" href="'+(cart.length?'#checkout':'#catalog')+'">'+(cart.length?'К оформлению':'Выбрать кофе')+'</a>'];
 if(mode==='delivery')return ['Доставка и оплата',cashNotice+'<div class="info-lines"><div><b>Курьер или почта</b><small>Укажите полный адрес, для почты добавьте индекс. Стоимость и сроки уточним при подтверждении заказа.</small></div><div><b>Самовывоз</b><small>Адрес и время согласуем по телефону.</small></div><div><b>Безналичная оплата</b><small>Банковская карта или перевод по номеру. Детали сообщим при подтверждении.</small></div></div><button class="pill" data-panel="guide">Как оформить заказ</button>'];
 if(mode==='about')return ['О нас',aboutStory+'<p>Мы отбираем зелёное зерно, обжариваем его небольшими партиями и сразу охлаждаем. Затем герметично упаковываем кофе, чтобы сохранить аромат.</p><a class="pill" href="#catalog">Познакомиться с купажами</a>'];
 return ['Контакты',contactDetails+'<form class="message-box" id="contact-form"><label>Ваш e-mail<input class="plain-input" name="reply" autocomplete="email" type="email" required maxlength="160"></label><label>Сообщение<textarea name="message" required maxlength="1200"></textarea></label>'+(phpStore?'':'<p class="small-note">В локальной версии обращение сохраняется в этом браузере.</p>')+'<button class="pill" type="submit">'+(phpStore?'Отправить обращение':'Сохранить обращение')+'</button><p class="feedback" id="contact-feedback" aria-live="polite"></p></form>'];
}
function openPanel(mode){
 const [title,body]=dialogContent(mode);
 panel.dataset.mode=mode;
 panel.innerHTML='<div class="panel-title"><h2 id="dialog-heading">'+title+'</h2><button class="icon-btn" type="button" data-close aria-label="Закрыть">'+icon('close')+'</button></div><div class="panel-body">'+body+'</div>';
 if(!panel.open)panel.showModal();
 panel.querySelector('[data-close]').focus();
}
function refreshCartPanel(){
 if(!panel.open||panel.dataset.mode!=='cart')return;
 const body=panel.querySelector('.panel-body');
 const active=document.activeElement;
 const restoreFocus=body.contains(active);
 const scroll=body.querySelector('.cart-panel-items')?.scrollTop??0;
 body.innerHTML=cartPanelContent();
 const list=body.querySelector('.cart-panel-items');
 if(list)list.scrollTop=scroll;
 if(!restoreFocus)return;
 const {qty,index,remove}=active.dataset;
 const selector=qty?'[data-index="'+index+'"][data-qty]':
  '[data-remove="'+Math.min(Number(remove),cart.length-1)+'"]';
 const sameButton=qty?body.querySelector(selector+'[data-qty="'+qty+'"]:not(:disabled)'):null;
 const next=sameButton||body.querySelector(selector+':not(:disabled)');
 (next||panel.querySelector('[data-close]')).focus({preventScroll:true});
}
function closePanel(){if(panel.open)panel.close();}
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
 }else if(accountRoutes.includes(route)){
  if(!accountRoutes.includes(lastRoute)){
   accountFrom=['checkout','catalog','about','process'].includes(lastRoute)||lastRoute.startsWith('coffee/')?lastRoute:'home';
  }
  if(buyer&&route!=='account'){history.replaceState(null,'','#account');route='account';}
  const mode=route==='register'?'register':'signin';
  title=buyer?'Личный кабинет':mode==='signin'?'Вход в личный кабинет':'Регистрация';
  main.innerHTML=account(mode,title);
 }
 else if(route==='checkout'){main.innerHTML=checkout();title='Оформление заказа';}
 else if(seg[0]==='order'){main.innerHTML=success(id);title='Ваш заказ';}
 else{active=['home','catalog','about','process'].includes(route)?route:'home';main.innerHTML=home();title='Премиальный кофе в зёрнах';}
 header(active);document.title=title+' — DANIKO';
 const copyStack=$('.hero-copy-stack');
 copyStack?.addEventListener('focusin',event=>updateSlidePlayback(event.target));
 copyStack?.addEventListener('focusout',event=>updateSlidePlayback(event.relatedTarget));
 slideTouch=null;
 if(copyStack&&slides.length>1)bindSlideSwipes(copyStack.closest('.hero'));
 startSlideProgress();
 const target=['catalog','about','process'].includes(route)?document.getElementById(route):null;
 if(target)target.scrollIntoView({behavior:'instant'});else window.scrollTo({top:0,behavior:'instant'});
 lastRoute=route;
}
function updateCart(){
 cartVolatile=!saveLocal('cart',cart);
 updateBadge();
 if(activeRoute()==='checkout'){
  if(!cart.length||!$('.summary-card'))main.innerHTML=checkout();
  else {
   $('.summary-card').innerHTML=summary();
   const amount=$('.quick-total strong');
   if(amount)amount.textContent=money(total());
  }
 }
 refreshCartPanel();
}
function updateBuy(){$('.buy-row').innerHTML=buyRow();$('.weight-options').innerHTML=weightButtons();}
function refreshPhoto(n){
 const size=catalog[productState.id].photos.length;
 productState.picture=(n+size)%size;
 $('#gallery-slot').innerHTML=gallery(productState.id);
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button,a');
 if(button?.matches('.menu-btn')){setMobileMenu(button.getAttribute('aria-expanded')!=='true');return;}
 if(button||!e.target.closest('#site-header'))setMobileMenu(false);
 if(!button){if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();}return;}
 const d=button.dataset;
 if(button.matches('a[href^="#"]')){
  const target=button.getAttribute('href');
  if(target==='#content'){e.preventDefault();main.focus();return;}
  if(panel.open)closePanel();
  if(target==='#cart'){e.preventDefault();openPanel('cart');return;}
  if(button.matches('.profile-link')&&accountRoutes.includes(activeRoute())){
   e.preventDefault();window.scrollTo({top:0,behavior:'instant'});return;
  }
  if(target===location.hash&&accountRoutes.includes(activeRoute())){
   e.preventDefault();window.scrollTo({top:0,behavior:'instant'});return;
  }
  if(target===location.hash||(!location.hash&&target==='#home')){e.preventDefault();renderRoute();}
  return;
 }
 if(d.mode){
  if(d.mode==='register'||d.mode==='signin'){
   if(button.getAttribute('aria-pressed')==='true')return;
   history.replaceState(null,'','#'+d.mode);
   renderRoute();
   document.querySelector('[data-mode="'+d.mode+'"]').focus({preventScroll:true});
  }
  else{checkoutMode=d.mode;$('.order-entry').innerHTML=checkoutEntry();$('.summary-card').innerHTML=summary();}
  return;
 }
 if(button.hasAttribute('data-resend')){
  const form=button.form;
  if(form.querySelector('[type=submit]').disabled)return;
  handleCode(form,true);return;
 }
 if(button.hasAttribute('data-signout')){
  (phpStore?callApi('signout',{}):Promise.resolve()).then(()=>{setBuyer(null);renderRoute();}).catch(error=>toast(error.message));return;
 }
 if(d.panel){openPanel(d.panel);return;}
 if(button.hasAttribute('data-close')){closePanel();return;}
 if(d.slide!==undefined){selectSlide(Number(d.slide));startSlideProgress();return;}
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
 if(el.name==='phone'&&el.form?.dataset.purpose&&!el.form.elements.code.disabled){
  const form=el.form;
  form.elements.code.disabled=true;
  form.elements.code.parentElement.hidden=true;
  form.querySelector('[data-resend]').hidden=true;
  form.querySelector('.code-hint').textContent='';
  form.querySelector('.feedback').textContent='';
  form.querySelector('[type=submit]').textContent='Получить код';
 }
 if(el.form?.id==='checkout-form'&&Object.hasOwn(draft,el.name)) {draft[el.name]=el.value;el.setCustomValidity('');}
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.name==='type'&&el.form?.dataset.purpose==='register'){
  const company=el.form.querySelector('.company-fields');
  company.hidden=company.disabled=el.value!=='business';
  el.form.querySelector('.buyer-name').textContent=company.hidden?'Ваше имя':'Контактное лицо';
 }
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
 if(f.dataset.purpose){await handleCode(f);return;}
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
 await placeOrder(f,{...payload,registered:!!buyer});
});
async function placeOrder(f,payload){
 const order={date:new Date().toISOString(),rate:discountRate(),discount:discount(),total:payload.total,shipping:payload.quick?'При подтверждении':shipping(),
  items:payload.items.map(i=>({...i,name:catalog[i.id].name,unit:price(i.id,i.weight)}))};
 if(phpStore) {
  const button=f.querySelector('button[type="submit"]'),feedback=f.querySelector('.feedback');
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
  if(buyer&&payload.registered){
   buyer.spent=(buyer.spent||0)+subtotal();
   buyer.rate=Math.max(buyer.rate||0,subtotal()>=40000?10:Math.min(10,Math.floor(buyer.spent/5000)));
  }
  order.id='DK-'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,4).toUpperCase();
 }
 const orders=[...getOrders(),order];if(!saveLocal('orders',orders)){order.volatile=true;localCache.set('orders',orders);}
 cart=[];updateCart();setBuyer(buyer);location.hash='order/'+order.id;
}
window.addEventListener('hashchange',renderRoute);
matchMedia('(max-width: 850px)').addEventListener('change',event=>{
 if(!event.matches)setMobileMenu(false);
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape')setMobileMenu(false);
});
document.addEventListener('visibilitychange',()=>updateSlidePlayback());
window.addEventListener('storage',e=>{if(e.key==='daniko.cart'){cart=loadCart();header(activeRoute().startsWith('coffee/')?'catalog':activeRoute());if(activeRoute()==='checkout')main.innerHTML=checkout();refreshCartPanel();}});
startStore();
