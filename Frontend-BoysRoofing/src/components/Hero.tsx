"use client";

import useTranslation from "@/hooks/useTranslation";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useSiteImages } from "@/contexts/SiteImagesContext";

export default function Hero() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { getImage } = useSiteImages();
  const lang = pathname.startsWith("/en") ? "en" : "es";
  const heroBg = getImage("hero", "");

  const stats = [
    { value: lang === "en" ? "7+ years" : "7+ años", label: t("hero.stats.years") },
    { value: lang === "en" ? "120+ roofs" : "120+ techos", label: t("hero.stats.roofs") },
    { value: lang === "en" ? "Insured work" : "Trabajo asegurado", label: t("hero.stats.secured") },
  ];

  return (
    <section
      className="relative overflow-hidden flex items-center min-h-[72vh] bg-[#2a1618]"
      style={{
        ...(heroBg
          ? { backgroundImage: `url(${heroBg})`, backgroundSize: "cover", backgroundPosition: "center 20%" }
          : {}),
      }}
    >
      <div className="absolute inset-0 bg-black/70" />
      <div className="absolute top-0 left-0 h-[3px] w-full bg-[#8f1d1f]" />

      <div className="hero-copy relative mx-auto max-w-6xl px-6 w-full py-20 md:py-28">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/75">
          {t("hero.ribbon")}
        </p>

        <h1 className="page-h1 mt-5 max-w-3xl text-white">
          {t("hero.title")}
        </h1>

        <p className="page-tagline mt-5 max-w-xl text-white/80">
          {t("hero.subtitle")}
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={lang === "en" ? "/en/quote" : "/es/cotizacion"}
            className="bg-[#8f1d1f] px-6 py-3 text-sm font-medium text-white hover:bg-[#74181a]"
          >
            {t("hero.primaryCta")}
          </Link>
          <Link
            href={lang === "en" ? "/en/services" : "/es/servicios"}
            className="rounded-full border border-white/70 px-6 py-3 text-sm font-medium text-white hover:bg-white hover:text-[#1a1a1a]"
          >
            {t("hero.secondaryCta")}
          </Link>
        </div>

        <p className="mt-4 text-xs text-white/60">{t("hero.experienceNote")}</p>

        <dl className="mt-12 grid gap-6 border-t border-white/25 pt-6 sm:grid-cols-3">
          {stats.map((item) => (
            <div key={item.value}>
              <dt className="text-sm font-semibold text-white">{item.value}</dt>
              <dd className="mt-1 text-sm text-white/70">{item.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
