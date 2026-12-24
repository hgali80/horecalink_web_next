"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

const buttonClass = "inline-flex items-center justify-center rounded-xl bg-[#143652] px-4 py-3 text-sm font-bold text-white transition hover:bg-teal-800";

export default function ServingLineModelCarousel({ models, labels, detail = false }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const viewportRef = useRef(null);
  const slideRefs = useRef([]);
  const scrollTimer = useRef(null);
  const effectiveIndex = models.length ? activeIndex % models.length : 0;
  const centeredSlideIndex = models.length > 1 ? models.length + effectiveIndex : effectiveIndex;

  const centerSlide = useCallback((slideIndex, behavior = "smooth") => {
    const viewport = viewportRef.current;
    const slide = slideRefs.current[slideIndex];
    if (!viewport || !slide) return;

    const left = slide.offsetLeft + slide.offsetWidth / 2 - viewport.clientWidth / 2;
    viewport.scrollTo({ left, behavior });
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => centerSlide(centeredSlideIndex, "auto"));
    return () => window.cancelAnimationFrame(frame);
  }, [centeredSlideIndex, centerSlide]);

  useEffect(() => () => window.clearTimeout(scrollTimer.current), []);

  const selectModel = (index, behavior = "smooth") => {
    const nextIndex = (index + models.length) % models.length;
    setActiveIndex(nextIndex);
    centerSlide(models.length + nextIndex, behavior);
  };

  const move = (delta) => selectModel(effectiveIndex + delta);

  const onScroll = () => {
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => {
      const viewport = viewportRef.current;
      if (!viewport || models.length < 2) return;
      const center = viewport.scrollLeft + viewport.clientWidth / 2;
      const distances = slideRefs.current.map((slide) =>
        slide ? Math.abs(slide.offsetLeft + slide.offsetWidth / 2 - center) : Infinity
      );
      const nearestSlide = distances.indexOf(Math.min(...distances));
      const nextIndex = nearestSlide % models.length;
      setActiveIndex(nextIndex);
      if (nearestSlide < models.length || nearestSlide >= models.length * 2) {
        centerSlide(models.length + nextIndex, "auto");
      }
    }, 110);
  };

  const carouselSlides = models.length > 1 ? [...models, ...models, ...models] : models;

  if (!models.length) return null;

  return (
    <div className="mt-7">
      <div
        ref={viewportRef}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ paddingInline: "max(1rem, calc((100% - min(82vw, 72rem)) / 2))" }}
        aria-label={labels.carousel}
      >
        {carouselSlides.map((model, slideIndex) => (
          <article
            key={`${model.key}-${slideIndex}`}
            ref={(node) => { slideRefs.current[slideIndex] = node; }}
            aria-current={slideIndex === centeredSlideIndex ? "true" : undefined}
            className={`w-[min(82vw,72rem)] shrink-0 snap-center overflow-hidden rounded-3xl border bg-white p-5 transition-[border-color,box-shadow,opacity] duration-300 sm:p-7 lg:p-9 ${slideIndex === centeredSlideIndex ? "border-slate-200 shadow-[0_24px_70px_rgba(20,54,82,0.13)]" : "border-slate-100 opacity-90 shadow-sm"}`}
          >
            <div className="grid items-center gap-6 lg:grid-cols-[1fr_0.95fr] lg:gap-8">
              <div className="flex h-full flex-col">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-teal-700">{labels.model} {model.ordinal}</p>
                    <h2 className="mt-2 text-2xl font-extrabold text-[#143652] sm:text-3xl">{model.title}</h2>
                  </div>
                  <span className="rounded-full bg-teal-50 px-3 py-2 text-sm font-extrabold text-teal-800">{model.length} {model.unit}</span>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">{model.caption}</p>

                <div className="mt-5 flex h-11 gap-1 overflow-hidden rounded-xl" aria-hidden="true">
                  {model.parts.map((part, index) => (
                    <div
                      key={`${part.id}-${index}`}
                      style={{ flex: `${part.width} 1 0%`, background: part.color }}
                      className="grid min-w-0 place-items-center text-xs font-bold text-white"
                    >{index + 1}</div>
                  ))}
                </div>

                <ul className="mt-4 grid gap-x-5 sm:grid-cols-2">
                  {model.parts.map((part, index) => (
                    <li key={`${part.id}-${index}`} className="flex min-w-0 items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm text-slate-600">
                      <span className="truncate">{index + 1}. {part.label}</span>
                      <span className="shrink-0 font-medium tabular-nums">{part.width} {model.unit}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={model.href}
                  className={`${buttonClass} mt-5 w-full`}
                >
                  {detail ? labels.quote : labels.choose} <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </div>

              <div className="relative flex min-h-52 items-center justify-center overflow-hidden rounded-2xl bg-[#e8f0ef] p-4 sm:min-h-64 lg:min-h-[340px]">
                <Image
                  src="/serving-line.svg"
                  width={900}
                  height={390}
                  alt={model.imageAlt}
                  className="h-auto w-full object-contain"
                  sizes="(max-width: 1024px) 80vw, 42vw"
                />
                <span className="absolute bottom-3 right-4 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-[#143652]">{model.title}</span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {models.length > 1 && (
        <div className="mx-auto mt-5 flex max-w-5xl items-center justify-between gap-3 px-4">
          <button type="button" onClick={() => move(-1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-[#143652] transition hover:bg-slate-50" aria-label={labels.previous}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex flex-wrap items-center justify-center gap-2" aria-label={labels.carousel}>
            {models.map((model, index) => (
              <button
                key={model.key}
                type="button"
                onClick={() => selectModel(index)}
                aria-current={index === effectiveIndex ? "true" : undefined}
                className={`rounded-full px-3 py-2 text-xs font-bold transition ${index === effectiveIndex ? "bg-[#143652] text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}
              >{model.shortTitle}</button>
            ))}
          </div>
          <button type="button" onClick={() => move(1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-[#143652] transition hover:bg-slate-50" aria-label={labels.next}>
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
