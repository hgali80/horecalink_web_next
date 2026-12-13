import test from 'node:test';
import assert from 'node:assert/strict';
import { getCatalogProductFilters } from '../app/lib/catalog/catalogProductFilters.js';
import fs from 'node:fs';
import { institutionalCategorySkus } from '../app/data/institutionalCategorySkus.js';
import { filterInstitutionalCatalogProducts, getInstitutionalCategory, getPlasticPackagingFamily, plasticPackagingCategory, plasticPackagingHref } from '../app/lib/catalog/institutionalCatalog.js';
import { getCatalogCategoryStaticParams, getCatalogSubcategoryStaticParams } from '../app/lib/catalog/catalogStaticParams.js';
import vm from 'node:vm';
import { equipmentCategories, filterEquipmentCatalogProducts, getEquipmentCategoryLabel, getEquipmentItemTypes, getEquipmentProductType, getEquipmentFacetKeys, getEquipmentFacetValues, gnStorageCategory, matchesEquipmentProductType } from '../app/lib/catalog/equipmentCatalog.js';
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server.js';
import nextConfig from '../next.config.js';
import { categoryMap } from '../app/data/categoryMap.js';
import { categoryData } from '../app/data/categoryData.js';
import { catalogKeyAliases } from '../app/data/catalogKeyAliases.js';
import { canonicalCatalogKey, legacyCatalogKey, normalizeCatalogPath } from '../app/lib/catalog/catalogKeys.js';
import { categoryTranslationOverrides } from '../app/lib/catalog/catalogTranslationOverrides.js';

function labelsHarness() {
  const source = fs.readFileSync('app/lib/catalog/catalogLabels.js', 'utf8')
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";\s*/g, '').replace(/export\s+/g, '');
  const context = vm.createContext({ categoryMap, categoryTranslationOverrides, canonicalCatalogKey, legacyCatalogKey, getEquipmentCategoryLabel });
  vm.runInContext(source, context);
  return context;
}

test('old catalog URLs resolve to the imported Firebase keys', () => {
  assert.deepEqual(normalizeCatalogPath({ group: 'paslanmaz', category: 'tezgahlar', subcategory: 'duz-tezgahlar' }), {
    group: 'stainless-steel', category: 'worktables', subcategory: 'plain-worktables',
  });
  for (const [oldKey, newKey] of Object.entries(catalogKeyAliases.sub)) {
    assert.ok(categoryMap[newKey], oldKey);
    assert.equal(canonicalCatalogKey('sub', oldKey), newKey);
    assert.equal(canonicalCatalogKey('sub', newKey), newKey);
  }
});

test('navigation tree agrees with all canonical subcategories', () => {
  for (const [sub, item] of Object.entries(categoryMap)) {
    assert.ok(categoryData[item.groupKey].mainCategories[item.categoryKey].includes(sub));
  }
  assert.deepEqual(Object.keys(categoryData).sort(), ['equipment', 'institutional', 'stainless-steel']);
});

test('product classification prefers new keys over legacy display fields', () => {
  const labels = labelsHarness();
  for (const [sub, item] of Object.entries(categoryMap)) {
    const resolved = labels.resolveProductCategoryKeys({ groupKey: item.groupKey, categoryKey: item.categoryKey, subcategoryKey: sub, subcategory: 'tuvalet-kagitlari' });
    assert.equal(resolved.groupKey, item.groupKey);
    assert.equal(resolved.categoryKey, item.categoryKey);
    assert.equal(resolved.subcategoryKey, sub);
  }
  assert.equal(labels.normalizeCatalogGroupKey('paslanmaz'), 'stainless-steel');
  assert.equal(labels.normalizeCatalogGroupKey('stainless-steel'), 'stainless-steel');
});

test('renamed categories retain translated labels and image storage keys', () => {
  const labels = labelsHarness();
  for (const lang of ['tr', 'ru', 'kz', 'en']) {
    const locale = JSON.parse(fs.readFileSync(`app/locales/${lang}.json`, 'utf8'));
    const t = key => locale[key] || key;
    for (const [oldKey, newKey] of Object.entries(catalogKeyAliases.sub)) {
      assert.equal(labels.getSubcategoryLabel({t, lang, subcategoryKey: newKey}), labels.getSubcategoryLabel({t, lang, subcategoryKey: oldKey}));
    }
  }
  assert.equal(`${legacyCatalogKey('group', 'stainless-steel')}--${legacyCatalogKey('main', 'worktables')}`, 'paslanmaz--tezgahlar');
});

test('dry ingredient bins use the selected language with either catalog key', () => {
  const labels = labelsHarness();
  const canonicalKey = 'dry-ingredient-bins';
  for (const lang of ['tr', 'ru', 'kz', 'en']) {
    const locale = JSON.parse(fs.readFileSync(`app/locales/${lang}.json`, 'utf8'));
    const expected = locale[`categories.sub.${canonicalKey}`];
    assert.ok(expected, lang);
    const t = key => locale[key] || key;
    for (const subcategoryKey of [canonicalKey, 'kuru-gida-saklama-arabalari']) {
      assert.equal(labels.getSubcategoryLabel({ t, lang, subcategoryKey }), expected, lang);
    }
  }
});

test('Firestore catalog queries use canonical keys and retain publication guards', async () => {
  let constraints;
  const source = fs.readFileSync('app/lib/firestore/products.js', 'utf8')
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";\s*/g, '').replace(/export\s+/g, '');
  const context = vm.createContext({ getCatalogProductFilters, canonicalCatalogKey, filterInstitutionalCatalogProducts, db: {}, collection: () => 'products',
    where: (field, op, value) => ({ field, op, value }),
    query: (_, ...filters) => { constraints = filters; return filters; },
    getDocs: async () => ({ docs: [] }),
  });
  vm.runInContext(source, context);
  await context.getCatalogProducts({ groupKey: 'paslanmaz', categoryKey: 'tezgahlar', subcategoryKey: 'duz-tezgahlar' });
  assert.deepEqual(Object.fromEntries(constraints.map(({field, value}) => [field, value])), {
    groupKey: 'stainless-steel', categoryKey: 'worktables', subcategoryKey: 'plain-worktables', active: true, webPublished: true,
  });
});

test('copper navigation, labels and legacy redirects use the same keys', async () => {
  const copper = 'copper-products-and-serving-equipment';
  const serving = 'copper-serving-products';
  const boilers = 'copper-tea-boilers';
  const labels = labelsHarness();
  assert.deepEqual(categoryData.equipment.mainCategories[copper], [serving, boilers]);
  assert.equal(legacyCatalogKey('main', copper), 'bakir-urunler-ve-sunum-ekipmanlari');

  for (const lang of ['tr', 'ru', 'kz', 'en']) {
    assert.equal(labels.getMainCategoryLabel({ lang, categoryKey: copper }),
      getEquipmentCategoryLabel(copper, lang));
    assert.equal(labels.getSubcategoryLabel({ lang, subcategoryKey: boilers }),
      categoryTranslationOverrides.sub['bakir-cay-kazanlari'][lang]);
  }

  const { default: config } = await import('../next.config.js');
  const redirects = await config.redirects();
  for (const sub of ['copper-cezves', 'copper-pans', 'bakir-cezveler', 'bakir-tavalar']) {
    assert.equal(canonicalCatalogKey('sub', sub), serving);
    assert.equal(categoryMap[sub], undefined);
    assert.deepEqual(redirects.find(({ source }) => source === `/catalog/:equipmentGroup(equipment|ekipman)/${copper}/${sub}`), {
      source: `/catalog/:equipmentGroup(equipment|ekipman)/${copper}/${sub}`,
      destination: `/catalog/equipment/${copper}?type=${serving}`,
      statusCode: 301,
    });
  }
});

test('catalog filters include the five boilers before and after migration without duplicating records', () => {
  const copper = 'copper-products-and-serving-equipment';
  const tea = 'tea-coffee-and-beverage-equipment';
  const groupKey = 'equipment';
  const entries = [
    { sku: '101811', groupKey, categoryKey: tea, subcategoryKey: 'tea-machines' },
    { sku: 101812, groupKey, categoryKey: copper, subcategoryKey: 'copper-tea-boilers' },
    { sku: '101983', groupKey, categoryKey: copper, subcategoryKey: 'copper-pans' },
    { sku: 'steel', groupKey, categoryKey: tea, subcategoryKey: 'tea-machines' },
    { sku: 'other-copper', groupKey, categoryKey: copper, subcategoryKey: 'copper-tea-boilers' },
  ];
  const listed = (categoryKey, subcategoryKey) => getCatalogProductFilters({ groupKey, categoryKey, subcategoryKey })
    .flatMap(filters => entries.filter(entry => filters.every(([key, operator, value]) =>
      operator === 'in' ? value.includes(entry[key]) : entry[key] === value)))
    .map(entry => String(entry.sku)).sort();
  assert.deepEqual(listed(copper, 'copper-tea-boilers'), ['101811', '101812', 'other-copper']);
  assert.deepEqual(listed(tea, 'tea-machines'), ['101811', '101812', 'steel']);
  assert.deepEqual(listed(copper, 'copper-serving-products'), ['101983']);
  assert.deepEqual(listed(copper), ['101811', '101812', '101983', 'other-copper']);
});

test('institutional catalog uses the workbook assignments with flat routes', () => {
  const rows = Object.values(institutionalCategorySkus).flat();
  assert.equal(new Set(rows).size, 275);
  assert.equal(getCatalogCategoryStaticParams().filter(({ group }) => group === 'institutional').length, 9);
  assert.ok(getCatalogSubcategoryStaticParams().every(({ group }) => group !== 'institutional'));
  const [sku] = institutionalCategorySkus['garbage-bags'];
  const product = { sku, categoryKey: 'packaging-products' };
  assert.deepEqual(filterInstitutionalCatalogProducts([product], plasticPackagingCategory), [product]);
  assert.deepEqual(filterInstitutionalCatalogProducts([product], 'packaging-products'), []);
  assert.equal(getInstitutionalCategory('packaging-products', 'cop-torbasi-ve-posetler'), plasticPackagingCategory);
  assert.equal(getPlasticPackagingFamily(product), 'garbage-bags');
  assert.equal(getPlasticPackagingFamily({ categoryKey: 'packaging-products', subcategoryKey: 'stretch-film' }), '');
  assert.equal(plasticPackagingHref('shrink-film'), '/catalog/institutional/plastic-packaging-and-garbage-bags?family=shrink-film');
  assert.deepEqual(getCatalogProductFilters({ groupKey: 'institutional', categoryKey: plasticPackagingCategory }),
    [[['groupKey', '==', 'institutional']]]);
});

test('equipment is flat and preserves type filters while moving old products', () => {
  const categories = getCatalogCategoryStaticParams().filter(({ group }) => group === 'equipment');
  assert.deepEqual(categories.map(({ category }) => category), Object.keys(equipmentCategories));
  assert.equal(categories.length, 13);
  assert.ok(getCatalogSubcategoryStaticParams().every(({ group }) => group !== 'equipment'));
  const items = [
    { sku: '101811', categoryKey: 'tea-coffee-and-beverage-equipment', subcategoryKey: 'tea-machines' },
    { sku: '200001', categoryKey: 'tea-coffee-and-beverage-equipment', subcategoryKey: 'coffee-equipment', name: 'Аппарат для кофе на песке' },
    { sku: '200002', categoryKey: 'fast-food-equipment', itemTypeKey: 'hot-dog-machines', applicationKeys: 'snack-bar, buffet' },
    { sku: '200003', categoryKey: 'cooking-equipment', subcategoryKey: 'fryers', capacity: '8 l' },
  ];
  const copper = 'copper-tea-and-sand-coffee-equipment';
  assert.deepEqual(filterEquipmentCatalogProducts(items, copper), items.slice(0, 2));
  assert.deepEqual(filterEquipmentCatalogProducts(items, 'fast-food-equipment'), [items[2]]);
  assert.deepEqual(filterEquipmentCatalogProducts(items, 'cooking-equipment'), [items[3]]);
  assert.equal(getEquipmentProductType(items[0]), 'copper-tea-boilers');
  assert.equal(getEquipmentProductType(items[1]), 'sand-coffee-machines');
  assert.deepEqual(getEquipmentFacetValues(items[2], 'application'), ['snack-bar', 'buffet']);
  assert.deepEqual(getEquipmentFacetValues(items[3], 'capacity'), ['8 l']);
  for (const [subcategoryKey, { groupKey, categoryKey }] of Object.entries(categoryMap)) {
    if (groupKey !== 'equipment') continue;
    const legacyProduct = { categoryKey, subcategoryKey };
    assert.equal(categories.filter(({ category }) => filterEquipmentCatalogProducts([legacyProduct], category).length).length, 1, subcategoryKey);
  }
});

test('griddles move to Fast Food with legacy products, labels and links', async () => {
  const cooking = 'cooking-equipment';
  const fastFood = 'fast-food-equipment';
  const griddles = [
    { categoryKey: cooking, subcategoryKey: 'griddles' },
    { categoryKey: cooking, itemTypeKey: 'griddles' },
    { categoryKey: cooking, taxonomy: { itemTypeKey: 'griddles' } },
    { main_category: cooking, sub_category: 'pleyt-izgaralar' },
  ];
  const contactGrill = { categoryKey: cooking, subcategoryKey: 'contact-grills-and-sandwich-presses' };
  const salamander = { categoryKey: cooking, subcategoryKey: 'salamander-grills' };
  const products = [...griddles, contactGrill, salamander];
  assert.deepEqual(filterEquipmentCatalogProducts(products, fastFood), [...griddles, contactGrill]);
  assert.deepEqual(filterEquipmentCatalogProducts(products, fastFood).filter(product => getEquipmentProductType(product) === 'griddles'), griddles);
  assert.deepEqual(filterEquipmentCatalogProducts(products, cooking), [salamander]);
  assert.ok(getEquipmentItemTypes(fastFood).includes('griddles'));
  assert.ok(!getEquipmentItemTypes(cooking).includes('griddles'));
  assert.equal(categoryMap.griddles.categoryKey, fastFood);

  const tr = JSON.parse(fs.readFileSync('app/locales/tr.json', 'utf8'));
  const t = (key) => tr[key] || key;
  assert.equal(labelsHarness().getSubcategoryLabel({ t, lang: 'tr', subcategoryKey: 'griddles' }), 'Izgaralar');

  for (const path of [
    '/catalog/equipment/cooking-equipment/griddles',
    '/catalog/ekipman/pisirme-ekipmanlari/pleyt-izgaralar',
    '/categories/pleyt-izgaralar',
    '/catalog/equipment/cooking-equipment?type=griddles',
    '/catalog/ekipman/pisirme-ekipmanlari?type=pleyt-izgaralar',
  ]) {
    const response = await unstable_getResponseFromNextConfig({ url: `https://example.com${path}`, nextConfig });
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get('location'), 'https://example.com/catalog/equipment/fast-food-equipment?type=griddles', path);
  }
});

test('crepe and pancake machines move to Fast Food with legacy products and links', async () => {
  const type = 'crepe-and-pancake-machines';
  const legacyType = 'krep-pankek-makineleri';
  const cooking = 'cooking-equipment';
  const fastFood = 'fast-food-equipment';
  const products = [
    { categoryKey: cooking, subcategoryKey: type },
    { categoryKey: cooking, itemTypeKey: type },
    { categoryKey: cooking, taxonomy: { itemTypeKey: type } },
    { main_category: 'pisirme-ekipmanlari', sub_category: legacyType },
  ];
  assert.deepEqual(filterEquipmentCatalogProducts(products, fastFood), products);
  assert.deepEqual(filterEquipmentCatalogProducts(products, cooking), []);
  assert.ok(getEquipmentItemTypes(fastFood).includes(type));
  assert.ok(!getEquipmentItemTypes(cooking).includes(type));
  assert.equal(categoryMap[type].categoryKey, fastFood);

  for (const path of [
    `/catalog/equipment/${cooking}/${type}`,
    `/catalog/ekipman/pisirme-ekipmanlari/${legacyType}`,
    `/categories/${legacyType}`,
    `/catalog/equipment/${cooking}?type=${type}`,
    `/catalog/ekipman/pisirme-ekipmanlari?type=${legacyType}`,
  ]) {
    const response = await unstable_getResponseFromNextConfig({ url: `https://example.com${path}`, nextConfig });
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get('location'), `https://example.com/catalog/equipment/${fastFood}?type=${type}`, path);
  }
});

test('soup kettles move to Fast Food from cooking and legacy hot holding routes', async () => {
  const type = 'soup-kettles';
  const fastFood = 'fast-food-equipment';
  const products = [
    { categoryKey: 'cooking-equipment', itemTypeKey: type },
    { categoryKey: 'hot-holding-and-serving-equipment', subcategoryKey: type },
    { main_category: 'sicak-tutma-ve-servis-ekipmanlari', sub_category: 'corba-kazanlari' },
  ];
  assert.deepEqual(filterEquipmentCatalogProducts(products, fastFood), products);
  assert.deepEqual(filterEquipmentCatalogProducts(products, 'cooking-equipment'), []);
  assert.ok(getEquipmentItemTypes(fastFood).includes(type));
  assert.equal(categoryMap[type].categoryKey, fastFood);

  for (const path of [
    '/catalog/equipment/cooking-equipment?type=soup-kettles',
    '/catalog/ekipman/sicak-tutma-ve-servis-ekipmanlari?type=corba-kazanlari',
    '/catalog/ekipman/sicak-tutma-ve-servis-ekipmanlari/corba-kazanlari',
    '/categories/corba-kazanlari',
  ]) {
    const response = await unstable_getResponseFromNextConfig({ url: `https://example.com${path}`, nextConfig });
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get('location'), `https://example.com/catalog/equipment/${fastFood}?type=${type}`, path);
  }
});

test('GN pans and lids group by material while inserts and dry bins stay distinct', () => {
  const products = [
    { subcategoryKey: 'stainless-steel-gn-containers', name: 'GN 1/3-65' },
    { subcategoryKey: 'gn-lids', name: 'КРЫШКА ДЛЯ ГАСТРОЕМКОСТЬ GN 1/3', specs: 'Материал: Нержавеющая сталь' },
    { subcategoryKey: 'polycarbonate-gn-containers', name: 'ГАСТРОЕМКОСТЬ GN 1/3-100 GNPP-13100' },
    { sub_category: 'Gastronorm Kapları', name: 'КРЫШКА ДЛЯ ГАСТРОЕМКОСТЬ GN 1/3 GNPPL-13' },
    { sub_category: 'Gastronorm Kapları', name: 'ДУРШЛАГ ДЛЯ ГАСТРОЕМКОСТЬ GN 1/2 GNPPS-12' },
    { subcategoryKey: 'gn-suzgec-kaplari', material: 'Polikarbon', name: 'GN 1/3 Süzgeç' },
    { subcategoryKey: 'gn-lids', material: 'Polycarbonate', name: 'GN 1/3 Lid' },
    { categoryKey: 'storage-and-transport', itemTypeKey: 'dry-ingredient-bins', capacity: '80 L' },
  ];
  assert.deepEqual(filterEquipmentCatalogProducts(products, gnStorageCategory), products);
  assert.deepEqual(products.map(getEquipmentProductType), [
    'stainless-steel-gn-containers', 'stainless-steel-gn-containers',
    'polypropylene-gn-containers', 'polypropylene-gn-containers',
    'gn-perforated-containers', 'gn-perforated-containers',
    'polycarbonate-gn-containers', 'dry-ingredient-bins',
  ]);
  assert.deepEqual(products.filter(product => matchesEquipmentProductType(product, 'gn-kapaklari')), [products[1], products[3], products[6]]);
  assert.deepEqual(getEquipmentFacetValues(products[2], 'gnSize'), ['GN 1/3']);
  assert.deepEqual(getEquipmentFacetValues(products[2], 'depth'), ['100 mm']);
  assert.deepEqual(getEquipmentFacetValues(products[4], 'gnSize'), ['GN 1/2']);
  assert.deepEqual(getEquipmentFacetValues(products[5], 'material'), ['PC']);
  assert.deepEqual(getEquipmentFacetValues(products[7], 'capacity'), ['80 L']);
  assert.ok(getEquipmentFacetKeys(gnStorageCategory).includes('gnSize'));
  assert.ok(!getEquipmentFacetKeys('cooking-equipment').includes('gnSize'));
  assert.equal(labelsHarness().getSubcategoryLabel({ lang: 'tr', subcategoryKey: 'gn-perforated-containers' }), 'GN Küvet Süzgeçleri');
});
