"use client";

import Link from "next/link";
import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";

export default function ContactPage() {
  const { t, lang } = useTranslation();
  const refCard = useReveal();
  const details = t("contact.details") as unknown as string[];

  const phone = t("contact.phone");
  const telHref = `tel:${phone}`;
  const smsHref = `sms:${phone}?body=${encodeURIComponent(t("contact.defaultMessage"))}`;
  const quoteHref = lang === "es" ? "/es/cotizacion" : "/en/quote";

  return (
    <div className="bg-transparent text-[#1a1a1a]">
      <section className="relative bg-[#2a1618]">
        <div className="absolute top-0 left-0 h-[3px] w-full bg-[#8f1d1f]" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 md:py-24">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Boys Roofing</p>
          <h1 className="page-h1 mt-3 max-w-3xl text-white">{t("contact.sectionTitle")}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75">{t("contact.sectionText")}</p>
        </div>
      </section>

      <section className="py-14 md:py-20">
        <div ref={refCard} className="reveal mx-auto grid max-w-6xl items-stretch gap-6 px-4 sm:px-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <h2 className="page-h2 text-[#1a1a1a]">{t("contact.detailsTitle")}</h2>
            <ul className="mt-6 space-y-3">
              {details.map((item) => (
                <li key={item} className="rounded-2xl border border-[#e4d2c0] bg-[#fffdf9] px-5 py-4 text-sm leading-relaxed text-[#2c2926]">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <aside className="flex flex-col justify-between rounded-3xl bg-[#5c1e24] p-7 text-white shadow-xl lg:col-span-2 md:p-8">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">{t("contact.badge")}</p>
              <a href={telHref} className="mt-4 block text-3xl font-semibold tracking-tight text-white no-underline hover:text-white/80">
                {phone}
              </a>
            </div>
            <div className="mt-8 flex flex-col gap-3">
              <a href={telHref} className="rounded-full bg-white px-5 py-2.5 text-center text-sm font-medium text-[#5c1e24] no-underline hover:bg-[#f3e6d6]">
                {t("contact.callButton")}
              </a>
              <a href={smsHref} className="rounded-full border border-white/50 px-5 py-2.5 text-center text-sm font-medium text-white no-underline hover:bg-white/10">
                {t("contact.smsButton")}
              </a>
              <Link href={quoteHref} className="rounded-full px-5 py-2.5 text-center text-sm font-medium text-white/80 no-underline hover:text-white">
                {t("hero.primaryCta")}
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
