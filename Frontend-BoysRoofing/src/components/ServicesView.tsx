"use client";

import Link from "next/link";
import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";
import { useSiteImages } from "@/contexts/SiteImagesContext";
import BeforeAfter from "@/components/BeforeAfter";
import WorkCarousel from "@/components/WorkCarousel";

type Named = { title: string; text: string };

export default function ServicesView() {
  const { t, lang } = useTranslation();
  const { getImage } = useSiteImages();
  const refJobs = useReveal();
  const refProcess = useReveal();
  const refRoof = useReveal();
  const refClean = useReveal();

  const jobs = t("home.jobs") as unknown as Named[];
  const steps = t("home.steps") as unknown as Named[];
  const quoteHref = lang === "es" ? "/es/cotizacion" : "/en/quote";

  return (
    <div className="bg-transparent text-[#1a1a1a]">
      <section className="relative bg-[#2a1618]">
        <div className="absolute top-0 left-0 h-[3px] w-full bg-[#8f1d1f]" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 md:py-24">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Boys Roofing</p>
          <h1 className="page-h1 mt-3 max-w-3xl text-white">{t("services.sectionTitle")}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75">{t("services.sectionSubtitle")}</p>
        </div>
      </section>

      <section ref={refJobs} className="home-section-reveal border-b border-[#ddd4c8]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 md:py-20">
          <h2 className="page-h2 text-[#1a1a1a]">{t("home.featuredServicesTitle")}</h2>
          <p className="mt-4 max-w-3xl text-[#4a4642] leading-relaxed">{t("home.servicesLead")}</p>
          <div className="mt-8 grid md:grid-cols-2 gap-4">
            {jobs.map((job, i) => (
              <article key={job.title} className="home-featured-card home-card p-6 md:p-7">
                <span className="text-xs font-semibold tracking-widest text-[#8f1d1f]">0{i + 1}</span>
                <h3 className="page-h3 mt-2 text-[#1a1a1a]">{job.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#4a4642]">{job.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section ref={refProcess} className="home-section-reveal home-section-dark border-b border-[#ddd4c8]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 md:py-20">
          <h2 className="page-h2 text-[#1a1a1a]">{t("home.processTitle")}</h2>
          <p className="mt-3 text-[#4a4642]">{t("home.processLead")}</p>
          <ol className="mt-8 grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((step, i) => (
              <li key={step.title} className="home-step home-card p-5">
                <span className="inline-flex h-8 w-8 items-center justify-center bg-[#1a1a1a] text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-base font-semibold text-[#1a1a1a]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4a4642]">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b border-[#ddd4c8]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 md:py-20 space-y-12">
          <article ref={refRoof} className="reveal grid items-start gap-8 lg:grid-cols-2">
            <div>
              <h2 className="page-h2 text-[#1a1a1a]">{t("services.roofing.title")}</h2>
              <p className="mt-4 text-[#4a4642] leading-relaxed">{t("services.roofing.p1")}</p>
              <p className="mt-3 text-[#4a4642] leading-relaxed">{t("services.roofing.p2")}</p>
            </div>
            <BeforeAfter
              before={getImage("service_roofing_before", "")}
              after={getImage("service_roofing_after", "")}
              titleBefore={t("services.before")}
              titleAfter={t("services.after")}
            />
          </article>

          <article ref={refClean} className="reveal grid items-start gap-8 border-t border-[#ddd4c8] pt-12 lg:grid-cols-2">
            <div>
              <h2 className="page-h2 text-[#1a1a1a]">{t("services.cleaning.title")}</h2>
              <p className="mt-4 text-[#4a4642] leading-relaxed">{t("services.cleaning.p1")}</p>
              <p className="mt-3 text-[#4a4642] leading-relaxed">{t("services.cleaning.p2")}</p>
            </div>
            <BeforeAfter
              before={getImage("service_cleaning_before", "")}
              after={getImage("service_cleaning_after", "")}
              titleBefore={t("services.before")}
              titleAfter={t("services.after")}
            />
          </article>

          <WorkCarousel />

          <Link
            href={quoteHref}
            className="inline-block bg-[#8f1d1f] px-6 py-3 text-sm font-medium text-white hover:bg-[#74181a]"
          >
            {t("hero.primaryCta")}
          </Link>
        </div>
      </section>
    </div>
  );
}
