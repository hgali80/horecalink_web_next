"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, ChefHat, ChevronRight, Layers3, LayoutGrid, Search, Sparkles,
} from "lucide-react";
import { useLang } from "../context/LanguageContext";
import { buildCatalogTree } from "../lib/catalog/categoryTree";
import {
  CATEGORY_GROUPS, CATEGORY_COLORS, categoryImageKey, readCategoryImagesResponse,
} from "../lib/categoryImages";
import MainCategoryImage from "../components/MainCategoryImage";

const groupIcons = {
  institutional: Sparkles,
  equipment: ChefHat,
  "stainless-steel": Layers3,
};

const copy = {
  tr: {
    title: "Ürün Kategorileri",
    intro: "Profesyonel işletmeniz için ihtiyaç duyduğunuz tüm ekipman ve sarf malzemelerini keşfedin.",
    search: "Kategori ara…",
    empty: "Aramanıza uygun kategori bulunamadı.",
  },
  en: {
    title: "Product Categories",
    intro: "Explore the equipment and supplies your business needs.",
    search: "Search categories…",
    empty: "No categories match your search.",
  },
  ru: {
    title: "Категории товаров",
    intro: "Найдите оборудование и расходные материалы для вашего бизнеса.",
    search: "Поиск категорий…",
    empty: "По вашему запросу категории не найдены.",
  },
  kz: {
    title: "Тауар санаттары",
    intro: "Кәсібіңізге қажетті жабдықтар мен шығын материалдарын табыңыз.",
    search: "Санатты іздеу…",
    empty: "Іздеуіңізге сәйкес санат табылмады.",
  },
};

const container = "mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8";

function normalizeSearch(value, lang) {
  return value.toLocaleLowerCase(lang === "tr" ? "tr" : undefined)
    .replaceAll("ı", "i")
    .normalize("NFC")
    .replace(/[çğöşü]/g, letter => ({ ç: "c", ğ: "g", ö: "o", ş: "s", ü: "u" })[letter]);
}

export default function CatalogLandingPage() {
  const { t, lang } = useLang();
  const [images, setImages] = useState({});
  const [search, setSearch] = useState("");
  const tree = useMemo(() => buildCatalogTree({ t, lang }), [t, lang]);
  const labels = copy[lang] || copy.tr;
  const query = normalizeSearch(search.trim(), lang);
  const groups = CATEGORY_GROUPS
    .map(key => tree.find(group => group.key === key))
    .filter(Boolean)
    .map(group => ({
      ...group,
      categories: group.categories.filter(category => normalizeSearch(category.label, lang).includes(query)),
    }))
    .filter(group => group.categories.length > 0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/category-images", { signal: controller.signal })
      .then(readCategoryImagesResponse)
      .then(data => setImages(data.images || {}))
      .catch(error => {
        if (error.name !== "AbortError") console.error("Category images unavailable", error);
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="min-h-screen bg-[#f5f6f7] text-[#1d3246]">
      <header className="border-b border-slate-200 bg-white">
        <div className={`${container} pb-6 pt-5 sm:pb-8 sm:pt-6`}>
          <nav aria-label={t("breadcrumb.categories")} className="mb-4 flex items-center gap-2 text-xs text-slate-600">
            <Link href="/" className="hover:underline">{t("breadcrumb.home")}</Link>
            <ChevronRight aria-hidden="true" size={13} />
            <span aria-current="page" className="font-medium text-[#1d3246]">{t("breadcrumb.categories")}</span>
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{labels.title}</h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">{labels.intro}</p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <label className="relative min-w-[12rem] flex-1 sm:w-64 lg:w-72">
                <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  aria-label={labels.search}
                  placeholder={labels.search}
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-[#f5f6f7] pl-9 pr-3 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                />
              </label>
              <Link href="/products" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#1d3246] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2">
                <LayoutGrid aria-hidden="true" size={16} />
                {t("products.allProducts")}
              </Link>
            </div>
          </div>
        </div>
      </header>

      {groups.length > 0 && (
        <nav aria-label={t("filters.product_groups")} className="border-b border-slate-200 bg-white">
          <div className={`${container} flex flex-wrap gap-2 py-3`}>
            {groups.map(({ key, label }) => {
              const Icon = groupIcons[key];
              return (
                <a key={key} href={`#group-${key}`} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#f5f6f7] px-3 py-2 text-xs font-semibold transition-colors hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2">
                  <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[key] }} />
                  <Icon aria-hidden="true" size={15} style={{ color: CATEGORY_COLORS[key] }} />
                  {label}
                </a>
              );
            })}
          </div>
        </nav>
      )}

      <div className={`${container} space-y-9 pb-16 pt-7 sm:space-y-11 sm:pt-9`}>
        {groups.length === 0 && (
          <p role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{labels.empty}</p>
        )}
        {groups.map(({ key, label, categories }) => {
          const Icon = groupIcons[key];
          const color = CATEGORY_COLORS[key];
          return (
            <section key={key} id={`group-${key}`} aria-labelledby={`heading-${key}`} className="scroll-mt-32">
              <h2 id={`heading-${key}`} className="mb-4 flex items-center gap-3 border-b border-slate-200 pb-3 text-xl font-bold sm:mb-5 sm:text-2xl">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg" style={{ color, backgroundColor: `${color}12` }}>
                  <Icon aria-hidden="true" size={19} />
                </span>
                {label}
              </h2>
              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {categories.map(category => (
                  <Link
                    key={category.key}
                    href={`/catalog/${key}/${category.key}`}
                    className="group relative block overflow-hidden rounded-xl shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <MainCategoryImage src={images[categoryImageKey(key, category.key)]?.src} group={key} />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 pb-3 pt-8 text-white sm:px-4 sm:pb-4">
                      <h3 className="text-sm font-semibold leading-snug sm:text-base">{category.label}</h3>
                      <ArrowRight aria-hidden="true" size={16} className="mb-0.5 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
