/**
 * Modular Visual Novel data types.
 * Extend BackgroundId, CharacterId, and SpriteId as new scenes and characters are added.
 */

export type BackgroundId = 'black' | 'hospital_room' | 'exam_hallway' | 'stairwell';

export type CharacterId = 'emmie' | 'imolie' | 'orderly_1' | 'orderly_2';

export type SpriteId =
  | 'emmie_idle'
  | 'emmie_explain'
  | 'emmie_fidget'
  | 'emmie_defensive'
  | 'emmie_uncertain'
  | 'emmie_cold'
  | 'emmie_glare'
  | 'emmie_snapped'
  | 'emmie_blood'
  | 'imolie_neutral'
  | 'imolie_hip'
  | 'imolie_nervous'
  | 'imolie_crossed_flat'
  | 'imolie_crossed_talk';

export interface BackgroundAsset {
  id: BackgroundId;
  /** Omit src for a solid color backdrop (e.g. pure black). */
  src?: string;
  color: string;
  alt: string;
}

export interface SpriteAsset {
  id: SpriteId;
  characterId: CharacterId;
  src: string;
  alt: string;
  /** Tailwind positioning/scale classes aligned for thigh-up framing on 16:9 stage. */
  frameClass: string;
}

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
}

export interface ChoiceOption {
  label: string;
  /** Jump to another scene ID, or omit to stay in the current scene. */
  nextSceneId?: string;
  /** Jump to a specific line index within the target (or current) scene. */
  nextLineIndex?: number;
}

export type MinigameId = 'balance_walk' | 'struggle_mash' | 'catch_timing';

export type StageMode = 'title' | 'dialogue' | 'explore' | 'minigame' | 'scene_end';

export type AmbientBedId =
  | 'none'
  | 'title'
  | 'hospital_room'
  | 'exam_hallway'
  | 'dark_hallway'
  | 'stairwell'
  | 'alarm';

export type SfxCueId =
  | 'click'
  | 'buzz'
  | 'pen_tap'
  | 'creak'
  | 'clank'
  | 'footsteps'
  | 'thud'
  | 'crack'
  | 'smack'
  | 'clatter';

export interface ScriptLine {
  id: string;
  background: BackgroundId;
  /** Optional custom transition duration (ms) when changing to this background. */
  backgroundFadeMs?: number;
  /** Cut instantaneously to this background with no fade transition. */
  hardCut?: boolean;
  /** Trigger a brief screen shake immediately when entering this line. */
  shakeOnEnter?: boolean;
  /** Trigger a brief white impact flash immediately when entering this line. */
  flashOnEnter?: boolean;
  /** Sprite currently displayed on stage. Use null to show no character. */
  sprite: SpriteId | null;
  /** Optional speaker label rendered quietly above dialogue. Omit for narration. */
  speaker?: string;
  text: string;
  /** Optional italic rendering for sound beats or unspoken emphasis (e.g. Click.). */
  italic?: boolean;
  /** Optional late-night darker ambient overlay over the scene background. */
  dimOverlay?: boolean;
  /** Optional near-pitch-black emergency corridor lighting with faint red glow. */
  emergencyOverlay?: boolean;
  /** Optional brief fluorescent double-flicker cue on this line. */
  lightFlicker?: boolean;
  /** Hold silently on a pure black screen (no dialogue box or text). */
  holdBlack?: boolean;
  /** Optional procedural Web Audio SFX cue triggered when entering this line. */
  sfx?: SfxCueId;
  /** Optional branching choices presented once this line finishes typing. */
  choices?: ChoiceOption[];
  /** Optional mini-game launched immediately after advancing past this line. */
  triggerMinigameId?: MinigameId;
  /** Optional line ID in the current scene to jump to once the mini-game finishes. */
  afterMinigameLineId?: string;
  /** Optional jump target after advancing past this line. */
  nextSceneId?: string;
}

export type RoomId = 'hospital_room_explore' | 'dark_hallway_explore';

export interface HotspotLine {
  id: string;
  sprite: SpriteId | null;
  speaker?: string;
  text: string;
}

export interface RoomHotspot {
  id: string;
  label: string;
  /** Percentage coordinates (0–100) relative to the 16:9 room stage. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Preferred side for the hover label so edge objects never clip. */
  labelAlign?: 'left' | 'right' | 'bottom' | 'top';
  /** Stack priority when two hotspots sit near each other (higher wins). */
  zIndex?: number;
  /** Whether inspecting this object counts toward unlocking progression. */
  required: boolean;
  lines: HotspotLine[];
}

export interface RoomDefinition {
  id: RoomId;
  title: string;
  background: BackgroundId;
  /** Optional dark emergency-light overlay for this exploration room. */
  emergencyOverlay?: boolean;
  /** Optional custom label for the unlock button once all required hotspots are inspected. */
  continueLabel?: string;
  /** Scene to transition into when pressing Continue after all required objects are checked. */
  nextSceneId?: string;
  nextSceneLabel: string;
  nextSceneSubtitle: string;
  hotspots: RoomHotspot[];
}

export interface Scene {
  id: string;
  title: string;
  lines: ScriptLine[];
  /** Optional room exploration ID entered smoothly right after the last line. */
  onEndExploreRoomId?: RoomId;
}

export interface HistoryEntry {
  sceneId: string;
  lineIndex: number;
}

export interface SaveState {
  version: 1 | 2;
  mode?: StageMode;
  sceneId: string;
  lineIndex: number;
  roomId?: RoomId;
  inspectedIds?: string[];
  savedAt: string;
}
