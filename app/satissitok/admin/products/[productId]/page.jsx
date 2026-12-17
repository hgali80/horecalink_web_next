"use client";

import ProductFamilyField from "../ProductFamilyField";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Home,
  GripVertical,
  Save,
  UploadCloud,
} from "lucide-react";
import { ref, getDownloadURL, listAll } from "firebase/storage";

import { auth, storage } from "@/firebase";
import { buildProductImageIndex, getStoredProductImageNames, mergeDiscoveredProductImageNames } from "@/app/lib/productImageNames.mjs";
import { GROUP_OPTIONS, CATEGORY_OPTIONS, SUBCATEGORY_OPTIONS, NEW_CATEGORY_OPTIONS } from "../catalogOptions";
import {
  getProduct,
  updateProduct,
  uploadProductImages,
} from "@/app/satissitok/services/productService";

const BADGE_OPTIONS = [
  { value: "new", label: "Yeni" },
  { value: "best_seller", label: "Çok Satan" },
  { value: "campaign", label: "Kampanya" },
  { value: "opportunity", label: "Fırsat" },
  { value: "recommended", label: "Önerilen" },
  { value: "in_stock", label: "Stokta" },
  { value: "limited_stock", label: "Sınırlı Stok" },
  { value: "project_product", label: "Proje Ürünü" },
  { value: "professional_series", label: "Profesyonel Seri" },
];

const UNIT_TYPE_OPTIONS = { roll: "Rulo", piece: "Adet", ml: "ml", kg: "kg" };

const LEGACY_BADGE_ALIASES = {
  Yeni: "new",
  "Cok Satan": "best_seller",
  Kampanya: "campaign",
  Firsat: "opportunity",
  Onerilen: "recommended",
  Stokta: "in_stock",
  "Sinirli Stok": "limited_stock",
  "Proje Urunu": "project_product",
  "Profesyonel Seri": "professional_series",
};

function normalizeBadgeValue(value) {
  const clean = (value || "").toString().trim();
  return LEGACY_BADGE_ALIASES[clean] || clean;
}

const HIGHLIGHT_PLACEHOLDER = "İsteğe bağlı ürüne özel Rusça bilgi satırları. Boş bırakılırsa genel bilgiler ziyaretçinin dilinde gösterilir.";

function Field({ label, children, hint }) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-semibold text-gray-700">{label}</div>
        {hint ? <div className="text-[11px] text-gray-400">{hint}</div> : null}
      </div>
      {children}
    </label>
  );
}

function Section({ id, title, description, children }) {
  return (
    <section id={id} className="scroll-mt-48 space-y-4 rounded-xl border border-slate-200 p-4">
      <div>
        <h2 className="text-sm font-bold text-gray-900">{title}</h2>
        {description ? <p className="mt-1 text-xs text-gray-500">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function CatalogSelect({ label, value, options, onChange }) {
  const legacyValue = value && !options.some((option) => option.key === value);
  return (
    <Field label={label}>
      <select value={value} onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border px-3 py-2 text-sm">
        <option value="">Seçiniz</option>
        {legacyValue && <option value={value}>{value} (mevcut kayıt)</option>}
        {options.map((option) => <option key={option.key} value={option.key}>{option.displayLabel || option.label}</option>)}
      </select>
    </Field>
  );
}

function stringifyMeta(value) {
  try {
    return JSON.stringify(value && typeof value === "object" ? value : {}, null, 2);
  } catch {
    return "{}";
  }
}

function buildInitialForm(product) {
  return {
    id: product.id ?? "",
    stock_code: product.stock_code ?? product.sku ?? product.id ?? "",
    sku: product.sku ?? product.stock_code ?? product.id ?? "",
    manufacturerCode: product.manufacturerCode ?? product.sku ?? product.id ?? "",
    barcode: product.barcode ?? "",
    badge: normalizeBadgeValue(product.badge),
    name: product.name ?? "",
    name_tr: product.name_tr ?? "",
    seoTitle: product.seoTitle ?? "",
    metaDescription: product.metaDescription ?? "",
    shortDescription: product.shortDescription ?? "",
    description: product.description ?? "",
    specs: product.specs ?? "",
    highlightLines: product.highlightLines ?? "",
    group: product.group ?? "",
    groupKey: product.groupKey ?? "",
    category: product.category ?? product.main_category ?? "",
    categoryKey: product.categoryKey ?? product.main_category ?? "",
    subcategory: product.subcategory ?? product.sub_category ?? "",
    subcategoryKey: product.subcategoryKey ?? product.sub_category ?? "",
    itemTypeKey: product.itemTypeKey ?? "",
    productFamilyKey: product.productFamilyKey ?? "",
    productFamilyTitle: product.productFamilyTitle ?? "",
    main_category: product.main_category ?? product.categoryKey ?? product.category ?? "",
    sub_category: product.sub_category ?? product.subcategoryKey ?? product.subcategory ?? "",
    slug: product.slug ?? "",
    searchText: product.searchText ?? "",
    tags: Array.isArray(product.tags) ? product.tags.join(", ") : "",
    binding_codes: Array.isArray(product.binding_codes)
      ? product.binding_codes.join(",")
      : (product.binding_codes ?? ""),
    image_names: getStoredProductImageNames(product, { includeFallback: false }),
    imageBase: product.imageBase ?? product.sku ?? "",
    brand: product.brand ?? "",
    unit: product.unit ?? "",
    price: product.price ?? 0,
    order: product.order ?? product.sortOrder ?? 0,
    sortOrder: product.sortOrder ?? product.order ?? 0,
    vatRate: product.vatRate ?? 16,
    productType: product.productType ?? "sale_item",
    capacity: product.capacity ?? "",
    dimensions: product.dimensions ?? "",
    material: product.material ?? "",
    packQty: product.packQty ?? "",
    caseQty: product.caseQty ?? "",
    unitType: product.unitType ?? "",
    fuelType: product.fuelType ?? "",
    power: product.power ?? "",
    voltage: product.voltage ?? "",
    warranty: product.warranty ?? "",
    weight: product.weight ?? "",
    videoUrl: product.videoUrl ?? "",
    catalogPdf: product.catalogPdf ?? "",
    technicalPdf: product.technicalPdf ?? "",
    popular: product.popular ?? "",
    active: product.active ?? true,
    whatsappPublished: product.whatsappPublished === true,
    webPublished: product.webPublished ?? false,
    isNew: product.isNew ?? false,
    stockTracked: product.stockTracked ?? true,
    saleEnabled: product.saleEnabled ?? true,
    purchaseEnabled: product.purchaseEnabled ?? true,
    meta: stringifyMeta(product.meta),
    createdAt: product.createdAt ?? "",
    updatedAt: product.updatedAt ?? "",
  };
}

export default function ProductDetailEditPage() {
  const { productId } = useParams();
  return <ProductEditor key={productId} productId={productId} />;
}

function ProductEditor({ productId }) {
  const router = useRouter();
  const fileRef = useRef(null);
  const savedImageNames = useRef([]);
  const [savedForm, setSavedForm] = useState(null);
  const [channelStatus, setChannelStatus] = useState(null);
  const productDeleteDialog = useRef(null);
  const [productDeleteCode, setProductDeleteCode] = useState("");
  const [productDeleteError, setProductDeleteError] = useState("");
  const [productDeleting, setProductDeleting] = useState(false);
  const [productDeleted, setProductDeleted] = useState(null);

  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState(null);
  const [err, setErr] = useState("");
  const [form, setForm] = useState(null);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const deleteDialog = useRef(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [saveInfo, setSaveInfo] = useState("");
  const previewKey = JSON.stringify([...(form?.image_names || [])].sort());
  const imageBusy = loading || previewLoading || working || uploading || deleting || productDeleting;

  const changedFields = form && savedForm
    ? Object.keys(form).filter((key) => JSON.stringify(form[key]) !== JSON.stringify(savedForm[key]))
    : [];
  const dirty = !productDeleted && changedFields.length > 0;
  const syncPending = channelStatus && (!channelStatus.webRefreshed || channelStatus.whatsapp === "failed");

  function confirmExit() {
    return !dirty || window.confirm("Kaydedilmemiş değişiklikler var. Sayfadan ayrılsın mı?");
  }

  useEffect(() => {
    if (!dirty) return;
    function warnBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }
    function warnBeforeLink(event) {
      const link = event.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download") ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const destination = new URL(link.href);
      if (destination.pathname === location.pathname && destination.search === location.search &&
        destination.origin === location.origin) return;
      if (!window.confirm("Kaydedilmemiş değişiklikler var. Sayfadan ayrılsın mı?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("click", warnBeforeLink, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("click", warnBeforeLink, true);
    };
  }, [dirty]);

  function set(k, v) {
    setSaveInfo("");
    setForm((s) => ({ ...s, [k]: v }));
  }

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setErr("");
        setSaveInfo("");
        setChannelStatus(null);
        setForm(null);
        setSavedForm(null);
        const product = await getProduct(productId);

        if (!alive) return;

        if (!product) {
          setErr("Ürün bulunamadı.");
          return;
        }

        const initialForm = buildInitialForm(product);
        savedImageNames.current = initialForm.image_names;
        if (!product.imageOrderManaged) {
          try {
            const { items } = await listAll(ref(storage, "product_images"));
            initialForm.image_names = mergeDiscoveredProductImageNames(
              { ...product, id: productId },
              buildProductImageIndex(items.map((item) => item.name)),
              { includeFallback: false }
            );
          } catch {
            // The stored list is still available when Storage listing is denied.
          }
        }
        if (alive) {
          setForm(initialForm);
          setSavedForm(initialForm);
        }
      } catch (e) {
        if (!alive) return;
        setErr(e?.message || "Yükleme hatası.");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [productId]);

  useEffect(() => {
    let alive = true;

    async function loadPreviewUrls() {
      const names = JSON.parse(previewKey);

      try {
        setPreviewLoading(true);
        const results = await Promise.all(
          names.map(async (name) => {
            try {
              const fileRef = ref(storage, `product_images/${name}`);
              const url = await getDownloadURL(fileRef);
              return { name, url, ok: true };
            } catch (e) {
              return {
                name,
                url: "",
                ok: false,
                error: e?.message || "Görsel URL alınamadı.",
              };
            }
          })
        );

        if (!alive) return;
        setImagePreviews(results);
      } finally {
        if (alive) setPreviewLoading(false);
      }
    }

    loadPreviewUrls();

    return () => {
      alive = false;
    };
  }, [previewKey]);

  async function onUploadPhotos() {
    if (!form || imageBusy) return;

    setErr("");
    setUploadInfo(null);
    setSaveInfo("");

    try {
      const files = fileRef.current?.files;

      if (!files || files.length === 0) {
        throw new Error("Önce foto seç.");
      }

      setUploading(true);

      await uploadProductImages({
        stockCode: productId,
        files,
        existingImageNames: form.image_names || [],
        onProgress: (progress) => {
          setUploadInfo(progress);
          if (progress.stage === "done") {
            setForm((current) => ({
              ...current, image_names: [...current.image_names, progress.filename],
            }));
          }
        },
      });


      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setUploadInfo(null);
      setErr(e?.message || "Fotoğraf yüklenemedi.");
    } finally {
      setUploading(false);
    }
  }

  function movePhoto(name, target) {
    if (name === target || !target) return;
    setForm((current) => {
      const names = [...current.image_names];
      const from = names.indexOf(name);
      const to = names.indexOf(target);
      if (from < 0 || to < 0) return current;
      names.splice(from, 1);
      names.splice(to, 0, name);
      return { ...current, image_names: names };
    });
    setSaveInfo("");
  }

  function openDeleteDialog(photo) {
    setDeleteTarget(photo);
    setDeleteError("");
    deleteDialog.current.showModal();
  }

  async function deletePhoto() {
    if (!deleteTarget || imageBusy) return;
    const name = deleteTarget.name;
    setDeleting(true);
    setDeleteError("");
    setSaveInfo("");
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error("Oturum bulunamadı. Lütfen tekrar giriş yapın.");
      }

      const idToken = await currentUser.getIdToken();
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/images`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ imageNames: [name] }),
        }
      );
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result?.error || "Fotoğraflar Storage alanından silinemedi.");
      }

      setForm((current) => ({
        ...current,
        image_names: current.image_names.filter((item) => item !== name),
      }));
      setSavedForm((current) => ({
        ...current,
        image_names: current.image_names.filter((item) => item !== name),
      }));
      if (JSON.stringify(savedImageNames.current) === JSON.stringify(result.previousImageNames)) {
        savedImageNames.current = result.imageNames;
      }
      deleteDialog.current.close();
      setSaveInfo(result.retained?.includes(name)
        ? "Fotoğraf üründen kaldırıldı. Başka bir ürün kullandığı için Storage’da korundu."
        : "Fotoğraf kalıcı olarak silindi.");
      router.refresh?.();
    } catch (error) {
      setDeleteError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  async function deleteProduct(event) {
    event.preventDefault();
    if (imageBusy || productDeleteCode.trim() !== productId) return;

    setProductDeleting(true);
    setProductDeleteError("");
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Oturum bulunamadı. Lütfen tekrar giriş yapın.");

      const response = await fetch("/api/admin/products/" + encodeURIComponent(productId), {
        method: "DELETE",
        headers: {
          Authorization: "Bearer " + await user.getIdToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmProductId: productDeleteCode.trim() }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.error || "Silme sonucu doğrulanamadı. Ürün listesini kontrol edin.");
      }

      productDeleteDialog.current.close();
      setProductDeleted(result);
    } catch (error) {
      setProductDeleteError(error.message);
    } finally {
      setProductDeleting(false);
    }
  }

  async function onSave() {
    if (!form || imageBusy) return;

    setErr("");
    setSaveInfo("");

    try {
      setWorking(true);
      const result = await updateProduct(productId, form, {
        changedFields,
        expectedImageNames: savedImageNames.current,
      });
      if (changedFields.includes("image_names")) savedImageNames.current = form.image_names;
      setSavedForm(form);
      setChannelStatus(result);
      if (dirty) setSaveInfo("Ürün kaydedildi.");
      router.refresh?.();
    } catch (e) {
      setErr(e?.message || "Kaydetme başarısız.");
    } finally {
      setWorking(false);
    }
  }

  const previewsByName = new Map(imagePreviews.map((preview) => [preview.name, preview]));
  const photoNames = form?.image_names || [];
  const cover = previewsByName.get(photoNames[0]);
  const published = savedForm?.active && savedForm?.webPublished;
  const flatEquipment = form?.groupKey === "equipment" && !form?.subcategoryKey;
  const categories = (flatEquipment ? NEW_CATEGORY_OPTIONS : CATEGORY_OPTIONS).filter((option) => option.groupKey === form?.groupKey);
  const itemTypes = categories.find(option => option.key === form?.categoryKey)?.itemTypes || [];
  const subcategories = SUBCATEGORY_OPTIONS.filter((option) =>
    option.groupKey === form?.groupKey && option.categoryKey === form?.categoryKey
  );

  if (productDeleted) {
    return (
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">Ürün kalıcı olarak silindi</h1>
        <p className="text-sm text-slate-600">Ürün kodu {productId}</p>
        {productDeleted.retainedImages > 0 && (
          <p className="text-sm text-slate-600">
            Başka ürünlerin kullandığı {productDeleted.retainedImages} fotoğraf korundu.
          </p>
        )}
        {!productDeleted.cacheRevalidated && (
          <p className="text-sm text-amber-800">Web önbelleği yenilenemedi. Ürün kısa bir süre daha sitede görünebilir.</p>
        )}
        <Link href="/satissitok/admin/products" className="inline-block font-medium text-blue-700 underline">
          Ürün listesine dön
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pb-28 pt-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => { if (confirmExit()) router.back(); }}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-gray-700 shadow-sm transition-all hover:bg-gray-50 active:scale-95"
          aria-label="Geri"
          title="Geri"
        >
          <ArrowLeft size={18} />
          <span className="text-sm font-semibold">Geri</span>
        </button>

        <Link
          href="/satissitok/admin"
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-gray-700 shadow-sm transition-all hover:bg-gray-50 active:scale-95"
          aria-label="Satış/Stok Ana Sayfa"
          title="Satış/Stok Ana Sayfa"
        >
          <Home size={18} />
          <span className="text-sm font-semibold">Ana Sayfa</span>
        </Link>
      </div>

      {loading ? (
        <div className="text-sm text-gray-600">Yükleniyor...</div>
      ) : err && !form ? (
        <div className="text-sm text-red-600">{err}</div>
      ) : (
        <>
          {err ? (
            <div id="product-edit-error" role="alert" className="scroll-mt-48 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {err}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
            {cover?.url && (
              <Image unoptimized width={64} height={64} src={cover.url} alt=""
                className="h-16 w-16 rounded-lg border border-slate-200 object-contain" />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-bold text-slate-900">{form.name || form.name_tr || "Ürün düzenle"}</h1>
              <p className="mt-1 text-sm text-slate-600">Stok kodu <span className="font-mono">{form.stock_code || productId}</span></p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className={published ? "font-medium text-emerald-700" : "text-slate-600"}>
                {published ? "Web’de yayında" : "Web’de yayında değil"}
              </span>
              {published && (
                <Link href={"/products/" + encodeURIComponent(savedForm.slug || productId)}
                  target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline">
                  Web’de görüntüle
                </Link>
              )}
            </div>
          </div>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-lg">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
              <div aria-live="polite" className="min-w-0 text-sm text-slate-600">
                {dirty && <p>Kaydedilmemiş değişiklikler</p>}
                {saveInfo && <p>{saveInfo}</p>}
                {channelStatus && (
                  <p className={syncPending ? "text-amber-800" : "text-slate-600"}>
                    {channelStatus.webRefreshed ? "Web önbelleği yenilendi." : "Web önbelleği yenilenemedi."}{" "}
                    {channelStatus.whatsapp === "synced" && "WhatsApp kataloğu güncellendi."}
                    {channelStatus.whatsapp === "failed" && "WhatsApp güncellemesi doğrulanamadı."}
                    {channelStatus.whatsapp === "unpublished" && "WhatsApp yayını kapalı."}
                  </p>
                )}
                {err && <a className="text-red-700 underline" href="#product-edit-error">İşlem hatasını göster</a>}
              </div>
              <button type="button" onClick={onSave} disabled={imageBusy || (!dirty && !syncPending)}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-white hover:bg-slate-800 disabled:opacity-50">
                <Save className="h-4 w-4" />
                {working ? "İşleniyor…" : !dirty && syncPending ? "Tekrar dene" : "Kaydet"}
              </button>
            </div>
          </div>

          <nav aria-label="Ürün düzenleme bölümleri" className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-blue-800">
            <a className="hover:underline" href="#product-status">Fiyat ve durum</a>
            <a className="hover:underline" href="#product-category">Kategori</a>
            <a className="hover:underline" href="#product-content">İçerik</a>
            <a className="hover:underline" href="#product-photos">Fotoğraflar</a>
          </nav>
          <Section id="product-status" title="Fiyat ve durum">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Üretici Kodu">
                <input
                  value={form.manufacturerCode}
                  onChange={(e) => set("manufacturerCode", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Barkod">
                <input
                  value={form.barcode}
                  onChange={(e) => set("barcode", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Rozet">
                <select
                  value={form.badge}
                  onChange={(e) => set("badge", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="">Rozet yok</option>
                  {BADGE_OPTIONS.map((badge) => (
                    <option key={badge.value} value={badge.value}>
                      {badge.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Ürün Tipi">
                <select
                  value={form.productType}
                  onChange={(e) => set("productType", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="sale_item">Satış ürünü</option>
                  <option value="consumable">Sarf malzemesi</option>
                  <option value="service">Hizmet</option>
                </select>
              </Field>

              <Field label="Fiyat">
                <input
                  type="number"
                  step="any"
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="KDV Oranı">
                <input
                  type="number"
                  step="any"
                  value={form.vatRate}
                  onChange={(e) => set("vatRate", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border p-4 md:grid-cols-3">
              {[
                ["active", "Aktif"],
                ["webPublished", "Web'de Yayınla"],
                ["isNew", "Yeni Ürün"],
                ["saleEnabled", "Satışa Açık"],
                ["purchaseEnabled", "Satınalmaya Açık"],
                ["stockTracked", "Stok Takibi"],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!form[key]}
                    onChange={(e) => set(key, e.target.checked)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <p className="text-sm text-slate-600">
              WhatsApp yayını ürün listesinden yönetilir. Durum {savedForm.whatsappPublished ? "yayında" : "kapalı"}.
            </p>
          </Section>

          <ProductFamilyField key={form.stock_code} form={form} disabled={imageBusy}
            onChange={fields => setForm(current => ({ ...current, ...fields }))} />
          <Section id="product-category" title="Katalog kategorisi">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <CatalogSelect label="Grup" value={form.groupKey} options={GROUP_OPTIONS}
                onChange={(groupKey) => setForm((current) => ({
                  ...current,
                  groupKey,
                  group: GROUP_OPTIONS.find((option) => option.key === groupKey)?.label || "",
                  category: "", categoryKey: "", main_category: "",
                  subcategory: "", subcategoryKey: "", sub_category: "",
                  itemTypeKey: "",
                }))} />
              <CatalogSelect label="Kategori" value={form.categoryKey} options={categories}
                onChange={(categoryKey) => {
                  const label = categories.find((option) => option.key === categoryKey)?.label || "";
                  setForm((current) => ({
                    ...current,
                    categoryKey, category: label, main_category: label,
                    subcategory: "", subcategoryKey: "", sub_category: "",
                    itemTypeKey: "",
                  }));
                }} />
              {flatEquipment ? <CatalogSelect label="Ürün türü" value={form.itemTypeKey} options={itemTypes}
                onChange={itemTypeKey => setForm(current => ({ ...current, itemTypeKey }))} /> :
              <CatalogSelect label="Alt kategori" value={form.subcategoryKey} options={subcategories}
                onChange={(subcategoryKey) => {
                  const label = subcategories.find((option) => option.key === subcategoryKey)?.label || "";
                  setForm((current) => ({
                    ...current, subcategoryKey, subcategory: label, sub_category: label,
                  }));
                }} />}
            </div>
          </Section>

          <Section id="product-content" title="İsim ve içerik">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Ürün adı">
                <input
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Ürün adı (TR)">
                <input
                  value={form.name_tr}
                  onChange={(e) => set("name_tr", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>
            </div>

            <Field label="Kısa Açıklama">
              <textarea
                value={form.shortDescription}
                onChange={(e) => set("shortDescription", e.target.value)}
                className="min-h-[90px] w-full rounded-lg border px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Açıklama">
              <textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                className="min-h-[130px] w-full rounded-lg border px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Teknik Özellikler">
              <textarea
                value={form.specs}
                onChange={(e) => set("specs", e.target.value)}
                className="min-h-[130px] w-full rounded-lg border px-3 py-2 text-sm"
              />
            </Field>

            <Field
              label="Detay sayfası bilgi satırları"
              hint="Her satır ürün detayında ayrı gösterilir."
            >
              <textarea
                value={form.highlightLines}
                onChange={(e) => set("highlightLines", e.target.value)}
                className="min-h-[130px] w-full rounded-lg border px-3 py-2 text-sm"
                placeholder={HIGHLIGHT_PLACEHOLDER}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Etiketler" hint="Virgülle ayır">
                <textarea
                  value={form.tags}
                  onChange={(e) => set("tags", e.target.value)}
                  className="min-h-[90px] w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Bağlantılı Kodlar" hint="Virgülle ayır">
                <textarea
                  value={form.binding_codes}
                  onChange={(e) => set("binding_codes", e.target.value)}
                  className="min-h-[90px] w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>
            </div>
          </Section>

          <Section title="Rusça SEO">
            <Field label="SEO başlığı">
              <input value={form.seoTitle} onChange={(event) => set("seoTitle", event.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm" />
            </Field>
            <Field label="Meta açıklaması">
              <textarea value={form.metaDescription} onChange={(event) => set("metaDescription", event.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm" />
            </Field>
          </Section>

          <Section id="product-photos" title="Fotoğraflar">
            <dialog
              ref={deleteDialog}
              aria-labelledby="delete-photo-title"
              onCancel={(event) => { if (deleting) event.preventDefault(); }}
              onClose={() => setDeleteTarget(null)}
              className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-xl border border-gray-200 bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/50"
            >
              <h2 id="delete-photo-title" className="text-base font-semibold">Fotoğraf silinsin mi?</h2>
              <div className="mt-3 flex items-center gap-3">
                {deleteTarget?.url && (
                  <Image unoptimized width={64} height={64} src={deleteTarget.url} alt="" className="h-16 w-16 rounded-md object-cover" />
                )}
                <div className="min-w-0 text-sm text-gray-600">
                  <p className="break-all font-medium text-gray-900">{deleteTarget?.name}</p>
                  <p>Fotoğraf üründen hemen kaldırılır. Başka bir ürün kullanmıyorsa Storage’dan da kalıcı olarak silinir.</p>
                </div>
              </div>
              {deleteError && <p role="alert" className="mt-3 text-sm text-red-700">{deleteError}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" autoFocus disabled={deleting} onClick={() => deleteDialog.current.close()}
                  className="rounded-lg border px-3 py-2 text-sm disabled:opacity-60">Vazgeç</button>
                <button type="button" disabled={deleting} onClick={deletePhoto}
                  className="rounded-lg bg-red-700 px-3 py-2 text-sm text-white disabled:opacity-60">
                  {deleting ? "Siliniyor…" : "Kalıcı olarak sil"}
                </button>
              </div>
            </dialog>

            <p className="text-xs text-gray-600">
              İlk fotoğraf kapak olarak kullanılır. Yüklediğin fotoğrafları ve yeni sıralamayı ürüne uygulamak için Kaydet’e bas. Silme, onaydan sonra hemen uygulanır.
            </p>

            {previewLoading ? (
              <div className="text-sm text-gray-500">Fotoğraflar yükleniyor...</div>
            ) : photoNames.length ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,10rem))] gap-3">
                {photoNames.map((name, index) => {
                  const img = previewsByName.get(name);
                  return (
                    <div key={name} data-photo-name={name} className="overflow-hidden rounded-xl border bg-white">
                      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-gray-100">
                        {img?.url ? (
                          <Image unoptimized width={320} height={320} src={img.url} alt={name} draggable={false} className="h-full w-full object-contain" />
                        ) : (
                          <div className="p-4 text-center text-xs text-red-600">Görsel yüklenemedi</div>
                        )}
                        {index === 0 && (
                          <span className="absolute left-2 top-2 rounded bg-black/80 px-2 py-1 text-xs font-semibold text-white">Kapak</span>
                        )}
                        <button type="button" disabled={imageBusy || photoNames.length < 2}
                          aria-label={name + " fotoğrafını sürükle"} title="Sürükleyerek sırala"
                          className={"absolute right-2 top-2 touch-none rounded bg-white p-2 text-gray-800 shadow disabled:opacity-50 " + (dragging ? "cursor-grabbing" : "cursor-grab")}
                          onPointerDown={(event) => {
                            if (event.button !== 0 || !event.isPrimary) return;
                            event.currentTarget.setPointerCapture(event.pointerId);
                            setDragging(true);
                          }}
                          onLostPointerCapture={() => setDragging(false)}
                          onPointerUp={(event) => {
                            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                            const target = document.elementFromPoint(event.clientX, event.clientY);
                            movePhoto(name, target?.closest("[data-photo-name]")?.dataset.photoName);
                          }}>
                          <GripVertical size={16} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="space-y-2 p-3">
                        <div className="break-all font-mono text-[11px] text-gray-700">{name}</div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex gap-2">
                            <button type="button" disabled={imageBusy || index === 0}
                              aria-label={name + " fotoğrafını öne al"} className="px-1 disabled:opacity-40"
                              onClick={() => movePhoto(name, photoNames[index - 1])}>←</button>
                            <button type="button" disabled={imageBusy || index === photoNames.length - 1}
                              aria-label={name + " fotoğrafını arkaya al"} className="px-1 disabled:opacity-40"
                              onClick={() => movePhoto(name, photoNames[index + 1])}>→</button>
                          </div>
                          {img?.url && <a href={img.url} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">Büyüt</a>}
                          <button type="button" disabled={imageBusy} onClick={() => openDeleteDialog({ name, url: img?.url })}
                            className="text-red-700 hover:underline disabled:opacity-50">Sil</button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed bg-gray-50 p-5">
                <div className="text-sm font-semibold text-gray-800">Bu ürüne ait fotoğraf yok.</div>
                <div className="mt-1 text-xs text-gray-600">Aşağıdan bir veya birden fazla fotoğraf ekleyebilirsin.</div>
              </div>
            )}

            {uploadInfo ? (
              <div className="rounded-lg border bg-gray-50 p-3 text-xs text-gray-700">
                <div className="flex items-center gap-2 font-semibold">
                  <UploadCloud className="h-4 w-4" />
                  Fotoğraf yükleme
                </div>
                <div>
                  {uploadInfo.stage === "uploading" ? "Yükleniyor" : "Tamamlandı"}:{" "}
                  <b>{uploadInfo.filename}</b> ({uploadInfo.index + 1}/{uploadInfo.total})
                </div>
              </div>
            ) : null}

            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
              <input ref={fileRef} type="file" accept="image/*" multiple className="block w-full text-sm" />
              <button
                onClick={onUploadPhotos}
                disabled={imageBusy}
                className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 hover:bg-gray-50 disabled:opacity-60"
              >
                <UploadCloud className="h-4 w-4" />
                {uploading ? "Yükleniyor..." : "Fotoğraf yükle"}
              </button>
            </div>

          </Section>

          <Section title="Teknik Bilgiler" description="Ürünün teknik ve fiziksel özellikleri">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Marka">
                <input
                  value={form.brand}
                  onChange={(e) => set("brand", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Birim">
                <input
                  value={form.unit}
                  onChange={(e) => set("unit", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Ağırlık">
                <input
                  value={form.weight}
                  onChange={(e) => set("weight", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Kapasite">
                <input
                  value={form.capacity}
                  onChange={(e) => set("capacity", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Ölçüler">
                <input
                  value={form.dimensions}
                  onChange={(e) => set("dimensions", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Materyal">
                <input
                  value={form.material}
                  onChange={(e) => set("material", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Paket İçi Miktar">
                <input
                  type="number"
                  value={form.packQty}
                  onChange={(e) => set("packQty", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Koli İçi Miktar">
                <input
                  type="number"
                  value={form.caseQty}
                  onChange={(e) => set("caseQty", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <CatalogSelect label="Birim tipi" value={form.unitType}
                options={Object.entries(UNIT_TYPE_OPTIONS).map(([key, label]) => ({ key, label }))}
                onChange={(value) => set("unitType", value)} />

              <Field label="Yakıt Tipi">
                <input
                  value={form.fuelType}
                  onChange={(e) => set("fuelType", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Güç">
                <input
                  value={form.power}
                  onChange={(e) => set("power", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Voltaj">
                <input
                  value={form.voltage}
                  onChange={(e) => set("voltage", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Garanti">
                <input
                  value={form.warranty}
                  onChange={(e) => set("warranty", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>
            </div>
          </Section>

          <Section title="Medya ve Linkler" description="Dış kaynak bağlantıları ve türetilmiş medya alanları">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Video Bağlantısı">
                <input
                  value={form.videoUrl}
                  onChange={(e) => set("videoUrl", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Katalog PDF">
                <input
                  value={form.catalogPdf}
                  onChange={(e) => set("catalogPdf", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Teknik PDF">
                <input
                  value={form.technicalPdf}
                  onChange={(e) => set("technicalPdf", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>
            </div>
          </Section>

          <details className="space-y-4 rounded-xl border border-slate-200 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900">Gelişmiş</summary>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Belge ID" hint="Firestore belge kimliği">
                <input value={form.id} disabled className="w-full rounded-lg border bg-gray-50 px-3 py-2 text-sm" />
              </Field>

              <Field label="Stok Kodu" hint="Uyumluluk alanı">
                <input
                  value={form.stock_code}
                  disabled
                  className="w-full rounded-lg border bg-gray-50 px-3 py-2 text-sm"
                />
              </Field>

              <Field label="SKU" hint="Belge anahtarıyla uyumlu tutulur">
                <input
                  value={form.sku}
                  disabled
                  className="w-full rounded-lg border bg-gray-50 px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Sıra">
                <input
                  type="number"
                  value={form.order}
                  onChange={(e) => set("order", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Liste Sırası">
                <input
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) => set("sortOrder", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Popülerlik">
                <input
                  value={form.popular}
                  onChange={(e) => set("popular", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>
              <Field label="Ana Görsel Kodu">
                <input
                  value={form.imageBase}
                  onChange={(e) => set("imageBase", e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Web adresi (slug)">
                <input value={form.slug} onChange={(event) => set("slug", event.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm" />
              </Field>
            </div>
            <Field label="Arama Metni">
              <textarea
                value={form.searchText}
                onChange={(e) => set("searchText", e.target.value)}
                className="min-h-[90px] w-full rounded-lg border px-3 py-2 text-sm"
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Oluşturulma Tarihi" hint="Salt okunur">
                <input
                  value={String(form.createdAt || "")}
                  readOnly
                  className="w-full rounded-lg border bg-gray-50 px-3 py-2 text-sm"
                />
              </Field>

              <Field label="Güncellenme Tarihi" hint="Salt okunur">
                <input
                  value={String(form.updatedAt || "")}
                  readOnly
                  className="w-full rounded-lg border bg-gray-50 px-3 py-2 text-sm"
                />
              </Field>
            </div>

            <Field label="Meta Bilgisi" hint="JSON formatı">
              <textarea
                value={form.meta}
                onChange={(e) => set("meta", e.target.value)}
                className="min-h-[180px] w-full rounded-lg border px-3 py-2 font-mono text-xs"
              />
            </Field>
          </details>

          <section className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <h2 className="text-sm font-semibold text-red-900">Kalıcı silme</h2>
            <p className="text-sm text-red-900">
              Ürünün Firestore kaydını ve yalnızca bu ürüne ait fotoğrafları kaldırır.
            </p>
            <button type="button" disabled={imageBusy}
              onClick={() => {
                setProductDeleteCode("");
                setProductDeleteError("");
                productDeleteDialog.current.showModal();
              }}
              className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50">
              Ürünü kalıcı sil
            </button>

            <dialog ref={productDeleteDialog} aria-labelledby="delete-product-title"
              onCancel={(event) => { if (productDeleting) event.preventDefault(); }}
              className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-xl border border-slate-200 bg-white p-5 shadow-xl backdrop:bg-black/50">
              <form onSubmit={deleteProduct} className="space-y-4">
                <h2 id="delete-product-title" className="text-lg font-semibold text-slate-900">Ürün kalıcı olarak silinsin mi?</h2>
                <p className="text-sm text-slate-700">
                  {savedForm.name || savedForm.name_tr || productId} web kataloğundan kaldırılır. Ürün kaydı ve yalnızca bu ürüne ait fotoğraflar silinir. Bu işlem geri alınamaz.
                </p>
                <Field label={<span>Onaylamak için <strong className="font-mono">{productId}</strong> yazın</span>}>
                  <input type="text" value={productDeleteCode} disabled={productDeleting}
                    autoComplete="off" onChange={(event) => setProductDeleteCode(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </Field>
                {productDeleteError && <p role="alert" className="text-sm text-red-700">{productDeleteError}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={productDeleting} onClick={() => productDeleteDialog.current.close()}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50">Vazgeç</button>
                  <button type="submit" disabled={imageBusy || productDeleteCode.trim() !== productId}
                    className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">
                    {productDeleting ? "Siliniyor…" : "Kalıcı sil"}
                  </button>
                </div>
              </form>
            </dialog>
          </section>
        </>
      )}
    </div>
  );
}
