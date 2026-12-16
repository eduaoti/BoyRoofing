"use client";

import useTranslation from "@/hooks/useTranslation";
import { useSiteImages } from "@/contexts/SiteImagesContext";

const CAROUSEL_KEYS = ["carousel_1", "carousel_2", "carousel_3", "carousel_4", "carousel_5"] as const;

export default function WorkCarousel() {
  const { t } = useTranslation();
  const { getImage } = useSiteImages();
  const images = CAROUSEL_KEYS.map((key) => getImage(key, "")).filter(Boolean);

  if (images.length === 0) return null;

  return (
    <div className="mt-16">
      <h2 className="page-h2 text-[#1a1a1a]">{t("services.ourWork")}</h2>
      <div className="work-strip mt-6 flex gap-4 overflow-x-auto pb-2">
        {images.map((src, i) => (
          <figure key={src} className="w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-[32%]">
            <div className="media-frame">
              <img src={src} alt={`${t("services.ourWork")} ${i + 1}`} className="object-cover" />
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
