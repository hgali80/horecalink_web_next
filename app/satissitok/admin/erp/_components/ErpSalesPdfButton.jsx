"use client";

import { createElement, useEffect, useState } from "react";
import { Check, Download, LoaderCircle, Printer, X } from "lucide-react";
import { getErpDocument } from "../_services/erpDocumentsService";
import { ERP_COLLECTIONS } from "../_services/erpCollections";

export default function ErpSalesPdfButton({ documentId }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState(null);
  const [status, setStatus] = useState("");

  useEffect(() => () => {
    if (pdfFile?.url) URL.revokeObjectURL(pdfFile.url);
  }, [pdfFile]);

  async function prepare(language) {
    if (busy || !documentId) return;
    setBusy(language);
    setError("");
    setStatus("");
    setPdfFile(null);
    try {
      const record = await getErpDocument(ERP_COLLECTIONS.SALES, documentId);
      const [{ pdf }, { default: SalesPdf }, { buildDefaultOfferPayload }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./ErpSalesPdf"),
        import("@/app/satissitok/services/commercialOfferService"),
      ]);
      const seller = record.sellerSnapshot || buildDefaultOfferPayload({}).seller;
      const blob = await pdf(createElement(SalesPdf, {
        record, seller, language, fontUrl: new URL("/pdf/NotoSans.ttf", window.location.origin).href,
      })).toBlob();
      const url = URL.createObjectURL(blob);
      const number = String(record.invoiceNo || record.documentNo || record.draftNo || documentId).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
      setPdfFile({ url, name: `${record.docType === "F" ? "Nakladnaya" : "Schet-faktura"}-${number}-${language.toUpperCase()}.pdf` });
      setStatus("PDF hazır. Yazdırabilir veya cihazınıza kaydedebilirsiniz.");
    } catch (err) {
      console.error("Sales PDF download failed:", err);
      setError("PDF oluşturulamadı. Lütfen tekrar deneyin.");
    } finally {
      setBusy("");
    }
  }

  function savePdf() {
    if (!pdfFile) return;
    const link = document.createElement("a");
    link.href = pdfFile.url;
    link.download = pdfFile.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setStatus("PDF kaydediliyor. İndirme durumunu tarayıcınızdan takip edebilirsiniz.");
  }

  function printPdf() {
    if (!pdfFile) return;
    const printWindow = window.open(pdfFile.url, "_blank");
    if (!printWindow) {
      setError("Yazdırma penceresi açılamadı. Tarayıcınızın açılır pencere iznini kontrol edin veya PDF'yi kaydedin.");
      return;
    }
    setStatus("PDF yazdırma penceresinde açıldı. Yazdırma veya kaydetme işlemini oradan seçebilirsiniz.");
  }

  function closeDialog() {
    if (busy) return;
    setOpen(false);
    setPdfFile(null);
    setError("");
    setStatus("");
  }

  return <>
    <button type="button" disabled={!documentId} onClick={() => setOpen(true)}
      aria-label="Satış belgesini yazdır veya PDF kaydet" title="Yazdır veya PDF kaydet"
      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-700 hover:bg-slate-50 disabled:opacity-50">
      <Printer size={17} aria-hidden="true" />
    </button>
    {open ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby={`sales-pdf-title-${documentId}`} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={`sales-pdf-title-${documentId}`} className="text-lg font-bold text-slate-900">Satış belgesi PDF</h2>
            <p className="mt-1 text-sm text-slate-500">PDF dilini seçin.</p>
          </div>
          <button type="button" onClick={closeDialog} disabled={Boolean(busy)} aria-label="Pencereyi kapat" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"><X size={18} /></button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[{ language: "ru", label: "Rusça (RU)" }, { language: "kz", label: "Kazakça (KZ)" }].map((option) =>
            <button key={option.language} type="button" disabled={Boolean(busy)} onClick={() => prepare(option.language)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">{option.label}</button>)}
        </div>
        {busy ? <p role="status" className="mt-4 flex items-center gap-2 text-sm text-slate-600"><LoaderCircle size={16} className="animate-spin" />PDF hazırlanıyor…</p> : null}
        {status ? <p role="status" className="mt-4 flex items-start gap-2 text-sm text-emerald-700"><Check size={16} className="mt-0.5 shrink-0" />{status}</p> : null}
        {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}
        {pdfFile ? <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" onClick={printPdf} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1d3246] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#243f58]"><Printer size={16} />Yazdır</button>
          <button type="button" onClick={savePdf} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download size={16} />PDF kaydet</button>
        </div> : null}
      </section>
    </div> : null}
  </>;
}
