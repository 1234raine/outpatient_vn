import { useCallback, useEffect, useRef, useState } from 'react';
import { unlockAudio } from '../vn/audio';

interface StruggleMashGameProps {
  visible: boolean;
  onPulse: (progress: number) => void;
  onComplete: () => void;
  onBack: () => void;
}

/**
 * Phase 1: "GET OFF ME" — bare mash bar that slowly drains backward.
 * Every Spacebar press or click fills the bar and shakes the screen.
 */
export function StruggleMashGame({
  visible,
  onPulse,
  onComplete,
  onBack,
}: StruggleMashGameProps) {
  const fillRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(0.2);
  const completedRef = useRef(false);
  const [pct, setPct] = useState(20);

  const onPulseRef = useRef(onPulse);
  const onCompleteRef = useRef(onComplete);
  onPulseRef.current = onPulse;
  onCompleteRef.current = onComplete;

  const pushMash = useCallback(() => {
    if (!visible || completedRef.current) return;
    unlockAudio();
    const next = Math.min(1, progressRef.current + 0.145);
    progressRef.current = next;
    setPct(Math.round(next * 100));
    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${next})`;
    }
    onPulseRef.current(next);

    if (next >= 1) {
      completedRef.current = true;
      window.setTimeout(() => {
        onCompleteRef.current();
      }, 120);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    progressRef.current = 0.2;
    completedRef.current = false;
    setPct(20);
    if (fillRef.current) {
      fillRef.current.style.transform = 'scaleX(0.2)';
    }

    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!completedRef.current) {
        const next = Math.max(0, progressRef.current - dt * 0.17);
        progressRef.current = next;
        if (fillRef.current) {
          fillRef.current.style.transform = `scaleX(${next})`;
        }
        setPct((prev) => {
          const rounded = Math.round(next * 100);
          return prev === rounded ? prev : rounded;
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        pushMash();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, pushMash]);

  return (
    <section
      aria-label="Struggle mini-game"
      aria-hidden={!visible}
      onClick={(e) => {
        e.stopPropagation();
        pushMash();
      }}
      className={`vn-fade absolute inset-0 z-20 flex flex-col justify-end cursor-pointer select-none transition-opacity duration-200 ${
        visible
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="h-[27cqh] bg-black/82 border-t border-white/15 px-[6cqw] pt-[3cqh] pb-[2.4cqh] flex flex-col justify-between">
        <div className="flex items-baseline justify-between font-ui text-[max(11px,1.7cqh)] tracking-[0.06em]">
          <span className="text-[#f4f4f1]">GET OFF ME</span>
          <span className="text-white/55 tabular-nums">{pct}%</span>
        </div>

        <div className="flex flex-col items-center gap-[1.8cqh]">
          <span className="font-ui text-[max(11px,1.6cqh)] tracking-[0.05em] text-white/75">
            [ MASH SPACE / CLICK ]
          </span>
          <div className="relative w-full max-w-[66cqw] h-[10px] border border-white/35 bg-black/60 overflow-hidden">
            <div
              ref={fillRef}
              style={{ transform: 'scaleX(0.2)' }}
              className="absolute inset-0 bg-[#f4f4f1] origin-left"
            />
          </div>
        </div>

        <div className="flex justify-end font-ui text-[max(11px,1.6cqh)] tracking-[0.03em]">
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            className="text-white/45 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/50"
          >
            Back
          </button>
        </div>
      </div>
    </section>
  );
}

interface CatchTimingGameProps {
  visible: boolean;
  onSuccess: () => void;
  onMiss: () => void;
  onBack: () => void;
}

const TARGET_HALF = 0.16; // Center zone spans 32% of track
const MAX_MISSES = 2;

/**
 * Phase 2: "CATCH IT" — fast bare timing bar.
 * Auto-succeeds after 2 misses so nobody gets soft-locked.
 */
export function CatchTimingGame({
  visible,
  onSuccess,
  onMiss,
  onBack,
}: CatchTimingGameProps) {
  const markerRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef(0.05);
  const dirRef = useRef(1);
  const missesRef = useRef(0);
  const finishedRef = useRef(false);
  const [misses, setMisses] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const onSuccessRef = useRef(onSuccess);
  const onMissRef = useRef(onMiss);
  onSuccessRef.current = onSuccess;
  onMissRef.current = onMiss;

  const triggerAttempt = useCallback(() => {
    if (!visible || finishedRef.current) return;
    unlockAudio();

    const inZone = Math.abs(posRef.current - 0.5) <= TARGET_HALF;
    if (inZone) {
      finishedRef.current = true;
      onSuccessRef.current();
      return;
    }

    const nextMisses = missesRef.current + 1;
    missesRef.current = nextMisses;
    setMisses(nextMisses);
    onMissRef.current();

    if (nextMisses >= MAX_MISSES) {
      finishedRef.current = true;
      setFeedback('Too close—');
      window.setTimeout(() => {
        onSuccessRef.current();
      }, 220);
    } else {
      setFeedback('Missed.');
      window.setTimeout(() => {
        if (!finishedRef.current) {
          setFeedback(null);
        }
      }, 500);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    posRef.current = 0.04;
    dirRef.current = 1;
    missesRef.current = 0;
    finishedRef.current = false;
    setMisses(0);
    setFeedback(null);

    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!finishedRef.current) {
        let next = posRef.current + dirRef.current * dt * 1.45;
        if (next >= 1) {
          next = 1;
          dirRef.current = -1;
        } else if (next <= 0) {
          next = 0;
          dirRef.current = 1;
        }
        posRef.current = next;
        if (markerRef.current) {
          markerRef.current.style.left = `${next * 100}%`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        triggerAttempt();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, triggerAttempt]);

  const targetLeftPct = (0.5 - TARGET_HALF) * 100;
  const targetWidthPct = TARGET_HALF * 2 * 100;

  return (
    <section
      aria-label="Catch timing mini-game"
      aria-hidden={!visible}
      onClick={(e) => {
        e.stopPropagation();
        triggerAttempt();
      }}
      className={`vn-fade absolute inset-0 z-20 flex flex-col justify-end cursor-pointer select-none transition-opacity duration-200 ${
        visible
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="h-[27cqh] bg-black/82 border-t border-white/15 px-[6cqw] pt-[3cqh] pb-[2.4cqh] flex flex-col justify-between">
        <div className="flex items-baseline justify-between font-ui text-[max(11px,1.7cqh)] tracking-[0.06em]">
          <span className="text-[#f4f4f1]">CATCH IT</span>
          <span className="text-white/55 tabular-nums">
            {feedback ?? `Misses ${misses} / ${MAX_MISSES}`}
          </span>
        </div>

        <div className="flex flex-col items-center gap-[1.8cqh]">
          <span className="font-ui text-[max(11px,1.6cqh)] tracking-[0.05em] text-white/75">
            [ PRESS SPACE / CLICK IN THE ZONE ]
          </span>
          <div className="relative w-full max-w-[66cqw] h-[26px] flex items-center">
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-white/30" />
            <div
              style={{ left: `${targetLeftPct}%`, width: `${targetWidthPct}%` }}
              className="absolute top-1/2 -translate-y-1/2 h-[14px] border-x border-white/85 bg-white/14"
              aria-hidden="true"
            />
            <div
              ref={markerRef}
              style={{ left: '4%' }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-[3px] h-[24px] bg-[#f4f4f1]"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex justify-end font-ui text-[max(11px,1.6cqh)] tracking-[0.03em]">
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            className="text-white/45 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/50"
          >
            Back
          </button>
        </div>
      </div>
    </section>
  );
}
