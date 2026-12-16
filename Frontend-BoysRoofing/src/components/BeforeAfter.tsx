//src/components/BeforeAfter.tsx
"use client";
import Image from "next/image";

interface Props {
  before: string;
  after: string;
  titleBefore: string;
  titleAfter: string;
}

function Slot({ src, title, label }: { src: string; title: string; label: string }) {
  if (!src) {
    return (
        <div className="media-frame w-full md:w-1/2 flex items-center justify-center">
        <span className="text-br-pearl text-sm">—</span>
        <div className="absolute bottom-0 w-full bg-[#1c1c1c] text-white text-center py-2 text-sm font-medium tracking-wide">
          {label}
        </div>
      </div>
    );
  }
  return (
    <div className="media-frame w-full md:w-1/2">
      <Image
        src={src}
        alt={title}
        fill
        className="object-cover"
        sizes="(min-width: 768px) 45vw, 100vw"
      />
      <div className="absolute bottom-0 w-full bg-[#1c1c1c] text-white text-center py-2 text-sm font-medium tracking-wide">
        {label}
      </div>
    </div>
  );
}

export default function BeforeAfter({ before, after, titleBefore, titleAfter }: Props) {
  if (!before && !after) return null;
  return (
    <div className="flex flex-col md:flex-row items-center justify-center gap-10 w-full my-12">
      <Slot src={before} title={titleBefore} label={titleBefore} />
      <Slot src={after} title={titleAfter} label={titleAfter} />
    </div>
  );
}
