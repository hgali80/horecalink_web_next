import { categoryData } from "../../data/categoryData.js";
import { catalogKeyAliases } from "../../data/catalogKeyAliases.js";
import { COPPER_TEA_SKUS } from "../../data/copperCatalog.js";
import { canonicalCatalogKey } from "./catalogKeys.js";

const rows = [
  ["cooking-equipment", "Pişirme Ekipmanları", "Тепловое оборудование", "Жылумен өңдеу жабдықтары", "Cooking Equipment"],
  ["display-and-service-equipment", "Teşhir ve Servis Ekipmanları", "Витринное и сервисное оборудование", "Көрме және қызмет көрсету жабдықтары", "Display and Service Equipment"],
  ["fast-food-equipment", "Fast Food Ekipmanları", "Оборудование для фастфуда", "Фастфуд жабдықтары", "Fast Food Equipment"],
  ["food-preparation-equipment", "Hazırlık Ekipmanları", "Оборудование для подготовки продуктов", "Өнім дайындау жабдықтары", "Food Preparation Equipment"],
  ["tea-coffee-and-beverage-equipment", "Çay ve Kahve Ekipmanları", "Оборудование для чая и кофе", "Шай және кофе жабдықтары", "Tea and Coffee Equipment"],
  ["bar-equipment", "İçecek ve Bar Ekipmanları", "Барное оборудование", "Бар жабдықтары", "Bar Equipment"],
  ["dishwashing-equipment", "Bulaşıkhane Ekipmanları", "Посудомоечное оборудование", "Ыдыс жуу жабдықтары", "Dishwashing Equipment"],
  ["knives-and-cutting-tools", "Profesyonel Bıçaklar ve Kesim Gereçleri", "Профессиональные ножи и инструменты для нарезки", "Кәсіби пышақтар және кесу құралдары", "Professional Knives and Cutting Tools"],
  ["cookware", "Tencere ve Tavalar", "Кастрюли и сковороды", "Кәстрөлдер мен табалар", "Pots and Pans"],
  ["gn-containers-and-storage-equipment", "Gastronom Küvetler ve Saklama Kapları", "Гастроёмкости и контейнеры для хранения", "Гастросыйымдылықтар және сақтау ыдыстары", "Gastronorm Pans and Storage Containers"],
  ["serving-and-kitchen-utensils", "Mutfak ve Servis Gereçleri", "Кухонный инвентарь и принадлежности для сервировки", "Асүй және ұсыну құралдары", "Kitchen and Serving Utensils"],
  ["copper-products-and-serving-equipment", "Bakır Ürünler", "Медные изделия", "Мыс бұйымдары", "Copper Products"],
  ["copper-tea-and-sand-coffee-equipment", "Bakır Çay Kazanları ve Kumda Kahve Makineleri", "Медные кипятильники для чая и аппараты для кофе на песке", "Мыс шай қайнатқыштары және құмда кофе дайындау аппараттары", "Copper Tea Boilers and Sand Coffee Machines"],
  ["spare-parts-and-accessories", "Yedek Parça ve Aksesuarlar", "Запчасти и аксессуары", "Қосалқы бөлшектер мен аксессуарлар", "Spare Parts and Accessories"],
];

export const equipmentCategories = Object.fromEntries(rows.filter(([key]) => key !== "display-and-service-equipment").map(([key]) => [key, []]));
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
export const gnStorageCategory = "gn-containers-and-storage-equipment";
const stainlessGn = "stainless-steel-gn-containers";
const polycarbonateGn = "polycarbonate-gn-containers";
const polypropyleneGn = "polypropylene-gn-containers";
const gnStrainers = "gn-perforated-containers";
const gnTypes = new Set([stainlessGn, polycarbonateGn, polypropyleneGn, gnStrainers, "gn-lids"]);
const formerEquipmentCategories = new Map([
  ["bain-maries", ["cooking-equipment", "hot-holding-and-serving-equipment"]],
  ["doner-kebab-machines", ["cooking-equipment"]],
  ["fryers", ["cooking-equipment"]],
  ["griddles", ["cooking-equipment"]],
  ["crepe-and-pancake-machines", ["cooking-equipment"]],
  ["soup-kettles", ["cooking-equipment", "hot-holding-and-serving-equipment"]],
  ["waffle-makers", ["cooking-equipment"]],
]);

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

function getStoredEquipmentType(product) {
  return canonicalCatalogKey("sub", product.itemTypeKey || product.taxonomy?.itemTypeKey || product.subcategoryKey || product.taxonomy?.subcategoryKey || product.sub_category || product.subcategory);
}

function getGnProductText(product) {
  return [product.name, product.name_tr, product.manufacturerCode, product.slug].join(" ");
}

function getGnMaterialType(product) {
  const text = [product.material, getGnProductText(product), product.specs, product.description].join(" ");
  if (/polypropylene|poliprop[iı]len|полипропилен|\bgnpp/i.test(text)) return polypropyleneGn;
  if (/polycarbonate|polikarbon|поликарбонат|\bgnp[ls][-\d]/i.test(text)) return polycarbonateGn;
  if (/stainless|paslanmaz|нержаве|aisi[ -]?30[4-6]/i.test(text)) return stainlessGn;
  return "";
}

export function getEquipmentProductType(product) {
  const sku = String(product.sku || product.id || "").trim();
  if (COPPER_TEA_SKUS.includes(sku)) return "copper-tea-boilers";
  if (sku === "101810") return "sand-coffee-machines";
  const type = getStoredEquipmentType(product);
  if (type === gnStrainers) return type;
  if (gnTypes.has(type) || /^gastronorm kaplar[ıi]$/i.test(type)) {
    if (/süzgeç|strainer|дуршлаг|\bgn(?:pp|p)s[-\d]/iu.test(getGnProductText(product))) return gnStrainers;
    return getGnMaterialType(product) || type;
  }
  if (/kumda\s+kahve|(?:кофе|кофеварка)\s+на\s+песке|sand\s+coffee/iu.test(
    [product.name, product.name_tr, product.slug?.replaceAll("-", " ")].join(" ")
  )) return "sand-coffee-machines";
  return type;
}

export function matchesEquipmentProductType(product, type) {
  const selected = canonicalCatalogKey("sub", type);
  if (selected === "gn-lids") {
    return getStoredEquipmentType(product) === selected ||
      (gnTypes.has(getEquipmentProductType(product)) && /kapak|\blid\b|крышк|\bgn(?:pp|p)l[-\d]/iu.test(getGnProductText(product)));
  }
  return getEquipmentProductType(product) === selected;
}

export function getEquipmentProductCategory(product) {
  const category = product.categoryKey || product.taxonomy?.categoryKey || product.main_category || product.category;
  const type = getEquipmentProductType(product);
  if (typeTargets[type] === copperCategory) return copperCategory;
  if (formerEquipmentCategories.has(type) || gnTypes.has(type) || type === "dry-ingredient-bins") return getEquipmentCategory(category, type);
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
  gnSize: { tr: "GN Ölçüsü", ru: "Размер GN", kz: "GN өлшемі", en: "GN Size" },
  depth: { tr: "Derinlik", ru: "Глубина", kz: "Тереңдігі", en: "Depth" },
  material: { tr: "Malzeme", ru: "Материал", kz: "Материал", en: "Material" },
};

export function getEquipmentFacetKeys(category) {
  const keys = Object.keys(equipmentFacetLabels);
  return category === gnStorageCategory ? keys : keys.filter(key => !["gnSize", "depth", "material"].includes(key));
}

export function getEquipmentFacetValues(product, key) {
  if (key === "gnSize" || key === "depth") {
    const gn = String(product.gnSize || "").match(/\b(?:GN\s*)?(\d\s*\/\s*\d)(?:\s*-\s*(\d{2,3}))?\b/i) ||
      getGnProductText(product).match(/\bGN[\s-]*(\d\s*[/\-]\s*\d)(?:\s*-\s*(\d{2,3}))?\b/i);
    if (key === "gnSize") return gn ? [`GN ${gn[1].replace(/\s/g, "").replace("-", "/")}`] : [];
    const depth = String(product.depth || "").trim() || gn?.[2];
    return depth ? [/^\d+$/.test(depth) ? `${depth} mm` : depth] : [];
  }
  if (key === "material") {
    const material = getGnMaterialType(product);
    if (material === polypropyleneGn) return ["PP"];
    if (material === polycarbonateGn) return ["PC"];
    if (material === stainlessGn) return ["Inox"];
  }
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
  const formerTypes = [...formerEquipmentCategories];
  for (const [main, types] of Object.entries(categoryData.equipment.mainCategories)) {
    const linkedTypes = [...types, ...formerTypes.filter(([, categories]) => categories.includes(main)).map(([type]) => type)];
    for (const category of aliases("main", main)) {
      for (const group of groups) {
        const source = `/catalog/${group}/${category}`;
        const destination = equipmentRedirectHref(category);
        if (source !== destination) redirects.set(source, destination);
      }
      for (const type of linkedTypes) {
        for (const sub of aliases("sub", type)) {
          const destination = equipmentRedirectHref(category, sub);
          redirects.set(`/catalog/${groupPattern}/${category}/${sub}`, destination);
          redirects.set(`/categories/${sub}`, destination);
        }
      }
    }
  }
  return [
    ...formerTypes.map(([type, categories]) => ({
      source: `/catalog/${groupPattern}/:formerCategory(${categories.flatMap(category => aliases("main", category)).join("|")})`,
      has: [{ type: "query", key: "type", value: aliases("sub", type).join("|") }],
      destination: equipmentRedirectHref("", type),
      statusCode: 301,
    })),
    ...[...redirects].map(([source, destination]) => ({ source, destination, statusCode: 301 })),
  ];
}
