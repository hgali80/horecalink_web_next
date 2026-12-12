"use client";

import { useState } from "react";
import Link from "next/link";
import { useLang } from "../context/LanguageContext";
import { getProductFamilyTitle } from "../lib/catalog/productFamilies";
import { familyLabels } from "../lib/catalog/familyLabels";
import ProductQuoteActions from "./ProductQuoteActions";

export default function ProductFamilyVariants({ product, variants = [], status = "fulfilled" }) {
  const { lang } = useLang();
  const labels = familyLabels[lang] || familyLabels.ru;
  const [search, setSearch] = useState("");

  if (status === "rejected") {
    const unavailable = {
      ru: "Не удалось загрузить полный список вариантов. Попробуйте открыть страницу позже.",
      tr: "Seçeneklerin tam listesi yüklenemedi. Lütfen sayfayı daha sonra tekrar açın.",
      en: "The complete variant list could not be loaded. Please try again later.",
      kz: "Нұсқалардың толық тізімін жүктеу мүмкін болмады. Бетті кейінірек қайта ашыңыз.",
    }[lang] || "The complete variant list could not be loaded. Please try again later.";

    return (
      <section
        role="status"
        aria-live="polite"
        className="mt-12 rounded-3xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:p-6"
      >
        {unavailable}
      </section>
    );
  }

  if (!variants.length) return null;
  const matching = variants.filter((item) =>
    [item.name, item.name_tr, item.dimensions, item.manufacturerCode, item.sku].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <section id="series-variants" className="mt-12 scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 sm:p-8">
      <h2 className="text-xl font-bold text-[#1d3246]">{labels.title}</h2>
      <p className="mt-2 text-sm text-slate-600">{getProductFamilyTitle(product)} · {labels.variants}: {variants.length}</p>
      <input aria-label={labels.search} placeholder={labels.search} value={search} onChange={(event) => setSearch(event.target.value)}
        className="my-5 w-full rounded-xl border border-slate-300 px-4 py-3 sm:max-w-md" />
      <div className="max-h-[480px] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-slate-100"><tr>
            {[labels.model, labels.size, labels.price, labels.select].map((label) => <th key={label} className="p-3">{label}</th>)}
          </tr></thead>
          <tbody>{matching.map((item) => {
            const selected = item.id === product.id;
            const productName = (lang === "tr" && item.name_tr?.trim()) ||
              item.name?.trim() || item.name_tr?.trim() || item.manufacturerCode || item.sku || item.id;
            return <tr key={item.id} className={selected ? "bg-cyan-50" : "border-b border-slate-100"}>
              <td className="whitespace-normal break-words p-3 font-medium">
                {productName}
                <span className="block text-xs text-slate-500">SKU: {item.sku || item.id}</span>
              </td>
              <td className="whitespace-nowrap p-3">{item.dimensions || "—"}</td>
              <td className="whitespace-nowrap p-3">{Number(item.price) > 0 ? `${Number(item.price).toLocaleString("ru-RU")} ₸` : labels.quote}</td>
              <td className="p-3">
                <div className="flex items-center gap-3">
                  {selected ? <span aria-current="true" className="whitespace-nowrap font-semibold text-cyan-800">{labels.selected}</span> :
                    <Link prefetch={false} href={`/products/${item.slug || item.id}#series-variants`} className="inline-block whitespace-nowrap rounded-lg bg-[#1d3246] px-4 py-2 text-white">{labels.select}</Link>}
                  <div className="min-w-[180px]">
                    <ProductQuoteActions product={item} variant="compact" />
                  </div>
                </div>
              </td>
            </tr>;
          })}</tbody>
        </table>
        {!matching.length && <p className="p-4 text-slate-500">{labels.empty}</p>}
      </div>
    </section>
  );
}
