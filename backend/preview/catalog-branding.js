const names={tomica:'多美卡图鉴',pokemon:'宝可梦图鉴',gunpla:'高达模型'};
const iconURL=kind=>new URL(`icons/${kind}.png`,import.meta.url).href;
const style=document.createElement('style');
style.textContent='.nav-item .catalog-nav-icon{display:grid;place-items:center;width:26px;height:26px;flex:0 0 26px}.catalog-logo{display:block;width:26px;height:26px;object-fit:contain;border-radius:5px}.brand-icon .catalog-logo{width:32px;height:32px;border-radius:7px}';
document.head.append(style);
function setIcon(host,kind){
  if(!host)return;
  host.classList.remove('ball-icon');
  const img=document.createElement('img');img.className='catalog-logo';img.src=iconURL(kind);img.alt=names[kind];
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
  setIcon(document.querySelector('.brand-icon'),kind);
  let favicon=document.head.querySelector('link[rel="icon"]');
  if(!favicon){favicon=document.createElement('link');favicon.rel='icon';document.head.append(favicon);}
  favicon.type='image/png';favicon.href=iconURL(kind);
  document.title=names[kind]+' · 小小藏家';
}
updateBrand();
new MutationObserver(updateBrand).observe(document.body,{attributes:true,attributeFilter:['data-catalog']});
