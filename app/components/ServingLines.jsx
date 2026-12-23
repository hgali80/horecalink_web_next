import Link from 'next/link';
import Image from 'next/image';
import {displayLabel,local,series,sections} from '../lib/catalog/display.js';

const root='/catalog/display-service';
const lines=root+'/serving-lines';
const button='inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-bold bg-[#143652] text-white hover:bg-teal-800';
const modules=[
 ['Подносы и приборы','Tepsi ve çatal bıçak','Науалар мен ас құралдары','Trays and cutlery'],
 ['Горячие блюда','Sıcak yemek','Ыстық тағамдар','Hot dishes'],
 ['Салаты','Salata','Салаттар','Salads'],
 ['Выпечка','Unlu mamuller','Нан өнімдері','Bakery'],
 ['Касса','Kasa','Касса','Checkout'],
 ['Супы','Çorba','Сорпалар','Soups'],
 ['Напитки','İçecekler','Сусындар','Drinks'],
 ['Десерты','Tatlılar','Десерттер','Desserts']
];
const layouts=[
 [[0,700],[1,1300],[4,1000]],
 [[0,700],[1,1200],[2,1200],[3,1200],[4,1000]],
 [[0,700],[5,1000],[1,2400],[2,1200],[3,1200],[4,1000]],
 [[0,700],[5,900],[1,2100],[2,1200],[7,1200],[3,1000],[6,900],[4,1000]]
];
const captions=[
 ['Базовая линия для короткого меню','Sınırlı menü için temel çözüm','Шағын мәзірге арналған желі','A compact hot meal service'],
 ['Горячие блюда, салаты и выпечка','Sıcak yemek, salata ve unlu mamuller','Ыстық тағамдар, салаттар және нан өнімдері','Hot dishes, salads and bakery'],
 ['Отдельная зона супов и расширенная горячая секция','Ayrı çorba ve geniş sıcak servis alanı','Бөлек сорпа және кең ыстық тағам аймағы','Dedicated soup and expanded hot service'],
 ['Десерты, напитки и индивидуальная отделка','Tatlı, içecek ve özel dekorasyon','Десерттер, сусындар және жеке әрлеу','Desserts, beverages and custom finishes']
];
function Quote({lang,model=''}){
 const label=local(['Рассчитать по моим размерам','Ölçüme göre fiyat al','Өлшемім бойынша есептеу','Request a custom quote'],lang);
 const message=[displayLabel('serving-lines',lang),model,label,local(['Длина','Uzunluk','Ұзындығы','Length'],lang)+' — '].join(' • ').replace(' •  • ',' • ');
 return <a className={button} href={'https://wa.me/77004446911?text='+encodeURIComponent(message)}>{label}</a>;
}
function Note({lang}){
 return <p className="my-4 max-w-2xl text-base leading-7 text-slate-600">{local([
 'Все линии производим на заказ. Выберите пример, а мы адаптируем размеры, состав модулей и отделку под ваше помещение, меню и бюджет.',
 'Tüm hatları sipariş üzerine üretiyoruz. Bir örnek seçin. Ölçüleri, modülleri ve kaplamayı alanınıza, menünüze ve bütçenize göre uyarlayalım.',
 'Барлық желіні тапсырыспен жасаймыз. Үлгіні таңдаңыз. Өлшемін, модульдерін және әрлеуін орынға, мәзірге және бюджетке бейімдейміз.',
 'Made to order. Choose an example and we will adapt its dimensions, modules and finishes to your space, menu and budget.'
 ],lang)}</p>;
}
export function LineBanner({lang}){
 return <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-6 lg:px-8">
  <div className="grid items-center overflow-hidden rounded-3xl bg-[#e8f0ef] p-6 lg:grid-cols-[5fr_6fr] lg:p-10">
   <div><p className="text-xs font-bold tracking-widest text-teal-800">ECO · STANDARD · PRO · PREMIUM</p>
    <h2 className="mt-4 text-3xl font-extrabold text-[#143652] lg:text-4xl">{local(['Линии раздачи по вашим размерам','Ölçünüze özel servis hatları','Өлшеміңізге сай тарату желілері','Custom serving lines'],lang)}</h2>
    <Note lang={lang}/>
    <div className="flex flex-wrap gap-2"><Link className={button} href={lines}>{local(['Сравнить серии','Serileri karşılaştır','Серияларды салыстыру','Compare series'],lang)}</Link><Quote lang={lang}/></div>
   </div>
   <Link href={lines} className="order-first lg:order-last"><Image src="/serving-line-sketch.jpeg" width={2688} height={1512} className="h-auto w-full mix-blend-multiply" alt={displayLabel('serving-lines',lang)}/></Link>
  </div>
 </section>;
}
export function LineCards({lang,category,sub}){
 const detail=series.includes(sub);
 const show=!category || (category==='serving-lines' && (!sub || detail));
 const label=k=>displayLabel(k,lang);
 const unit=local(['мм','mm','мм','mm'],lang);
 return <section className="mb-8 text-[#143652]">
  <nav className="mb-6 flex flex-wrap gap-2">{Object.keys(sections).map(key=><Link key={key} href={root+'/'+key} className={category===key?button:'rounded-xl border bg-white px-4 py-3 text-sm font-bold hover:border-teal-600'}>{label(key)}</Link>)}
   <Link className="rounded-xl border bg-white px-4 py-3 text-sm font-bold" href={lines+'/line-modules'}>{label('line-modules')}</Link>
  </nav>
  {show && <>
   <h1 className="text-3xl font-extrabold">{!category?label('display-service'):label('serving-lines')}{detail?' · '+label(sub)+'-01':''}</h1>
   <Note lang={lang}/>
   <div className={detail?'max-w-4xl':'grid gap-4 md:grid-cols-2 xl:grid-cols-4'}>
    {series.map((key,i)=>{
     if(detail && sub!==key) return null;
     const parts=layouts[i], length=parts.reduce((n,[,w])=>n+w,0);
     const model=label(key)+'-01';
     return <article key={key} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-extrabold">{model}</h2><span className="text-sm font-bold text-teal-800">{length} {unit}</span></div>
      <div className="my-5 flex h-14 gap-0.5 overflow-hidden rounded-lg" aria-hidden="true">{parts.map(([id,w],n)=><div key={id} style={{flex:w,background:['#647c88','#ad5939','#157468','#866438','#1b354c','#92443a','#387098','#714972'][id]}} className="grid place-items-center text-sm font-bold text-white">{n+1}</div>)}</div>
      <p className="font-semibold">{local(captions[i],lang)}</p>
      <ol className="my-4 grow text-sm text-slate-600">{parts.map(([id,w],n)=><li className="flex justify-between gap-2 border-b border-slate-100 py-2" key={id}><span>{n+1}. {local(modules[id],lang)}</span><span className="whitespace-nowrap tabular-nums">{w} {unit}</span></li>)}</ol>
      {detail?<Quote model={model} lang={lang}/>:<Link href={lines+'/'+key} className={button}>{local(['Выбрать пример','Örneği seç','Үлгіні таңдау','Choose example'],lang)} →</Link>}
     </article>;
    })}
   </div>
   {detail && <Link className="mt-4 inline-block font-bold underline" href={lines}>← ECO · STANDARD · PRO · PREMIUM</Link>}
  </>}
 </section>;
}
