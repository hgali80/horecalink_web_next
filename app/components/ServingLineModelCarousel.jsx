"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

const buttonClass = "inline-flex shrink-0 items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#143652] transition hover:bg-slate-100";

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
    const initialSlideIndex = models.length > 1 ? models.length : 0;
    const frame = window.requestAnimationFrame(() => centerSlide(initialSlideIndex, "auto"));
    return () => window.cancelAnimationFrame(frame);
  }, [centerSlide, models.length]);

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
            className={`relative h-[330px] w-[min(82vw,72rem)] shrink-0 snap-center overflow-hidden rounded-3xl border bg-[#e8f0ef] transition-[border-color,box-shadow,opacity] duration-300 sm:h-[370px] lg:h-[410px] ${slideIndex === centeredSlideIndex ? "border-slate-300 shadow-[0_24px_70px_rgba(20,54,82,0.16)]" : "border-white/70 opacity-90 shadow-sm"}`}
          >
            <Image
              src={model.image}
              fill
              alt={model.imageAlt}
            className="object-contain object-center sm:object-cover"
              sizes="(max-width: 1024px) 82vw, 72rem"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#102a43]/90 via-[#102a43]/18 to-transparent" />

            <div className="absolute left-4 right-4 top-4 flex items-start justify-between gap-3 sm:left-6 sm:right-6 sm:top-6">
              <div className="rounded-xl bg-white/90 px-4 py-2.5 shadow-sm backdrop-blur-sm">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-teal-700">{labels.model} {model.ordinal}</p>
                <h2 className="text-xl font-extrabold text-[#143652] sm:text-2xl">{model.title}</h2>
              </div>
              {model.showLength && <span className="rounded-full bg-white/90 px-3 py-2 text-xs font-extrabold text-teal-800 shadow-sm backdrop-blur-sm sm:text-sm">{model.length} {model.unit}</span>}
            </div>

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-4 pb-4 pt-12 sm:px-6 sm:pb-6">
              <p className="max-w-2xl text-sm font-semibold leading-5 text-white drop-shadow sm:text-base sm:leading-6">{model.caption}</p>
              <Link href={model.href} className={buttonClass}>
                <span className="hidden sm:inline">{detail ? labels.quote : labels.choose}</span>
                <span className="sm:hidden">{detail ? labels.quote : labels.choose}</span>
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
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
