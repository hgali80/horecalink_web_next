import { categoryData } from "../../data/categoryData.js";
import { catalogKeyAliases } from "../../data/catalogKeyAliases.js";
import { COPPER_TEA_SKUS } from "../../data/copperCatalog.js";
import { canonicalCatalogKey } from "./catalogKeys.js";

const rows = [
  ["cooking-equipment", "Pişirme Ekipmanları", "Тепловое оборудование", "Жылумен өңдеу жабдықтары", "Cooking Equipment"],
  ["fast-food-equipment", "Fast Food Ekipmanları", "Оборудование для фастфуда", "Фастфуд жабдықтары", "Fast Food Equipment"],
  ["food-preparation-equipment", "Hazırlık Ekipmanları", "Оборудование для подготовки продуктов", "Өнім дайындау жабдықтары", "Food Preparation Equipment"],
  ["tea-coffee-and-beverage-equipment", "Çay ve Kahve Ekipmanları", "Оборудование для чая и кофе", "Шай және кофе жабдықтары", "Tea and Coffee Equipment"],
  ["bar-equipment", "Bar Ekipmanları", "Барное оборудование", "Бар жабдықтары", "Bar Equipment"],
  ["dishwashing-equipment", "Bulaşıkhane Ekipmanları", "Посудомоечное оборудование", "Ыдыс жуу жабдықтары", "Dishwashing Equipment"],
  ["knives-and-cutting-tools", "Profesyonel Bıçaklar ve Kesim Gereçleri", "Профессиональные ножи и инструменты для нарезки", "Кәсіби пышақтар және кесу құралдары", "Professional Knives and Cutting Tools"],
  ["cookware", "Tencere ve Tavalar", "Кастрюли и сковороды", "Кәстрөлдер мен табалар", "Pots and Pans"],
  ["gn-containers-and-storage-equipment", "Gastronom Küvetler ve Saklama Kapları", "Гастроёмкости и контейнеры для хранения", "Гастросыйымдылықтар және сақтау ыдыстары", "Gastronorm Pans and Storage Containers"],
  ["serving-and-kitchen-utensils", "Mutfak ve Servis Gereçleri", "Кухонный инвентарь и принадлежности для сервировки", "Асүй және ұсыну құралдары", "Kitchen and Serving Utensils"],
  ["copper-products-and-serving-equipment", "Bakır Ürünler", "Медные изделия", "Мыс бұйымдары", "Copper Products"],
  ["copper-tea-and-sand-coffee-equipment", "Bakır Çay Kazanları ve Kumda Kahve Makineleri", "Медные кипятильники для чая и аппараты для кофе на песке", "Мыс шай қайнатқыштары және құмда кофе дайындау аппараттары", "Copper Tea Boilers and Sand Coffee Machines"],
  ["spare-parts-and-accessories", "Yedek Parça ve Aksesuarlar", "Запчасти и аксессуары", "Қосалқы бөлшектер мен аксессуарлар", "Spare Parts and Accessories"],
];

export const equipmentCategories = Object.fromEntries(rows.map(([key]) => [key, []]));
const labels = Object.fromEntries(rows.map(([key, tr, ru, kz, en]) => [key, { tr, ru, kz, en }]));
export const getEquipmentCategoryLabel = (key, lang) => labels[key]?.[lang] || labels[key]?.en;

const legacyTargets = {
  "cutting-boards-and-worktops": "knives-and-cutting-tools",
  "dishwashing-and-bar-equipment": "dishwashing-equipment",
  "hot-holding-and-serving-equipment": "cooking-equipment",
  "hygiene-and-sterilization-equipment": "knives-and-cutting-tools",
  "sauce-condiment-and-serving-dispensers": "serving-and-kitchen-utensils",
  "storage-and-transport": "gn-containers-and-storage-equipment",
};
const typeTargets = Object.create(null);
for (const [target, types] of Object.entries({
  "fast-food-equipment": ["contact-grills-and-sandwich-presses", "hot-dog-machines", "hot-dog-roller-grills", "french-fry-warmers", "burger-patty-presses"],
  "bar-equipment": ["bar-glass-rinser-equipment", "ice-machines", "ice-buckets-and-containers", "bar-blenders", "juice-dispensers-and-coolers", "slush-machines"],
  "copper-tea-and-sand-coffee-equipment": ["copper-tea-boilers", "sand-coffee-machines"],
})) {
  for (const type of types) typeTargets[type] = target;
}
const legacyTypes = Object.fromEntries(
  Object.entries(categoryData.equipment.mainCategories).flatMap(([category, types]) =>
    types.map(type => [type, legacyTargets[category] || category])
  )
);
const copperCategory = "copper-tea-and-sand-coffee-equipment";

export function getEquipmentCategory(category, type) {
  const main = canonicalCatalogKey("main", category);
  const sub = canonicalCatalogKey("sub", type);
  return typeTargets[sub] || (Object.hasOwn(legacyTypes, sub) ? legacyTypes[sub] : "") ||
    (Object.hasOwn(legacyTargets, main) ? legacyTargets[main] : "") ||
    (Object.hasOwn(equipmentCategories, main) ? main : "");
}

export function getEquipmentItemTypes(category) {
  return [...new Set([...Object.keys(legacyTypes), ...Object.keys(typeTargets)])]
    .filter(type => getEquipmentCategory("", type) === category);
}

export function getEquipmentProductType(product) {
  const sku = String(product.sku || product.id || "").trim();
  if (COPPER_TEA_SKUS.includes(sku)) return "copper-tea-boilers";
  if (sku === "101810") return "sand-coffee-machines";
  const type = canonicalCatalogKey("sub", product.itemTypeKey || product.taxonomy?.itemTypeKey || product.subcategoryKey || product.taxonomy?.subcategoryKey || product.sub_category || product.subcategory);
  if (/kumda\s+kahve|(?:кофе|кофеварка)\s+на\s+песке|sand\s+coffee/iu.test(
    [product.name, product.name_tr, product.slug?.replaceAll("-", " ")].join(" ")
  )) return "sand-coffee-machines";
  return type;
}

export function getEquipmentProductCategory(product) {
  const category = product.categoryKey || product.taxonomy?.categoryKey || product.main_category || product.category;
  const type = getEquipmentProductType(product);
  if (typeTargets[type] === copperCategory) return copperCategory;
  if (type === "griddles") return getEquipmentCategory(category, type);
  if (!product.subcategoryKey && !product.taxonomy?.subcategoryKey && Object.hasOwn(equipmentCategories, category)) return category;
  return getEquipmentCategory(category, type);
}

export function filterEquipmentCatalogProducts(products, category) {
  return category ? products.filter(product => getEquipmentProductCategory(product) === category) : products;
}

export const equipmentFacetLabels = {
  capacity: { tr: "Kapasite", ru: "Объём", kz: "Сыйымдылық", en: "Capacity" },
  power: { tr: "Güç", ru: "Мощность", kz: "Қуат", en: "Power" },
  dimensions: { tr: "Ölçüler", ru: "Размеры", kz: "Өлшемдер", en: "Dimensions" },
  fuelType: { tr: "Enerji türü", ru: "Тип питания", kz: "Қуат көзі", en: "Energy source" },
  application: { tr: "Kullanım alanı", ru: "Назначение", kz: "Қолданылуы", en: "Application" },
};

export function getEquipmentFacetValues(product, key) {
  const value = key === "application" ? product.applicationKeys ?? product.taxonomy?.applicationKeys : product[key];
  const values = key === "application" && typeof value === "string" ? value.split(/[,;\n]+/) : [value].flat();
  return values.map(item => String(item ?? "").trim()).filter(Boolean);
}

export function equipmentRedirectHref(category, type, query = {}) {
  const target = getEquipmentCategory(category, type);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const entry of [value].flat()) if (entry != null) params.append(key, entry);
  }
  const itemType = canonicalCatalogKey("sub", type);
  if (itemType && (typeTargets[itemType] || Object.hasOwn(legacyTypes, itemType))) params.set("type", itemType);
  const path = target ? `/catalog/equipment/${target}` : "/catalog/equipment";
  return params.size ? `${path}?${params}` : path;
}

export function getEquipmentRedirects() {
  const redirects = new Map();
  const aliases = (scope, key) => [
    key,
    ...Object.entries(catalogKeyAliases[scope]).filter(([, target]) => target === key).map(([alias]) => alias),
  ];

  const groups = aliases("group", "equipment");
  const groupPattern = `:equipmentGroup(${groups.join("|")})`;
  for (const group of groups.slice(1)) redirects.set(`/catalog/${group}`, "/catalog/equipment");
  for (const [main, types] of Object.entries(categoryData.equipment.mainCategories)) {
    for (const category of aliases("main", main)) {
      for (const group of groups) {
        const source = `/catalog/${group}/${category}`;
        const destination = equipmentRedirectHref(category);
        if (source !== destination) redirects.set(source, destination);
      }
      const linkedTypes = main === "cooking-equipment" ? [...types, "griddles"] : types;
      for (const type of linkedTypes) {
        for (const sub of aliases("sub", type)) {
          const destination = equipmentRedirectHref(category, sub);
          redirects.set(`/catalog/${groupPattern}/${category}/${sub}`, destination);
          redirects.set(`/categories/${sub}`, destination);
        }
      }
    }
  }
  const cookingPattern = `:cookingCategory(${aliases("main", "cooking-equipment").join("|")})`;
  return [
    {
      source: `/catalog/${groupPattern}/${cookingPattern}`,
      has: [{ type: "query", key: "type", value: aliases("sub", "griddles").join("|") }],
      destination: equipmentRedirectHref("cooking-equipment", "griddles"),
      statusCode: 301,
    },
    ...[...redirects].map(([source, destination]) => ({ source, destination, statusCode: 301 })),
  ];
}
