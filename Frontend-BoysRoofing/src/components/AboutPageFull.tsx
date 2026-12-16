"use client";

import Image from "next/image";
import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";
import { useSiteImages } from "@/contexts/SiteImagesContext";
import {
  ShieldCheckIcon,
  BoltIcon,
  CheckBadgeIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

export default function AboutPageFull() {
  const { t } = useTranslation();
  const { getImage } = useSiteImages();
  const refHistory = useReveal();
  const refFounder = useReveal();
  const refQuote = useReveal();
  const refWhy = useReveal();
  const refDefines = useReveal();
  const refMvv = useReveal();

  const valuesList = t("missionVisionValues.valuesList") as unknown as string[];
  const whyItems = t("aboutPage.whyItems") as unknown as { title: string; text: string }[];
  const definesList = t("aboutPage.defines") as unknown as { title: string; text: string }[];
  const whyIcons = [ShieldCheckIcon, BoltIcon, CheckBadgeIcon, SparklesIcon];

  return (
    <div className="bg-transparent text-[#241816] overflow-hidden">
      {/* Hero */}
      <section className="relative bg-[#2a1618]">
        <div className="absolute top-0 left-0 h-[3px] w-full bg-[#8f1d1f]" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 md:py-24">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Boys Roofing</p>
          <h1 className="page-h1 mt-3 max-w-3xl text-white">{t("history.sectionTitle")}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75">{t("aboutPage.heroSubtitle")}</p>
        </div>
      </section>

      {/* Nuestra historia */}
      <section className="home-section-dark border-b border-[#e4d2c0] py-14 md:py-20">
        <div ref={refHistory} className="reveal max-w-6xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-10 md:gap-16 items-center">
          <div className="space-y-4">
            <h2 className="page-h2 text-[#1a1a1a]">
              {t("history.sectionTitle")}
            </h2>
            {[t("history.p1"), t("history.p2"), t("history.p3"), t("history.p4")].map((p, i) => (
              <p key={i} className="text-[#4a4642] leading-relaxed">
                {p}
              </p>
            ))}
          </div>
          <div>
            {getImage("about_team", "") ? (
              <div className="media-frame">
                <Image
                  src={getImage("about_team", "")}
                  alt="Roofing Team"
                  fill
                  className="object-cover"
                  sizes="(min-width: 768px) 50vw, 100vw"
                />
              </div>
            ) : (
              <div className="media-frame flex items-center justify-center text-[#5c5854] text-sm">—</div>
            )}
          </div>
        </div>
      </section>

      {/* Fundador */}
      <section className="border-b border-[#e4d2c0] py-14 md:py-20">
        <div ref={refFounder} className="reveal max-w-6xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-10 md:gap-16 items-center">
          <div className="space-y-4">
            <h2 className="page-h2 text-[#1a1a1a]">
              {t("aboutPage.founderTitle")}
            </h2>
            <p className="text-[#4a4642] leading-relaxed">{t("aboutPage.founderP1")}</p>
            <p className="text-[#4a4642] leading-relaxed">{t("aboutPage.founderP2")}</p>
          </div>
          <div>
            {getImage("about_founder", "") ? (
              <div className="media-frame">
                <Image
                  src={getImage("about_founder", "")}
                  alt="Founder of Boys Roofing"
                  fill
                  className="object-cover"
                  sizes="(min-width: 768px) 50vw, 100vw"
                />
              </div>
            ) : (
              <div className="media-frame flex items-center justify-center text-[#5c5854] text-sm">—</div>
            )}
          </div>
        </div>
      </section>

      {/* Frase */}
      <section className="border-b border-[#c45a4a] bg-[#5c1e24] py-14 md:py-20">
        <div ref={refQuote} className="reveal max-w-3xl mx-auto px-4 sm:px-6">
          <p className="text-xl md:text-2xl leading-snug text-white">{t("aboutPage.quote")}</p>
        </div>
      </section>

      <section className="border-b border-[#e4d2c0] py-14 md:py-20">
        <div ref={refWhy} className="reveal mx-auto grid max-w-6xl items-stretch gap-4 px-4 sm:px-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-3xl bg-[#5c1e24] p-7 text-white md:p-8 lg:col-span-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Boys Roofing</p>
            <div>
              <h2 className="page-h2 mt-4 text-white">{t("aboutPage.whyChooseUs")}</h2>
              <p className="mt-4 text-sm leading-relaxed text-white/75">{t("aboutPage.whyLead")}</p>
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:col-span-8">
            {whyItems.map((item, i) => {
              const Icon = whyIcons[i] ?? ShieldCheckIcon;
              return (
                <li key={item.title} className="rounded-3xl border border-[#e4d2c0] bg-[#fffdf9] p-5 shadow-[0_16px_36px_rgba(92,30,36,0.07)]">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#5c1e24] text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-[#1a1a1a]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4a4642]">{item.text}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="home-section-dark border-b border-[#e4d2c0] py-14 md:py-20">
        <div ref={refDefines} className="reveal mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="page-h2 text-[#1a1a1a]">{t("aboutPage.whatDefinesUs")}</h2>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {definesList.map((item, i) => (
              <li key={item.title} className="rounded-3xl border border-[#e4d2c0] bg-[#fffdf9] p-5 shadow-[0_16px_36px_rgba(92,30,36,0.07)]">
                <span className="text-xs font-semibold tracking-[0.16em] text-[#8f1d1f]">0{i + 1}</span>
                <h3 className="mt-3 text-base font-semibold text-[#1a1a1a]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4a4642]">{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#e4d2c0] py-14 md:py-20">
        <div ref={refMvv} className="reveal max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid md:grid-cols-3 gap-8 md:gap-10">
            <div className="home-mvv-card home-card p-6 md:p-8">
              <h3 className="mvv-title">{t("missionVisionValues.missionTitle")}</h3>
              <p className="mvv-text">{t("missionVisionValues.missionText")}</p>
            </div>
            <div className="home-mvv-card home-card p-6 md:p-8">
              <h3 className="mvv-title">{t("missionVisionValues.visionTitle")}</h3>
              <p className="mvv-text">{t("missionVisionValues.visionText")}</p>
            </div>
            <div className="home-mvv-card home-card p-6 md:p-8">
              <h3 className="mvv-title">{t("missionVisionValues.valuesTitle")}</h3>
              <ul className="mvv-list mt-1">
                {valuesList.map((v: string, i: number) => (
                  <li key={i}>{v}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
