import { categoryData } from '../data/categoryData.js';
import { legacyCatalogKey } from './catalog/catalogKeys.js';
import { equipmentCategories } from "./catalog/equipmentCatalog.js";
import { institutionalCategories } from './catalog/institutionalCatalog.js';
import { CATALOG_GROUP_ORDER } from './catalog/groupOrder.js';
export const CATEGORY_GROUPS = CATALOG_GROUP_ORDER;
export const CATEGORY_COLORS = { 'display-service': '#0f766e', institutional: '#16a34a', equipment: '#ea580c', 'stainless-steel': '#2563eb' };
export const categoryImageKey = (group, category) => `${group === 'equipment' ? group : legacyCatalogKey('group', group)}--${legacyCatalogKey('main', category)}`;
export function getCategoryImageSrc(images, group, category) {
  return images[categoryImageKey(group, category)]?.src;
}
export function isCategoryImageKey(key) {
  return CATEGORY_GROUPS.some(group => {
    const categories = Object.keys(group === 'equipment' ? equipmentCategories : categoryData[group].mainCategories);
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
