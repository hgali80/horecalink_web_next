import { categoryData } from '../data/categoryData.js';
import { legacyCatalogKey } from './catalog/catalogKeys.js';
import { institutionalCategories } from './catalog/institutionalCatalog.js';
export const CATEGORY_GROUPS = ['institutional', 'equipment', 'stainless-steel'];
export const CATEGORY_COLORS = { institutional: '#16a34a', equipment: '#ea580c', 'stainless-steel': '#2563eb' };
export const categoryImageKey = (group, category) => `${legacyCatalogKey('group', group)}--${legacyCatalogKey('main', category)}`;
export function isCategoryImageKey(key) {
  return CATEGORY_GROUPS.some(group => {
    const categories = Object.keys(categoryData[group].mainCategories);
    if (group === 'institutional') categories.push(...Object.keys(institutionalCategories));
    return categories.some(category => categoryImageKey(group, category) === key);
  });
}
export async function readCategoryImagesResponse(response) {
  let data;
  try { data = await response.json(); } catch { throw new Error('Sunucu yanıtı okunamadı. Lütfen tekrar deneyin.'); }
  if (!response.ok) throw new Error(data.error || 'Görseller kaydedilemedi.');
  return data;
}
