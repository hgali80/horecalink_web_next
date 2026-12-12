"use client";

import { useState } from "react";
import Link from "next/link";
import { auth } from "@/firebase";

const labels = {
  name: "Rusça ürün adı", shortDescription: "Kısa açıklama", description: "Ürün açıklaması", specs: "Teknik özellikler (Rusça)",
  highlightLines: "Öne çıkan bilgiler", seoTitle: "SEO başlığı", metaDescription: "SEO açıklaması",
  searchText: "Arama metni", tags: "Etiketler", slug: "Ürün adresi", capacity: "Kapasite", dimensions: "Ölçüler",
  material: "Malzeme", fuelType: "Enerji türü", power: "Güç", voltage: "Voltaj",
  warranty: "Garanti", weight: "Ağırlık",
};

export async function requestProductResearch(form, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Oturumunuz sona ermiş. Tekrar giriş yapın.");
  const response = await fetch("/api/admin/products/ai-draft", {
    method: "POST",
    headers: { Authorization: "Bearer " + await user.getIdToken(), "Content-Type": "application/json" },
    body: JSON.stringify({
      name: form.name_tr || form.name, groupKey: form.groupKey, brand: form.brand,
      manufacturerCode: form.manufacturerCode, barcode: form.barcode, ...options,
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Ürün araştırması tamamlanamadı.");
  return result;
}

export default function ProductAiAssistant({ form, setField, applyDraft, selectFamily }) {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [researchName, setResearchName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [familyTitle, setFamilyTitle] = useState("");

  async function run(referencesOnly, field) {
    if (busy || !form.name_tr.trim()) return;
    setBusy(true);
    setError("");
    setResult(null);
    setResearchName(form.name_tr);
    try {
      const response = await requestProductResearch(form, { url, referencesOnly, field });
      setResult(response);
      if (!referencesOnly && !field && response.draft) {
        const { groupKey, categoryKey, subcategoryKey, itemTypeKey } = response.draft;
        const category = categoryKey ? { groupKey, categoryKey, subcategoryKey, itemTypeKey } : null;
        applyDraft(Object.fromEntries(Object.entries(response.draft).filter(([key, value]) => labels[key] && value)), true, form.name_tr, category);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const current = researchName === form.name_tr ? result : null;
  const references = current?.references || [];
  const families = [...new Map(references.filter(item => item.familyKey).map(item => [item.familyKey, item])).values()];
  const draft = current?.draft || {};
  const suggestions = Object.entries(draft).filter(([key, value]) => labels[key] && value);

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="product-ai-heading">
      <h2 id="product-ai-heading" className="text-lg font-semibold">AI ile ürün araştır</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          <span>Türkçe ürün adı</span>
          <input className="w-full rounded-lg border px-3 py-2" value={form.name_tr} maxLength={300}
            onChange={event => setField("name_tr", event.target.value)} placeholder="Varsa model kodunu da yazın" />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Ürün veya katalog bağlantısı (isteğe bağlı)</span>
          <input className="w-full rounded-lg border px-3 py-2" type="url" maxLength={2000} value={url}
            onChange={event => setUrl(event.target.value)} placeholder="https://..." />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !form.name_tr.trim()} onClick={() => run(false)}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">
          {busy ? "Araştırılıyor…" : "AI ile Taslak Oluştur"}
        </button>
        <button type="button" disabled={busy || !form.name_tr.trim()} onClick={() => run(true)}
          className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">Katalogda Benzer Ürünleri Bul</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {current?.reviewNote && <p className="rounded-lg bg-amber-50 p-3 text-sm">{current.reviewNote}</p>}
      {suggestions.length > 0 && (
        <div className="space-y-2">
          <button type="button" className="rounded-lg border px-3 py-2 text-sm"
            onClick={() => applyDraft(Object.fromEntries(suggestions), true)}>Boş Alanları Doldur</button>
          {draft.categoryKey && <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{current.categoryLabel || draft.categoryKey}{current.typeLabel ? " / " + current.typeLabel : ""}</span>
            <button type="button" className="underline" onClick={() => applyDraft({
              groupKey: draft.groupKey, categoryKey: draft.categoryKey, subcategoryKey: draft.subcategoryKey, itemTypeKey: draft.itemTypeKey,
            })}>Kategori Önerisini Uygula</button>
          </div>}
          <div className="max-h-96 divide-y overflow-auto rounded-lg border">
            {suggestions.map(([key, value]) => (
              <div key={key} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div className="min-w-0 whitespace-pre-wrap break-words">
                  <p className="font-medium">{labels[key]}</p>
                  <p>{value}</p>
                  {current.evidence?.[key] && <a className="text-blue-700 underline" href={current.evidence[key].url}
                    target="_blank" rel="noreferrer">{current.evidence[key].title}</a>}
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <button type="button" onClick={() => setField(key, value)} className="rounded border px-2 py-1">Kullan</button>
                  {key !== "slug" && key !== "specs" && <button type="button" disabled={busy} onClick={() => run(false, key)}
                    className="text-xs text-blue-700 underline">Yeniden üret</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {current?.sources?.length > 0 && (
        <ul className="flex flex-wrap gap-3 text-sm">
          {current.sources.map(source => <li key={source.url}><a className="text-blue-700 underline"
            href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}
        </ul>
      )}
      {references.length > 0 && (
        <div className="space-y-2 text-sm">
          <h3 className="font-semibold">Katalogdaki eşleşmeler</h3>
          {references.map(item => <div key={item.id}>
            <Link className="text-blue-700 underline" href={"/satissitok/admin/products/" + encodeURIComponent(item.id)}
              target="_blank" rel="noreferrer">{item.name_tr || item.name || item.sku} · {item.sku}</Link>
            {item.exact && <span className="ml-2 text-amber-800">Olası mükerrer</span>}
          </div>)}
        </div>
      )}
      <div className="space-y-2 border-t pt-3 text-sm">
        <h3 className="font-semibold">Ürün ailesi</h3>
        <p>{form.productFamilyKey ? form.productFamilyTitle || form.productFamilyKey : "Bağımsız ürün"}</p>
        <div className="flex flex-wrap gap-2">
          {families.map(item => <button type="button" className="rounded border px-2 py-1" key={item.familyKey}
            onClick={() => selectFamily(item.familyKey, item.familyTitle || item.familyKey)}>{item.familyTitle || item.familyKey} ailesine ekle</button>)}
          {form.productFamilyKey && <button type="button" className="rounded border px-2 py-1"
            onClick={() => selectFamily("", "")}>Bağımsız kaydet</button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Yeni ürün ailesi adı" maxLength={160} className="rounded-lg border px-3 py-2" value={familyTitle}
            onChange={event => setFamilyTitle(event.target.value)} placeholder="Yeni ürün ailesi adı" />
          <button type="button" disabled={!familyTitle.trim()} className="rounded-lg border px-3 py-2 disabled:opacity-50"
            onClick={() => selectFamily("family-" + crypto.randomUUID(), familyTitle.trim())}>Yeni aile oluştur</button>
        </div>
      </div>
    </section>
  );
}
