import {canonicalCatalogKey} from './catalogKeys.js';

export const displayGroup = 'display-service';
export const series = ['eco','standard','pro','premium'];
export const sections = {
  'serving-lines': [...series,'line-modules'],
  'buffet-systems': ['buffet-modules'],
  'refrigerated-displays': ['pastry-displays','meat-displays','other-displays']
};
const names = {
  'display-service':['Витринное и сервисное оборудование','Teşhir ve Servis Ekipmanları','Витриналар және қызмет көрсету жабдықтары','Display and service equipment'],
  'serving-lines':['Линии раздачи','Servis hatları','Тағам тарату желілері','Serving lines'],
  'line-modules':['Модули линий раздачи','Servis hattı modülleri','Тарату желісінің модульдері','Serving line modules'],
  'buffet-systems':['Шведские столы','Açık büfe sistemleri','Швед үстелдері','Buffet systems'],
  'buffet-modules':['Модули шведского стола','Açık büfe modülleri','Швед үстелінің модульдері','Buffet modules'],
  'refrigerated-displays':['Холодильные витрины','Soğutucu vitrinler','Тоңазытқыш витриналар','Refrigerated displays'],
  'pastry-displays':['Кондитерские витрины','Pasta vitrinleri','Кондитерлік витриналар','Pastry displays'],
  'meat-displays':['Витрины для мяса и шашлыка','Et ve kebap vitrinleri','Ет пен кәуап витриналары','Meat displays'],
  'other-displays':['Другие холодильные витрины','Diğer soğutucu vitrinler','Басқа тоңазытқыш витриналар','Other refrigerated displays']
};
export const local = (values,lang) => values[({tr:1,kz:2,kk:2,en:3})[lang] || 0];
export function displayLabel(key,lang){
  if(series.includes(key)) return key.toUpperCase();
  if(Object.hasOwn(names,key)) return local(names[key],lang);
}
export function displayPath(p){
  const g=canonicalCatalogKey('group',p?.groupKey || p?.taxonomy?.groupKey || p?.group);
  const c=canonicalCatalogKey('main',p?.categoryKey || p?.taxonomy?.categoryKey || p?.main_category);
  const s=canonicalCatalogKey('sub',p?.subcategoryKey || p?.taxonomy?.subcategoryKey || p?.sub_category);
  const path=(categoryKey,subcategoryKey)=>({groupKey:displayGroup,categoryKey,subcategoryKey});
  if(g===displayGroup && sections[c]?.includes?.(s)) return path(c,s);
  if(c==='serving-lines' && [displayGroup,'stainless-steel',''].includes(g)) return path(c,'line-modules');
  if(c==='buffet-systems' && g===displayGroup) return path(c,'buffet-modules');
  if(!p) return null;
  if(c!=='display-and-service-equipment' && !(g===displayGroup && c==='refrigerated-displays')) return null;
  const title=[s,p.name,p.name_ru,p.name_tr,p.slug].join(' ');
  if(/фуршет|шведск|buffet|f[uü]r[sş]et|a[cç][ıi]k.b[uü]fe/i.test(title)) return path('buffet-systems','buffet-modules');
  return path('refrigerated-displays',/кондитер|konditer|pastry|pasta/i.test(title)?'pastry-displays':
    /шашлык|мяс|keb[ao][bp]|shash|meat/i.test(title)?'meat-displays':'other-displays');
}
export function selectDisplay(products,group,category,sub){
  if(group!==displayGroup) return products.filter(p=>!displayPath(p));
  return products.flatMap(p=>{
    const path=displayPath(p);
    if(!path || (category && category!==path.categoryKey) || (sub && sub!==path.subcategoryKey)) return [];
    return [{...p,...path}];
  });
}
