"use client";

import Link from "next/link";
import { useLang } from "../../context/LanguageContext";
import { getProductionCopy, localized, packagingFamilies } from "../../lib/production";

export default function PackagingFamilyFilters({ family, onSelect }) {
  const { lang } = useLang();
  const copy = getProductionCopy(lang);
  const options = [{ slug: "", label: copy.all }, ...packagingFamilies.map((item) => ({
    slug: item.slug,
    label: localized(item.name, lang),
  }))];

  return (
    <section className="mb-6 space-y-4" aria-label={copy.groups}>
      <div className="flex flex-wrap gap-2">
        {options.map(({ slug, label }) => {
          const active = slug === (family?.slug || "");
          return <button key={slug} type="button" aria-pressed={active} onClick={() => onSelect(slug)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${active ? "border-[#286452] bg-[#286452] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-[#286452]"}`}>
            {label}
          </button>;
        })}
      </div>
      {family && <div className="rounded-xl bg-[#edf5f1] p-4">
        <h2 className="font-bold text-[#1d3246]">{localized(family.name, lang)}</h2>
        <p className="mt-1 text-sm text-slate-600">{localized(family.description, lang)}</p>
        <Link href={`/production/packaging/${family.slug}#request`} className="mt-3 inline-block text-sm font-semibold text-[#286452] hover:underline">
          {copy.quote}
        </Link>
      </div>}
    </section>
  );
}
