import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

gsap.registerPlugin(ScrollTrigger);

export interface ScrollStoryState {
  progress: number;
  stage: number;
  stageProgress: number;
  reducedMotion: boolean;
  isMobile: boolean;
}

export interface StageDefinition {
  stage: number;
  id: string;
  label: string;
}

export const STORY_STAGES: StageDefinition[] = [
  { stage: 1, id: 'home', label: 'Orbital Entry' },
  { stage: 2, id: 'features', label: 'Capabilities' },
  { stage: 3, id: 'digital-twin', label: 'Digital Twin' },
  { stage: 4, id: 'workflow', label: 'How It Works' },
  { stage: 5, id: 'insights', label: 'Mission Insights' },
  { stage: 6, id: 'research', label: 'Research' },
  { stage: 7, id: 'cta', label: 'Horizon CTA' },
];

export function useScrollProgress(containerRef: RefObject<HTMLElement | null>) {
  const reducedMotion = usePrefersReducedMotion();

  const storyStateRef = useRef<ScrollStoryState>({
    progress: 0,
    stage: 1,
    stageProgress: 0,
    reducedMotion,
    isMobile: typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  });

  const [activeStage, setActiveStage] = useState<number>(1);
  const progressBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    storyStateRef.current.reducedMotion = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleResize = () => {
      storyStateRef.current.isMobile = window.innerWidth < 768;
      ScrollTrigger.refresh();
    };
    window.addEventListener('resize', handleResize);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: container,
        start: 'top top',
        end: 'bottom bottom',
        scrub: reducedMotion ? false : 0.75,
        onUpdate: (self) => {
          const p = Math.min(1, Math.max(0, self.progress));
          storyStateRef.current.progress = p;
          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleY(${Math.max(0.06, p)})`;
          }
        },
      });

      STORY_STAGES.forEach((item) => {
        const el = document.getElementById(item.id);
        if (!el) return;

        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          onEnter: () => {
            storyStateRef.current.stage = item.stage;
            setActiveStage(item.stage);
          },
          onEnterBack: () => {
            storyStateRef.current.stage = item.stage;
            setActiveStage(item.stage);
          },
          onUpdate: (self) => {
            if (storyStateRef.current.stage === item.stage) {
              storyStateRef.current.stageProgress = self.progress;
            }
          },
        });
      });
    }, container);

    return () => {
      window.removeEventListener('resize', handleResize);
      ctx.revert();
    };
  }, [containerRef, reducedMotion]);

  return {
    storyStateRef,
    activeStage,
    progressBarRef,
  };
}
