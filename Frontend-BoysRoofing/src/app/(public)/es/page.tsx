import HomePage from "@/components/HomePage";
import HomeFaq from "@/components/HomeFaq";
import ReviewsCarousel from "@/components/ReviewsCarousel";
import GoldenTriangleMap from "@/components/GoldenTriangleMap";

export default function PageES() {
  return (
    <main className="bg-transparent text-[#241816] min-w-0 overflow-x-hidden">
      <HomePage />

      {/* Mapa: Golden Triangle (Beaumont, Port Arthur, Orange) */}
      <GoldenTriangleMap lang="es" />

      {/* Reseñas */}
      <section id="reviews" className="border-t border-[#e4d2c0] bg-[#f8f0e6] py-10 sm:py-16 md:py-20 overflow-x-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 w-full min-w-0">
          <ReviewsCarousel lang="es" />
        </div>
      </section>

      <HomeFaq />
    </main>
  );
}
