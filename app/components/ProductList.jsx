// app/components/ProductList.jsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { getFirestore, collection, getDocs, query, where } from "firebase/firestore";
import Link from "next/link";

import { app } from "../../firebase";
import ProductCard from "./ProductCard";
import { groupProductFamilies } from "../lib/catalog/productFamilies";
import { getEquipmentProductCategory } from "../lib/catalog/equipmentCatalog.js";
import { getInstitutionalProductCategory } from "../lib/catalog/institutionalCatalog.js";
import { useLang } from "../context/LanguageContext";
import {
  getGroupLabel,
  getMainCategoryLabel,
  getSubcategoryLabel,
  normalizeCatalogGroupKey,
  resolveProductCategoryKeys,
} from "../lib/catalog/catalogLabels";
import { compareProductsByCategoryOrder, compareProductsByGroupOrder } from "../lib/catalog/productSort";
import { canonicalCatalogKey } from "../lib/catalog/catalogKeys";

export default function ProductList({
  filterSubCategory: rawSubCategory,
  filterMainCategory: rawMainCategory,
  filterGroup,
  searchQuery,
  sortMode = "default",
}) {
  const filterSubCategory = canonicalCatalogKey("sub", rawSubCategory);
  const filterMainCategory = canonicalCatalogKey("main", rawMainCategory);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const db = getFirestore(app);
  const { t, lang } = useLang();
  const normalizedFilterGroup = normalizeCatalogGroupKey(filterGroup);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);

      try {
        const q = query(
          collection(db, "products"),
          where("active", "==", true),
          where("webPublished", "==", true)
        );

        const snap = await getDocs(q);
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        const nextProducts = list.filter(product => {
          const resolved = resolveProductCategoryKeys(product);
          if (normalizedFilterGroup && resolved.groupKey !== normalizedFilterGroup) return false;
          if (filterSubCategory && resolved.subcategoryKey !== filterSubCategory) return false;
          if (!filterMainCategory) return true;
          const categoryKey = resolved.groupKey === "equipment" ? getEquipmentProductCategory(product)
            : resolved.groupKey === "institutional" ? getInstitutionalProductCategory(product)
              : resolved.categoryKey;
          return categoryKey === filterMainCategory;
        });

        setProducts(nextProducts.sort(filterMainCategory || filterSubCategory
          ? compareProductsByCategoryOrder : compareProductsByGroupOrder));
      } catch (err) {
        console.error("[ProductList] Urunler yuklenirken hata:", err);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [db, filterSubCategory, filterMainCategory, normalizedFilterGroup]);

  const filtered = useMemo(() => {
    const q = String(searchQuery || "").trim().toLowerCase();
    const cards = groupProductFamilies(products.filter((p) => {
      if (!q) return true;
      const hay = [
        p.name_tr,
        p.name_ru,
        p.name_kz,
        p.name_en,
        p.name,
        p.brand,
        p.brandName,
        p.manufacturer,
        p.vendor,
        p.code,
        p.stock_code,
        p.sku,
        p.manufacturerCode,
        p.id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return hay.includes(q);
    }));
    if (sortMode === "price_asc") cards.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    if (sortMode === "price_desc") cards.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    if (sortMode === "name_asc") cards.sort((a, b) => String(a[`name_${lang}`] || a.name || "")
      .localeCompare(String(b[`name_${lang}`] || b.name || ""), lang === "kz" ? "kk" : lang));
    return cards;
  }, [products, searchQuery, sortMode, lang]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-20 text-center sm:px-6 lg:px-8">
        {t("categoryGrid.loading")}
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-gray-100 bg-gray-50/50">
        <div className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6 lg:px-8">
          <nav className="flex items-center space-x-2 text-sm">
            <Link href="/" className="text-gray-500 hover:text-gray-900">
              {t("categories.breadcrumb.home")}
            </Link>

            <span className="text-gray-300">/</span>

            <Link href="/catalog" className="text-gray-500 hover:text-gray-900">
              {t("breadcrumb.categories") || t("menu.products") || "Kategoriler"}
            </Link>

            {normalizedFilterGroup && (
              <>
                <span className="text-gray-300">/</span>
                <span className="text-gray-900 font-medium">
                  {getGroupLabel({
                    t,
                    lang,
                    groupKey: normalizedFilterGroup,
                    fallback: normalizedFilterGroup,
                  })}
                </span>
              </>
            )}

            {filterMainCategory && (
              <>
                <span className="text-gray-300">/</span>
                <span className="text-gray-900 font-medium">
                  {getMainCategoryLabel({
                    t,
                    lang,
                    categoryKey: filterMainCategory,
                    fallback: filterMainCategory,
                  })}
                </span>
              </>
            )}

            {filterSubCategory && (
              <>
                <span className="text-gray-300">/</span>
                <span className="text-gray-900 font-medium">
                  {getSubcategoryLabel({
                    t,
                    lang,
                    subcategoryKey: filterSubCategory,
                    fallback: filterSubCategory,
                  })}
                </span>
              </>
            )}
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold mb-6">
          {filterSubCategory
            ? getSubcategoryLabel({
                t,
                lang,
                subcategoryKey: filterSubCategory,
                fallback: filterSubCategory,
              })
            : filterMainCategory
              ? `${t("products.allPrefix") || "Tum"} ${getMainCategoryLabel({
                  t,
                  lang,
                  categoryKey: filterMainCategory,
                  fallback: filterMainCategory,
                })}`
              : t("products.allProducts")}
        </h1>

        {filtered.length === 0 ? (
          <div>{t("categoryGrid.noProducts")}</div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-3 2xl:grid-cols-4 2xl:gap-8">
            {filtered.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
