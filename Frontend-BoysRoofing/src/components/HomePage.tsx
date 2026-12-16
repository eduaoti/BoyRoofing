"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";
import { useSiteImages } from "@/contexts/SiteImagesContext";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import WorkCarousel from "./WorkCarousel";

const Hero = dynamic(() => import("./Hero"), { ssr: false });

type Named = { title: string; text: string };
type Brand = { name: string; logo: string; line: string; note: string; dark?: boolean };

export default function HomePage() {
  const { t, lang } = useTranslation();
  const { getImage } = useSiteImages();
  const refSigns = useReveal();
  const refAboutLeft = useReveal();
  const refAboutRight = useReveal();
  const refFacts = useReveal();
  const refFeatured = useReveal();
  const refProcess = useReveal();
  const refMaterials = useReveal();
  const refMvv = useReveal();
  const refCta = useReveal();

  const signs = t("home.signs") as unknown as Named[];
  const facts = t("home.facts") as unknown as string[];
  const jobs = t("home.jobs") as unknown as Named[];
  const steps = t("home.steps") as unknown as Named[];
  const layers = t("home.layers") as unknown as string[];
  const brands = t("home.brands") as unknown as Brand[];
  const valuesList = t("missionVisionValues.valuesList") as unknown as string[];
  const base = lang === "es" ? "/es" : "/en";

  return (
    <div className="bg-transparent text-[#1a1a1a]">
      <Hero />

      <section ref={refSigns} className="home-section-reveal border-b border-[#ddd4c8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20 grid lg:grid-cols-12 gap-8 lg:gap-10">
          <div className="home-panel lg:col-span-4 bg-[#5c1e24] text-white p-7 md:p-8">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Boys Roofing</p>
            <h2 className="page-h2 mt-3 text-white">{t("home.signsTitle")}</h2>
            <p className="mt-4 text-sm leading-relaxed text-white/75">{t("home.signsLead")}</p>
          </div>
          <ol className="lg:col-span-8 grid sm:grid-cols-2 gap-3">
            {signs.map((item, i) => (
              <li key={item.title} className="home-sign rounded-2xl border border-[#e4d2c0] bg-[#fffdf9] p-5 md:p-6">
                <span className="text-xs font-semibold tracking-widest text-[#8f1d1f]">0{i + 1}</span>
                <h3 className="mt-2 text-base font-semibold text-[#1a1a1a]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4a4642]">{item.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="home-section-dark border-b border-[#ddd4c8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20">
          <div className="grid md:grid-cols-2 gap-8 md:gap-14 items-center">
            <div ref={refAboutLeft} className="reveal home-reveal-left space-y-4">
              <h2 className="page-h2 text-[#1a1a1a]">{t("home.aboutTitle")}</h2>
              <p className="text-[#4a4642] leading-relaxed">{t("home.aboutP1")}</p>
              <p className="text-[#4a4642] leading-relaxed">{t("home.aboutP2")}</p>
              <p className="text-[#4a4642] leading-relaxed">{t("home.aboutP3")}</p>
              <Link
                href={lang === "es" ? "/es/nosotros" : "/en/about"}
                className="inline-flex items-center gap-2 text-[#8f1d1f] text-sm font-medium hover:underline"
              >
                {t("home.learnMoreAbout")}
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
            </div>
            <div ref={refAboutRight} className="reveal home-reveal-right space-y-4">
              {(() => {
                const homeAboutUrl = getImage("home_about", "");
                return homeAboutUrl ? (
                  <div className="media-frame">
                    <Image
                      src={homeAboutUrl}
                      alt="Roofing Texas"
                      fill
                      className="object-cover"
                      sizes="(min-width: 768px) 50vw, 100vw"
                    />
                  </div>
                ) : (
                  <div className="media-frame flex items-center justify-center text-[#5c5854] text-sm px-6 text-center">
                    {t("home.aboutImagePlaceholder")}
                  </div>
                );
              })()}
              <ul ref={refFacts} className="grid grid-cols-2 gap-3">
                {facts.map((fact) => (
                  <li key={fact} className="home-fact rounded-2xl border border-[#e4d2c0] bg-[#fffdf9] px-4 py-3 text-sm font-medium text-[#1a1a1a]">
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section ref={refFeatured} className="home-section-reveal border-b border-[#ddd4c8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20">
          <h2 className="page-h2 text-[#1a1a1a]">{t("home.featuredServicesTitle")}</h2>
          <p className="mt-4 max-w-3xl text-[#4a4642] leading-relaxed">{t("home.servicesLead")}</p>
          <div className="mt-8 grid md:grid-cols-2 gap-4">
            {jobs.map((job, i) => (
              <article key={job.title} className="home-featured-card home-card p-6 md:p-7">
                <span className="text-xs font-semibold tracking-widest text-[#8f1d1f]">0{i + 1}</span>
                <h3 className="page-h3 mt-2 text-[#1a1a1a]">{job.title}</h3>
                <p className="text-[#4a4642] mt-3 leading-relaxed">{job.text}</p>
              </article>
            ))}
          </div>
          <div className="mt-8">
            <Link
              href={lang === "es" ? "/es/servicios" : "/en/services"}
              className="inline-flex items-center gap-2 rounded-full border border-[#1a1a1a] px-6 py-3 text-sm font-medium text-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-white"
            >
              {t("home.seeAllServices")}
              <ArrowRightIcon className="w-5 h-5" />
            </Link>
          </div>
          <WorkCarousel />
        </div>
      </section>

      <section ref={refProcess} className="home-section-reveal home-section-dark border-b border-[#ddd4c8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20">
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

      <section ref={refMaterials} className="home-section-reveal border-b border-[#ddd4c8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20">
          <h2 className="page-h2 text-[#1a1a1a]">{t("home.materialsTitle")}</h2>
          <p className="mt-4 max-w-3xl text-[#4a4642] leading-relaxed">{t("home.materialsLead")}</p>
          <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {layers.map((layer) => (
              <li key={layer} className="home-layer rounded-2xl border border-[#e4d2c0] bg-[#fffdf9] px-4 py-4 text-sm font-medium text-[#1a1a1a]">
                {layer}
              </li>
            ))}
          </ul>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {brands.map((brand) => (
              <article key={brand.name} className={brand.dark ? "brand-tile brand-tile-dark" : "brand-tile"}>
                <img src={brand.logo} alt={brand.name} className="brand-logo" />
                <div>
                  <p className={brand.dark ? "text-sm font-semibold text-white" : "text-sm font-semibold text-[#1a1a1a]"}>
                    {brand.line}
                  </p>
                  <p className={brand.dark ? "text-sm text-white/75" : "text-sm text-[#4a4642]"}>{brand.note}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section ref={refMvv} className="home-section-reveal border-b border-[#ddd4c8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20">
          <div className="grid md:grid-cols-3 gap-4 md:gap-5">
            <div className="home-mvv-card home-card p-6 md:p-8">
              <h3 className="mvv-title">{t("home.mission")}</h3>
              <p className="mvv-text">{t("missionVisionValues.missionText")}</p>
            </div>
            <div className="home-mvv-card home-card p-6 md:p-8">
              <h3 className="mvv-title">{t("home.vision")}</h3>
              <p className="mvv-text">{t("missionVisionValues.visionText")}</p>
            </div>
            <div className="home-mvv-card home-card p-6 md:p-8">
              <h3 className="mvv-title">{t("home.values")}</h3>
              <ul className="mvv-list mt-1">
                {valuesList.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-[#c45a4a] bg-[#5c1e24]">
        <div className="max-w-6xl mx-auto px-6 py-16 md:py-20 text-center">
          <div ref={refCta} className="home-cta-block">
            <h2 className="page-h2 text-white">{t("home.footerCtaTitle")}</h2>
            <p className="text-white/75 mt-4 max-w-2xl mx-auto leading-relaxed">{t("home.footerCtaText")}</p>
            <a
              href={`${base}${lang === "es" ? "/contacto" : "/contact"}`}
              className="inline-block mt-8 bg-[#8f1d1f] px-8 py-3 text-sm font-medium text-white hover:bg-[#74181a]"
            >
              {t("home.footerButton")}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
