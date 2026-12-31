import type {
  BackgroundAsset,
  BackgroundId,
  CharacterDefinition,
  CharacterId,
  SpriteAsset,
  SpriteId,
} from './types';

export const CHARACTERS: Record<CharacterId, CharacterDefinition> = {
  emmie: {
    id: 'emmie',
    name: 'Emmie',
  },
  imolie: {
    id: 'imolie',
    name: 'Imolie',
  },
  orderly_1: {
    id: 'orderly_1',
    name: 'Orderly 1',
  },
  orderly_2: {
    id: 'orderly_2',
    name: 'Orderly 2',
  },
};

export const BACKGROUNDS: Record<BackgroundId, BackgroundAsset> = {
  black: {
    id: 'black',
    color: '#000000',
    alt: 'Pure black background',
  },
  hospital_room: {
    id: 'hospital_room',
    src: '/src/assets/images/hospital_room_1798701957575.jpg',
    color: '#0f1312',
    alt: 'A dim, sterile hospital observation room',
  },
  exam_hallway: {
    id: 'exam_hallway',
    src: '/src/assets/images/exam_hallway_1798704746002.jpg',
    color: '#111514',
    alt: 'A dim, sterile clinical hallway with cold tile floors, a faded yellow walking line, and harsh overhead fluorescent strips',
  },
  stairwell: {
    id: 'stairwell',
    src: '/src/assets/images/stairwell_1798713243343.jpg',
    color: '#0e1110',
    alt: 'A narrow concrete stairwell with bare rusted metal railings and a dim caged wall bulb',
  },
};

/**
 * Character frame classes calibrated from each sprite sheet's transparent bounding box
 * so head heights match and thigh cuts remain cleanly hidden behind the dialogue box.
 * - Emmie (1536×2048): content Y 505..1628 -> h-[164%] -top-[30%]
 * - Imolie (1536×2048): content Y 486..1430 -> h-[196%] -top-[36.5%]
 */
const EMMIE_FRAME = 'left-1/2 -top-[30%] h-[164%] w-auto max-w-none -translate-x-1/2';
const IMOLIE_FRAME = 'left-1/2 -top-[36.5%] h-[196%] w-auto max-w-none -translate-x-1/2';

export const SPRITES: Record<SpriteId, SpriteAsset> = {
  emmie_idle: {
    id: 'emmie_idle',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261230141453_51ccfe65.png',
    alt: 'Emmie standing with arms straight down at her sides',
    frameClass: EMMIE_FRAME,
  },
  emmie_explain: {
    id: 'emmie_explain',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261230143317_3682fde2.png',
    alt: 'Emmie gesturing outward with one raised hand',
    frameClass: EMMIE_FRAME,
  },
  emmie_fidget: {
    id: 'emmie_fidget',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261230143703_7fe38e41.png',
    alt: 'Emmie rubbing the back of her neck nervously',
    frameClass: EMMIE_FRAME,
  },
  emmie_defensive: {
    id: 'emmie_defensive',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261230142121_f0e2d564.png',
    alt: 'Emmie crossing her arms defensively over her chest',
    frameClass: EMMIE_FRAME,
  },
  emmie_uncertain: {
    id: 'emmie_uncertain',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261230142856_8c776445.png',
    alt: 'Emmie holding her hands nervously in front of herself',
    frameClass: EMMIE_FRAME,
  },
  emmie_cold: {
    id: 'emmie_cold',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261231150007_b0a94b76.png',
    alt: 'Emmie with a shadowed brow staring straight ahead, arms down',
    frameClass: EMMIE_FRAME,
  },
  emmie_glare: {
    id: 'emmie_glare',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261231150413_7537fa10.png',
    alt: 'Emmie with a shadowed face and tense expression, one arm bent across chest',
    frameClass: EMMIE_FRAME,
  },
  emmie_snapped: {
    id: 'emmie_snapped',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261231151132_ac1128cf.png',
    alt: 'Emmie sweating with hands raised near face and a wide tense smile',
    frameClass: EMMIE_FRAME,
  },
  emmie_blood: {
    id: 'emmie_blood',
    characterId: 'emmie',
    src: '/assets/aistudio/Untitled471_20261231155907_2d627cab.png',
    alt: 'Emmie blood-spattered with a hollow shadowed stare, arms down',
    frameClass: EMMIE_FRAME,
  },
  imolie_neutral: {
    id: 'imolie_neutral',
    characterId: 'imolie',
    src: '/assets/aistudio/Untitled473_20261230174946_1a7a5cf8.png',
    alt: 'Imolie standing flatly with arms down at her sides',
    frameClass: IMOLIE_FRAME,
  },
  imolie_hip: {
    id: 'imolie_hip',
    characterId: 'imolie',
    src: '/assets/aistudio/Untitled473_20261230175226_b0ad2022.png',
    alt: 'Imolie resting one hand on her hip, speaking flatly',
    frameClass: IMOLIE_FRAME,
  },
  imolie_nervous: {
    id: 'imolie_nervous',
    characterId: 'imolie',
    src: '/assets/aistudio/Untitled473_20261231130858_1cbeb541.png',
    alt: 'Imolie hesitating slightly with one hand raised near her collar',
    frameClass: IMOLIE_FRAME,
  },
  imolie_crossed_flat: {
    id: 'imolie_crossed_flat',
    characterId: 'imolie',
    src: '/assets/aistudio/Untitled473_20261231131326_97aaa0f9.png',
    alt: 'Imolie standing with arms crossed and a blank expression',
    frameClass: IMOLIE_FRAME,
  },
  imolie_crossed_talk: {
    id: 'imolie_crossed_talk',
    characterId: 'imolie',
    src: '/assets/aistudio/Untitled473_20261231131546_cca3aba9.png',
    alt: 'Imolie speaking coldly with her arms crossed',
    frameClass: IMOLIE_FRAME,
  },
};
