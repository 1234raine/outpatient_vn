import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import {
  loadSfxPreference,
  playDialogueBlip,
  playSfxCue,
  playStepThud,
  playStruggleMashTick,
  playStumbleThud,
  playVoicePreview,
  resetBlipCadence,
  saveSfxPreference,
  setAmbientBed,
  unlockAudio,
} from '../vn/audio';
import { BACKGROUNDS, SPRITES } from '../vn/assets';
import { ROOMS } from '../vn/rooms';
import { INITIAL_SCENE_ID, SCENES } from '../vn/script';
import { hasSavedProgress, loadProgress, saveProgress } from '../vn/storage';
import type {
  AmbientBedId,
  BackgroundId,
  ChoiceOption,
  HistoryEntry,
  MinigameId,
  RoomHotspot,
  RoomId,
  SpriteId,
  StageMode,
} from '../vn/types';
import { BalanceMinigame } from './BalanceMinigame';
import { RoomExplorationLayer } from './RoomExplorationLayer';
import { CatchTimingGame, StruggleMashGame } from './StruggleMinigames';
import { TitleScreen } from './TitleScreen';

interface InlineSegment {
  text: string;
  italic: boolean;
}

/**
 * Splits *italic* inline segments and returns a clean typed slice
 * without displaying raw asterisk delimiters.
 */
function renderFormattedSlice(
  text: string,
  typedLength: number,
  forceItalic: boolean,
) {
  const sliced = text.slice(0, typedLength);
  if (forceItalic) {
    return <em className="italic text-white/85">{sliced}</em>;
  }
  if (!text.includes('*')) {
    return sliced;
  }

  const segments: InlineSegment[] = [];
  let inItalic = false;
  let buffer = '';
  for (let i = 0; i < sliced.length; i += 1) {
    const ch = sliced[i];
    if (ch === '*') {
      if (buffer) {
        segments.push({ text: buffer, italic: inItalic });
        buffer = '';
      }
      inItalic = !inItalic;
      continue;
    }
    buffer += ch;
  }
  if (buffer) {
    segments.push({ text: buffer, italic: inItalic });
  }

  return segments.map((seg, idx) =>
    seg.italic ? (
      <em key={idx} className="italic">
        {seg.text}
      </em>
    ) : (
      <span key={idx}>{seg.text}</span>
    ),
  );
}

function getCharacterDelay(char: string, speaker?: string): number {
  // Imolie speaks with a flat, clipped, clinical cadence;
  // Emmie carries a heavier, tired, breathing rhythm.
  if (speaker === 'Imolie') {
    if (char === '.' || char === '!' || char === '?' || char === '…') return 135;
    if (char === '—') return 110;
    if (char === ',' || char === ';' || char === ':') return 75;
    return 22;
  }

  if (char === '.' || char === '!' || char === '?' || char === '…') return 260;
  if (char === '—') return 175;
  if (char === ',' || char === ';' || char === ':') return 125;
  return speaker === 'Emmie' ? 32 : 26;
}

export function VisualNovelStage() {
  const [mode, setMode] = useState<StageMode>('title');
  const [sceneId, setSceneId] = useState<string>(INITIAL_SCENE_ID);
  const [lineIndex, setLineIndex] = useState<number>(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const [roomId, setRoomId] = useState<RoomId | null>(null);
  const [inspectedIds, setInspectedIds] = useState<string[]>([]);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [hotspotLineIndex, setHotspotLineIndex] = useState<number>(0);

  const [activeMinigameId, setActiveMinigameId] = useState<MinigameId | null>(null);
  const [minigameSteps, setMinigameSteps] = useState<number>(0);
  const [minigameSprite, setMinigameSprite] = useState<SpriteId>('emmie_uncertain');
  const [stageMotion, setStageMotion] = useState<{
    kind: '' | 'bob' | 'shake';
    seq: number;
  }>({ kind: '', seq: 0 });
  const [flashSeq, setFlashSeq] = useState<number>(0);
  const motionTimerRef = useRef<number | null>(null);
  const spriteResetTimerRef = useRef<number | null>(null);
  const lastCueKeyRef = useRef<string>('');

  const [typedLength, setTypedLength] = useState<number>(0);
  const [autoMode, setAutoMode] = useState<boolean>(false);
  const [skipMode, setSkipMode] = useState<boolean>(false);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => loadSfxPreference());
  const [saveExists, setSaveExists] = useState<boolean>(() => hasSavedProgress());
  const [notice, setNotice] = useState<string | null>(null);
  const [failedBgs, setFailedBgs] = useState<Record<string, boolean>>({});
  const noticeTimerRef = useRef<number | null>(null);

  const scene = SCENES[sceneId] ?? SCENES[INITIAL_SCENE_ID];
  const currentRoom = roomId ? ROOMS[roomId] : null;
  const activeHotspot =
    mode === 'explore' && currentRoom && activeHotspotId
      ? (currentRoom.hotspots.find((h) => h.id === activeHotspotId) ?? null)
      : null;

  const currentScriptLine = scene.lines[lineIndex];
  const currentHotspotLine = activeHotspot
    ? activeHotspot.lines[hotspotLineIndex]
    : undefined;

  const isHoldBlack =
    mode === 'dialogue' && Boolean(currentScriptLine?.holdBlack);
  const isInspectingHotspot = mode === 'explore' && activeHotspot !== null;
  const isDialogueVisible =
    (mode === 'dialogue' && !isHoldBlack) || isInspectingHotspot;
  const isRoomOverlayVisible = mode === 'explore' && activeHotspot === null;

  const fullText = isInspectingHotspot
    ? (currentHotspotLine?.text ?? '')
    : mode === 'dialogue'
      ? (currentScriptLine?.text ?? '')
      : '';

  const speakerLabel = isInspectingHotspot
    ? currentHotspotLine?.speaker
    : mode === 'dialogue'
      ? currentScriptLine?.speaker
      : undefined;

  const contextLabel = isInspectingHotspot ? activeHotspot?.label : undefined;
  const isItalicLine = mode === 'dialogue' && Boolean(currentScriptLine?.italic);

  const isTyping = isDialogueVisible && typedLength < fullText.length;
  const hasChoices =
    mode === 'dialogue' &&
    !isTyping &&
    Boolean(currentScriptLine?.choices && currentScriptLine.choices.length > 0);

  const activeBackground: BackgroundId =
    mode === 'scene_end'
      ? 'black'
      : mode === 'explore' && currentRoom
        ? currentRoom.background
        : (currentScriptLine?.background ?? 'black');

  const activeSprite: SpriteId | null =
    mode === 'scene_end'
      ? null
      : mode === 'minigame'
        ? minigameSprite
        : isInspectingHotspot
          ? (currentHotspotLine?.sprite ?? null)
          : mode === 'explore'
            ? null
            : (currentScriptLine?.sprite ?? null);

  const inspectedSet = useMemo(() => new Set(inspectedIds), [inspectedIds]);
  const backgroundEntries = useMemo(() => Object.values(BACKGROUNDS), []);
  const spriteEntries = useMemo(() => Object.values(SPRITES), []);

  // Preload all backgrounds and sprites so transitions never flash blank.
  useEffect(() => {
    for (const bg of backgroundEntries) {
      if (bg.src) {
        const img = new Image();
        img.src = bg.src;
      }
    }
    for (const sprite of spriteEntries) {
      const img = new Image();
      img.src = sprite.src;
    }
  }, [backgroundEntries, spriteEntries]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (motionTimerRef.current !== null) {
        window.clearTimeout(motionTimerRef.current);
      }
      if (spriteResetTimerRef.current !== null) {
        window.clearTimeout(spriteResetTimerRef.current);
      }
    };
  }, []);

  // Unlock/resume AudioContext automatically on the first click or keypress.
  useEffect(() => {
    const handleUnlock = () => {
      unlockAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Reset typewriter when changing active line or hotspot.
  const activeLineKey = isInspectingHotspot
    ? `hotspot:${activeHotspotId}:${hotspotLineIndex}`
    : mode === 'dialogue'
      ? `scene:${sceneId}:${lineIndex}`
      : 'none';

  useEffect(() => {
    if (!isDialogueVisible) return;
    resetBlipCadence();
    if (skipMode) {
      setTypedLength(fullText.length);
    } else {
      setTypedLength(0);
    }
  }, [activeLineKey, isDialogueVisible, fullText.length, skipMode]);

  // Typewriter progression with synced voice blips.
  useEffect(() => {
    if (!isDialogueVisible || skipMode) return;
    if (typedLength >= fullText.length) return;

    const prevChar = typedLength > 0 ? fullText[typedLength - 1] : '';
    const delay =
      typedLength === 0 ? 18 : getCharacterDelay(prevChar, speakerLabel);

    const timer = window.setTimeout(() => {
      const nextChar = fullText[typedLength];
      playDialogueBlip({
        speaker: speakerLabel,
        char: nextChar,
        enabled: sfxEnabled,
      });
      setTypedLength((prev) => Math.min(prev + 1, fullText.length));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    typedLength,
    fullText,
    isDialogueVisible,
    skipMode,
    speakerLabel,
    sfxEnabled,
  ]);

  const advanceLine = useCallback(() => {
    if (!isDialogueVisible) return;

    if (typedLength < fullText.length) {
      setTypedLength(fullText.length);
      return;
    }

    // Hotspot inspection progression
    if (isInspectingHotspot && activeHotspot) {
      if (hotspotLineIndex + 1 < activeHotspot.lines.length) {
        setHotspotLineIndex(hotspotLineIndex + 1);
        return;
      }

      setInspectedIds((prev) =>
        prev.includes(activeHotspot.id) ? prev : [...prev, activeHotspot.id],
      );
      setAutoMode(false);
      setSkipMode(false);
      setActiveHotspotId(null);
      setHotspotLineIndex(0);
      return;
    }

    // Main script progression
    if (currentScriptLine?.choices && currentScriptLine.choices.length > 0) {
      setAutoMode(false);
      setSkipMode(false);
      return;
    }

    // Trigger interactive mini-game if configured on this line
    if (currentScriptLine?.triggerMinigameId) {
      const nextGame = currentScriptLine.triggerMinigameId;
      setAutoMode(false);
      setSkipMode(false);
      setActiveMinigameId(nextGame);
      setMinigameSteps(0);
      setMinigameSprite(
        nextGame === 'struggle_mash'
          ? 'emmie_snapped'
          : nextGame === 'catch_timing'
            ? 'emmie_defensive'
            : 'emmie_uncertain',
      );
      setStageMotion({ kind: '', seq: 0 });
      setMode('minigame');
      return;
    }

    setHistory((prev) => [...prev, { sceneId, lineIndex }]);

    if (lineIndex + 1 < scene.lines.length) {
      setLineIndex(lineIndex + 1);
      return;
    }

    if (scene.onEndExploreRoomId && ROOMS[scene.onEndExploreRoomId]) {
      const nextRoomId = scene.onEndExploreRoomId;
      setAutoMode(false);
      setSkipMode(false);
      if (roomId !== nextRoomId) {
        setInspectedIds([]);
      }
      setRoomId(nextRoomId);
      setActiveHotspotId(null);
      setHotspotLineIndex(0);
      setMode('explore');
      return;
    }

    if (currentScriptLine?.nextSceneId && SCENES[currentScriptLine.nextSceneId]) {
      setSceneId(currentScriptLine.nextSceneId);
      setLineIndex(0);
      return;
    }

    setAutoMode(false);
    setSkipMode(false);
    setMode('scene_end');
  }, [
    isDialogueVisible,
    typedLength,
    fullText.length,
    isInspectingHotspot,
    activeHotspot,
    hotspotLineIndex,
    currentScriptLine,
    sceneId,
    lineIndex,
    scene.lines.length,
    scene.onEndExploreRoomId,
  ]);

  const handleStageAdvance = useCallback(() => {
    unlockAudio();
    if (skipMode) {
      setSkipMode(false);
    }
    advanceLine();
  }, [skipMode, advanceLine]);

  const handleSelectHotspot = useCallback((hotspot: RoomHotspot) => {
    unlockAudio();
    setAutoMode(false);
    setSkipMode(false);
    setActiveHotspotId(hotspot.id);
    setHotspotLineIndex(0);
    setTypedLength(0);
  }, []);

  const handleBack = useCallback(() => {
    setAutoMode(false);
    setSkipMode(false);

    if (mode === 'scene_end') {
      setMode('dialogue');
      setTypedLength(scene.lines[lineIndex]?.text.length ?? 0);
      return;
    }

    if (mode === 'minigame') {
      setActiveMinigameId(null);
      setMinigameSteps(0);
      setStageMotion({ kind: '', seq: 0 });
      setMode('dialogue');
      setTypedLength(scene.lines[lineIndex]?.text.length ?? 0);
      return;
    }

    if (isInspectingHotspot) {
      if (hotspotLineIndex > 0) {
        setHotspotLineIndex(hotspotLineIndex - 1);
      } else {
        setActiveHotspotId(null);
        setHotspotLineIndex(0);
      }
      return;
    }

    if (mode === 'explore') {
      setMode('dialogue');
      setLineIndex(Math.max(0, scene.lines.length - 1));
      setTypedLength(0);
      return;
    }

    if (history.length > 0) {
      const prevEntry = history[history.length - 1];
      setHistory((prev) => prev.slice(0, -1));
      setSceneId(prevEntry.sceneId);
      setLineIndex(prevEntry.lineIndex);
      return;
    }

    if (
      lineIndex === 0 &&
      roomId &&
      ROOMS[roomId] &&
      ROOMS[roomId].nextSceneId === sceneId
    ) {
      setMode('explore');
      setActiveHotspotId(null);
      setHotspotLineIndex(0);
      return;
    }

    if (lineIndex > 0) {
      setLineIndex(lineIndex - 1);
    }
  }, [
    mode,
    roomId,
    sceneId,
    scene.lines,
    lineIndex,
    isInspectingHotspot,
    hotspotLineIndex,
    history,
  ]);

  const handleToggleAuto = useCallback(() => {
    setSkipMode(false);
    setAutoMode((prev) => !prev);
  }, []);

  const handleToggleSkip = useCallback(() => {
    setAutoMode(false);
    setSkipMode((prev) => {
      const next = !prev;
      if (next && isDialogueVisible) {
        setTypedLength(fullText.length);
      }
      return next;
    });
  }, [isDialogueVisible, fullText.length]);

  const handleSave = useCallback(() => {
    if (mode === 'title') return;
    const saved = saveProgress({
      mode: mode === 'minigame' ? 'dialogue' : mode,
      sceneId,
      lineIndex,
      roomId: roomId ?? undefined,
      inspectedIds,
    });
    if (saved) {
      setSaveExists(true);
      showNotice('Saved');
    } else {
      showNotice('Save failed');
    }
  }, [mode, sceneId, lineIndex, roomId, inspectedIds, showNotice]);

  const handleLoad = useCallback(() => {
    unlockAudio();
    const loaded = loadProgress();
    if (!loaded) {
      setSaveExists(false);
      showNotice('No save');
      return;
    }
    setAutoMode(false);
    setSkipMode(false);
    setHistory([]);
    lastCueKeyRef.current = '';
    setSceneId(loaded.sceneId);
    setLineIndex(loaded.lineIndex);
    setRoomId(loaded.roomId ?? null);
    setInspectedIds(loaded.inspectedIds ?? []);
    setActiveHotspotId(null);
    setHotspotLineIndex(0);
    setMode(loaded.mode && loaded.mode !== 'title' ? loaded.mode : 'dialogue');
    setTypedLength(0);
    setSaveExists(true);
    showNotice('Loaded');
  }, [showNotice]);

  const handleToggleAudio = useCallback(() => {
    unlockAudio();
    setSfxEnabled((prev) => {
      const next = !prev;
      saveSfxPreference(next);
      if (next) {
        playVoicePreview(mode === 'title' ? 'Emmie' : speakerLabel);
      }
      return next;
    });
  }, [mode, speakerLabel]);

  const handleNewGame = useCallback(() => {
    unlockAudio();
    setAutoMode(false);
    setSkipMode(false);
    setHistory([]);
    lastCueKeyRef.current = '';
    setSceneId(INITIAL_SCENE_ID);
    setLineIndex(0);
    setRoomId(null);
    setInspectedIds([]);
    setActiveHotspotId(null);
    setHotspotLineIndex(0);
    setActiveMinigameId(null);
    setMinigameSteps(0);
    setStageMotion({ kind: '', seq: 0 });
    setTypedLength(0);
    setMode('dialogue');
  }, []);

  const handleContinueFromRoom = useCallback(() => {
    setAutoMode(false);
    setSkipMode(false);
    setActiveHotspotId(null);
    setHotspotLineIndex(0);

    if (currentRoom?.nextSceneId && SCENES[currentRoom.nextSceneId]) {
      setHistory([]);
      setSceneId(currentRoom.nextSceneId);
      setLineIndex(0);
      setTypedLength(0);
      setMode('dialogue');
      return;
    }

    setMode('scene_end');
  }, [currentRoom]);

  const handleRestart = useCallback(() => {
    unlockAudio();
    setAutoMode(false);
    setSkipMode(false);
    setHistory([]);
    lastCueKeyRef.current = '';
    setMode('dialogue');
    setSceneId(INITIAL_SCENE_ID);
    setLineIndex(0);
    setRoomId(null);
    setInspectedIds([]);
    setActiveHotspotId(null);
    setHotspotLineIndex(0);
    setActiveMinigameId(null);
    setMinigameSteps(0);
    setStageMotion({ kind: '', seq: 0 });
    setTypedLength(0);
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setAutoMode(false);
    setSkipMode(false);
    setActiveHotspotId(null);
    setHotspotLineIndex(0);
    setActiveMinigameId(null);
    setStageMotion({ kind: '', seq: 0 });
    setSaveExists(hasSavedProgress());
    lastCueKeyRef.current = '';
    setMode('title');
  }, []);

  const triggerStageMotion = useCallback((kind: 'bob' | 'shake', durationMs: number) => {
    setStageMotion((prev) => ({ kind, seq: prev.seq + 1 }));
    if (motionTimerRef.current !== null) {
      window.clearTimeout(motionTimerRef.current);
    }
    motionTimerRef.current = window.setTimeout(() => {
      setStageMotion((prev) => ({ ...prev, kind: '' }));
      motionTimerRef.current = null;
    }, durationMs);
  }, []);

  const triggerImpactFlash = useCallback(() => {
    setFlashSeq((prev) => prev + 1);
  }, []);

  // Trigger one-shot dramatic cues (SFX, screen shake, white flash) when entering specific lines.
  useEffect(() => {
    if (mode !== 'dialogue') return;
    if (lastCueKeyRef.current === activeLineKey) return;
    lastCueKeyRef.current = activeLineKey;

    if (currentScriptLine?.sfx) {
      playSfxCue(currentScriptLine.sfx, sfxEnabled);
    }
    if (currentScriptLine?.shakeOnEnter) {
      triggerStageMotion('shake', 380);
    }
    if (currentScriptLine?.flashOnEnter) {
      triggerImpactFlash();
    }
  }, [
    mode,
    activeLineKey,
    currentScriptLine?.sfx,
    currentScriptLine?.shakeOnEnter,
    currentScriptLine?.flashOnEnter,
    sfxEnabled,
    triggerStageMotion,
    triggerImpactFlash,
  ]);

  const handleMinigameStep = useCallback(
    (stepCount: number) => {
      setMinigameSteps(stepCount);
      setMinigameSprite(stepCount % 2 === 0 ? 'emmie_idle' : 'emmie_uncertain');
      playStepThud(sfxEnabled);
      triggerStageMotion('bob', 270);
    },
    [sfxEnabled, triggerStageMotion],
  );

  const handleMinigameStumble = useCallback(
    (stumbleCount: number) => {
      const stumblePose: SpriteId =
        stumbleCount % 2 === 1 ? 'emmie_defensive' : 'emmie_fidget';
      setMinigameSprite(stumblePose);
      playStumbleThud(sfxEnabled);
      triggerStageMotion('shake', 380);
      if (spriteResetTimerRef.current !== null) {
        window.clearTimeout(spriteResetTimerRef.current);
      }
      spriteResetTimerRef.current = window.setTimeout(() => {
        setMinigameSprite('emmie_uncertain');
        spriteResetTimerRef.current = null;
      }, 950);
    },
    [sfxEnabled, triggerStageMotion],
  );

  const handleMinigameComplete = useCallback(() => {
    const resumeId = currentScriptLine?.afterMinigameLineId;
    const resumeIndex = resumeId
      ? scene.lines.findIndex((l) => l.id === resumeId)
      : -1;

    setHistory((prev) => [...prev, { sceneId, lineIndex }]);
    setActiveMinigameId(null);
    setMinigameSteps(0);
    setStageMotion({ kind: '', seq: 0 });
    setAutoMode(false);
    setSkipMode(false);
    setMode('dialogue');

    if (resumeIndex >= 0) {
      setLineIndex(resumeIndex);
    } else if (lineIndex + 1 < scene.lines.length) {
      setLineIndex(lineIndex + 1);
    }
    setTypedLength(0);
  }, [currentScriptLine, scene.lines, sceneId, lineIndex]);

  const handleChoiceSelect = useCallback(
    (choice: ChoiceOption) => {
      const targetSceneId =
        choice.nextSceneId && SCENES[choice.nextSceneId]
          ? choice.nextSceneId
          : sceneId;
      const targetScene = SCENES[targetSceneId];
      const targetIndex =
        typeof choice.nextLineIndex === 'number' &&
        choice.nextLineIndex >= 0 &&
        choice.nextLineIndex < targetScene.lines.length
          ? choice.nextLineIndex
          : 0;

      setHistory((prev) => [...prev, { sceneId, lineIndex }]);
      setSceneId(targetSceneId);
      setLineIndex(targetIndex);
      setTypedLength(0);
    },
    [sceneId, lineIndex],
  );

  // Auto-advance timer when Auto mode is enabled.
  useEffect(() => {
    if (!autoMode || !isDialogueVisible || isTyping || hasChoices) return;

    const readPauseMs = Math.max(1200, Math.min(3400, fullText.length * 42));
    const timer = window.setTimeout(() => {
      advanceLine();
    }, readPauseMs);

    return () => window.clearTimeout(timer);
  }, [autoMode, isDialogueVisible, isTyping, hasChoices, fullText.length, advanceLine]);

  // Skip-mode rapid advance timer.
  useEffect(() => {
    if (!skipMode || !isDialogueVisible || hasChoices) return;

    const timer = window.setTimeout(() => {
      advanceLine();
    }, 115);

    return () => window.clearTimeout(timer);
  }, [skipMode, isDialogueVisible, hasChoices, activeLineKey, advanceLine]);

  // Keyboard shortcuts.
  useEffect(() => {
    if (mode === 'minigame' || mode === 'title') return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInteractiveElement =
        target &&
        (target.tagName === 'BUTTON' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (event.code === 'Space' || event.code === 'Enter') {
        if (isInteractiveElement) return;
        if (isDialogueVisible && !hasChoices) {
          event.preventDefault();
          handleStageAdvance();
        }
        return;
      }

      if (event.code === 'ArrowLeft' || event.code === 'Backspace') {
        if (isInteractiveElement) return;
        event.preventDefault();
        handleBack();
        return;
      }

      if (event.key.toLowerCase() === 'a' && !event.metaKey && !event.ctrlKey) {
        if (isDialogueVisible) handleToggleAuto();
        return;
      }

      if (event.key.toLowerCase() === 's' && !event.metaKey && !event.ctrlKey) {
        handleSave();
        return;
      }

      if (event.key.toLowerCase() === 'l' && !event.metaKey && !event.ctrlKey) {
        handleLoad();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    isDialogueVisible,
    hasChoices,
    handleStageAdvance,
    handleBack,
    handleToggleAuto,
    handleSave,
    handleLoad,
  ]);

  const stopPropagation = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
  };

  const canGoBack =
    mode === 'scene_end' ||
    mode === 'explore' ||
    history.length > 0 ||
    lineIndex > 0 ||
    Boolean(roomId && ROOMS[roomId]?.nextSceneId === sceneId);
  const isHardCut = mode === 'dialogue' && Boolean(currentScriptLine?.hardCut);
  const fadeMs = mode === 'dialogue' ? (currentScriptLine?.backgroundFadeMs ?? 0) : 0;
  const bgTransitionClass = isHardCut
    ? 'duration-0'
    : fadeMs >= 1600
      ? 'duration-[1800ms]'
      : fadeMs >= 900
        ? 'duration-[1200ms]'
        : 'duration-[700ms]';
  const isHospitalLit = activeBackground !== 'black';
  const isEmergencyDark =
    isHospitalLit &&
    (mode === 'explore'
      ? Boolean(currentRoom?.emergencyOverlay)
      : mode === 'dialogue' && Boolean(currentScriptLine?.emergencyOverlay));
  const isDimLateNight =
    !isEmergencyDark &&
    mode === 'dialogue' &&
    isHospitalLit &&
    Boolean(currentScriptLine?.dimOverlay);
  const isLightFlickering =
    mode === 'dialogue' &&
    isHospitalLit &&
    Boolean(currentScriptLine?.lightFlicker);

  // Sync procedural Web Audio API ambient BGM bed across Title Screen and Scenes 1–6.
  const targetAmbientBed: AmbientBedId = useMemo(() => {
    if (mode === 'title') return 'title';
    if (mode === 'scene_end' || isHoldBlack) return 'none';
    if (mode === 'explore') {
      return roomId === 'dark_hallway_explore' ? 'dark_hallway' : 'hospital_room';
    }
    if (sceneId.startsWith('scene_6')) {
      return isEmergencyDark ? 'alarm' : 'stairwell';
    }
    if (sceneId.startsWith('scene_5')) {
      return 'dark_hallway';
    }
    if (sceneId.startsWith('scene_3')) {
      return 'exam_hallway';
    }
    return 'hospital_room';
  }, [mode, isHoldBlack, roomId, sceneId, isEmergencyDark]);

  useEffect(() => {
    setAmbientBed(targetAmbientBed, {
      enabled: sfxEnabled,
      fadeMs: targetAmbientBed === 'none' ? 2000 : 1750,
      tension:
        mode === 'minigame' &&
        (activeMinigameId === 'struggle_mash' || activeMinigameId === 'catch_timing'),
      heartbeat: mode === 'minigame' && activeMinigameId === 'balance_walk',
    });
  }, [targetAmbientBed, sfxEnabled, mode, activeMinigameId]);

  useEffect(() => {
    return () => {
      setAmbientBed('none', { enabled: false, fadeMs: 250 });
    };
  }, []);

  return (
    <main className="w-screen h-screen bg-black flex items-center justify-center overflow-hidden">
      <div
        className="vn-stage"
        role="region"
        aria-label="Visual Novel Stage"
        onClick={isDialogueVisible && !hasChoices ? handleStageAdvance : undefined}
      >
        {/* Motion wrapper for step bob & stumble shake during mini-games */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            stageMotion.kind === 'bob'
              ? 'vn-step-bob'
              : stageMotion.kind === 'shake'
                ? 'vn-stumble-shake'
                : ''
          }`}
        >
          {/* Background Layer: pure black base with cross-fading scene backdrops */}
          <div
            className={`absolute inset-0 bg-black pointer-events-none ${
              isLightFlickering ? 'vn-light-flicker' : ''
            }`}
          >
            {backgroundEntries.map((bg) => {
              if (!bg.src) return null;
              const isActive = activeBackground === bg.id;
              const didFail = failedBgs[bg.id];
              const hallScale =
                mode === 'minigame' && bg.id === 'exam_hallway'
                  ? 1 + minigameSteps * 0.0085
                  : 1;
              return (
                <div
                  key={bg.id}
                  className={`vn-fade absolute inset-0 transition-opacity ease-out ${bgTransitionClass} ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{ backgroundColor: bg.color }}
                >
                  {!didFail && (
                    <img
                      src={bg.src}
                      alt={bg.alt}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedBgs((prev) => ({ ...prev, [bg.id]: true }))
                      }
                      style={{
                        transform: `scale(${hallScale})`,
                      }}
                      className="w-full h-full object-cover object-center brightness-[0.82] contrast-[1.03] transition-transform duration-[450ms] ease-out"
                    />
                  )}
                  {/* Subtle dark vignette so the sterile room feels dim and frames the sprite */}
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.52)_100%)]" />
                </div>
              );
            })}

            {/* Late-night dimmer overlay (Scene 4 and other night scenes) */}
            <div
              className={`vn-fade absolute inset-0 bg-[#030606]/42 transition-opacity duration-[900ms] ease-out ${
                isDimLateNight ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden="true"
            />

            {/* Dark emergency-light overlay (Scene 5 dark hallway & exploration) */}
            <div
              className={`vn-fade absolute inset-0 transition-opacity duration-[1200ms] ease-out ${
                isEmergencyDark ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-[#020102]/74" />
              <div className="vn-emergency-flicker absolute inset-0">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_33%,rgba(145,22,22,0.34)_0%,rgba(55,8,8,0.14)_25%,rgba(0,0,0,0)_56%)]" />
                {activeBackground === 'exam_hallway' && (
                  <div className="absolute left-1/2 top-[30.5%] -translate-x-1/2 -translate-y-1/2 bg-[#5c1212]/90 border border-[#8a2626]/50 px-1.5 py-[1px] font-ui text-[max(7px,1cqh)] leading-none tracking-[0.16em] text-[#f0c0bc]/85">
                    EXIT
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Character Layer: aligned thigh-up center sprites with smooth pose cross-fades */}
          <div
            className={`vn-fade absolute inset-0 pointer-events-none transition-[opacity,filter] ${
              isHardCut ? 'duration-0' : 'duration-[550ms]'
            } ease-out ${
              isEmergencyDark
                ? 'brightness-[0.76] contrast-[1.06]'
                : isDimLateNight
                  ? 'brightness-[0.86] contrast-[1.03]'
                  : isHospitalLit
                    ? 'brightness-[0.97] contrast-[1.02]'
                    : 'brightness-[0.9] contrast-[1.02]'
            } ${activeSprite ? 'opacity-100' : 'opacity-0'}`}
          >
            {spriteEntries.map((sprite) => {
              const isActive = activeSprite === sprite.id;
              return (
                <img
                  key={sprite.id}
                  src={sprite.src}
                  alt={isActive ? sprite.alt : ''}
                  aria-hidden={!isActive}
                  draggable={false}
                  className={`vn-fade absolute ${sprite.frameClass} select-none transition-opacity ${
                    isHardCut ? 'duration-0' : 'duration-[420ms]'
                  } ease-out ${isActive ? 'opacity-100' : 'opacity-0'}`}
                />
              );
            })}
          </div>
        </div>

        {/* Brief white impact flash overlay */}
        {flashSeq > 0 && (
          <div
            key={flashSeq}
            aria-hidden="true"
            className="vn-impact-flash absolute inset-0 bg-white pointer-events-none z-40"
          />
        )}

        {/* Balance Walking Mini-Game */}
        {mode === 'minigame' && activeMinigameId === 'balance_walk' && (
          <BalanceMinigame
            visible={true}
            onStep={handleMinigameStep}
            onStumble={handleMinigameStumble}
            onComplete={handleMinigameComplete}
            onBack={handleBack}
          />
        )}

        {/* Scene 6 Phase 1: Struggle Mash Mini-Game */}
        {mode === 'minigame' && activeMinigameId === 'struggle_mash' && (
          <StruggleMashGame
            visible={true}
            onPulse={(progress) => {
              playStruggleMashTick(sfxEnabled, progress);
              triggerStageMotion('shake', 160);
            }}
            onComplete={handleMinigameComplete}
            onBack={handleBack}
          />
        )}

        {/* Scene 6 Phase 2: Baton Catch Timing Mini-Game */}
        {mode === 'minigame' && activeMinigameId === 'catch_timing' && (
          <CatchTimingGame
            visible={true}
            onMiss={() => {
              playStumbleThud(sfxEnabled);
              triggerStageMotion('shake', 220);
            }}
            onSuccess={() => {
              triggerImpactFlash();
              triggerStageMotion('shake', 380);
              handleMinigameComplete();
            }}
            onBack={handleBack}
          />
        )}

        {/* Point-and-Click Room Exploration Layer */}
        {currentRoom && mode === 'explore' && (
          <RoomExplorationLayer
            room={currentRoom}
            inspectedIds={inspectedSet}
            visible={isRoomOverlayVisible}
            notice={notice}
            saveExists={saveExists}
            onSelectHotspot={handleSelectHotspot}
            onContinue={handleContinueFromRoom}
            onBack={handleBack}
            onSave={handleSave}
            onLoad={handleLoad}
          />
        )}

        {/* Optional Choice Overlay (ready for branching scenes) */}
        {hasChoices && currentScriptLine?.choices && (
          <div
            className="absolute inset-x-0 bottom-[31cqh] flex flex-col items-center gap-[1.4cqh] px-[6cqw] z-20"
            onClick={stopPropagation}
          >
            {currentScriptLine.choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                onClick={() => handleChoiceSelect(choice)}
                className="w-full max-w-[48ch] border border-white/25 bg-black/80 px-[3cqw] py-[1.6cqh] text-left font-dialogue text-[max(14px,2.5cqh)] text-[#f2f2ef] hover:bg-black/95 hover:border-white/50 focus-visible:outline-1 focus-visible:outline-white/70 transition-colors cursor-pointer"
              >
                {choice.label}
              </button>
            ))}
          </div>
        )}

        {/* Dialogue Box: plain dark translucent band across the bottom */}
        <section
          aria-label="Dialogue"
          aria-hidden={!isDialogueVisible}
          className={`vn-fade absolute inset-x-0 bottom-0 h-[27cqh] bg-black/78 border-t border-white/15 z-20 transition-opacity duration-[450ms] ease-out ${
            isDialogueVisible
              ? 'opacity-100 pointer-events-auto cursor-pointer'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="relative h-full px-[6cqw] pt-[3.2cqh] pb-[4.8cqh] flex flex-col">
            {speakerLabel && (
              <div className="font-ui text-[max(11px,1.75cqh)] tracking-[0.06em] text-white/65 mb-[1.1cqh] flex items-center gap-[0.8cqw]">
                <span>{speakerLabel}</span>
                {contextLabel && (
                  <>
                    <span className="text-white/30" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-white/45 tracking-[0.03em]">
                      {contextLabel}
                    </span>
                  </>
                )}
              </div>
            )}

            <p
              className="font-dialogue text-[max(15px,3.1cqh)] leading-[1.52] tracking-[0.01em] text-[#f4f4f1] max-w-[74ch]"
              aria-live="polite"
            >
              {renderFormattedSlice(fullText, typedLength, isItalicLine)}
              {isDialogueVisible && !isTyping && !hasChoices && (
                <span className="vn-cursor text-white/75" aria-hidden="true">
                  ▾
                </span>
              )}
            </p>

            {/* Tiny bare text controls tucked in the bottom-right corner */}
            <nav
              aria-label="Dialogue controls"
              className="absolute right-[3cqw] bottom-[1.7cqh] flex items-center gap-[1.6cqw] font-ui text-[max(11px,1.6cqh)] tracking-[0.03em]"
              onClick={stopPropagation}
            >
              {notice && (
                <span className="text-white/50 mr-[0.4cqw]" aria-live="polite">
                  {notice}
                </span>
              )}
              <button
                type="button"
                tabIndex={isDialogueVisible ? 0 : -1}
                onClick={handleBack}
                disabled={!canGoBack}
                className={`whitespace-nowrap shrink-0 px-0.5 py-0.5 transition-colors focus-visible:outline-1 focus-visible:outline-white/60 ${
                  canGoBack
                    ? 'text-white/55 hover:text-white cursor-pointer'
                    : 'text-white/25 cursor-default'
                }`}
              >
                Back
              </button>
              <button
                type="button"
                tabIndex={isDialogueVisible ? 0 : -1}
                onClick={handleToggleSkip}
                aria-pressed={skipMode}
                className={`whitespace-nowrap shrink-0 px-0.5 py-0.5 transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer ${
                  skipMode
                    ? 'text-white underline underline-offset-4'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Skip
              </button>
              <button
                type="button"
                tabIndex={isDialogueVisible ? 0 : -1}
                onClick={handleToggleAuto}
                aria-pressed={autoMode}
                className={`whitespace-nowrap shrink-0 px-0.5 py-0.5 transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer ${
                  autoMode
                    ? 'text-white underline underline-offset-4'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                tabIndex={isDialogueVisible ? 0 : -1}
                onClick={handleSave}
                className="whitespace-nowrap shrink-0 px-0.5 py-0.5 text-white/55 hover:text-white transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                tabIndex={isDialogueVisible ? 0 : -1}
                onClick={handleLoad}
                className={`whitespace-nowrap shrink-0 px-0.5 py-0.5 transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer ${
                  saveExists
                    ? 'text-white/55 hover:text-white'
                    : 'text-white/35 hover:text-white/70'
                }`}
              >
                Load
              </button>
              <button
                type="button"
                tabIndex={isDialogueVisible ? 0 : -1}
                aria-pressed={sfxEnabled}
                onClick={handleToggleAudio}
                className={`whitespace-nowrap shrink-0 px-0.5 py-0.5 transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer ${
                  sfxEnabled
                    ? 'text-white/55 hover:text-white'
                    : 'text-white/35 hover:text-white/70'
                }`}
              >
                {sfxEnabled ? 'SFX / BGM: On' : 'SFX / BGM: Off'}
              </button>
            </nav>
          </div>
        </section>

        {/* Whisper-quiet controls while holding on pure black (Scene 6 ending) */}
        {isHoldBlack && (
          <nav
            aria-label="Ending controls"
            onClick={stopPropagation}
            className="absolute right-[3cqw] bottom-[1.7cqh] flex items-center gap-[1.6cqw] font-ui text-[max(11px,1.6cqh)] tracking-[0.03em] z-30"
          >
            <button
              type="button"
              onClick={handleBack}
              className="whitespace-nowrap shrink-0 px-0.5 py-0.5 text-white/25 hover:text-white/75 transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-white/50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleReturnToTitle}
              className="whitespace-nowrap shrink-0 px-0.5 py-0.5 text-white/25 hover:text-white/75 transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-white/50"
            >
              Title
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="whitespace-nowrap shrink-0 px-0.5 py-0.5 text-white/25 hover:text-white/75 transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-white/50"
            >
              Restart
            </button>
          </nav>
        )}

        {/* Quiet end-of-scene screen */}
        <div
          className={`vn-fade absolute inset-0 bg-black flex flex-col items-center justify-center gap-[1.8cqh] z-30 transition-opacity duration-[900ms] ease-out ${
            mode === 'scene_end'
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
          aria-hidden={mode !== 'scene_end'}
        >
          <p className="font-dialogue text-[max(20px,3.6cqh)] tracking-[0.02em] text-white/90">
            End of {scene.title}
          </p>
          <div className="mt-[2cqh] flex items-center gap-[2.6cqw] font-ui text-[max(11px,1.7cqh)] tracking-[0.04em]">
            <button
              type="button"
              tabIndex={mode === 'scene_end' ? 0 : -1}
              onClick={handleBack}
              className="text-white/55 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Back
            </button>
            <button
              type="button"
              tabIndex={mode === 'scene_end' ? 0 : -1}
              onClick={handleReturnToTitle}
              className="text-white/55 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Title
            </button>
            <button
              type="button"
              tabIndex={mode === 'scene_end' ? 0 : -1}
              onClick={handleRestart}
              className="text-white/75 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Restart
            </button>
            {saveExists && (
              <button
                type="button"
                tabIndex={mode === 'scene_end' ? 0 : -1}
                onClick={handleLoad}
                className="text-white/55 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Load
              </button>
            )}
          </div>
        </div>

        {/* Minimal Indie Title Screen */}
        <TitleScreen
          visible={mode === 'title'}
          saveExists={saveExists}
          sfxEnabled={sfxEnabled}
          onNewGame={handleNewGame}
          onContinue={handleLoad}
          onToggleAudio={handleToggleAudio}
        />
      </div>
    </main>
  );
}
