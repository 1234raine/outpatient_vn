import type { AmbientBedId, SfxCueId } from './types';

/**
 * Procedural Web Audio API sound engine:
 * - Undertale-style dialogue blips
 * - Scene-based ambient BGM beds with smooth crossfades
 * - Line-synced and mini-game sound effects
 * Zero external audio files required.
 */

const SFX_STORAGE_KEY = 'emmie_vn_sfx_v1';
const SKIP_CHAR_REGEX = /[\s.,?!—…\-:;"'()*[\]{}/\\]/;

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxBus: GainNode | null = null;
let bgmBus: GainNode | null = null;
let whiteNoiseBuffer: AudioBuffer | null = null;
let pinkNoiseBuffer: AudioBuffer | null = null;
let lastBlipTimeMs = 0;

interface AmbientBedController {
  id: AmbientBedId;
  gain: GainNode;
  targetGain: number;
  setTension?: (active: boolean) => void;
  setHeartbeat?: (active: boolean) => void;
  dispose: (stopAt: number) => void;
  disposed: boolean;
}

const activeBeds = new Map<AmbientBedId, AmbientBedController>();
let desiredBedId: AmbientBedId = 'none';
let desiredAudioEnabled = true;
let desiredFadeMs = 1750;
let desiredTension = false;
let desiredHeartbeat = false;

export function resetBlipCadence(): void {
  lastBlipTimeMs = 0;
}

function getAudioBundle(): {
  ctx: AudioContext;
  sfx: GainNode;
  bgm: GainNode;
} | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextCtor) return null;
    try {
      audioCtx = new AudioContextCtor();
      masterGain = audioCtx.createGain();
      sfxBus = audioCtx.createGain();
      bgmBus = audioCtx.createGain();
      masterGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
      sfxBus.gain.setValueAtTime(1.0, audioCtx.currentTime);
      bgmBus.gain.setValueAtTime(1.0, audioCtx.currentTime);
      sfxBus.connect(masterGain);
      bgmBus.connect(masterGain);
      masterGain.connect(audioCtx.destination);
    } catch {
      return null;
    }
  }
  if (!sfxBus || !bgmBus) return null;
  return { ctx: audioCtx, sfx: sfxBus, bgm: bgmBus };
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (whiteNoiseBuffer) return whiteNoiseBuffer;
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  whiteNoiseBuffer = buffer;
  return buffer;
}

function getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (pinkNoiseBuffer) return pinkNoiseBuffer;
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  pinkNoiseBuffer = buffer;
  return buffer;
}

function safeStop(node: AudioScheduledSourceNode, when?: number): void {
  try {
    node.stop(when);
  } catch {
    // Already stopped or never started
  }
}

function createLoopingNoise(
  ctx: AudioContext,
  buffer: AudioBuffer,
): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start();
  return src;
}

function playDistantMetallicCreak(ctx: AudioContext, dest: AudioNode): void {
  try {
    const now = ctx.currentTime;
    const dur = 1.4 + Math.random() * 0.9;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const startFreq = 180 + Math.random() * 75;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.62, now + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.48, now + dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(startFreq * 1.8, now);
    bp.Q.setValueAtTime(6.5, now);

    const noise = createLoopingNoise(ctx, getWhiteNoiseBuffer(ctx));
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.08, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.045, now + dur * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(bp);
    noise.connect(nGain);
    nGain.connect(bp);
    bp.connect(env);
    env.connect(dest);

    osc.start(now);
    osc.stop(now + dur + 0.05);
    noise.stop(now + dur + 0.05);
    osc.onended = () => {
      osc.disconnect();
      noise.disconnect();
      nGain.disconnect();
      bp.disconnect();
      env.disconnect();
    };
  } catch {
    // Ignore transient scheduling issues
  }
}

function playHeartbeatPulse(ctx: AudioContext, dest: AudioNode): void {
  try {
    const now = ctx.currentTime;
    const beats = [
      { offset: 0, peak: 0.24, freq: 52 },
      { offset: 0.22, peak: 0.14, freq: 44 },
    ];
    for (const beat of beats) {
      const t = now + beat.offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beat.freq + 12, t);
      osc.frequency.exponentialRampToValueAtTime(beat.freq * 0.65, t + 0.16);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(beat.peak, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.24);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    }
  } catch {
    // Ignore
  }
}

function buildAmbientBed(
  id: Exclude<AmbientBedId, 'none'>,
  ctx: AudioContext,
  dest: AudioNode,
): AmbientBedController {
  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  bedGain.connect(dest);

  const nodesToDisconnect: AudioNode[] = [bedGain];
  const sourcesToStop: AudioScheduledSourceNode[] = [];
  const timers: number[] = [];
  let disposed = false;

  const trackNode = <T extends AudioNode>(node: T): T => {
    nodesToDisconnect.push(node);
    return node;
  };
  const trackSrc = <T extends AudioScheduledSourceNode>(src: T): T => {
    sourcesToStop.push(src);
    return src;
  };

  let targetGain = 0.25;
  let setTension: ((active: boolean) => void) | undefined;
  let setHeartbeat: ((active: boolean) => void) | undefined;

  if (id === 'title') {
    // Barely audible lonely 55 Hz sine drone + soft filtered pink noise with slow breathing fade.
    targetGain = 0.24;
    const breathGain = trackNode(ctx.createGain());
    breathGain.gain.setValueAtTime(0.68, ctx.currentTime);
    breathGain.connect(bedGain);

    const lfo = trackSrc(ctx.createOscillator());
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
    const lfoAmt = trackNode(ctx.createGain());
    lfoAmt.gain.setValueAtTime(0.28, ctx.currentTime);
    lfo.connect(lfoAmt);
    lfoAmt.connect(breathGain.gain);
    lfo.start();

    const drone = trackSrc(ctx.createOscillator());
    drone.type = 'sine';
    drone.frequency.setValueAtTime(55, ctx.currentTime);
    const droneGain = trackNode(ctx.createGain());
    droneGain.gain.setValueAtTime(0.42, ctx.currentTime);
    drone.connect(droneGain);
    droneGain.connect(breathGain);
    drone.start();

    const pink = trackSrc(createLoopingNoise(ctx, getPinkNoiseBuffer(ctx)));
    const lp = trackNode(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(280, ctx.currentTime);
    const pinkGain = trackNode(ctx.createGain());
    pinkGain.gain.setValueAtTime(0.28, ctx.currentTime);
    pink.connect(lp);
    lp.connect(pinkGain);
    pinkGain.connect(breathGain);
  } else if (id === 'hospital_room') {
    // Soft 60 Hz fluorescent hum + subtle 120 Hz overtone + hollow air-vent hiss.
    targetGain = 0.22;

    const hum60 = trackSrc(ctx.createOscillator());
    hum60.type = 'sine';
    hum60.frequency.setValueAtTime(60, ctx.currentTime);
    const g60 = trackNode(ctx.createGain());
    g60.gain.setValueAtTime(0.32, ctx.currentTime);
    hum60.connect(g60);
    g60.connect(bedGain);
    hum60.start();

    const hum120 = trackSrc(ctx.createOscillator());
    hum120.type = 'sine';
    hum120.frequency.setValueAtTime(120, ctx.currentTime);
    const g120 = trackNode(ctx.createGain());
    g120.gain.setValueAtTime(0.085, ctx.currentTime);
    hum120.connect(g120);
    g120.connect(bedGain);
    hum120.start();

    const white = trackSrc(createLoopingNoise(ctx, getWhiteNoiseBuffer(ctx)));
    const bp = trackNode(ctx.createBiquadFilter());
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(380, ctx.currentTime);
    bp.Q.setValueAtTime(1.1, ctx.currentTime);
    const ventGain = trackNode(ctx.createGain());
    ventGain.gain.setValueAtTime(0.11, ctx.currentTime);
    white.connect(bp);
    bp.connect(ventGain);
    ventGain.connect(bedGain);
  } else if (id === 'exam_hallway') {
    // Sparse dissonant low-mid pads (110 Hz & 116.5 Hz) + optional heartbeat sub-pulse.
    targetGain = 0.2;

    const padA = trackSrc(ctx.createOscillator());
    padA.type = 'sine';
    padA.frequency.setValueAtTime(110, ctx.currentTime);
    const gA = trackNode(ctx.createGain());
    gA.gain.setValueAtTime(0.24, ctx.currentTime);
    padA.connect(gA);
    gA.connect(bedGain);
    padA.start();

    const padB = trackSrc(ctx.createOscillator());
    padB.type = 'triangle';
    padB.frequency.setValueAtTime(116.5, ctx.currentTime);
    const lpB = trackNode(ctx.createBiquadFilter());
    lpB.type = 'lowpass';
    lpB.frequency.setValueAtTime(280, ctx.currentTime);
    const gB = trackNode(ctx.createGain());
    gB.gain.setValueAtTime(0.13, ctx.currentTime);
    padB.connect(lpB);
    lpB.connect(gB);
    gB.connect(bedGain);
    padB.start();

    const pink = trackSrc(createLoopingNoise(ctx, getPinkNoiseBuffer(ctx)));
    const airLp = trackNode(ctx.createBiquadFilter());
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(220, ctx.currentTime);
    const airGain = trackNode(ctx.createGain());
    airGain.gain.setValueAtTime(0.12, ctx.currentTime);
    pink.connect(airLp);
    airLp.connect(airGain);
    airGain.connect(bedGain);

    let heartbeatOn = false;
    let hbTimer: number | null = null;
    const stopHeartbeatLoop = () => {
      if (hbTimer !== null) {
        window.clearInterval(hbTimer);
        hbTimer = null;
      }
    };
    setHeartbeat = (active: boolean) => {
      if (disposed || heartbeatOn === active) return;
      heartbeatOn = active;
      stopHeartbeatLoop();
      if (active) {
        playHeartbeatPulse(ctx, bedGain);
        hbTimer = window.setInterval(() => {
          if (!disposed && heartbeatOn && desiredAudioEnabled) {
            playHeartbeatPulse(ctx, bedGain);
          }
        }, 1150);
        timers.push(hbTimer);
      }
    };
  } else if (id === 'dark_hallway') {
    // Almost silent deep hollow wind-like draft + rare distant metallic creaks every 12–18s.
    targetGain = 0.24;

    const white = trackSrc(createLoopingNoise(ctx, getWhiteNoiseBuffer(ctx)));
    const lp = trackNode(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(165, ctx.currentTime);
    const draftGain = trackNode(ctx.createGain());
    draftGain.gain.setValueAtTime(0.24, ctx.currentTime);
    white.connect(lp);
    lp.connect(draftGain);
    draftGain.connect(bedGain);

    const scheduleNextCreak = () => {
      if (disposed) return;
      const waitMs = 12000 + Math.random() * 6000;
      const tid = window.setTimeout(() => {
        if (disposed) return;
        if (desiredAudioEnabled) {
          playDistantMetallicCreak(ctx, bedGain);
        }
        scheduleNextCreak();
      }, waitMs);
      timers.push(tid);
    };
    scheduleNextCreak();
  } else if (id === 'stairwell') {
    // Tense rising sub-bass drone (45–60 Hz) that builds slightly during the struggle mini-game.
    targetGain = 0.28;

    const sub = trackSrc(ctx.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(45, ctx.currentTime);
    const subGain = trackNode(ctx.createGain());
    subGain.gain.setValueAtTime(0.45, ctx.currentTime);
    sub.connect(subGain);
    subGain.connect(bedGain);
    sub.start();

    const tri = trackSrc(ctx.createOscillator());
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(58, ctx.currentTime);
    const triLp = trackNode(ctx.createBiquadFilter());
    triLp.type = 'lowpass';
    triLp.frequency.setValueAtTime(160, ctx.currentTime);
    const triGain = trackNode(ctx.createGain());
    triGain.gain.setValueAtTime(0.16, ctx.currentTime);
    tri.connect(triLp);
    triLp.connect(triGain);
    triGain.connect(bedGain);
    tri.start();

    setTension = (active: boolean) => {
      if (disposed) return;
      const t = ctx.currentTime;
      const rampSec = 0.9;
      try {
        sub.frequency.cancelScheduledValues(t);
        tri.frequency.cancelScheduledValues(t);
        triGain.gain.cancelScheduledValues(t);
        sub.frequency.setValueAtTime(sub.frequency.value, t);
        tri.frequency.setValueAtTime(tri.frequency.value, t);
        triGain.gain.setValueAtTime(triGain.gain.value, t);

        sub.frequency.linearRampToValueAtTime(active ? 54 : 45, t + rampSec);
        tri.frequency.linearRampToValueAtTime(active ? 63.5 : 58, t + rampSec);
        triGain.gain.linearRampToValueAtTime(active ? 0.34 : 0.16, t + rampSec);
      } catch {
        // Ignore
      }
    };
  } else if (id === 'alarm') {
    // Hollow flat low drone + muffled distant hospital siren loop (440 Hz <-> 330 Hz triangle, lowpass).
    targetGain = 0.25;

    const drone = trackSrc(ctx.createOscillator());
    drone.type = 'sine';
    drone.frequency.setValueAtTime(49, ctx.currentTime);
    const droneGain = trackNode(ctx.createGain());
    droneGain.gain.setValueAtTime(0.36, ctx.currentTime);
    drone.connect(droneGain);
    droneGain.connect(bedGain);
    drone.start();

    const droneBeat = trackSrc(ctx.createOscillator());
    droneBeat.type = 'sine';
    droneBeat.frequency.setValueAtTime(52.2, ctx.currentTime);
    const beatGain = trackNode(ctx.createGain());
    beatGain.gain.setValueAtTime(0.18, ctx.currentTime);
    droneBeat.connect(beatGain);
    beatGain.connect(bedGain);
    droneBeat.start();

    // Distant muffled siren loop
    const siren = trackSrc(ctx.createOscillator());
    siren.type = 'triangle';
    siren.frequency.setValueAtTime(440, ctx.currentTime);

    const sirenLp = trackNode(ctx.createBiquadFilter());
    sirenLp.type = 'lowpass';
    sirenLp.frequency.setValueAtTime(540, ctx.currentTime);
    sirenLp.Q.setValueAtTime(0.8, ctx.currentTime);

    const sirenGain = trackNode(ctx.createGain());
    sirenGain.gain.setValueAtTime(0.085, ctx.currentTime);

    siren.connect(sirenLp);
    sirenLp.connect(sirenGain);
    sirenGain.connect(bedGain);
    siren.start();

    let high = true;
    const toggleSiren = () => {
      if (disposed) return;
      high = !high;
      const t = ctx.currentTime;
      try {
        siren.frequency.cancelScheduledValues(t);
        siren.frequency.setValueAtTime(siren.frequency.value, t);
        siren.frequency.linearRampToValueAtTime(high ? 440 : 330, t + 0.85);
      } catch {
        // Ignore
      }
    };
    const sirenTimer = window.setInterval(toggleSiren, 1250);
    timers.push(sirenTimer);
  }

  const dispose = (stopAt: number) => {
    if (disposed) return;
    disposed = true;
    for (const tid of timers) {
      window.clearTimeout(tid);
      window.clearInterval(tid);
    }
    timers.length = 0;
    for (const src of sourcesToStop) {
      safeStop(src, stopAt);
    }
    const cleanupMs = Math.max(50, (stopAt - ctx.currentTime) * 1000 + 80);
    window.setTimeout(() => {
      for (const node of nodesToDisconnect) {
        try {
          node.disconnect();
        } catch {
          // Ignore
        }
      }
    }, cleanupMs);
  };

  return {
    id,
    gain: bedGain,
    targetGain,
    setTension,
    setHeartbeat,
    dispose,
    get disposed() {
      return disposed;
    },
  };
}

function applyAmbientState(): void {
  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx, bgm } = bundle;
  const now = ctx.currentTime;
  const fadeSec = Math.max(0.08, desiredFadeMs / 1000);

  // Smoothly toggle overall bgmBus volume based on user SFX/BGM preference.
  try {
    bgm.gain.cancelScheduledValues(now);
    bgm.gain.setValueAtTime(Math.max(0.0001, bgm.gain.value), now);
    bgm.gain.linearRampToValueAtTime(desiredAudioEnabled ? 1.0 : 0.0001, now + 0.25);
  } catch {
    // Ignore
  }

  // Fade out any non-target beds.
  for (const [bedId, bed] of Array.from(activeBeds.entries())) {
    if (bedId !== desiredBedId || desiredBedId === 'none') {
      try {
        bed.gain.gain.cancelScheduledValues(now);
        bed.gain.gain.setValueAtTime(Math.max(0.0001, bed.gain.gain.value), now);
        bed.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // Ignore
      }
      bed.dispose(now + fadeSec + 0.08);
      activeBeds.delete(bedId);
    }
  }

  if (desiredBedId === 'none') return;

  let currentBed = activeBeds.get(desiredBedId);
  if (!currentBed || currentBed.disposed) {
    currentBed = buildAmbientBed(desiredBedId, ctx, bgm);
    activeBeds.set(desiredBedId, currentBed);
  }

  try {
    currentBed.gain.gain.cancelScheduledValues(now);
    currentBed.gain.gain.setValueAtTime(
      Math.max(0.0001, currentBed.gain.gain.value),
      now,
    );
    currentBed.gain.gain.linearRampToValueAtTime(
      currentBed.targetGain,
      now + fadeSec,
    );
  } catch {
    // Ignore
  }

  currentBed.setTension?.(desiredTension);
  currentBed.setHeartbeat?.(desiredHeartbeat);
}

export interface AmbientOptions {
  enabled: boolean;
  fadeMs?: number;
  tension?: boolean;
  heartbeat?: boolean;
}

export function setAmbientBed(
  bedId: AmbientBedId,
  options: AmbientOptions,
): void {
  desiredBedId = bedId;
  desiredAudioEnabled = options.enabled;
  desiredFadeMs = options.fadeMs ?? 1750;
  desiredTension = Boolean(options.tension);
  desiredHeartbeat = Boolean(options.heartbeat);

  if (audioCtx) {
    if (audioCtx.state === 'suspended' && options.enabled) {
      void audioCtx.resume().catch(() => {});
    }
    applyAmbientState();
  } else if (options.enabled) {
    // Attempt eager creation; browsers will suspend until first gesture and unlockAudio() resumes.
    const bundle = getAudioBundle();
    if (bundle) {
      applyAmbientState();
    }
  }
}

export function unlockAudio(): void {
  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx } = bundle;
  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        applyAmbientState();
      })
      .catch(() => {
        // Ignore autoplay rejection until the next direct user gesture
      });
  } else {
    applyAmbientState();
  }
}

export function loadSfxPreference(): boolean {
  try {
    const raw = window.localStorage.getItem(SFX_STORAGE_KEY);
    if (raw === 'off') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveSfxPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage failures
  }
}

interface PlayBlipOptions {
  speaker?: string;
  char: string;
  enabled: boolean;
}

export function playVoicePreview(speaker?: string): void {
  playDialogueBlip({ speaker, char: 'a', enabled: true });
}

export function playDialogueBlip({
  speaker,
  char,
  enabled,
}: PlayBlipOptions): void {
  if (!enabled) return;
  if (!char || SKIP_CHAR_REGEX.test(char)) return;

  const nowMs = performance.now();
  const minGapMs = speaker === 'Imolie' ? 38 : 48;
  if (nowMs - lastBlipTimeMs < minGapMs) return;

  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx, sfx } = bundle;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  lastBlipTimeMs = nowMs;
  const now = ctx.currentTime;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (speaker === 'Emmie') {
      osc.type = 'triangle';
      const freq = 190 + Math.random() * 30;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.085);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfx);

      osc.start(now);
      osc.stop(now + 0.095);
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      return;
    }

    if (speaker === 'Imolie') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      osc.connect(gain);
      gain.connect(sfx);

      osc.start(now);
      osc.stop(now + 0.054);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      return;
    }

    if (speaker === 'Orderly 1' || speaker === 'Orderly 2') {
      osc.type = 'sawtooth';
      const baseFreq = speaker === 'Orderly 1' ? 132 : 158;
      osc.frequency.setValueAtTime(baseFreq + Math.random() * 14, now);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.046);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfx);

      osc.start(now);
      osc.stop(now + 0.052);
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      return;
    }

    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(gain);
    gain.connect(sfx);

    osc.start(now);
    osc.stop(now + 0.044);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  } catch {
    // Fail silently
  }
}

/**
 * Play a short burst of filtered white noise (reusable for clicks, scrapes, snaps, impacts).
 */
function triggerNoiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    startOffset?: number;
    duration: number;
    peak: number;
    filterType: BiquadFilterType;
    freq: number;
    q?: number;
  },
): void {
  const t = ctx.currentTime + (opts.startOffset ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getWhiteNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(opts.freq, t);
  if (opts.q) filter.Q.setValueAtTime(opts.q, t);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(opts.peak, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  src.start(t);
  src.stop(t + opts.duration + 0.02);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
}

function triggerToneDrop(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    startOffset?: number;
    type: OscillatorType;
    startFreq: number;
    endFreq: number;
    duration: number;
    peak: number;
    attack?: number;
  },
): void {
  const t = ctx.currentTime + (opts.startOffset ?? 0);
  const osc = ctx.createOscillator();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.startFreq, t);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(20, opts.endFreq),
    t + opts.duration,
  );

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(opts.peak, t + (opts.attack ?? 0.004));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(t);
  osc.stop(t + opts.duration + 0.02);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

export function playSfxCue(cue: SfxCueId, enabled: boolean): void {
  if (!enabled) return;
  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx, sfx } = bundle;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  try {
    switch (cue) {
      case 'click': {
        // Crisp short mechanical metal latch (highpass noise burst + 800 Hz -> 200 Hz drop).
        triggerNoiseBurst(ctx, sfx, {
          duration: 0.045,
          peak: 0.24,
          filterType: 'highpass',
          freq: 1900,
        });
        triggerToneDrop(ctx, sfx, {
          type: 'square',
          startFreq: 800,
          endFreq: 200,
          duration: 0.042,
          peak: 0.14,
          attack: 0.002,
        });
        break;
      }

      case 'buzz': {
        // Brief electrical ballast buzz (120 Hz sawtooth burst modulated with noise, ~0.25s).
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(120, now);

        const lfo = ctx.createOscillator();
        lfo.type = 'square';
        lfo.frequency.setValueAtTime(28, now);
        const lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(0.06, now);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(420, now);
        bp.Q.setValueAtTime(1.4, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.015);
        g.gain.setValueAtTime(0.11, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        osc.connect(bp);
        bp.connect(g);
        g.connect(sfx);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.29);
        lfo.stop(now + 0.29);
        osc.onended = () => {
          osc.disconnect();
          lfo.disconnect();
          lfoGain.disconnect();
          bp.disconnect();
          g.disconnect();
        };

        triggerNoiseBurst(ctx, sfx, {
          duration: 0.25,
          peak: 0.1,
          filterType: 'bandpass',
          freq: 1400,
          q: 2.2,
        });
        break;
      }

      case 'pen_tap': {
        // Faint dry double-tick / filtered noise brush on clipboard.
        triggerNoiseBurst(ctx, sfx, {
          duration: 0.032,
          peak: 0.11,
          filterType: 'bandpass',
          freq: 2600,
          q: 3.0,
        });
        triggerNoiseBurst(ctx, sfx, {
          startOffset: 0.11,
          duration: 0.038,
          peak: 0.09,
          filterType: 'bandpass',
          freq: 3100,
          q: 3.2,
        });
        break;
      }

      case 'creak': {
        // Slow eerie metallic groan (pitch-swept low triangle + bandpass noise).
        const now = ctx.currentTime;
        const dur = 0.95;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(92, now + dur * 0.5);
        osc.frequency.exponentialRampToValueAtTime(128, now + dur * 0.78);
        osc.frequency.exponentialRampToValueAtTime(76, now + dur);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(340, now);
        bp.Q.setValueAtTime(5.2, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        osc.connect(bp);
        bp.connect(g);
        g.connect(sfx);
        osc.start(now);
        osc.stop(now + dur + 0.04);
        osc.onended = () => {
          osc.disconnect();
          bp.disconnect();
          g.disconnect();
        };

        triggerNoiseBurst(ctx, sfx, {
          duration: dur * 0.9,
          peak: 0.055,
          filterType: 'bandpass',
          freq: 620,
          q: 4.5,
        });
        break;
      }

      case 'clank': {
        // Sharp hollow metallic ping + low muffled thump.
        triggerToneDrop(ctx, sfx, {
          type: 'triangle',
          startFreq: 980,
          endFreq: 520,
          duration: 0.28,
          peak: 0.14,
          attack: 0.003,
        });
        triggerToneDrop(ctx, sfx, {
          type: 'sine',
          startFreq: 115,
          endFreq: 48,
          duration: 0.14,
          peak: 0.22,
          attack: 0.004,
        });
        triggerNoiseBurst(ctx, sfx, {
          duration: 0.06,
          peak: 0.14,
          filterType: 'bandpass',
          freq: 1600,
          q: 3.0,
        });
        break;
      }

      case 'footsteps': {
        // Pair of heavy muffled boot steps on concrete.
        for (const offset of [0, 0.24, 0.46]) {
          triggerToneDrop(ctx, sfx, {
            startOffset: offset,
            type: 'sine',
            startFreq: 96,
            endFreq: 38,
            duration: 0.12,
            peak: 0.2,
            attack: 0.005,
          });
          triggerNoiseBurst(ctx, sfx, {
            startOffset: offset,
            duration: 0.075,
            peak: 0.08,
            filterType: 'lowpass',
            freq: 460,
          });
        }
        break;
      }

      case 'thud': {
        // Heavy low-end impact punch (120 Hz -> 35 Hz sine + short noise burst).
        triggerToneDrop(ctx, sfx, {
          type: 'sine',
          startFreq: 120,
          endFreq: 35,
          duration: 0.26,
          peak: 0.42,
          attack: 0.003,
        });
        triggerNoiseBurst(ctx, sfx, {
          duration: 0.13,
          peak: 0.22,
          filterType: 'lowpass',
          freq: 520,
        });
        break;
      }

      case 'crack': {
        // Sharp dry snap against the metal railing.
        triggerNoiseBurst(ctx, sfx, {
          duration: 0.055,
          peak: 0.28,
          filterType: 'highpass',
          freq: 1400,
        });
        triggerToneDrop(ctx, sfx, {
          type: 'triangle',
          startFreq: 640,
          endFreq: 110,
          duration: 0.065,
          peak: 0.2,
          attack: 0.002,
        });
        break;
      }

      case 'smack': {
        // High-impact metallic baton crack + low punch.
        triggerToneDrop(ctx, sfx, {
          type: 'sine',
          startFreq: 145,
          endFreq: 42,
          duration: 0.22,
          peak: 0.36,
          attack: 0.002,
        });
        triggerToneDrop(ctx, sfx, {
          type: 'triangle',
          startFreq: 1520,
          endFreq: 420,
          duration: 0.18,
          peak: 0.22,
          attack: 0.002,
        });
        triggerNoiseBurst(ctx, sfx, {
          duration: 0.095,
          peak: 0.32,
          filterType: 'bandpass',
          freq: 1950,
          q: 1.6,
        });
        break;
      }

      case 'clatter': {
        // Fast cluster of 4 tiny decaying metallic pings (dropped steel tray).
        const offsets = [0, 0.06, 0.145, 0.26];
        for (let i = 0; i < offsets.length; i += 1) {
          const offset = offsets[i];
          const base = 1350 + Math.random() * 1450;
          const decay = 0.22 - i * 0.03;
          triggerToneDrop(ctx, sfx, {
            startOffset: offset,
            type: i % 2 === 0 ? 'sine' : 'triangle',
            startFreq: base,
            endFreq: base * 0.88,
            duration: decay,
            peak: 0.14 - i * 0.022,
            attack: 0.002,
          });
          triggerNoiseBurst(ctx, sfx, {
            startOffset: offset,
            duration: 0.04,
            peak: 0.09 - i * 0.015,
            filterType: 'highpass',
            freq: 2800,
          });
        }
        break;
      }
    }
  } catch {
    // Fail silently
  }
}

export function playStepThud(enabled: boolean): void {
  if (!enabled) return;
  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx, sfx } = bundle;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  try {
    triggerToneDrop(ctx, sfx, {
      type: 'sine',
      startFreq: 90,
      endFreq: 42,
      duration: 0.11,
      peak: 0.22,
      attack: 0.006,
    });
  } catch {
    // Ignore
  }
}

export function playStumbleThud(enabled: boolean): void {
  if (!enabled) return;
  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx, sfx } = bundle;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  try {
    triggerToneDrop(ctx, sfx, {
      type: 'sine',
      startFreq: 105,
      endFreq: 34,
      duration: 0.19,
      peak: 0.28,
      attack: 0.004,
    });
    triggerNoiseBurst(ctx, sfx, {
      duration: 0.14,
      peak: 0.15,
      filterType: 'bandpass',
      freq: 520,
      q: 1.4,
    });
  } catch {
    // Ignore
  }
}

export function playStruggleMashTick(enabled: boolean, progress: number): void {
  if (!enabled) return;
  const bundle = getAudioBundle();
  if (!bundle) return;
  const { ctx, sfx } = bundle;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  try {
    const p = Math.max(0, Math.min(1, progress));
    triggerToneDrop(ctx, sfx, {
      type: 'triangle',
      startFreq: 130 + p * 110,
      endFreq: 55 + p * 25,
      duration: 0.075,
      peak: 0.18 + p * 0.08,
      attack: 0.003,
    });
    triggerNoiseBurst(ctx, sfx, {
      duration: 0.032,
      peak: 0.08,
      filterType: 'highpass',
      freq: 1500,
    });
  } catch {
    // Ignore
  }
}
