import React, { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import { HireHeader } from "@/components/hire/HireHeader";
import { HireHero } from "@/components/hire/HireHero";
import { HireWhy } from "@/components/hire/HireWhy";
import { HireStages } from "@/components/hire/HireStages";
import { HireHandoff } from "@/components/hire/HireHandoff";
import { HireNumbers } from "@/components/hire/HireNumbers";
import { HireTrust } from "@/components/hire/HireTrust";
import { HireFaq } from "@/components/hire/HireFaq";
import { HireDemoForm } from "@/components/hire/HireDemoForm";
import { HireFooter } from "@/components/hire/HireFooter";

/** B2B landing page for companies that want Voke to run their first interview round. */
const Hire: React.FC = () => {
  useEffect(() => {
    // Arriving from the bottom of the main landing page would otherwise keep its scroll position.
    const target = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, []);

  return (
    <ReactLenis root options={{ anchors: true, lerp: 0.12, duration: 0.9, syncTouch: false }}>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen overflow-x-clip bg-[#f8faf9] font-sans text-zinc-900 antialiased selection:bg-emerald-200 selection:text-emerald-950">
          <HireHeader />
          <main id="main-content">
            <HireHero />
            <HireWhy />
            <HireStages />
            <HireHandoff />
            <HireNumbers />
            <HireTrust />
            <HireFaq />
            <HireDemoForm />
          </main>
          <HireFooter />
        </div>
      </MotionConfig>
    </ReactLenis>
  );
};

export default Hire;
