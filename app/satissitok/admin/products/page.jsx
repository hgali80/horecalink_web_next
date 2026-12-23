// app/satissitok/admin/products/page.jsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUp, ArrowDown, GripVertical, Home, PlusCircle, Search } from "lucide-react";
import {
  getProductsAdminStats,
  listProductsAdmin,
  saveProductGroupOrder,
  updateProductFlags,
  updateProductsFlags,
} from "@/app/satissitok/services/productService";

import { CATALOG_GROUP_ORDER } from "@/app/lib/catalog/groupOrder";
import {
  compareProductsByGroupOrder, getProductGroupKey, getProductOrderValue, moveProductToPosition,
} from "@/app/lib/catalog/productSort";

import { resolveProductCategoryKeys, getMainCategoryLabel, getSubcategoryLabel } from "@/app/lib/catalog/catalogLabels";
import { getEquipmentProductCategory, getEquipmentProductType } from "@/app/lib/catalog/equipmentCatalog";
import { getInstitutionalProductCategory } from "@/app/lib/catalog/institutionalCatalog";
import { categoryMap } from "@/app/data/categoryMap";

function productFilterPath(product) {
  const { groupKey, categoryKey, subcategoryKey } = resolveProductCategoryKeys(product);
  let main = categoryKey;
  let sub = subcategoryKey || product.subcategoryKey || product.sub_category;
  if (groupKey === "equipment") {
    main = getEquipmentProductCategory(product) || main;
    sub = subcategoryKey || getEquipmentProductType(product) || sub;
  } else if (groupKey === "institutional") {
    main = getInstitutionalProductCategory(product) || main;
  }
  return { groupKey, main, sub };
}

const GROUP_LABELS = { "display-service":"Teşhir ve Servis", equipment: "Ekipman", "stainless-steel": "Paslanmaz", institutional: "Kurumsal" };
const GROUP_FILTERS = [{ key: "all", label: "Tümü" }, ...CATALOG_GROUP_ORDER.map(key => ({ key, label: GROUP_LABELS[key] }))];

const STATUS_FILTERS = [
  { key: "all", label: "Tum urunler" },
  { key: "active", label: "Aktif" },
  { key: "passive", label: "Pasif" },
  { key: "web", label: "Webde" },
  { key: "not_web", label: "Webde degil" },
];

const STORAGE_BUCKET = "horecakatalog-e2d10.firebasestorage.app";
const PLACEHOLDER_IMAGE = "/Placeholder.png";
const PRODUCTS_PAGE_SIZE = 100;

function toStr(x) {
  return (x ?? "").toString();
}

function cleanText(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "null") return "";
  return text;
}

function getProductImageUrl(product) {
  const imageNames = Array.isArray(product?.image_names)
    ? product.image_names.filter(Boolean)
    : [];
  const imageName =
    imageNames[0] ||
    (!product?.imageOrderManaged && cleanText(product?.imageBase));

  if (!imageName) return null;

  return `https://firebasestorage.googleapis.com/v0/b/${STORAGE_BUCKET}/o/product_images%2F${encodeURIComponent(
    /\.[a-z0-9]+$/i.test(imageName) ? imageName : `${imageName}.jpg`
  )}?alt=media`;
}

function ProductThumb({ product, alt }) {
  const [imageError, setImageError] = useState(false);
  const imageUrl = getProductImageUrl(product);
  const src = !imageError && imageUrl ? imageUrl : PLACEHOLDER_IMAGE;

  return (
    <div className="relative h-12 w-12 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
      <Image
        src={src}
        alt={alt}
        fill
        unoptimized
        onError={() => setImageError(true)}
        className="object-contain p-1"
      />
    </div>
  );
}

export default function AdminProductsPage() {
  const router = useRouter();

  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [visibleCount, setVisibleCount] = useState(PRODUCTS_PAGE_SIZE);
  const [groupFilter, setGroupFilter] = useState("all");
  const [originalItems, setOriginalItems] = useState([]);
  const [sortBusy, setSortBusy] = useState(false);
  const dragCleanup = useRef(null);
  useEffect(() => () => dragCleanup.current?.(), []);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [busyMap, setBusyMap] = useState({});
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setErr("");
        setSelectedIds([]);
        const products = (await listProductsAdmin()).sort(compareProductsByGroupOrder);
        if (!alive) return;
        setItems(products);
        setOriginalItems(products);
      } catch (e) {
        if (!alive) return;
        setErr(e?.message || "Urunler yuklenemedi.");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;

    getProductsAdminStats()
      .then((nextStats) => {
        if (alive) setStats(nextStats);
      })
      .catch((error) => {
        console.error("Ürün sayaçları yüklenemedi:", error);
      });

    return () => {
      alive = false;
    };
  }, []);

  const [categoryFilter, setCategoryFilter] = useState("");
  const [subFilter, setSubFilter] = useState("");
  const paths = useMemo(() => new Map(items.map(p => [p.id, productFilterPath(p)])), [items]);
  const { categories, subcategories } = useMemo(() => {
    const mains = new Map();
    const subs = new Map();
    for (const { groupKey, main, sub } of paths.values()) {
      if (!main || (groupFilter !== "all" && groupKey !== groupFilter)) continue;
      if (!mains.has(main)) {
        const fallback = Object.values(categoryMap).find(entry => entry.categoryKey === main)?.categoryLabel;
        mains.set(main, getMainCategoryLabel({ lang: "tr", categoryKey: main, fallback }));
      }
      if (main === categoryFilter && sub && !subs.has(sub)) {
        subs.set(sub, getSubcategoryLabel({ lang: "tr", subcategoryKey: sub, fallback: categoryMap[sub]?.subLabel }));
      }
    }
    const byLabel = (a, b) => a[1].localeCompare(b[1], "tr");
    return { categories: [...mains].sort(byLabel), subcategories: [...subs].sort(byLabel) };
  }, [paths, groupFilter, categoryFilter]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();

    return [...items].sort(compareProductsByGroupOrder).filter((p) => {
      const path = paths.get(p.id);
      if (groupFilter !== "all" && path.groupKey !== groupFilter) return false;
      if (categoryFilter && path.main !== categoryFilter) return false;
      if (subFilter && path.sub !== subFilter) return false;
      if (statusFilter === "active" && p.active !== true) return false;
      if (statusFilter === "passive" && p.active !== false) return false;
      if (statusFilter === "web" && p.webPublished !== true) return false;
      if (statusFilter === "not_web" && p.webPublished !== false) return false;

      if (!s) return true;

      const hay = [
        p.stock_code,
        p.name,
        p.name_tr,
        p.barcode,
        p.main_category,
        p.sub_category,
        p.brand,
      ]
        .map(toStr)
        .join(" ")
        .toLowerCase();

      return hay.includes(s);
    });
  }, [items, q, statusFilter, groupFilter, paths, categoryFilter, subFilter]);

  const visibleProducts = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visibleCount;
  const canReorder = !loading && !sortBusy;
  const originalById = useMemo(() => new Map(originalItems.map(item => [item.id, item])), [originalItems]);
  const dirtyGroups = useMemo(() => new Set(items.filter(item =>
    getProductOrderValue(item) !== getProductOrderValue(originalById.get(item.id))
  ).map(getProductGroupKey)), [items, originalById]);
  const hasOrderChanges = dirtyGroups.size > 0;
  const groupPositions = useMemo(() => {
    const counts = {};
    return new Map([...items].sort(compareProductsByGroupOrder).map(item => {
      const group = getProductGroupKey(item);
      counts[group] = (counts[group] || 0) + 1;
      return [item.id, counts[group]];
    }));
  }, [items]);
  const groupCounts = useMemo(() => {
    const counts = {};
    items.forEach(item => { const key = getProductGroupKey(item); counts[key] = (counts[key] || 0) + 1; });
    return counts;
  }, [items]);

  function changeFilter(setter, value) {
    setter(value);
    setVisibleCount(PRODUCTS_PAGE_SIZE);
    setSelectedIds([]);
  }

  function moveProduct(productId, position) {
    if (!canReorder) return;
    setErr("");
    setNotice("");
    setItems(current => moveProductToPosition(current, productId, position));
  }

  function startRowDrag(event, product) {
    if (!canReorder || event.button !== 0 || event.pointerType !== "mouse" || dragCleanup.current) return;
    const group = getProductGroupKey(product);
    if (!CATALOG_GROUP_ORDER.includes(group)) return;
    const control = event.target.closest("a, button, input, label, select, textarea");
    if (control && !control.hasAttribute("data-drag-handle")) return;
    const row = event.currentTarget;
    const pointerId = event.pointerId;
    const startX = event.clientX, startY = event.clientY;
    let x = startX, y = startY, dragging = false, frame = 0, target = null, expanded = false;
    let preview;
    event.preventDefault();
    row.setPointerCapture(pointerId);

    function highlight() {
      const hit = document.elementFromPoint(x, y)?.closest("[data-product-row]");
      const next = hit?.dataset.group === group ? hit : null;
      if (next !== target) {
        target?.classList.remove("ring-2", "ring-inset", "ring-blue-500");
        target = next;
        target?.classList.add("ring-2", "ring-inset", "ring-blue-500");
      }
      if (!expanded && hasMore && row.parentElement.querySelector('[data-more="true"]')?.getBoundingClientRect().top < window.innerHeight) {
        expanded = true;
        setVisibleCount(filtered.length);
      }
    }

    function tick() {
      const edge = Math.min(90, window.innerHeight / 5);
      const speed = y < edge ? -Math.min(1, (edge - y) / edge)
        : Math.max(0, Math.min(1, (y - window.innerHeight + edge) / edge));
      if (speed) window.scrollBy({ top: Math.sign(speed) * Math.ceil(18 * Math.abs(speed)), behavior: "instant" });
      highlight();
      frame = requestAnimationFrame(tick);
    }

    function move(e) {
      if (e.pointerId !== pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (!dragging && Math.hypot(x - startX, y - startY) < 5) return;
      if (!dragging) {
        dragging = true;
        preview = document.createElement("div");
        preview.textContent = product.name_tr || product.name || product.stock_code;
        preview.className = "pointer-events-none fixed left-0 top-0 z-50 max-w-xs truncate rounded-lg bg-slate-800 px-3 py-2 text-sm text-white shadow-lg";
        document.body.appendChild(preview);
        row.classList.add("opacity-50");
        frame = requestAnimationFrame(tick);
      }
      preview.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
    }
    function wheel(e) {
      if (!dragging) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      window.scrollBy({ top: e.deltaY * unit, behavior: "instant" });
      highlight();
    }
    function cleanup() {
      cancelAnimationFrame(frame);
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", finish);
      row.removeEventListener("pointercancel", cleanup);
      row.removeEventListener("lostpointercapture", cleanup);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", cleanup);
      if (row.hasPointerCapture(pointerId)) row.releasePointerCapture(pointerId);
      preview?.remove();
      row.classList.remove("opacity-50");
      target?.classList.remove("ring-2", "ring-inset", "ring-blue-500");
      dragCleanup.current = null;
    }
    function finish(e) {
      if (e.pointerId !== pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (dragging) highlight();
      const position = dragging && target ? groupPositions.get(target.dataset.productRow) : null;
      cleanup();
      if (position) moveProduct(product.id, position);
    }
    function key(e) { if (e.key === "Escape") cleanup(); }
    dragCleanup.current = cleanup;
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", finish);
    row.addEventListener("pointercancel", cleanup);
    row.addEventListener("lostpointercapture", cleanup);
    window.addEventListener("wheel", wheel, { capture: true, passive: false });
    window.addEventListener("keydown", key);
    window.addEventListener("blur", cleanup);
  }

  function cancelOrderChanges() {
    setItems(current => current.map(item => ({ ...item, sortOrder: originalById.get(item.id)?.sortOrder }))
      .sort(compareProductsByGroupOrder));
    setErr("");
    setNotice("");
  }

  async function saveOrderChanges() {
    setSortBusy(true);
    setErr("");
    setNotice("");
    try {
      const groups = [...dirtyGroups].map(key => ({ key, products: items
        .filter(item => getProductGroupKey(item) === key).sort(compareProductsByGroupOrder)
        .map(item => ({ id: item.id, expectedSortOrder: getProductOrderValue(originalById.get(item.id)) })) }));
      const result = await saveProductGroupOrder(groups);
      setOriginalItems(items);
      setNotice(result.cacheRevalidated
        ? "Sıralama kaydedildi. Ürün ve kategori listeleri güncellendi."
        : "Sıralama kaydedildi; kategori sayfası önbelleği yenilenemedi. Önbellek süresi dolunca yeni sıra görünecek.");
    } catch (error) {
      setErr(error?.message || "Sıralama kaydedilemedi. Değişiklikler ekranda korunuyor.");
    } finally {
      setSortBusy(false);
    }
  }

  const visibleIds = useMemo(() => filtered.slice(0, visibleCount).map((item) => item.id).filter(Boolean), [filtered, visibleCount]);
  const selectedCount = selectedIds.length;
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  function toggleSelected(productId) {
    setSelectedIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    );
  }

  function toggleSelectAllVisible() {
    setSelectedIds((current) => {
      if (allVisibleSelected) {
        return current.filter((id) => !visibleIds.includes(id));
      }

      return Array.from(new Set([...current, ...visibleIds]));
    });
  }

  function patchItems(ids, patch) {
    const idSet = new Set(ids);
    setItems((current) =>
      current.map((item) => (idSet.has(item.id) ? { ...item, ...patch } : item))
    );
  }

  async function refreshStats() {
    try {
      setStats(await getProductsAdminStats());
    } catch (error) {
      console.error("Ürün sayaçları yenilenemedi:", error);
    }
  }

  async function handleSingleToggle(productId, field, value) {
    setErr("");
    setNotice("");
    setBusyMap((current) => ({ ...current, [productId]: true }));

    try {
      const result = await updateProductFlags(productId, { [field]: value });
      patchItems([productId], { [field]: field === "whatsappPublished" ? result.published : value });
      await refreshStats();
      setNotice(field === "whatsappPublished" ? (result.status === "pending" ? `Ürün işlem sırasında değişti; WhatsApp yeniden senkronizasyonu gerekiyor: ${productId}` : `WhatsApp senkronizasyonu tamamlandı: ${productId}`) : `Ürün güncellendi: ${productId}`);
    } catch (e) {
      if (typeof e.whatsappPublished === "boolean") patchItems([productId], { whatsappPublished: e.whatsappPublished });
      setErr(e?.message || "Ürün durumu güncellenemedi.");
    } finally {
      setBusyMap((current) => {
        const next = { ...current };
        delete next[productId];
        return next;
      });
    }
  }

  async function handleBulkToggle(field, value) {
    if (!selectedIds.length) return;

    setErr("");
    setNotice("");
    setBulkBusy(true);

    try {
      const updatedIds = await updateProductsFlags(selectedIds, { [field]: value });
      patchItems(updatedIds, { [field]: value });
      await refreshStats();
      setNotice(`${updatedIds.length} ürün güncellendi.`);
    } catch (e) {
      setErr(e?.message || "Toplu güncelleme başarısız.");
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => router.back()}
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

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Urunler</h1>

        <Link
          href="/satissitok/admin/products/new"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-black text-white hover:bg-gray-900"
        >
          <PlusCircle className="w-4 h-4" />
          Yeni Urun
        </Link>
      </div>

      <div className="flex items-center gap-2 border rounded-lg px-3 py-2">
        <Search className="w-4 h-4 text-gray-500" />
        <input
          value={q}
          disabled={hasOrderChanges || sortBusy}
          onChange={(e) => changeFilter(setQ, e.target.value)}
          placeholder="Ara: stok kodu, isim, barkod, kategori..."
          className="w-full outline-none text-sm"
        />
      </div>

      {err ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div> : null}

      {notice ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div> : null}

      {!loading ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <SummaryCard label="Toplam" value={stats?.total ?? "…"} tone="slate" />
            <SummaryCard label="Aktif" value={stats?.active ?? "…"} tone="green" />
            <SummaryCard label="Pasif" value={stats?.passive ?? "…"} tone="red" />
            <SummaryCard label="Webde" value={stats?.web ?? "…"} tone="blue" />
            <SummaryCard label="Webde Degil" value={stats?.notWeb ?? "…"} tone="amber" />
            <SummaryCard label="Yuklenen" value={items.length} tone="slate" />
          </div>

          <div className="flex flex-wrap gap-2" aria-label="Ürün grubu">
            {GROUP_FILTERS.map(filter => (
              <button key={filter.key} type="button" aria-pressed={groupFilter === filter.key}
                disabled={hasOrderChanges || sortBusy}
                onClick={() => {
                  if (filter.key === groupFilter) return;
                  setCategoryFilter("");
                  setSubFilter("");
                  changeFilter(setGroupFilter, filter.key);
                }}
                className={`rounded-full border px-4 py-2 text-sm font-semibold disabled:opacity-50 ${groupFilter === filter.key ? "bg-[#1d3246] text-white" : "bg-white text-gray-700"}`}>
                {filter.label} ({filter.key === "all" ? items.length : groupCounts[filter.key] || 0})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="grid gap-1 text-sm">Kategori
              <select aria-label="Kategori" className="rounded-lg border bg-white px-3 py-2"
                value={categoryFilter} disabled={hasOrderChanges || sortBusy}
                onChange={event => { setSubFilter(""); changeFilter(setCategoryFilter, event.target.value); }}>
                <option value="">Tüm kategoriler</option>
                {categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {subcategories.length > 0 && <label className="grid gap-1 text-sm">Alt kategori
              <select aria-label="Alt kategori" className="rounded-lg border bg-white px-3 py-2"
                value={subFilter} disabled={hasOrderChanges || sortBusy}
                onChange={event => changeFilter(setSubFilter, event.target.value)}>
                <option value="">Tüm alt kategoriler</option>
                {subcategories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>}
          </div>
          <div className="rounded-xl border bg-slate-50 p-4 text-sm text-slate-700">
            <p>Ekipman → Paslanmaz → Teşhir ve Servis → Kurumsal. Her grup kendi içinde sortOrder küçükten büyüğe sıralanır.</p>
            <p className="mt-1">Satırı tutup taşıyın. Listeyi fare tekerleğiyle veya imleci ekranın üst ya da alt kenarına yaklaştırarak kaydırın. Okları ve konum numarasını da kullanabilirsiniz. Taşınan grubun sortOrder değerleri 1’den başlayarak güncellenir.</p>
            {(categoryFilter || q.trim() || statusFilter !== "all") && <p className="mt-1">Konum numarası, filtrede görünmeyen ürünler dahil, ürünün kendi grubundaki sırasıdır.</p>}
            {hasOrderChanges && <p role="status" className="mt-2 font-semibold text-amber-800">Kaydedilmemiş sıralama değişiklikleri var.</p>}
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={saveOrderChanges} disabled={!hasOrderChanges || sortBusy || bulkBusy || Object.keys(busyMap).length > 0}
                className="rounded-lg bg-[#1d3246] px-4 py-2 font-semibold text-white disabled:opacity-50">
                {sortBusy ? "Kaydediliyor…" : "Sıralamayı kaydet"}
              </button>
              <button type="button" onClick={cancelOrderChanges} disabled={!hasOrderChanges || sortBusy}
                className="rounded-lg border bg-white px-4 py-2 disabled:opacity-50">Vazgeç</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((filter) => {
              const active = statusFilter === filter.key;

              return (
                <button
                  key={filter.key}
                  type="button"
                  disabled={hasOrderChanges || sortBusy}
                  onClick={() => changeFilter(setStatusFilter, filter.key)}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                    active
                      ? "border-[#1d3246] bg-[#1d3246] text-white"
                      : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="text-sm text-gray-700">
                <span className="font-semibold">{selectedCount}</span> ürün seçili
                {visibleIds.length ? ` • görünür listede ${visibleIds.length} ürün var` : ""}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  {allVisibleSelected ? "Görünür seçimleri kaldır" : "Görünür listedekileri seç"}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  disabled={!selectedCount || bulkBusy || sortBusy}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Seçimi temizle
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkToggle("active", true)}
                  disabled={!selectedCount || bulkBusy || sortBusy}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Seçiliyi aktif yap
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkToggle("active", false)}
                  disabled={!selectedCount || bulkBusy || sortBusy}
                  className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Seçiliyi pasif yap
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkToggle("webPublished", true)}
                  disabled={!selectedCount || bulkBusy || sortBusy}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Seçiliyi webe al
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkToggle("webPublished", false)}
                  disabled={!selectedCount || bulkBusy || sortBusy}
                  className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  Seçiliyi webden kaldır
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {loading ? (
        <div className="text-sm text-gray-600">Yukleniyor...</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border"><div className="min-w-[1100px]">
          <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] bg-gray-50 text-xs font-semibold text-gray-700 px-3 py-2">
            <div className="col-span-1 flex items-center gap-2">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                aria-label="Gorunur listedeki urunleri sec"
              />
              <span>Sec</span>
            </div>
            <div className="col-span-2">Grup içi konum / sortOrder</div>
            <div className="col-span-1">Foto</div>
            <div className="col-span-2">Stok Kodu</div>
            <div className="col-span-3">Urun</div>
            <div className="col-span-2">Kategori</div>
            <div className="col-span-1 text-center">Web</div>
            <div className="col-span-1 text-center">WhatsApp</div>
            <div className="col-span-1 text-center">Aktif</div>
            <div className="col-span-1 text-right">Fiyat</div>
          </div>

          {visibleProducts.map((p) => (
            <div
              key={p.id}
              data-product-row={p.id} data-group={getProductGroupKey(p)}
              data-more={hasMore && p.id === visibleProducts.at(-1)?.id}
              onPointerDown={event => startRowDrag(event, p)}
              onDragStart={event => event.preventDefault()}
              className="grid grid-cols-[repeat(15,minmax(0,1fr))] items-center gap-2 border-t px-3 py-2 text-sm hover:bg-gray-50"
            >
              <div className="col-span-1">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(p.id)}
                  onChange={() => toggleSelected(p.id)}
                  aria-label={`${toStr(p.stock_code)} urununu sec`}
                />
              </div>

              <div className="col-span-2 flex items-center gap-1">
                <button type="button" data-drag-handle
                  disabled={!canReorder || !CATALOG_GROUP_ORDER.includes(getProductGroupKey(p))} aria-label={`${p.stock_code} ürününü sürükle`}
                  className="cursor-grab p-1 disabled:cursor-default disabled:opacity-30"><GripVertical size={16} /></button>
                <div>
                  <input key={`${p.id}-${groupPositions.get(p.id)}-${p.sortOrder}`} type="number" min="1" max={groupCounts[getProductGroupKey(p)]} step="1"
                    defaultValue={groupPositions.get(p.id)} disabled={!canReorder || !CATALOG_GROUP_ORDER.includes(getProductGroupKey(p))}
                    aria-label={`${p.stock_code} grup içi konumu`}
                    onBlur={event => {
                      const value = Number(event.target.value);
                      if (event.target.value && Number.isInteger(value)) moveProduct(p.id, value);
                      event.target.value = String(groupPositions.get(p.id));
                    }}
                    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") { event.currentTarget.value = String(groupPositions.get(p.id)); event.currentTarget.blur(); } }}
                    className="w-16 rounded border px-1 py-1 disabled:bg-gray-100" />
                  <div className="text-[10px] text-gray-500">sortOrder: {p.sortOrder ?? "—"}</div>
                </div>
                <div className="flex flex-col">
                  <button type="button" aria-label={`${p.stock_code} yukarı taşı`} disabled={!canReorder || groupPositions.get(p.id) === 1 || !CATALOG_GROUP_ORDER.includes(getProductGroupKey(p))}
                    onClick={() => moveProduct(p.id, groupPositions.get(p.id) - 1)} className="p-1 disabled:opacity-20"><ArrowUp size={13} /></button>
                  <button type="button" aria-label={`${p.stock_code} aşağı taşı`} disabled={!canReorder || groupPositions.get(p.id) === groupCounts[getProductGroupKey(p)] || !CATALOG_GROUP_ORDER.includes(getProductGroupKey(p))}
                    onClick={() => moveProduct(p.id, groupPositions.get(p.id) + 1)} className="p-1 disabled:opacity-20"><ArrowDown size={13} /></button>
                </div>
              </div>
              <div className="col-span-1">
                <ProductThumb product={p} alt={toStr(p.name) || toStr(p.name_tr) || "Urun"} />
              </div>

              <div className="col-span-2 font-mono">{toStr(p.stock_code)}</div>

              <div className="col-span-3">
                <Link
                  href={`/satissitok/admin/products/${p.id}`}
                  className="font-medium text-gray-900 hover:underline"
                >
                  {toStr(p.name)}
                </Link>
                <div className="text-xs text-gray-500">{toStr(p.name_tr)}</div>
              </div>

              <div className="col-span-2 text-xs text-gray-700">
                <div className="font-semibold">{GROUP_LABELS[getProductGroupKey(p)] || "Grup belirtilmemiş"}</div>
                {toStr(p.main_category)}
                <div className="text-gray-500">{toStr(p.sub_category)}</div>
              </div>

              <div className="col-span-1 flex justify-center">
                <label className="inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={p.webPublished === true}
                    disabled={busyMap[p.id] || bulkBusy || sortBusy}
                    onChange={(e) => handleSingleToggle(p.id, "webPublished", e.target.checked)}
                    aria-label={`${toStr(p.stock_code)} web durumu`}
                  />
                </label>
              </div>

              <div className="col-span-1 flex flex-col items-center gap-1">
                <input type="checkbox" className="h-4 w-4" checked={p.whatsappPublished === true}
                  disabled={busyMap[p.id] || bulkBusy || sortBusy}
                  onChange={(e) => handleSingleToggle(p.id, "whatsappPublished", e.target.checked)}
                  title="WhatsApp yayın tercihi; başarısız işlemler Yenile ile tekrar denenebilir" aria-label={`${toStr(p.stock_code)} WhatsApp yayın tercihi`} />
                <button type="button" className="text-xs text-blue-700 underline"
                  disabled={busyMap[p.id] || bulkBusy || sortBusy}
                  onClick={() => handleSingleToggle(p.id, "whatsappPublished", p.whatsappPublished === true)}>Yenile</button>
                {p.whatsappPublished === true && p.webPublished !== true && <span className="text-xs text-amber-700">Web linki kapalı</span>}
              </div>

              <div className="col-span-1 flex justify-center">
                <label className="inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={p.active === true}
                    disabled={busyMap[p.id] || bulkBusy || sortBusy}
                    onChange={(e) => handleSingleToggle(p.id, "active", e.target.checked)}
                    aria-label={`${toStr(p.stock_code)} aktif durumu`}
                  />
                </label>
              </div>

              <div className="col-span-1 text-right font-medium">
                {Number(p.price || 0).toLocaleString("tr-TR")}
              </div>
            </div>
          ))}

          {hasMore ? (
            <div className="flex justify-center border-t bg-gray-50 px-4 py-4">
              <button
                type="button"
                onClick={() => setVisibleCount(count => count + PRODUCTS_PAGE_SIZE)}
                className="rounded-lg border border-gray-300 bg-white px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                {`${PRODUCTS_PAGE_SIZE} ürün daha göster`}
              </button>
            </div>
          ) : null}
          {!filtered.length && <p className="p-6 text-center text-sm text-gray-500">Bu filtrelere uygun ürün bulunamadı.</p>}
        </div></div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 bg-slate-50 text-slate-800",
    green: "border-emerald-200 bg-emerald-50 text-emerald-800",
    red: "border-rose-200 bg-rose-50 text-rose-800",
    blue: "border-blue-200 bg-blue-50 text-blue-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
  };

  return (
    <div className={`rounded-xl border p-4 ${tones[tone] || tones.slate}`}>
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">
        {label}
      </div>
      <div className="mt-2 text-2xl font-bold">{value}</div>
    </div>
  );
}
