import { normalizeProductInput, validateChanges } from "./productInput.mjs";

export const MAX_PRODUCT_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_PRODUCT_PHOTOS = 10;
export const PRODUCT_PHOTO_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const CODE_PREFIXES = {
  institutional: "1",
  equipment: "1",
  "stainless-steel": "3",
};

const CYRILLIC = Object.fromEntries(
  Array.from("абвгдеёжзийклмнопрстуфхцчшщъыьэюя").map((letter, index) =>
    [letter, "a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch - y - e yu ya".split(" ")[index]]
  )
);

export function productCodePrefix(groupKey) {
  return Object.hasOwn(CODE_PREFIXES, groupKey) ? CODE_PREFIXES[groupKey] : null;
}

export function nextProductCode(prefix, currentMax, lastIssued) {
  const code = Math.max(Number(prefix + "00000") - 1, currentMax || 0, lastIssued || 0) + 1;
  if (!String(code).startsWith(prefix) || String(code).length !== 6) {
    throw new Error("Bu stok kodu serisi doldu.");
  }
  return String(code);
}

export function productSlug(value) {
  const slug = String(value || "").toLowerCase()
    .replace(/[а-яё]/g, (letter) => CYRILLIC[letter])
    .replace(/ı/g, "i").normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 95).replace(/-$/g, "");
  return /^\d+$/.test(slug) ? "tovar-" + slug : slug;
}

export function buildRussianSeo(form) {
  const name = String(form.name || "").trim();
  const description = String(form.shortDescription || form.description || "").trim()
    .replace(/\s+/g, " ");
  return {
    slug: productSlug(name),
    seoTitle: name,
    metaDescription: description.length > 160 ? description.slice(0, 157).trimEnd() + "…" : description || name,
  };
}

export function validateNewProduct(form, files, groups, categories, subcategories) {
  if (!/[А-Яа-яЁё]/.test(String(form.name || ""))) {
    throw new Error("Rusça ürün adını Kiril harfleriyle girin.");
  }
  if (!productSlug(form.slug || form.name)) throw new Error("Geçerli bir web adresi oluşturulamadı.");
  const group = groups.find((item) => item.key === form.groupKey);
  const category = categories.find((item) => item.groupKey === form.groupKey && item.key === form.categoryKey);
  const subcategory = subcategories.find((item) =>
    item.groupKey === form.groupKey && item.categoryKey === form.categoryKey && item.key === form.subcategoryKey
  );
  if (!group || !productCodePrefix(group.key) || !category) throw new Error("Grup ve kategori seçin.");
  if ((form.subcategoryKey || (form.webPublished && !category.itemTypes)) && !subcategory) throw new Error("Geçerli bir alt kategori seçin.");
  if (category.itemTypes?.length && (form.itemTypeKey || form.webPublished) &&
      !category.itemTypes.some(type => type.key === form.itemTypeKey)) {
    throw new Error("Bu kategori için geçerli bir ürün türü seçin.");
  }
  const familyKey = String(form.productFamilyKey || "").trim();
  if (familyKey.length > 200 || /[\u0000-\u001f]/.test(familyKey)) throw new Error("Ürün ailesi geçersiz.");

  const numericFields = ["vatRate", "order", "sortOrder", "packQty", "caseQty"];
  if (String(form.price ?? "").trim() || form.webPublished) numericFields.push("price");
  validateChanges(form, [...numericFields, "meta"]);
  for (const key of ["videoUrl", "catalogPdf", "technicalPdf"]) {
    const value = String(form[key] || "").trim();
    if (value) {
      let url;
      try { url = new URL(value); } catch { /* Handled below. */ }
      if (!url || !["http:", "https:"].includes(url.protocol)) {
        throw new Error("Medya ve belge bağlantıları geçerli HTTP veya HTTPS adresleri olmalı.");
      }
    }
  }
  if (files.length > MAX_PRODUCT_PHOTOS) throw new Error(`En fazla ${MAX_PRODUCT_PHOTOS} fotoğraf yüklenebilir.`);
  if (files.some((file) => !file.size || !Object.hasOwn(PRODUCT_PHOTO_EXTENSIONS, file.type))) {
    throw new Error("Fotoğraflar JPEG, PNG, WebP veya AVIF olmalı.");
  }
  if (files.reduce((total, file) => total + file.size, 0) > MAX_PRODUCT_PHOTO_BYTES) {
    throw new Error("Fotoğrafların toplam boyutu 4 MB’ı aşamaz.");
  }

  return {
    group: group.label,
    category: category.label,
    main_category: category.label,
    subcategory: subcategory?.label || "",
    sub_category: subcategory?.label || "",
  };
}

export function buildNewProduct(form, classification, code, slug, imageNames) {
  const seo = buildRussianSeo(form);
  const product = normalizeProductInput({
    ...form, ...classification, stock_code: code, sku: code, slug, image_names: imageNames, imageBase: code,
  });
  return {
    ...product,
    ...Object.fromEntries(["packQty", "caseQty"].map((key) => [key, product[key] == null ? null : Number(product[key])])),
    price: String(form.price ?? "").trim() ? product.price : null,
    seoTitle: String(form.seoTitle || "").trim() || seo.seoTitle,
    metaDescription: String(form.metaDescription || "").trim() || seo.metaDescription,
    imageOrderManaged: true,
  };
}

