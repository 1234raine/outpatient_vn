import { ROOMS } from './rooms';
import { SCENES } from './script';
import type { RoomId, SaveState, StageMode } from './types';

const SAVE_STORAGE_KEY = 'emmie_vn_quicksave_v1';

interface SaveInput {
  mode: StageMode;
  sceneId: string;
  lineIndex: number;
  roomId?: RoomId;
  inspectedIds?: string[];
}

export function saveProgress(input: SaveInput): SaveState | null {
  try {
    const payload: SaveState = {
      version: 2,
      mode: input.mode,
      sceneId: input.sceneId,
      lineIndex: input.lineIndex,
      roomId: input.roomId,
      inspectedIds: input.inspectedIds ? [...input.inspectedIds] : undefined,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return payload;
  } catch {
    return null;
  }
}

export function loadProgress(): SaveState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    if (
      (parsed.version !== 1 && parsed.version !== 2) ||
      typeof parsed.sceneId !== 'string' ||
      typeof parsed.lineIndex !== 'number'
    ) {
      return null;
    }
    const scene = SCENES[parsed.sceneId];
    if (!scene) return null;
    if (parsed.lineIndex < 0 || parsed.lineIndex >= scene.lines.length) {
      return null;
    }

    const validMode: StageMode =
      parsed.mode === 'explore' || parsed.mode === 'scene_end'
        ? parsed.mode
        : 'dialogue';

    const validRoomId: RoomId | undefined =
      typeof parsed.roomId === 'string' && parsed.roomId in ROOMS
        ? (parsed.roomId as RoomId)
        : undefined;

    const validInspected = Array.isArray(parsed.inspectedIds)
      ? parsed.inspectedIds.filter((id): id is string => typeof id === 'string')
      : [];

    return {
      version: parsed.version,
      mode: validMode === 'explore' && !validRoomId ? 'dialogue' : validMode,
      sceneId: parsed.sceneId,
      lineIndex: parsed.lineIndex,
      roomId: validRoomId,
      inspectedIds: validInspected,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

export function hasSavedProgress(): boolean {
  return loadProgress() !== null;
}
