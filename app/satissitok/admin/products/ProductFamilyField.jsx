"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/firebase";
import familyMap from "@/app/lib/catalog/productFamilyMap.json";
import { getProductFamilyKey, getProductFamilyTitle, INDEPENDENT_PRODUCT } from "@/app/lib/catalog/productFamilies";

const normalize = value => value.trim().toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
const input = "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export default function ProductFamilyField({ form, onChange, disabled }) {
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [extra, setExtra] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const products = query(collection(db, "products"), where("productFamilyKey", ">", ""));
    getDocs(products).then(snapshot => {
      const options = new Map();
      for (const doc of snapshot.docs) {
        const product = doc.data();
        const key = getProductFamilyKey(product);
        if (key) options.set(key, getProductFamilyTitle(product));
      }
      if (active) setExtra(options);
    }).catch(() => { if (active) setExtra(false); });
    return () => { active = false; };
  }, [retry]);

  const product = { ...form, sku: form.stock_code };
  const current = getProductFamilyKey(product);
  const families = new Map(Object.entries(familyMap.titles));
  for (const [key, title] of extra || []) if (!families.has(key)) families.set(key, title);
  if (current) families.set(current, getProductFamilyTitle(product));
  const options = [...families].sort((a, b) => a[1].localeCompare(b[1], "ru", { numeric: true }));
  const matches = options.filter(([key, title]) => normalize(key + " " + title).includes(normalize(search)));
  const duplicate = options.find(([key, title]) => [normalize(key), normalize(title)].includes(normalize(name)));

  function select(key, title) {
    const mapped = familyMap.skus[form.stock_code];
    onChange({ productFamilyKey: key || (mapped ? INDEPENDENT_PRODUCT : ""), productFamilyTitle: title });
    setSearch("");
    setName("");
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
      <h2 className="font-bold">Ürün ailesi</h2>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
        <strong aria-live="polite">{current ? families.get(current) : "Bağımsız ürün"}</strong>
        {current && <button type="button" className="text-red-700 underline" onClick={() => select("", "")}>Aileden çıkar</button>}
      </div>
      <input className={input} type="search" aria-label="Ürün ailesi ara" placeholder="Aile adı veya kodu ara (CE-TC1)"
        value={search} onChange={e => setSearch(e.target.value)} />
      <select className={input} aria-label="Ürün ailesi seç" value="" disabled={!matches.length}
        onChange={e => select(e.target.value, families.get(e.target.value))}>
        <option value="" disabled>{matches.length ? "Aile seç (" + matches.length + ")" : "Eşleşen aile yok"}</option>
        {matches.map(([key, title]) => <option key={key} value={key}>{title}{title.includes(key) || key.startsWith("family-") ? "" : " · " + key}</option>)}
      </select>
      {extra === null && <p>Ek aileler yükleniyor…</p>}
      {extra === false && <p role="alert">Ek aileler yüklenemedi. <button type="button" className="underline"
        onClick={() => { setExtra(null); setRetry(n => n + 1); }}>Tekrar dene</button></p>}
      <details>
        <summary className="cursor-pointer font-medium text-blue-800">Yeni aile oluştur</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <input className={input + " flex-1 basis-48"} aria-label="Yeni ürün ailesi adı" maxLength={160}
            placeholder="Ortak kart başlığı" value={name} onChange={e => setName(e.target.value)} />
          <button type="button" disabled={!name.trim() || !extra} className="rounded-lg bg-slate-900 px-3 py-2 text-white disabled:opacity-50"
            onClick={() => duplicate ? select(...duplicate) : select("family-" + crypto.randomUUID(), name.trim())}>
            {duplicate ? "Mevcut aileyi seç" : "Oluştur ve seç"}
          </button>
        </div>
      </details>
      <p className="text-slate-600">Seçim ürünü kaydettiğinizde uygulanır. Aynı ailedeki ürünler katalogda tek kartta görünür.</p>
    </fieldset>
  );
}
