import type { RoomDefinition, RoomId } from './types';

/**
 * Modular point-and-click room exploration definitions.
 * All hotspot coordinates (x, y, width, height) are percentages of the 16:9 stage
 * matching the painted objects in hospital_room_1798701957575.jpg.
 */
export const ROOMS: Record<RoomId, RoomDefinition> = {
  hospital_room_explore: {
    id: 'hospital_room_explore',
    title: 'Observation Room',
    background: 'hospital_room',
    nextSceneId: 'scene_2',
    nextSceneLabel: 'Scene 2',
    nextSceneSubtitle: "Morning Check-Up",
    hotspots: [
      {
        id: 'ceiling_lights',
        label: 'Fluorescent Lights',
        x: 37,
        y: 1.5,
        width: 26,
        height: 9,
        labelAlign: 'bottom',
        required: true,
        lines: [
          {
            id: 'cl_01',
            sprite: 'emmie_defensive',
            speaker: 'Emmie',
            text: 'They never actually turn these off.',
          },
          {
            id: 'cl_02',
            sprite: 'emmie_uncertain',
            speaker: 'Emmie',
            text: "Even when they say it's night, the buzzing just stays inside my skull.",
          },
        ],
      },
      {
        id: 'metal_door',
        label: 'Locked Door',
        x: 72.5,
        y: 22,
        width: 13.5,
        height: 49,
        labelAlign: 'left',
        zIndex: 1,
        required: true,
        lines: [
          {
            id: 'md_01',
            sprite: 'emmie_idle',
            speaker: 'Emmie',
            text: 'Thick steel. No handle on my side.',
          },
          {
            id: 'md_02',
            sprite: 'emmie_fidget',
            speaker: 'Emmie',
            text: "Imolie always stands right next to it when she writes on her clipboard. Like she's ready to run.",
          },
        ],
      },
      {
        id: 'clipboard_cart',
        label: 'Tray / Clipboard',
        x: 11.5,
        y: 31,
        width: 9,
        height: 17,
        labelAlign: 'right',
        required: true,
        lines: [
          {
            id: 'cc_01',
            sprite: 'emmie_uncertain',
            speaker: 'Emmie',
            text: 'Bandages, syringes, and a folder with my name slapped on the front.',
          },
          {
            id: 'cc_02',
            sprite: 'emmie_explain',
            speaker: 'Emmie',
            text: 'Well, not my name. "Subject E." Still feels weird reading letters meant for me.',
          },
        ],
      },
      {
        id: 'floor_mirror',
        label: 'Steel Panel / Reflection',
        x: 24,
        y: 49.5,
        width: 31,
        height: 20.5,
        labelAlign: 'top',
        required: true,
        lines: [
          {
            id: 'fm_01',
            sprite: 'emmie_defensive',
            speaker: 'Emmie',
            text: 'I hate looking at it.',
          },
          {
            id: 'fm_02',
            sprite: 'emmie_fidget',
            speaker: 'Emmie',
            text: 'Horns, stitches, two legs. Nothing in there looks like what I used to be.',
          },
        ],
      },
      {
        id: 'thin_cot',
        label: 'Cot / Bed',
        x: 80.5,
        y: 57.5,
        width: 19,
        height: 31,
        labelAlign: 'left',
        zIndex: 2,
        required: true,
        lines: [
          {
            id: 'tc_01',
            sprite: 'emmie_idle',
            speaker: 'Emmie',
            text: 'Hard mattress, thin blanket. Feels more like a cage floor than a bed.',
          },
          {
            id: 'tc_02',
            sprite: 'emmie_explain',
            speaker: 'Emmie',
            text: 'I miss sleeping on dirt.',
          },
        ],
      },
    ],
  },

  dark_hallway_explore: {
    id: 'dark_hallway_explore',
    title: 'Dark Wing',
    background: 'exam_hallway',
    emergencyOverlay: true,
    continueLabel: '[ Keep walking... ]',
    nextSceneId: 'scene_5_part_2',
    nextSceneLabel: 'Scene 5',
    nextSceneSubtitle: 'Wandering the Dark Wing',
    hotspots: [
      {
        id: 'exit_sign',
        label: 'Red Exit Sign',
        x: 44,
        y: 25,
        width: 12,
        height: 10,
        labelAlign: 'top',
        zIndex: 2,
        required: true,
        lines: [
          {
            id: 'es_01',
            sprite: 'emmie_defensive',
            speaker: 'Emmie',
            text: 'Locked from this side. Needs a keycard.',
          },
          {
            id: 'es_02',
            sprite: 'emmie_fidget',
            speaker: 'Emmie',
            text: 'Of course it does. They always have a second cage waiting outside the first one.',
          },
        ],
      },
      {
        id: 'supply_cart',
        label: 'Abandonment Cart',
        x: 22,
        y: 52,
        width: 14,
        height: 22,
        labelAlign: 'right',
        required: true,
        lines: [
          {
            id: 'sc_01',
            sprite: 'emmie_uncertain',
            speaker: 'Emmie',
            text: 'Clean gauze. Alcohol wipes. A roll of tape.',
          },
          {
            id: 'sc_02',
            sprite: 'emmie_explain',
            speaker: 'Emmie',
            text: "It's weird seeing all the stuff they use on me just sitting out here in the dark.",
          },
        ],
      },
      {
        id: 'intercom',
        label: 'Wall Intercom',
        x: 66.5,
        y: 39.5,
        width: 7,
        height: 12.5,
        labelAlign: 'left',
        required: true,
        lines: [
          {
            id: 'ic_01',
            sprite: 'emmie_idle',
            speaker: 'Emmie',
            text: 'Static. Just a low, dead hiss.',
          },
          {
            id: 'ic_02',
            sprite: 'emmie_defensive',
            speaker: 'Emmie',
            text: "I don't know if the power's actually out, or if they just stopped caring about this floor.",
          },
        ],
      },
      {
        id: 'stairwell_door',
        label: 'Dark Doorway',
        x: 44.5,
        y: 36,
        width: 11,
        height: 25,
        labelAlign: 'bottom',
        zIndex: 1,
        required: true,
        lines: [
          {
            id: 'sd_01',
            sprite: 'emmie_fidget',
            speaker: 'Emmie',
            text: 'A draft of cold air is slipping through the bottom gap. Not recycled hospital air—actual cold.',
          },
          {
            id: 'sd_02',
            sprite: 'emmie_uncertain',
            speaker: 'Emmie',
            text: "I don't know where it goes. I just know I can't stay on this tile anymore.",
          },
        ],
      },
    ],
  },
};
