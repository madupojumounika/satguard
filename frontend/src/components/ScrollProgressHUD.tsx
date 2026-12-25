import type { RefObject } from 'react';
import { STORY_STAGES } from '../hooks/useScrollProgress';

interface ScrollProgressHUDProps {
  activeStage: number;
  progressBarRef: RefObject<HTMLDivElement>;
}

export function ScrollProgressHUD({ activeStage, progressBarRef }: ScrollProgressHUDProps) {
  const current = STORY_STAGES.find((s) => s.stage === activeStage) ?? STORY_STAGES[0];

  return (
    <aside
      aria-label="Scroll storytelling stage indicator"
      className="pointer-events-none fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-3 xl:flex"
    >
      <div className="rounded-lg border border-[#153E63]/80 bg-[#07182B]/75 px-2.5 py-1 text-[10px] font-medium uppercase tracking-widest text-[#91A9C1] backdrop-blur-md">
        <span className="text-[#13AAFF]">0{current.stage}</span> · {current.label}
      </div>

      <div className="flex items-center gap-2">
        <div className="flex flex-col gap-2">
          {STORY_STAGES.map((stage) => {
            const isCurrent = stage.stage === activeStage;
            return (
              <a
                key={stage.stage}
                href={`#${stage.id}`}
                title={stage.label}
                aria-label={`Jump to stage ${stage.stage}: ${stage.label}`}
                className={`pointer-events-auto block h-2 w-2 rounded-full transition-all ${
                  isCurrent
                    ? 'scale-125 bg-[#13AAFF] shadow-[0_0_10px_#13AAFF]'
                    : 'bg-[#153E63] hover:bg-[#91A9C1]'
                }`}
              />
            );
          })}
        </div>

        <div className="relative h-28 w-[3px] overflow-hidden rounded-full bg-[#153E63]/50">
          <div
            ref={progressBarRef}
            className="h-full w-full origin-top rounded-full bg-gradient-to-b from-[#13AAFF] to-[#0755DB]"
            style={{ transform: 'scaleY(0.06)' }}
          />
        </div>
      </div>
    </aside>
  );
}
