import { useRef } from 'react';
import { CapabilityCards } from '../components/CapabilityCards';
import { CTASection } from '../components/CTASection';
import { DigitalTwinSection } from '../components/DigitalTwinSection';
import { Footer } from '../components/Footer';
import { HeroSection } from '../components/HeroSection';
import { HowItWorksSection } from '../components/HowItWorksSection';
import { MissionInsightsSection } from '../components/MissionInsightsSection';
import { Navbar } from '../components/Navbar';
import { ResearchSection } from '../components/ResearchSection';
import { ScrollProgressHUD } from '../components/ScrollProgressHUD';
import { useScrollProgress } from '../hooks/useScrollProgress';

export function LandingPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { storyStateRef, activeStage, progressBarRef } = useScrollProgress(pageRef);

  return (
    <div ref={pageRef} className="relative min-h-screen bg-[#020713] text-[#EEF6FF]">
      <ScrollProgressHUD activeStage={activeStage} progressBarRef={progressBarRef} />
      <Navbar />

      <main className="relative z-10">
        <HeroSection storyStateRef={storyStateRef} />

        <div
          className="relative"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 80% 35% at 50% 0%, rgba(7, 85, 219, 0.12) 0%, transparent 65%), radial-gradient(circle at 20% 45%, rgba(19, 170, 255, 0.06) 0%, transparent 45%), radial-gradient(circle at 80% 75%, rgba(7, 85, 219, 0.08) 0%, transparent 45%)',
          }}
        >
          <div className="sg-section-divider mx-auto max-w-7xl" aria-hidden="true" />
          <CapabilityCards />
          <DigitalTwinSection />
          <HowItWorksSection />
          <MissionInsightsSection />
          <ResearchSection />
          <CTASection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
