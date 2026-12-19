"use client";

import ProductFamilyField from "../ProductFamilyField";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft, Home, Save } from "lucide-react";

import { GROUP_OPTIONS, NEW_CATEGORY_OPTIONS, NEW_SUBCATEGORY_OPTIONS } from "../catalogOptions";
import ProductAiAssistant, { requestProductResearch } from "./ProductAiAssistant";
import { auth } from "@/firebase";
import { buildRussianSeo, MAX_PRODUCT_PHOTOS, validateNewProduct } from "@/app/lib/newProduct.mjs";
import { prepareProductPhotos } from "@/app/lib/prepareProductPhotos.mjs";

const BADGE_OPTIONS = [
  { value: "new", label: "Yeni" },
  { value: "best_seller", label: "Çok Satan" },
  { value: "campaign", label: "Kampanya" },
  { value: "opportunity", label: "Fırsat" },
  { value: "recommended", label: "Önerilen" },
  { value: "in_stock", label: "Stokta" },
  { value: "limited_stock", label: "Sınırlı Stok" },
  { value: "project_product", label: "Proje Ürünü" },
  {
    value: "professional_series",
    label: "Profesyonel Seri",
  },
];

const PRODUCT_TYPE_OPTIONS = { sale_item: "Satış ürünü", consumable: "Sarf malzemesi", service: "Hizmet" };
const UNIT_OPTIONS = ["sht", "adet", "kg", "gr", "lt", "ml", "paket", "koli", "set", "pcs"];
const UNIT_TYPE_OPTIONS = { roll: "Rulo", piece: "Adet", ml: "ml", kg: "kg" };

const HIGHLIGHT_PLACEHOLDER = "İsteğe bağlı ürüne özel Rusça bilgi satırları. Boş bırakılırsa genel bilgiler ziyaretçinin dilinde gösterilir.";

const INITIAL_FORM = {
  manufacturerCode: "",
  barcode: "",
  badge: "",
  name: "",
  name_tr: "",
  shortDescription: "",
  description: "",
  specs: "",
  highlightLines: "",
  groupKey: "",
  categoryKey: "",
  subcategoryKey: "",
  itemTypeKey: "",
  productFamilyKey: "",
  productFamilyTitle: "",
  slug: null,
  seoTitle: null,
  metaDescription: null,
  searchText: "",
  tags: "",
  binding_codes: "",
  brand: "",
  unit: "sht",
  price: "",
  order: 0,
  sortOrder: 0,
  vatRate: 16,
  productType: "sale_item",
  capacity: "",
  dimensions: "",
  material: "",
  packQty: "",
  caseQty: "",
  unitType: "",
  fuelType: "",
  power: "",
  voltage: "",
  warranty: "",
  weight: "",
  videoUrl: "",
  catalogPdf: "",
  technicalPdf: "",
  popular: "",
  meta: "{}",
  active: true,
  webPublished: false,
  isNew: false,
  stockTracked: true,
  saleEnabled: true,
  purchaseEnabled: true,
};

function Field({ label, children }) {
  return (
    <label className="block space-y-1">
      <div className="text-xs font-semibold text-gray-700">{label}</div>
      {children}
    </label>
  );
}

function Section({ id, title, description, children }) {
  return (
    <section id={id} className="scroll-mt-48 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-bold text-gray-900">{title}</h2>
        {description ? <p className="mt-1 text-xs text-gray-500">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

export default function NewProductPage() {
  const router = useRouter();
  const operationId = useRef(null);
  const saving = useRef(false);
  const navigating = useRef(false);
  const [photos, setPhotos] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [suggestion, setSuggestion] = useState(null);
  const [codeError, setCodeError] = useState("");
  const [codeRequest, setCodeRequest] = useState(0);

  const [working, setWorking] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);

  const seo = buildRussianSeo(form);
  const dirty = form !== INITIAL_FORM || photos.length > 0;

  useEffect(() => {
    const urls = photos.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [photos]);

  useEffect(() => {
    if (!form.groupKey) return;
    const controller = new AbortController();
    setSuggestion(null);
    setCodeError("");

    async function loadCode() {
      try {
        const user = auth.currentUser;
        if (!user) throw new Error("Oturum bulunamadı.");
        const response = await fetch("/api/admin/products?group=" + encodeURIComponent(form.groupKey), {
          headers: { Authorization: "Bearer " + await user.getIdToken() },
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!controller.signal.aborted) setSuggestion({ group: form.groupKey, code: result.code });
      } catch (error) {
        if (!controller.signal.aborted) setCodeError(error.message || "Stok kodu önerisi alınamadı.");
      }
    }

    loadCode();
    return () => controller.abort();
  }, [form.groupKey, codeRequest]);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event) {
      if (navigating.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    function beforeLink(event) {
      const link = event.target.closest?.("a[href]");
      if (!link || navigating.current || link.target === "_blank" || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const url = new URL(link.href);
      if (url.origin === location.origin && url.pathname === location.pathname &&
        url.search === location.search) return;
      if (!window.confirm("Kaydedilmemiş ürün bilgileri var. Sayfadan ayrılsın mı?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", beforeLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeLink, true);
    };
  }, [dirty]);

  const selectedCategories = useMemo(
    () => NEW_CATEGORY_OPTIONS.filter((item) => item.groupKey === form.groupKey),
    [form.groupKey]
  );

  const selectedSubcategories = useMemo(
    () =>
      NEW_SUBCATEGORY_OPTIONS.filter(
        (item) =>
          (!form.groupKey || item.groupKey === form.groupKey) &&
          (!form.categoryKey || item.categoryKey === form.categoryKey)
      ),
    [form.categoryKey, form.groupKey]
  );

  function setField(key, value) {
    setForm((state) => ({ ...state, [key]: value }));
  }

  function handleGroupChange(groupKey) {
    setForm((current) => ({ ...current, groupKey, categoryKey: "", subcategoryKey: "", itemTypeKey: "" }));
  }

  function handleCategoryChange(categoryKey) {
    setForm((current) => ({ ...current, categoryKey, subcategoryKey: "", itemTypeKey: "" }));
  }

  const itemTypes = selectedCategories.find(item => item.key === form.categoryKey)?.itemTypes || [];

  function applyDraft(values, onlyEmpty = false, expectedName, category) {
    setForm(current => expectedName !== undefined && current.name_tr !== expectedName ? current : ({
      ...current,
      ...Object.fromEntries(Object.entries(values).filter(([key]) => !onlyEmpty || !current[key])),
      ...(category && !current.categoryKey && (!current.groupKey || current.groupKey === category.groupKey) ? category : {}),
    }));
  }

  function movePhoto(index, target) {
    setPhotos((current) => {
      const next = [...current];
      const [photo] = next.splice(index, 1);
      next.splice(target, 0, photo);
      return next;
    });
  }

  async function onSave(publish) {
    if (saving.current || navigating.current) return;
    setErr("");
    saving.current = true;
    setWorking(true);

    try {
      const product = { ...form, webPublished: publish };
      const preparedPhotos = await prepareProductPhotos(photos);
      validateNewProduct(product, preparedPhotos, GROUP_OPTIONS, NEW_CATEGORY_OPTIONS, NEW_SUBCATEGORY_OPTIONS);
      const user = auth.currentUser;
      if (!user) throw new Error("Oturum bulunamadı. Lütfen tekrar giriş yapın.");

      const { references } = await requestProductResearch(product, { referencesOnly: true });
      const duplicate = references.find(item => item.exact);
      if (duplicate && !window.confirm(`Olası mükerrer kayıt: ${duplicate.name_tr || duplicate.name || duplicate.sku} (${duplicate.sku}). Yeni ürün kaydedilsin mi?`)) return;
      if (publish && !window.confirm(`Ürün web sitesinde yayımlansın mı?\n${product.name}\nFiyat: ${product.price} ₸`)) return;
      operationId.current ??= crypto.randomUUID();
      const payload = new FormData();
      payload.set("operationId", operationId.current);
      payload.set("product", JSON.stringify(product));
      preparedPhotos.forEach((file) => payload.append("photos", file));
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { Authorization: "Bearer " + await user.getIdToken() },
        body: payload,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.id) {
        throw new Error(result?.error || "Ürün oluşturulamadı. Bilgileri koruyarak tekrar deneyin.");
      }

      navigating.current = true;
      router.replace("/satissitok/admin/products/" + encodeURIComponent(result.id));
    } catch (error) {
      setErr(error?.message || "Ürün oluşturulamadı.");
    } finally {
      saving.current = false;
      setWorking(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pb-28 pt-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => { if (!dirty || window.confirm("Kaydedilmemiş ürün bilgileri var. Sayfadan ayrılsın mı?")) router.back(); }}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 active:scale-95 transition-all shadow-sm"
          aria-label="Geri"
          title="Geri"
        >
          <ArrowLeft size={18} />
          <span className="text-sm font-semibold">Geri</span>
        </button>

        <Link
          href="/satissitok/admin"
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 active:scale-95 transition-all shadow-sm"
          aria-label="Satis/Stok Ana Sayfa"
          title="Satis/Stok Ana Sayfa"
        >
          <Home size={18} />
          <span className="text-sm font-semibold">Ana Sayfa</span>
        </Link>
      </div>

      <header className="rounded-xl border border-slate-200 bg-white p-4">
        <h1 className="text-2xl font-bold text-slate-900">Yeni ürün</h1>
        <nav aria-label="Yeni ürün bölümleri" className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-blue-800">
          <a href="#new-product-category" className="hover:underline">Kategori</a>
          <a href="#new-product-content" className="hover:underline">İçerik</a>
          <a href="#new-product-photos" className="hover:underline">Fotoğraflar</a>
          <a href="#new-product-seo" className="hover:underline">SEO</a>
        </nav>
      </header>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div aria-live="polite" className="text-sm text-slate-600">
            {working ? "Ürün oluşturuluyor…" : dirty ? "Kaydedilmemiş ürün bilgileri" : ""}
            {err && <a href="#new-product-error" className="block text-red-700 underline">Kayıt hatasını göster</a>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => onSave(false)} disabled={working}
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Taslak Kaydet</button>
            <button type="button" onClick={() => onSave(true)} disabled={working}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">
              <Save size={16} /> Kaydet ve Yayımla
            </button>
          </div>
        </div>
      </div>

      {err && <p id="new-product-error" role="alert" className="scroll-mt-48 rounded-lg bg-red-50 p-3 text-sm text-red-800">{err}</p>}

      <fieldset disabled={working} className="min-w-0 space-y-5">
        <ProductAiAssistant form={form} setField={setField} applyDraft={applyDraft}
          selectFamily={(productFamilyKey, productFamilyTitle) => applyDraft({ productFamilyKey, productFamilyTitle })} />
        <ProductFamilyField form={form} onChange={applyDraft} />
        <Section id="new-product-category" title="Katalog kategorisi">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Ürün grubu">
              <select
                value={form.groupKey}
                onChange={(e) => handleGroupChange(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Seçiniz</option>
                {GROUP_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.displayLabel || option.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Kategori">
              <select
                value={form.categoryKey}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                disabled={!form.groupKey}
              >
                <option value="">Seçiniz</option>
                {selectedCategories.map((option) => (
                  <option key={`${option.groupKey}-${option.key}`} value={option.key}>
                    {option.displayLabel || option.label}
                  </option>
                ))}
              </select>
            </Field>

            {form.groupKey === "equipment" && itemTypes.length > 0 ? (
              <Field label="Ürün türü">
                <select value={form.itemTypeKey} onChange={event => setField("itemTypeKey", event.target.value)}
                  disabled={!form.categoryKey} className="w-full rounded-lg border px-3 py-2 text-sm">
                  <option value="">Seçiniz</option>
                  {itemTypes.map(type => <option key={type.key} value={type.key}>{type.label}</option>)}
                </select>
              </Field>
            ) : form.groupKey !== "equipment" ? <Field label="Alt kategori">
              <select
                value={form.subcategoryKey}
                onChange={(e) => setField("subcategoryKey", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                disabled={!form.categoryKey}
              >
                <option value="">Seçiniz</option>
                {selectedSubcategories.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.displayLabel || option.label}
                  </option>
                ))}
              </select>
            </Field> : null}

          </div>
          <div className="max-w-sm">
            <Field label="Önerilen stok kodu">
              <input readOnly value={suggestion?.group === form.groupKey ? suggestion.code : ""}
                placeholder={!form.groupKey ? "Önce ürün grubunu seçin" : codeError ? "Kod alınamadı" : "Kod yükleniyor…"}
                className="w-full rounded-lg border bg-slate-50 px-3 py-2 font-mono text-sm" />
            </Field>
            {form.groupKey && codeError && (
              <p className="mt-1 text-sm text-red-700">
                {codeError}{" "}
                <button type="button" className="underline" onClick={() => setCodeRequest((value) => value + 1)}>Tekrar dene</button>
              </p>
            )}
            <p className="mt-1 text-xs text-slate-600">Kesin kod kayıt sırasında ayrılır.</p>
          </div>
        </Section>

        <Section title="Kimlik, fiyat ve yayın">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Üretici kodu">
              <input
                value={form.manufacturerCode}
                onChange={(e) => setField("manufacturerCode", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Barkod">
              <input
                value={form.barcode}
                onChange={(e) => setField("barcode", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Rozet">
              <select
                value={form.badge}
                onChange={(e) => setField("badge", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Rozet yok</option>
                {BADGE_OPTIONS.map((badge) => (
                  <option key={badge.value} value={badge.value}>
                    {badge.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Ürün tipi">
              <select
                value={form.productType}
                onChange={(e) => setField("productType", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                {Object.keys(PRODUCT_TYPE_OPTIONS).map((option) => (
                  <option key={option} value={option}>
                    {PRODUCT_TYPE_OPTIONS[option]}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Fiyat (₸)">
              <input
                type="number"
                step="any"
                min="0"
                value={form.price}
                onChange={(e) => setField("price", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="KDV (%)">
              <input
                type="number"
                step="any"
                min="0"
                max="100"
                value={form.vatRate}
                onChange={(e) => setField("vatRate", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Sıra">
              <input
                type="number"
                value={form.order}
                onChange={(e) => setField("order", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Liste sırası">
              <input
                type="number"
                value={form.sortOrder}
                onChange={(e) => setField("sortOrder", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Popülerlik">
              <input
                value={form.popular}
                onChange={(e) => setField("popular", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border rounded-xl p-4">
            {[
              ["active", "Aktif"],
              ["isNew", "Yeni ürün"],
              ["saleEnabled", "Satışa açık"],
              ["purchaseEnabled", "Satın almaya açık"],
              ["stockTracked", "Stok Takibi"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!form[key]}
                  onChange={(e) => setField(key, e.target.checked)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </Section>

        <Section id="new-product-content" title="Rusça ürün içeriği">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Ürün adı (Rusça) *">
              <input
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Yönetim için Türkçe ürün adı">
              <input
                value={form.name_tr}
                onChange={(e) => setField("name_tr", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>
          </div>

          <Field label="Kısa açıklama (Rusça)">
            <textarea
              value={form.shortDescription}
              onChange={(e) => setField("shortDescription", e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm min-h-[90px]"
            />
          </Field>

          <Field label="Açıklama (Rusça)">
            <textarea
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm min-h-[110px]"
            />
          </Field>

          <Field label="Teknik özellikler (Rusça)">
            <textarea
              value={form.specs}
              onChange={(e) => setField("specs", e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm min-h-[110px]"
            />
          </Field>

          <Field label="Detay sayfası bilgi satırları (Rusça)">
            <textarea
              value={form.highlightLines}
              onChange={(e) => setField("highlightLines", e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm min-h-[110px]"
              placeholder={HIGHLIGHT_PLACEHOLDER}
            />
          </Field>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Arama metni (Rusça)">
              <textarea
                value={form.searchText}
                onChange={(e) => setField("searchText", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm min-h-[90px]"
              />
            </Field>

            <Field label="Etiketler (Rusça, virgülle ayırın)">
              <textarea
                value={form.tags}
                onChange={(e) => setField("tags", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm min-h-[90px]"
              />
            </Field>
          </div>

          <Field label="İlgili ürün kodları (virgülle ayırın)">
            <input
              value={form.binding_codes}
              onChange={(e) => setField("binding_codes", e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="12,51"
            />
          </Field>
        </Section>

        <Section id="new-product-photos" title="Fotoğraflar" description={`İlk fotoğraf kapak olur. JPEG, PNG, WebP veya AVIF. En fazla ${MAX_PRODUCT_PHOTOS} fotoğraf, dosya başına 20 MB. Büyük fotoğraflar kayıtta otomatik küçültülür.`}>
          <input aria-label="Ürün fotoğrafları" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple
            className="block w-full text-sm"
            onChange={(event) => {
              const selected = Array.from(event.target.files);
              event.target.value = "";
              if (photos.length + selected.length > MAX_PRODUCT_PHOTOS) {
                setErr(`En fazla ${MAX_PRODUCT_PHOTOS} fotoğraf ekleyebilirsiniz.`);
                return;
              }
              setErr("");
              setPhotos((current) => [...current, ...selected]);
            }} />
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,10rem))] gap-3">
            {photos.map((file, index) => (
              <li key={index} className="overflow-hidden rounded-lg border border-slate-200 text-xs">
                {previews[index] && (
                  <Image unoptimized width={160} height={120} src={previews[index]} alt="" className="h-28 w-full object-contain" />
                )}
                <div className="space-y-2 p-2">
                  <p className="truncate" title={file.name}>{index === 0 ? "Kapak · " : ""}{file.name}</p>
                  <div className="flex gap-3">
                    <button type="button" aria-label={file.name + " öne al"} disabled={index === 0}
                      className="disabled:opacity-30" onClick={() => movePhoto(index, index - 1)}>←</button>
                    <button type="button" aria-label={file.name + " arkaya al"} disabled={index === photos.length - 1}
                      className="disabled:opacity-30" onClick={() => movePhoto(index, index + 1)}>→</button>
                    <button type="button" className="ml-auto text-red-700"
                      onClick={() => setPhotos((current) => current.filter((_, position) => position !== index))}>Çıkar</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Kayıt önizlemesi">
          <div className="flex flex-wrap items-center gap-4">
            {previews[0] && <Image unoptimized width={100} height={80} src={previews[0]} alt="" className="rounded-lg object-contain" />}
            <div className="min-w-0 break-words text-sm">
              <p className="font-semibold">{form.name || form.name_tr || "Ürün adı girilmedi"}</p>
              <p>{selectedCategories.find(item => item.key === form.categoryKey)?.label || "Kategori seçilmedi"}</p>
              <p>{form.price ? form.price + " ₸" : "Fiyat girilmedi"}</p>
            </div>
          </div>
        </Section>

        <Section id="new-product-seo" title="Rusça SEO">
          <Field label="Web adresi (slug)">
            <input value={form.slug ?? seo.slug} onChange={(event) => setField("slug", event.target.value)}
              className="w-full rounded-lg border px-3 py-2 font-mono text-sm" />
          </Field>
          <Field label="SEO başlığı">
            <input value={form.seoTitle ?? seo.seoTitle} onChange={(event) => setField("seoTitle", event.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm" />
          </Field>
          <Field label="Meta açıklaması">
            <textarea value={form.metaDescription ?? seo.metaDescription} onChange={(event) => setField("metaDescription", event.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm" />
          </Field>
          <button type="button" className="text-sm font-medium text-blue-800 underline"
            onClick={() => setForm((current) => ({ ...current, slug: null, seoTitle: null, metaDescription: null }))}>
            Rusça içerikten yeniden oluştur
          </button>
        </Section>

        <details className="space-y-4 rounded-xl border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-900">Teknik bilgiler, bağlantılar ve gelişmiş alanlar</summary>
        <Section title="Teknik bilgiler ve medya bağlantıları">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Marka">
              <input
                value={form.brand}
                onChange={(e) => setField("brand", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Birim">
              <select
                value={form.unit}
                onChange={(e) => setField("unit", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Seçiniz</option>
                {UNIT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Kapasite">
              <input
                value={form.capacity}
                onChange={(e) => setField("capacity", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Ölçüler">
              <input
                value={form.dimensions}
                onChange={(e) => setField("dimensions", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Materyal">
              <input
                value={form.material}
                onChange={(e) => setField("material", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Paket İçi Miktar">
              <input
                type="number"
                value={form.packQty}
                onChange={(e) => setField("packQty", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Koli İçi Miktar">
              <input
                type="number"
                value={form.caseQty}
                onChange={(e) => setField("caseQty", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field
              label="Birim tipi"
            >
              <select
                value={form.unitType}
                onChange={(e) => setField("unitType", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Seçiniz</option>
                {Object.keys(UNIT_TYPE_OPTIONS).map((option) => (
                  <option key={option} value={option}>
                    {UNIT_TYPE_OPTIONS[option]}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Yakıt Tipi">
              <input
                value={form.fuelType}
                onChange={(e) => setField("fuelType", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Güç">
              <input
                value={form.power}
                onChange={(e) => setField("power", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Voltaj">
              <input
                value={form.voltage}
                onChange={(e) => setField("voltage", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Garanti">
              <input
                value={form.warranty}
                onChange={(e) => setField("warranty", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Ağırlık">
              <input
                value={form.weight}
                onChange={(e) => setField("weight", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Video Bağlantısı">
              <input
                value={form.videoUrl}
                onChange={(e) => setField("videoUrl", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Katalog PDF">
              <input
                value={form.catalogPdf}
                onChange={(e) => setField("catalogPdf", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Teknik PDF">
              <input
                value={form.technicalPdf}
                onChange={(e) => setField("technicalPdf", e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </Field>
          </div>
        </Section>

        <Section title="Meta" description="JSON nesnesi olarak kaydedilir">
          <Field label="meta">
            <textarea
              value={form.meta}
              onChange={(e) => setField("meta", e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm min-h-[130px] font-mono"
            />
          </Field>
        </Section>
        </details>
      </fieldset>
    </div>
  );
}
