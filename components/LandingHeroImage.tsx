"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type FeaturedImage = { src: string; artistName: string };

export default function LandingHeroImage() {
  const [featured, setFeatured] = useState<FeaturedImage | null>(null);

  useEffect(() => {
    let active = true;

    async function loadFeaturedWork() {
      const { data, error } = await supabase
        .from("mua_profiles")
        .select("first_name, last_name, mua_portfolio(image_path)")
        .eq("verified", true)
        .eq("status", "active")
        .limit(20);

      if (error || !data || !active) return;

      for (const artist of data as Array<{
        first_name: string | null;
        last_name: string | null;
        mua_portfolio: Array<{ image_path: string | null }> | null;
      }>) {
        const imagePath = artist.mua_portfolio?.find((item) => item.image_path)?.image_path;
        if (!imagePath) continue;

        const { data: imageData } = supabase.storage
          .from("mua-portfolio")
          .getPublicUrl(imagePath);

        if (!active || !imageData.publicUrl) return;

        setFeatured({
          src: imageData.publicUrl,
          artistName: [artist.first_name, artist.last_name].filter(Boolean).join(" ") || "Beaura artist",
        });
        return;
      }
    }

    void loadFeaturedWork();
    return () => { active = false; };
  }, []);

  return (
    <div className="relative">
      <div className="absolute -bottom-5 -left-5 h-2/3 w-2/3 bg-[#eee7fb]" aria-hidden="true" />
      <div className="relative ml-auto aspect-[4/5] max-h-[690px] w-[88%] overflow-hidden bg-[#eee7fb]">
        <img
          src={featured?.src || "/Landing/artist.jpg"}
          alt={featured ? `Makeup portfolio by ${featured.artistName}` : "A makeup artist working with a client"}
          fetchPriority="high"
          className="h-full w-full object-cover object-center"
        />
      </div>
      <div className="absolute bottom-7 left-0 z-10 max-w-[76%] bg-white px-5 py-4 shadow-[0_12px_35px_rgba(31,20,45,0.10)] sm:bottom-10 sm:px-7 sm:py-5">
        <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-purple-700">The Beaura edit</p>
        <p className="mt-1 text-sm text-[#302637] sm:text-base">
          {featured ? `Work by ${featured.artistName}` : "Real artists. Their own work."}
        </p>
      </div>
    </div>
  );
}
