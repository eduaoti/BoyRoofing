"use client";

import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";

export default function GalleryPageFull() {
  const { t } = useTranslation();
  const revealRef = useReveal();

  return (
    <div className="min-h-screen bg-transparent text-[#241816]">
      <section className="relative bg-[#2a1618]">
        <div className="absolute top-0 left-0 h-[3px] w-full bg-[#8f1d1f]" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 md:py-24">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Boys Roofing</p>
          <h1 className="page-h1 mt-3 max-w-3xl text-white">{t("gallery.title")}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75">{t("gallery.description")}</p>
        </div>
      </section>

      <section className="home-section-dark py-16 md:py-20">
        <div ref={revealRef} className="reveal mx-auto max-w-3xl px-4 sm:px-6 text-[#4a4642]">
          <p className="leading-relaxed">{t("gallery.description")}</p>
        </div>
      </section>
    </div>
  );
}
