import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface BalanceMinigameProps {
  visible: boolean;
  onStep: (stepCount: number) => void;
  onStumble: (stumbleCount: number) => void;
  onComplete: () => void;
  onBack: () => void;
}

const TOTAL_STEPS = 8;
const MAX_STUMBLES = 3;
const CENTER_ZONE_HALF = 0.34; // Fraction of [-1, 1] half-track
const HOLD_DURATION_SEC = 1.0;

const IMOLIE_STUMBLE_LINES = [
  '"Stop dragging your left foot."',
  '"Straighten your posture."',
  '"Reset."',
];

export function BalanceMinigame({
  visible,
  onStep,
  onStumble,
  onComplete,
  onBack,
}: BalanceMinigameProps) {
  const [steps, setSteps] = useState(0);
  const [stumbles, setStumbles] = useState(0);
  const [inZone, setInZone] = useState(true);
  const [barkText, setBarkText] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const notchRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef({ left: false, right: false });
  const pointerRef = useRef({ left: false, right: false });

  const onStepRef = useRef(onStep);
  const onStumbleRef = useRef(onStumble);
  const onCompleteRef = useRef(onComplete);
  onStepRef.current = onStep;
  onStumbleRef.current = onStumble;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!visible) return;

    setSteps(0);
    setStumbles(0);
    setInZone(true);
    setBarkText(null);
    setStatusNote(null);
    keysRef.current = { left: false, right: false };
    pointerRef.current = { left: false, right: false };

    let pos = 0;
    let vel = 0;
    let holdProgress = 0;
    let currentSteps = 0;
    let currentStumbles = 0;
    let inZonePrev = true;
    let recoveringUntil = 0;
    let completed = false;
    let bias = (Math.random() < 0.5 ? -1 : 1) * 0.45;
    let biasTarget = bias;
    let nextBiasSwitch = 1.1 + Math.random() * 0.7;
    let elapsed = 0;
    let lastTs = performance.now();
    let rafId = 0;
    const timeouts: number[] = [];

    const scheduleTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timeouts.push(id);
    };

    const finishWalk = (reason: 'steps' | 'stumbles') => {
      if (completed) return;
      completed = true;
      if (reason === 'steps') {
        setStatusNote('Far wall reached.');
      } else {
        setStatusNote('Enough.');
      }
      scheduleTimeout(() => {
        onCompleteRef.current();
      }, reason === 'steps' ? 680 : 1050);
    };

    const renderBar = () => {
      if (notchRef.current) {
        const clamped = Math.max(-1, Math.min(1, pos));
        // Track uses left: 50% with percentage translate relative to track width
        notchRef.current.style.left = `${50 + clamped * 50}%`;
      }
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${holdProgress})`;
      }
    };

    renderBar();

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      if (!completed) {
        if (now < recoveringUntil) {
          // Ease notch quietly back to center during brief stumble recovery
          pos *= Math.pow(0.02, dt);
          vel = 0;
          holdProgress = 0;
          if (!inZonePrev) {
            inZonePrev = true;
            setInZone(true);
          }
        } else {
          // Update uneven ankle drift bias
          if (elapsed >= nextBiasSwitch) {
            biasTarget = (Math.random() * 2 - 1) * 0.92;
            if (Math.abs(biasTarget) < 0.25) {
              biasTarget = biasTarget < 0 ? -0.42 : 0.42;
            }
            nextBiasSwitch = elapsed + 1.15 + Math.random() * 0.85;
          }
          bias += (biasTarget - bias) * Math.min(1, dt * 1.8);

          const driftScale = 0.88 + Math.min(currentSteps, 7) * 0.055;
          const wobble =
            Math.sin(elapsed * 2.15) * 0.56 +
            Math.sin(elapsed * 4.85 + 1.2) * 0.28 +
            Math.sin(elapsed * 7.9 + 0.4) * 0.12;
          const driftForce = (bias * 0.88 + wobble * 0.72) * driftScale;

          const leftHeld = keysRef.current.left || pointerRef.current.left;
          const rightHeld = keysRef.current.right || pointerRef.current.right;
          const inputDir = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
          const inputAccel = 2.9;

          vel += (driftForce + inputDir * inputAccel) * dt;
          vel *= Math.pow(0.22, dt);
          pos += vel * dt;

          const nowInZone = Math.abs(pos) <= CENTER_ZONE_HALF;
          if (nowInZone !== inZonePrev) {
            inZonePrev = nowInZone;
            setInZone(nowInZone);
          }

          if (Math.abs(pos) >= 1) {
            // Stumble at edge
            pos = Math.sign(pos);
            vel = 0;
            holdProgress = 0;
            currentStumbles += 1;
            setStumbles(currentStumbles);

            const line =
              IMOLIE_STUMBLE_LINES[
                (currentStumbles - 1) % IMOLIE_STUMBLE_LINES.length
              ];
            setBarkText(line);
            onStumbleRef.current(currentStumbles);

            if (currentStumbles >= MAX_STUMBLES) {
              finishWalk('stumbles');
            } else {
              recoveringUntil = now + 720;
              scheduleTimeout(() => {
                if (!completed) {
                  setBarkText((prev) => (prev === line ? null : prev));
                }
              }, 1350);
            }
          } else if (nowInZone) {
            holdProgress = Math.min(1, holdProgress + dt / HOLD_DURATION_SEC);
            if (holdProgress >= 1) {
              holdProgress = 0;
              currentSteps += 1;
              setSteps(currentSteps);
              onStepRef.current(currentSteps);

              // Subtle landing wobble on each new step
              vel += (Math.random() < 0.5 ? -1 : 1) * 0.34;
              biasTarget = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.45);

              if (currentSteps >= TOTAL_STEPS) {
                pos = 0;
                vel = 0;
                finishWalk('steps');
              }
            }
          } else {
            holdProgress = Math.max(0, holdProgress - dt * 0.65);
          }
        }
      }

      renderBar();
      rafId = window.requestAnimationFrame(tick);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.key.toLowerCase() === 'a') {
        event.preventDefault();
        keysRef.current.left = true;
      } else if (event.code === 'ArrowRight' || event.key.toLowerCase() === 'd') {
        event.preventDefault();
        keysRef.current.right = true;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.key.toLowerCase() === 'a') {
        keysRef.current.left = false;
      } else if (event.code === 'ArrowRight' || event.key.toLowerCase() === 'd') {
        keysRef.current.right = false;
      }
    };

    const onBlur = () => {
      keysRef.current = { left: false, right: false };
      pointerRef.current = { left: false, right: false };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      for (const id of timeouts) {
        window.clearTimeout(id);
      }
    };
  }, [visible]);

  const setPointerDir = useCallback(
    (dir: 'left' | 'right', active: boolean) =>
      (event: ReactPointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        if (active && event.currentTarget.setPointerCapture) {
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Safe ignore if browser refuses capture
          }
        }
        pointerRef.current[dir] = active;
      },
    [],
  );

  const centerZoneWidthPct = CENTER_ZONE_HALF * 100;

  return (
    <section
      aria-label="Balance mini-game"
      aria-hidden={!visible}
      onClick={(e) => e.stopPropagation()}
      className={`vn-fade absolute inset-x-0 bottom-0 h-[27cqh] bg-black/78 border-t border-white/15 z-20 transition-opacity duration-[420ms] ease-out ${
        visible
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="relative h-full px-[6cqw] pt-[2.8cqh] pb-[2.4cqh] flex flex-col justify-between">
        {/* Top quiet metadata & flat Imolie bark */}
        <div className="flex items-baseline justify-between gap-4 min-h-[3.2cqh]">
          <div className="flex items-center gap-[1.4cqw] font-ui text-[max(11px,1.75cqh)] tracking-[0.04em] tabular-nums">
            <span className="text-[#f4f4f1] whitespace-nowrap shrink-0">
              Step {steps} / {TOTAL_STEPS}
            </span>
            <span className="text-white/25" aria-hidden="true">
              ·
            </span>
            <span className="text-white/45 whitespace-nowrap shrink-0">
              Stumbles {stumbles} / {MAX_STUMBLES}
            </span>
          </div>

          <div
            className="font-dialogue text-[max(13px,2.25cqh)] text-white/85 text-right truncate"
            aria-live="polite"
          >
            {barkText ? (
              <span>
                <span className="font-ui text-[0.78em] tracking-[0.05em] text-white/50 mr-2">
                  Imolie
                </span>
                {barkText}
              </span>
            ) : statusNote ? (
              <span className="font-ui text-[max(11px,1.65cqh)] text-white/60">
                {statusNote}
              </span>
            ) : steps === 0 ? (
              <span className="font-ui text-[max(11px,1.55cqh)] text-white/40">
                Hold ← / → or A / D
              </span>
            ) : null}
          </div>
        </div>

        {/* Thin horizontal balance bar */}
        <div className="w-full flex items-center justify-center">
          <div className="relative w-full max-w-[66cqw] h-[28px] flex items-center">
            {/* Full horizontal hairline track */}
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-white/30" />

            {/* Left & right edge ticks */}
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 w-px h-[12px] bg-white/45"
              aria-hidden="true"
            />
            <div
              className="absolute right-0 top-1/2 -translate-y-1/2 w-px h-[12px] bg-white/45"
              aria-hidden="true"
            />

            {/* Tiny marked center zone */}
            <div
              style={{
                left: `${50 - centerZoneWidthPct / 2}%`,
                width: `${centerZoneWidthPct}%`,
              }}
              className={`absolute top-1/2 -translate-y-1/2 h-[14px] border-x transition-colors duration-150 ${
                inZone
                  ? 'border-white/75 bg-white/10'
                  : 'border-white/35 bg-white/[0.03]'
              }`}
              aria-hidden="true"
            >
              {/* Hold progress fill inside center zone */}
              <div
                ref={fillRef}
                style={{ transform: 'scaleX(0)' }}
                className="absolute inset-0 bg-white/25 origin-center"
              />
            </div>

            {/* Subtle center hairline */}
            <div
              className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 w-px h-[18px] bg-white/25"
              aria-hidden="true"
            />

            {/* Drifting white balance notch */}
            <div
              ref={notchRef}
              style={{ left: '50%' }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-[3px] h-[22px] bg-[#f4f4f1]"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Minimal press/tap controls for Chromebook trackpad / mobile */}
        <div className="relative flex items-center justify-center gap-[6cqw] font-ui text-[max(11px,1.65cqh)] tracking-[0.04em]">
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onPointerDown={setPointerDir('left', true)}
            onPointerUp={setPointerDir('left', false)}
            onPointerLeave={setPointerDir('left', false)}
            onPointerCancel={setPointerDir('left', false)}
            onBlur={() => {
              pointerRef.current.left = false;
            }}
            className="touch-none select-none px-4 py-1.5 text-white/60 hover:text-white active:text-white active:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/50"
          >
            &lt; Left
          </button>

          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onPointerDown={setPointerDir('right', true)}
            onPointerUp={setPointerDir('right', false)}
            onPointerLeave={setPointerDir('right', false)}
            onPointerCancel={setPointerDir('right', false)}
            onBlur={() => {
              pointerRef.current.right = false;
            }}
            className="touch-none select-none px-4 py-1.5 text-white/60 hover:text-white active:text-white active:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/50"
          >
            Right &gt;
          </button>

          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={onBack}
            className="absolute right-0 text-white/45 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/50"
          >
            Back
          </button>
        </div>
      </div>
    </section>
  );
}
