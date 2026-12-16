"use client";

import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";

type Faq = { q: string; a: string };

export default function HomeFaq() {
  const { t } = useTranslation();
  const ref = useReveal();
  const faqs = t("home.faqs") as unknown as Faq[];

  return (
    <section ref={ref} className="home-section-reveal border-t border-[#e4d2c0] bg-[#fffdf9] py-14 md:py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <h2 className="page-h2 text-[#1a1a1a]">{t("home.faqTitle")}</h2>
        <dl className="mt-8 space-y-3">
          {faqs.map((item) => (
            <div key={item.q} className="home-faq rounded-2xl border border-[#e4d2c0] bg-[#f8f0e6] px-5 py-4">
              <dt className="font-semibold text-[#1a1a1a]">{item.q}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-[#4a4642]">{item.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
