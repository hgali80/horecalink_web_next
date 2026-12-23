//app/components/CatalogListingClient.jsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";

import ProductCard from "./ProductCard";
import { groupProductFamilies } from "../lib/catalog/productFamilies";
import ProductionCatalogBanner from './production/ProductionCatalogBanner';
import PackagingFamilyFilters from "./production/PackagingFamilyFilters";
import { packagingFamilies } from "../lib/production";
import { getPlasticPackagingFamily, plasticPackagingCategory } from "../lib/catalog/institutionalCatalog";
import { buildCatalogTree } from "../lib/catalog/categoryTree";
import { getCatalogLabels } from "../lib/catalog/categoryLabels";
import { getCatalogSeoContent } from "../lib/catalog/catalogSeoContent";
import { getCatalogProducts } from "../lib/firestore/products";
import {LineCards} from "./ServingLines";
import {series} from "../lib/catalog/display";
import { useLang } from "../context/LanguageContext";
import { getSubcategoryLabel, normalizeCatalogGroupKey } from "../lib/catalog/catalogLabels";
import { compareProductsByCategoryOrder } from "../lib/catalog/productSort";
import { equipmentFacetLabels, getEquipmentFacetKeys, getEquipmentFacetValues, getEquipmentProductType, matchesEquipmentProductType } from "../lib/catalog/equipmentCatalog.js";
import { normalizeCatalogPath } from "../lib/catalog/catalogKeys";

const PAGE_SIZE = 12;

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .trim();
}

function getSearchBlob(product) {
  return normalizeText(
    [
      product?.name,
      product?.name_tr,
      product?.description,
      product?.shortDescription,
      product?.manufacturerCode,
      product?.sku,
      product?.brand,
      Array.isArray(product?.tags) ? product.tags.join(" ") : "",
      product?.searchText,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function getBrandValue(product) {
  return String(product?.brand || "").trim() || "__no_brand__";
}

function sortFilteredProducts(products, sortValue) {
  const list = [...products];

  if (sortValue === "price_asc") {
    return list.sort((a, b) => Number(a?.price || 0) - Number(b?.price || 0));
  }

  if (sortValue === "price_desc") {
    return list.sort((a, b) => Number(b?.price || 0) - Number(a?.price || 0));
  }

  if (sortValue === "name_asc") {
    return list.sort((a, b) =>
      String(a?.name || a?.name_tr || "").localeCompare(
        String(b?.name || b?.name_tr || ""),
        "ru"
      )
    );
  }

  return list.sort((a, b) => {
    return compareProductsByCategoryOrder(a, b);
  });
}

function getCategoryHref(groupKey, categoryKey) {
  return `/catalog/${groupKey}/${categoryKey}`;
}

function getGroupHref(groupKey) {
  return `/catalog/${groupKey}`;
}

function serializeSearchParams(searchParams = {}) {
  const params = new URLSearchParams();

  Object.entries(searchParams).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, item));
    } else if (value !== undefined && value !== null) {
      params.set(key, value);
    }
  });

  return params.toString();
}

export default function CatalogListingClient({
  group: rawGroup,
  category: rawCategory = null,
  subcategory: rawSubcategory = null,
  initialProducts = null,
  initialSearchParams = {},
}) {
  const { group, category, subcategory } = normalizeCatalogPath({
    group: rawGroup, category: rawCategory, subcategory: rawSubcategory,
  });
  const router = useRouter();
  const pathname = usePathname();
  const { t, lang } = useLang();

  const initialQueryString = useMemo(
    () => serializeSearchParams(initialSearchParams),
    [initialSearchParams]
  );
  const [queryString, setQueryString] = useState(initialQueryString);
  const searchParams = useMemo(() => new URLSearchParams(queryString), [queryString]);

  useEffect(() => {
    setQueryString(initialQueryString);
  }, [initialQueryString]);

  const [clientProducts, setClientProducts] = useState(null);
  const products = useMemo(
    () => (Array.isArray(initialProducts) ? initialProducts : clientProducts || []),
    [clientProducts, initialProducts]
  );
  const loading = !Array.isArray(initialProducts) && clientProducts === null;
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const normalizedGroup = useMemo(() => normalizeCatalogGroupKey(group), [group]);
  const showExamples = normalizedGroup==='display-service' && (!category || category==='serving-lines') && (!subcategory || series.includes(subcategory));
  const tree = useMemo(() => buildCatalogTree({ t, lang }), [lang, t]);
  const labels = useMemo(
    () => getCatalogLabels({ group: normalizedGroup, category, subcategory, t, lang }),
    [category, lang, normalizedGroup, subcategory, t]
  );
  const seoContent = useMemo(
    () => getCatalogSeoContent({ lang, labels, category, subcategory }),
    [lang, labels, category, subcategory]
  );

  const searchValue = searchParams.get("q") || "";
  const sortValue = searchParams.get("sort") || "sort_order";
  const brandValue = searchParams.get("brand") || "";
  const packagingCatalog = normalizedGroup === "institutional" && category === plasticPackagingCategory;
  const family = packagingCatalog ? packagingFamilies.find(({ slug }) => slug === searchParams.get("family")) : undefined;
  const equipmentCatalog = normalizedGroup === "equipment" && Boolean(category);
  const itemType = equipmentCatalog ? searchParams.get("type") || "" : "";
  const facets = useMemo(() => equipmentCatalog ? getEquipmentFacetKeys(category).map(key => ({
    key, selected: searchParams.get(key) || "",
  })) : [], [category, equipmentCatalog, searchParams]);
  const equipmentTypes = useMemo(() => equipmentCatalog
    ? [...new Set(products.map(getEquipmentProductType).filter(Boolean))].map(key => ({
        key, label: key === "sand-coffee-machines"
          ? ({ tr: "Kumda Kahve Makineleri", ru: "Аппараты для кофе на песке", kz: "Құмда кофе дайындау аппараттары", en: "Sand Coffee Machines" }[lang])
          : getSubcategoryLabel({ t, lang, subcategoryKey: key }),
      })).sort((a, b) => a.label.localeCompare(b.label))
    : [], [equipmentCatalog, lang, products, t]);
  const equipmentFacets = useMemo(() => {
    if (!equipmentCatalog) return [];
    const candidates = products.filter(product => !itemType || matchesEquipmentProductType(product, itemType));
    return facets.map(facet => ({ ...facet, options: [...new Set(candidates.flatMap(product => getEquipmentFacetValues(product, facet.key)))].sort() }))
      .filter(facet => facet.selected || facet.options.length > 1);
  }, [equipmentCatalog, facets, itemType, products]);
  const pageValue = Number(searchParams.get("page") || 1);

  useEffect(() => {
    if (Array.isArray(initialProducts)) return;

    let cancelled = false;

    async function load() {
      try {
        const items = await getCatalogProducts({
          groupKey: normalizedGroup,
          categoryKey: category || null,
          subcategoryKey: subcategory || null,
        });

        if (!cancelled) {
          setClientProducts(items);
        }
      } catch (error) {
        console.error("Catalog load error:", error);
        if (!cancelled) {
          setClientProducts([]);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [category, initialProducts, normalizedGroup, subcategory]);

  const availableBrands = useMemo(
    () => [...new Set(products.map(getBrandValue))]
      .map(value => ({ value, label: value === "__no_brand__" ? t("filters.otherBrand") : value }))
      .sort((a, b) => a.label.localeCompare(b.label, "ru")),
    [products, t]
  );

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeText(searchValue);

    const next = products.filter((product) => {
      if (itemType && !matchesEquipmentProductType(product, itemType)) return false;
      if (facets.some(({ key, selected }) => selected && !getEquipmentFacetValues(product, key).includes(selected))) return false;
      if (family && getPlasticPackagingFamily(product) !== family.slug) return false;
      if (brandValue && getBrandValue(product) !== brandValue) return false;
      if (normalizedQuery && !getSearchBlob(product).includes(normalizedQuery)) return false;
      return true;
    });

    return groupProductFamilies(sortFilteredProducts(next, sortValue));
  }, [brandValue, facets, family, itemType, products, searchValue, sortValue]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, pageValue), totalPages);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredProducts]);

  function updateParams(nextParams) {
    const params = new URLSearchParams(searchParams.toString());

    Object.entries(nextParams).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });

    if (!Object.prototype.hasOwnProperty.call(nextParams, "page")) {
      params.set("page", "1");
    }

    const queryString = params.toString();
    setQueryString(queryString);
    router.replace(queryString ? `${pathname}?${queryString}` : pathname);
  }

  const pageTitle = subcategory
    ? labels.subcategoryLabel
    : category
      ? labels.categoryLabel
      : labels.groupLabel;

  const pageDescription = seoContent.intro;

  const sidebar = (
    <div className="space-y-6">
      <div className="rounded-[28px] bg-[#f2f4f6] p-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[32px] font-extrabold tracking-[-0.04em] text-[#12263a]">
              {t("breadcrumb.categories")}
            </h2>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
              {t("catalog.hierarchy")}
            </p>
          </div>

          <button
            onClick={() => router.replace(pathname)}
            className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#1d3246]"
          >
            {t("filters.reset") || "Reset"}
          </button>
        </div>

        <div className="mt-6 space-y-4">
          {tree.map((groupItem) => {
            const isCurrentGroup = groupItem.key === normalizedGroup;
            const groupHref = getGroupHref(groupItem.key);

            return (
              <details key={groupItem.key} open={isCurrentGroup} className="rounded-[22px] bg-white px-4 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                  <Link
                    href={groupHref}
                    className={`flex flex-1 items-center gap-3 py-1 text-[15px] font-extrabold ${
                      isCurrentGroup ? "text-[#12263a]" : "text-slate-600"
                    }`}
                  >
                    <span
                      className={`h-3 w-3 rounded-full ${
                        isCurrentGroup ? "bg-[#1d3246]" : "bg-slate-300"
                      }`}
                    />
                    {groupItem.label}
                  </Link>

                  <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                </summary>

                <div className="mt-4 space-y-3">
                  {groupItem.categories.map((categoryItem) => {
                    const categorySelected =
                      groupItem.key === normalizedGroup && categoryItem.key === category;
                    const categoryHref = getCategoryHref(groupItem.key, categoryItem.key);

                    return (
                      <details
                        key={`${groupItem.key}-${categoryItem.key}`}
                        open={categorySelected}
                        className="rounded-[18px] bg-[#f8f9fb] px-3 py-3"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                          <Link
                            href={categoryHref}
                            className={`flex-1 py-1 text-[14px] font-bold ${
                              categorySelected ? "text-[#12263a]" : "text-slate-600"
                            }`}
                          >
                            {categoryItem.label}
                          </Link>

                          <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                        </summary>

                        <div className="mt-3 space-y-1">
                          {categoryItem.subcategories.map((subItem) => {
                            const active =
                              groupItem.key === normalizedGroup &&
                              categoryItem.key === category &&
                              subItem.key === subcategory;

                            return (
                              <Link
                                key={`${groupItem.key}-${categoryItem.key}-${subItem.key}`}
                                href={`/catalog/${groupItem.key}/${categoryItem.key}/${subItem.key}`}
                                className={`flex items-start gap-2 rounded-xl px-2 py-2 text-[13px] leading-5 transition ${
                                  active
                                    ? "bg-white font-semibold text-[#12263a]"
                                    : "text-slate-500 hover:bg-white hover:text-[#1d3246]"
                                }`}
                              >
                                <span
                                  className={`mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full ${
                                    active ? "bg-[#1d3246]" : "bg-slate-300"
                                  }`}
                                />
                                <span>{subItem.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      </div>

      <details className="group/brands rounded-[28px] bg-[#f2f4f6] p-6">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md text-[12px] font-extrabold uppercase tracking-[0.18em] text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d3246] [&::-webkit-details-marker]:hidden">
          <span>
            {t("filters.brand") || "Brand"}
            {brandValue ? (
              <span className="mt-1 block text-sm font-semibold normal-case tracking-normal text-[#12263a]">
                {availableBrands.find(brand => brand.value === brandValue)?.label || brandValue}
              </span>
            ) : null}
          </span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open/brands:rotate-180" />
        </summary>

        <div className="mt-4 space-y-2">
          <button
            onClick={() => updateParams({ brand: "", page: 1 })}
            className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${
              !brandValue ? "bg-white text-[#12263a] shadow-sm" : "bg-white/60 text-slate-600 hover:bg-white"
            }`}
          >
            <span>{t("filters.all") || "All"}</span>
            {!brandValue ? <CheckCircle2 className="h-4 w-4 text-[#1d3246]" /> : null}
          </button>

          {availableBrands.map((brand) => (
            <button
              key={brand.value}
              onClick={() => updateParams({ brand: brand.value, page: 1 })}
              className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${
                brandValue === brand.value
                  ? "bg-white text-[#12263a] shadow-sm"
                  : "bg-white/60 text-slate-600 hover:bg-white"
              }`}
            >
              <span>{brand.label}</span>
              {brandValue === brand.value ? <CheckCircle2 className="h-4 w-4 text-[#1d3246]" /> : null}
            </button>
          ))}
        </div>
      </details>
    </div>
  );

  return (
    <section className="bg-[#f7f8fa] pb-20 pt-10">
      <div className="mx-auto w-full max-w-[1600px] px-4 md:px-6 xl:px-8">
        <div className="mb-6 flex items-center gap-2 text-[13px] text-slate-500">
          <Link href="/" className="hover:text-[#1d3246]">
            {t("breadcrumb.home")}
          </Link>

          <ChevronRight className="h-4 w-4" />
          {category ? (
            <Link href={`/catalog/${normalizedGroup}`} className="hover:text-[#1d3246]">
              {labels.groupLabel}
            </Link>
          ) : (
            <span className="text-[#12263a]">{labels.groupLabel}</span>
          )}

          {category ? (
            <>
              <ChevronRight className="h-4 w-4" />
              {subcategory ? (
                <Link href={`/catalog/${normalizedGroup}/${category}`} className="hover:text-[#1d3246]">
                  {labels.categoryLabel}
                </Link>
              ) : (
                <span className="text-[#12263a]">{labels.categoryLabel}</span>
              )}
            </>
          ) : null}

          {subcategory ? (
            <>
              <ChevronRight className="h-4 w-4" />
              <span className="text-[#12263a]">{labels.subcategoryLabel}</span>
            </>
          ) : null}
        </div>

        {normalizedGroup==='display-service' && <LineCards lang={lang} category={category} sub={subcategory}/>}
        <div hidden={showExamples && !products.length} className="mb-8 rounded-[32px] bg-white p-6 shadow-[0_20px_60px_rgba(29,50,70,0.06)] md:p-8">
          <ProductionCatalogBanner group={normalizedGroup} category={category} />
            {packagingCatalog && <PackagingFamilyFilters
              family={family}
              onSelect={(slug) => updateParams({ family: slug, brand: null })}
            />}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-[12px] font-extrabold uppercase tracking-[0.18em] text-slate-400">
                {t("catalog.eyebrow")}
              </div>
              {!showExamples && <h1 className="mt-3 text-[40px] font-extrabold tracking-[-0.05em] text-[#12263a] md:text-[52px]">
                {pageTitle}
              </h1>}
              <p className="mt-3 max-w-[760px] text-[15px] leading-7 text-slate-500">{pageDescription}</p>
            </div>

            <button
              onClick={() => setMobileFilterOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#1d3246] lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
              {t("filters.title") || "Filters"}
            </button>
          </div>

          {normalizedGroup === "equipment" && !category && (
            <nav aria-label={labels.groupLabel} className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3">
              {tree.find(groupItem => groupItem.key === normalizedGroup)?.categories.map(categoryItem => (
                <Link key={categoryItem.key} href={getCategoryHref(normalizedGroup, categoryItem.key)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-semibold text-slate-700 hover:border-slate-400">
                  {categoryItem.label}
                </Link>
              ))}
            </nav>
          )}
          {equipmentTypes.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {[{ key: "", label: t("filters.all") || "All" }, ...equipmentTypes].map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={itemType === key}
                  onClick={() => updateParams({ ...Object.fromEntries(facets.map(({ key: facet }) => [facet, null])), type: key })}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold ${itemType === key ? "border-[#1d3246] bg-[#1d3246] text-white" : "border-slate-200 bg-white text-slate-700"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {equipmentFacets.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3">
              {equipmentFacets.map(({ key, options, selected }) => {
                const label = equipmentFacetLabels[key][lang] || equipmentFacetLabels[key].en;
                return (
                  <select key={key} aria-label={label} value={selected}
                    onChange={event => updateParams({ [key]: event.target.value })}
                    className="max-w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                    <option value="">{label}</option>
                    {selected && !options.includes(selected) && <option value={selected}>{selected}</option>}
                    {options.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                );
              })}
            </div>
          )}
          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px_180px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchValue}
                onChange={(event) => updateParams({ q: event.target.value, page: 1 })}
                placeholder={t("filters.searchPlaceholder") || "Search by product, brand or code"}
                className="h-14 w-full rounded-2xl border-0 bg-[#f4f6f8] pl-11 pr-4 text-[14px] text-slate-700 outline-none transition focus:ring-2 focus:ring-[#1d3246]/20"
              />
            </div>

            <select
              value={sortValue}
              onChange={(event) => updateParams({ sort: event.target.value, page: 1 })}
              className="h-14 rounded-2xl border-0 bg-[#f4f6f8] px-4 text-[14px] text-slate-700 outline-none transition focus:ring-2 focus:ring-[#1d3246]/20"
            >
              <option value="sort_order">{t("filters.sort.default") || "Default sort"}</option>
              <option value="name_asc">{t("filters.sort.nameAsc") || "Name A-Z"}</option>
              <option value="price_asc">{t("filters.sort.priceAsc") || "Price ascending"}</option>
              <option value="price_desc">{t("filters.sort.priceDesc") || "Price descending"}</option>
            </select>

            <div className="flex h-14 items-center justify-center rounded-2xl bg-[#f4f6f8] px-4 text-[14px] font-bold text-[#12263a]">
              {filteredProducts.length} {t("catalog.results_found")}
            </div>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
          <aside className="hidden lg:block">{sidebar}</aside>

          <div>
            {mobileFilterOpen ? <div className="mb-6 lg:hidden">{sidebar}</div> : null}

            {loading ? (
              <div className="grid grid-cols-2 gap-3 md:gap-8 xl:grid-cols-3">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-[320px] animate-pulse rounded-[22px] bg-white shadow-[0_20px_50px_rgba(29,50,70,0.06)] sm:h-[470px] sm:rounded-[28px]"
                  />
                ))}
              </div>
            ) : paginatedProducts.length ? (
              <>
                <div className="grid grid-cols-2 gap-3 md:gap-8 xl:grid-cols-3">
                  {paginatedProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>

                {totalPages > 1 ? (
                  <div className="mt-12 flex items-center justify-center gap-3">
                    <button
                      disabled={currentPage <= 1}
                      onClick={() => updateParams({ page: currentPage - 1 })}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>

                    <div className="rounded-full bg-white px-5 py-3 text-[13px] font-bold text-[#12263a] shadow-sm">
                      {currentPage} / {totalPages}
                    </div>

                    <button
                      disabled={currentPage >= totalPages}
                      onClick={() => updateParams({ page: currentPage + 1 })}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                ) : null}

                <div className="mt-12 space-y-4">
                  <details className="rounded-[28px] bg-white px-6 py-5 shadow-[0_18px_50px_rgba(29,50,70,0.06)]">
                    <summary className="cursor-pointer list-none text-[15px] font-extrabold text-[#12263a]">
                      {seoContent.detailsTitle}
                    </summary>
                    <p className="mt-4 max-w-[900px] text-[14px] leading-7 text-slate-600">
                      {seoContent.detailsBody}
                    </p>
                  </details>

                  <div className="rounded-[28px] bg-white px-6 py-5 shadow-[0_18px_50px_rgba(29,50,70,0.06)]">
                    <h2 className="text-[15px] font-extrabold text-[#12263a]">{seoContent.faqTitle}</h2>
                    <div className="mt-4 space-y-3">
                      {seoContent.faqs.map((item) => (
                        <details
                          key={item.q}
                          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
                        >
                          <summary className="cursor-pointer list-none text-[14px] font-bold text-[#12263a]">
                            {item.q}
                          </summary>
                          <p className="mt-3 text-[14px] leading-7 text-slate-600">{item.a}</p>
                        </details>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : showExamples && !products.length ? null : (
              <div className="rounded-[28px] bg-white px-8 py-16 text-center shadow-[0_18px_60px_rgba(29,50,70,0.06)]">
                <h3 className="text-[24px] font-extrabold tracking-[-0.03em] text-[#12263a]">
                  {t("catalog.empty_title")}
                </h3>
                <p className="mt-3 text-[15px] leading-7 text-slate-500">{t("catalog.empty_desc")}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
