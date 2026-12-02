const names={tomica:'多美卡图鉴',pokemon:'宝可梦图鉴',gunpla:'高达模型',minigt:'MINI GT 图鉴',bburago:'比美高图鉴',hotwheels:'风火轮图鉴',autoart:'AUTOart 奥拓'};
const diecastKinds=['minigt','bburago','hotwheels','autoart'];
const iconURL=kind=>new URL(kind==='autoart'?'icons/autoart-favicon.png':`icons/${kind}.${['minigt','bburago'].includes(kind)?'svg':'png'}`,import.meta.url).href;
const style=document.createElement('style');
style.textContent='.nav-item .catalog-nav-icon{display:grid;place-items:center;width:26px;height:26px;flex:0 0 26px}.catalog-logo{display:block;width:26px;height:26px;object-fit:contain;border-radius:5px;background:white}.brand-icon .catalog-logo{width:32px;height:32px;border-radius:7px}.nav-item .catalog-logo[data-catalog-icon=tomica],.nav-item .catalog-logo[data-catalog-icon=pokemon],.nav-item .catalog-logo[data-catalog-icon=gunpla]{background:transparent;object-fit:cover;border-radius:0}.nav-item .catalog-logo[data-catalog-icon=tomica]{object-fit:contain}.nav-item .catalog-logo[data-catalog-icon=gunpla]{clip-path:inset(1px)}.sidebar{overflow-y:auto}.diecast-page .side-note{position:static;margin-top:30px}';
document.head.append(style);
const nav=document.querySelector('.sidebar nav');
for(const kind of diecastKinds){
  if(!nav||nav.querySelector(`[data-diecast="${kind}"]`))continue;
  const link=document.createElement('a');link.className='nav-item';link.dataset.diecast=kind;
  link.href=`diecast.html?catalog=${kind}`;link.innerHTML='<span class="nav-icon"></span>';
  link.append(document.createTextNode(names[kind]));nav.append(link);
}
function setIcon(host,kind){
  if(!host)return;
  host.classList.remove('ball-icon');
  const img=document.createElement('img');img.className='catalog-logo';img.dataset.catalogIcon=kind;img.src=iconURL(kind);img.alt=names[kind];
  if(['bburago','hotwheels'].includes(kind))img.style.background='#182b43';
  host.replaceChildren(img);
}
for(const kind of Object.keys(names)){
  const link=kind==='gunpla'?document.getElementById('gunpla-nav'):document.querySelector(`.nav-item[data-kind="${kind}"],.nav-item[href*="catalog=${kind}"]`);
  const host=link?.querySelector('.nav-icon');
  if(host){host.classList.add('catalog-nav-icon');setIcon(host,kind);}
}
function updateBrand(){
  const kind=document.body.classList.contains('gunpla-page')?'gunpla':document.body.dataset.catalog;
  if(!names[kind])return;
  for(const link of document.querySelectorAll('.nav-item[data-diecast]')){
    link.classList.toggle('active',link.dataset.diecast===kind);
  }
  setIcon(document.querySelector('.brand-icon'),kind);
  let favicon=document.head.querySelector('link[rel="icon"]');
  if(!favicon){favicon=document.createElement('link');favicon.rel='icon';document.head.append(favicon);}
  favicon.type=['minigt','bburago'].includes(kind)?'image/svg+xml':'image/png';favicon.href=kind==='autoart'?new URL('icons/autoart-favicon.png',import.meta.url).href:iconURL(kind);
  document.title=names[kind]+' · 小小藏家';
}
updateBrand();
new MutationObserver(updateBrand).observe(document.body,{attributes:true,attributeFilter:['data-catalog']});

// Warm the exact resources used by each document, including render-blocking CSS.
const navigationAssets={
  'diecast.html':['style.css','theme.css','diecast.css','auth-client.js','diecast.js?v=20261202-navigation2'],
  'gunpla.html':['style.css?v=0.11.0','theme.css?v=0.11.0','gunpla.css?v=0.11.5','auth-client.js?v=0.11.0','gunpla.js?v=20261202-navigation2'],
  'index.html':['style.css?v=0.9.1','theme.css?v=20261118-year-index','pokemon-details.js?v=0.7.1','auth-client.js?v=0.10.0','app.js?v=20261202-navigation2']
};
const warmed=new Set();
function warmNavigation(event){
  const link=event.target.closest('.nav-item[href]');if(!link)return;
  const url=new URL(link.href,location.href);if(url.origin!==location.origin)return;
  const page=url.pathname.split('/').pop();
  const resources=navigationAssets[page||'index.html'];if(!resources)return;
  for(const path of resources){
    const href=new URL(path,import.meta.url).href;if(warmed.has(href))continue;warmed.add(href);
    fetch(href,{credentials:'same-origin',priority:'low'}).catch(()=>{});
  }
}
nav?.addEventListener('pointerover',warmNavigation);
nav?.addEventListener('focusin',warmNavigation);
