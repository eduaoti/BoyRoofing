//src/components/ServicesPage.tsx
"use client";

import useTranslation from "@/hooks/useTranslation";
import useReveal from "@/hooks/useReveal";

export default function ServicesPage() {
  const { t } = useTranslation();

  const reveal1 = useReveal();
  const reveal2 = useReveal();

  return (
    <div className="bg-[#f4f1ec] text-[#1a1a1a] py-20">
      <div className="mx-auto max-w-6xl px-4">
        
        <h1 className="page-h1 text-[#1a1a1a]">
          {t("services.sectionTitle")}
        </h1>

        <p className="mt-4 max-w-2xl text-br-stone reveal delay-100">
          {t("services.sectionSubtitle")}
        </p>

        <div className="mt-12 space-y-12">

          {/* Servicio 1 */}
          <section
            ref={reveal1}
            className="border border-[#e4dfd8] bg-white p-8"
          >
            <h2 className="text-2xl font-semibold text-[#1a1a1a]">
              {t("services.roofing.title")}
            </h2>
            <p className="mt-4">{t("services.roofing.p1")}</p>
            <p className="mt-3">{t("services.roofing.p2")}</p>
          </section>

          {/* Servicio 2 */}
          <section
            ref={reveal2}
            className="border border-[#e4dfd8] bg-white p-8"
          >
            <h2 className="text-2xl font-semibold text-[#1a1a1a]">
              {t("services.cleaning.title")}
            </h2>
            <p className="mt-4">{t("services.cleaning.p1")}</p>
            <p className="mt-3">{t("services.cleaning.p2")}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
