import './catalog-branding.js?v=20261202-navigation2';

const kinds={autoart:{name:'AUTOart 奥拓',description:'从经典到现代，探索各比例汽车模型与精细工艺。'},minigt:{name:'MINI GT',description:'在 1:64 的世界里，发现精细比例与丰富涂装。'},bburago:{name:'比美高 Bburago',description:'从经典公路车到赛道传奇，探索不同比例的合金收藏。'},hotwheels:{name:'风火轮 Hot Wheels',description:'让热爱疾驰，探索收藏系列与特别涂装。'}};
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let kind,initialization=0,sequence=0,detailSequence=0,timer,controller,totalPages=1,returnY=0;
const fields=['q','brand','scale','series','edition','year'];
let params;
function readRoute(){
  params=new URLSearchParams(location.search);kind=params.get('catalog');
  if(!kinds[kind])kind='minigt';
  params.set('catalog',kind);
  const page=Number(params.get('page')),size=Number(params.get('page_size'));
  params.set('page',Number.isInteger(page)&&page>0?page:1);
  params.set('page_size',[20,40,60,100].includes(size)?size:20);
}
function writeRoute(){history.replaceState(null,'',location.pathname+'?'+params.toString()+location.hash);}
async function request(path,query={},signal){
  const response=await fetch('/api/diecast/'+path+'?'+new URLSearchParams(query),{signal,credentials:'same-origin'});
  if(response.status===401){window.CatalogAuth?.expire();throw new Error('请重新登录');}
  const data=await response.json();if(!response.ok)throw new Error(data.message||'加载失败，请重试');return data;
}
function displayURL(url, width = 480) {
  if (!url?.startsWith('/api/')) return url;
  const display = new URL(url, location.origin);
  display.searchParams.set('width', String(width));
  return display.pathname + display.search;
}
function photo(url,name,lazy=true,width=lazy?480:960){if(!url)return '<span class="dc-photo-empty">暂无官方图片</span>';return `<img src="${esc(displayURL(url,width))}" data-original="${esc(url)}" fetchpriority="${lazy?'low':'high'}" alt="${esc(name)}" loading="${lazy?'lazy':'eager'}" decoding="async">`;}
document.addEventListener('error', event => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.dataset.original && image.src !== new URL(image.dataset.original, location.origin).href) {
    image.src = image.dataset.original;
  }
}, true);
function images(root){root.querySelectorAll('img').forEach(img=>{img.onerror=()=>{img.parentElement.classList.add('failed');img.alt='原图暂不可用';};});}
function setTheme(){
  document.body.dataset.catalog=kind;const info=kinds[kind];$('catalog-title').textContent=info.name+' 图鉴';$('brand-label').textContent=info.name;$('hero-mark').textContent=kind==='autoart'?'AUTOart':info.name;$('catalog-description').textContent=info.description;$('year-index').setAttribute('aria-label',['hotwheels','bburago','autoart'].includes(kind)?'按官网上架年份筛选':'按发售年份筛选');document.querySelector('.dc-list-info>span:last-child').textContent=(['hotwheels','bburago','autoart'].includes(kind)?'官网上架年份':'发售年份')+'从新到旧 ↓';
}
function filterParams(){return Object.fromEntries([...fields,'page','page_size'].filter(key=>params.get(key)).map(key=>[key,params.get(key)]));}
async function load(){
  const ticket=++sequence;controller?.abort();controller=new AbortController();
  $('result-count').textContent='正在检索车型…';$('cards').setAttribute('aria-busy','true');
  try{
    const result=await request(kind,filterParams(),controller.signal);if(ticket!==sequence)return;
    totalPages=result.total_pages;$('result-count').textContent=`共 ${result.total.toLocaleString()} 款车型 · 第 ${result.page} / ${totalPages} 页`;
    $('cards').innerHTML=result.items.map((row,index)=>`<button class="dc-card" data-id="${esc(row.id)}" aria-label="查看 ${esc(row.name)}"><span class="dc-cover">${photo(row.image_url,row.name,index>=6,480)}</span><span class="dc-card-info"><span class="dc-sku">${esc(row.sku||row.series)}</span><span class="dc-name">${esc(row.name)}</span><span class="dc-brand">${esc(row.brand||kinds[kind].name)}</span><span class="dc-card-bottom"><em>${esc(row.scale||'比例未标注')}</em><span>${esc((['hotwheels','bburago','autoart'].includes(kind)?row.published_year:row.release_year)?(['hotwheels','bburago','autoart'].includes(kind)?row.published_year:row.release_year)+' 年':row.edition)} ↗</span></span></span></button>`).join('')||'<p class="dc-empty">没有找到匹配车型，试试其他名称或筛选条件。</p>';
    images($('cards'));$('previous').disabled=result.page<=1;$('next').disabled=result.page>=totalPages;$('page-label').textContent=`${result.page} / ${totalPages}`;$('page-jump').value=result.page;$('page-jump').max=totalPages;
  }catch(error){if(error.name!=='AbortError'&&ticket===sequence){$('result-count').textContent=error.message;$('cards').innerHTML='<p class="dc-empty">暂时无法加载，请点击重置筛选重试。</p>';}}
  finally{if(ticket===sequence)$('cards').removeAttribute('aria-busy');}
}
function browse(key,value){
  if(value)params.set(key,value);else params.delete(key);
  if(key!=='page')params.set('page',1);writeRoute();load();
  if(key==='page')$('collection').scrollIntoView({behavior:'instant'});
}
function closeImage(){if($('dc-image').open)$('dc-image').close();$('full-image').src='';}
function closeDetail(){closeImage();detailSequence++;$('dc-detail').close();history.replaceState(null,'',location.pathname+'?'+params);window.scrollTo({top:returnY,behavior:'instant'});}
function zoom(url,name){$('full-image').classList.remove('expanded');$('full-image').src=url;$('full-image').alt=name;$('image-caption').textContent=name;$('dc-image').showModal();}
function fact(name,value){return `<div><dt>${esc(name)}</dt><dd>${esc(value||'未提供')}</dd></div>`;}
async function showDetail(identity){
  const ticket=++detailSequence;returnY=window.scrollY;
  history.replaceState(null,'',location.pathname+'?'+params+'#model='+encodeURIComponent(identity));
  $('detail-content').scrollTop=0;$('detail-brand').textContent=kinds[kind].name+' / MODEL ARCHIVE';$('detail-content').innerHTML='<p class="dc-loading">正在打开车型档案…</p>';if(!$('dc-detail').open)$('dc-detail').showModal();
  try{
    const row=await request(kind+'/'+encodeURIComponent(identity));if(ticket!==detailSequence)return;
    const price=row.price?`${row.currency} ${row.price}`:null;
    $('detail-content').innerHTML=`<div class="dc-detail-layout">${row.gallery.length?`<button class="dc-detail-hero" data-photo="${esc(row.gallery[0])}" aria-label="放大 ${esc(row.name)}">${photo(row.gallery[0],row.name,false)}</button>`:'<div class="dc-detail-hero dc-no-art">暂无官方图片</div>'}<div class="dc-detail-heading"><span class="dc-kicker">${esc(row.sku||kinds[kind].name)}</span><h2>${esc(row.name)}</h2><dl class="dc-facts">${fact('汽车品牌',row.brand)}${fact('比例',row.scale)}${fact('产品系列',row.series)}${kind==='autoart'?fact('材质',row.material):''}${fact('产品类型',row.edition)}${['hotwheels','bburago','autoart'].includes(kind)?fact('官网上架日期',row.published_date):''}${fact('发售日期',row.release_date||row.release_year)}${fact('官方标价',price)}${fact('商品编号',row.sku)}${fact('商品状态',row.status)}</dl></div></div><div class="dc-gallery">${row.gallery.map((url,i)=>`<button data-photo="${esc(url)}" aria-label="放大第 ${i+1} 张图片">${photo(url,row.name+' · '+(i+1),i>2)}</button>`).join('')}</div>${row.description?`<p class="dc-detail-copy">${esc(row.description)}</p>`:''}`;
    images($('detail-content'));$('detail-content').querySelectorAll('[data-photo]').forEach(button=>button.onclick=()=>zoom(button.dataset.photo,row.name));
  }catch(error){if(ticket===detailSequence)$('detail-content').innerHTML=`<p class="dc-loading">${esc(error.message)}</p>`;}
}
async function initialize(){
  const current=++initialization;readRoute();setTheme();const listing=load();$('page-size').value=params.get('page_size');$('q').value=params.get('q')||'';
  try{
    const data=await request(kind+'/filters');if(current!==initialization)return;
    for(const key of ['brand','scale','series','edition']){
      const select=$(key);select.innerHTML=select.options[0].outerHTML+(data[key]||[]).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');select.value=params.get(key)||'';
    }
    $('year-index').innerHTML=[['','全部年份'],...data.years.map(y=>[String(y),y+' 年']),...((data.unknown_year!==false||params.get('year')==='unknown')?[['unknown','未标注年份']]:[])].map(([value,label])=>`<button type="button" data-year="${value}" class="${(params.get('year')||'')===value?'active':''}">${label}</button>`).join('');
    $('coverage').textContent=(data.coverage.scope||'')+(['hotwheels','bburago','autoart'].includes(kind)?' · 按官网上架年份浏览':'');
  }catch(error){if(current===initialization)$('coverage').textContent=error.message;}
  await listing;if(current!==initialization)return;
  const id=new URLSearchParams(location.hash.slice(1)).get('model');if(id)showDetail(id);
}
$('filters').onsubmit=event=>{event.preventDefault();clearTimeout(timer);browse('q',$('q').value.trim());};
$('q').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>browse('q',$('q').value.trim()),300);};
for(const key of ['brand','scale','series','edition'])$(key).onchange=()=>browse(key,$(key).value);
$('year-index').onclick=event=>{const b=event.target.closest('[data-year]');if(!b)return;$('year-index').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));browse('year',b.dataset.year);};
$('page-size').onchange=()=>browse('page_size',$('page-size').value);
$('previous').onclick=()=>browse('page',Math.max(1,Number(params.get('page'))-1));$('next').onclick=()=>browse('page',Math.min(totalPages,Number(params.get('page'))+1));
$('page-jump').onchange=()=>{const value=Number($('page-jump').value);if(Number.isInteger(value)&&value>0&&value<=totalPages)browse('page',value);};
$('reset-filters').onclick=()=>{params=new URLSearchParams({catalog:kind,page:'1',page_size:'20'});writeRoute();initialize();};
$('cards').onclick=event=>{const b=event.target.closest('[data-id]');if(b)showDetail(b.dataset.id);};
$('close-dc-detail').onclick=closeDetail;$('close-dc-image').onclick=closeImage;
$('dc-detail').addEventListener('cancel',event=>{event.preventDefault();closeDetail();});$('dc-image').addEventListener('cancel',event=>{event.preventDefault();closeImage();});
for(const [id,close] of [['dc-detail',closeDetail],['dc-image',closeImage]])$(id).addEventListener('click',event=>{const r=$(id).getBoundingClientRect();if(event.target===$(id)&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom))close();});
$('full-image').onclick=()=>{$('full-image').classList.toggle('expanded');};
function navigate(){
  closeImage();detailSequence++;if($('dc-detail').open)$('dc-detail').close();
  $('cards').replaceChildren();$('year-index').replaceChildren();$('coverage').textContent='';initialize();
}
document.querySelector('.sidebar nav').addEventListener('click',event=>{
  const link=event.target.closest('a[data-diecast]');
  if(!link||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();if(link.dataset.diecast===kind)return;
  history.pushState(null,'',link.href);scrollTo({top:0,behavior:'instant'});navigate();
});
window.addEventListener('popstate',navigate);
await window.CatalogAuth?.ready;initialize();
