// Sundae Sprint GP — tracks, rivals, tuning. No assets, no network.
export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per colour band
export const ROAD_W = 2200;          // half-width of the tarmac
export const LANES = 3;
export const DRAW_DIST = 140;        // segments drawn ahead
export const CAM_H = 1150;
export const CAM_DEPTH = 0.84;
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const MAX_SPEED = SEG_LEN * 62;      // ~12,400 u/s flat out
export const ACCEL = MAX_SPEED / 4.2;
export const BRAKE = -MAX_SPEED / 1.1;
export const DECEL = -MAX_SPEED / 7;
export const OFFROAD_DECEL = -MAX_SPEED / 1.4;
export const OFFROAD_LIMIT = MAX_SPEED / 4;
export const CENTRIFUGAL = 0.21;
export const LAPS = 3;

export const RIVALS = [
  { name: 'Momo',   color: '#ff5d8f', helmet: '#ffd166', pace: 0.985, lane: -0.55 },
  { name: 'Pip',    color: '#4cc9f0', helmet: '#ffffff', pace: 0.975, lane:  0.55 },
  { name: 'Baron',  color: '#7209b7', helmet: '#f72585', pace: 0.965, lane: -0.15 },
  { name: 'Noodle', color: '#80ed99', helmet: '#22577a', pace: 0.955, lane:  0.2  },
  { name: 'Waffle', color: '#ffb703', helmet: '#9d4edd', pace: 0.945, lane: -0.7  },
  { name: 'Sable',  color: '#343a40', helmet: '#e9ecef', pace: 0.935, lane:  0.75 },
  { name: 'Biscuit',color: '#e07a5f', helmet: '#3d405b', pace: 0.925, lane:  0.0  },
];

export const DIFFICULTIES = [
  { id: 'sweet',  label: 'Sweet',  rivalPace: 0.94, rubber: 0.05, itemLuck: 1.25,
    blurb: 'Gentle rivals, generous item boxes. Learn the lines.' },
  { id: 'sprinkle', label: 'Sprinkle', rivalPace: 1.01, rubber: 0.08, itemLuck: 1.0,
    blurb: 'A fair fight. One clean lap can steal the cup.' },
  { id: 'sundae', label: 'Full Sundae', rivalPace: 1.08, rubber: 0.11, itemLuck: 0.85,
    blurb: 'Rivals are outright faster. Items and nerve win it.' },
];

// Each track is a recipe of [enter, hold, leave, curve, hill] sections.
export const TRACKS = [
  {
    id: 'harbor', name: 'Neon Harbor GP', tag: 'Dusk docks, tight S-bends',
    sky: ['#2b2d5c', '#7b2d8b', '#ff7e5f'], sun: '#ffd166',
    ground: ['#175c33', '#1a6338'], road: ['#3f3f46', '#45454d'],
    rumble: ['#f8fafc', '#e11d48'], lane: '#fde68a', fog: '#7b2d8b',
    decor: 'lamp', hillAmp: 1.0,
    sections: [
      [25,25,25,0,0],[30,30,30,2,12],[25,25,25,-3,20],[20,20,20,0,-15],
      [35,35,35,4,25],[25,25,25,-2,-20],[20,20,20,0,0],[30,30,30,-4,18],
      [25,25,25,3,-12],[30,30,30,0,8],[25,25,25,-2,0],[20,20,20,5,-18],
      [30,30,30,0,0],
    ],
  },
  {
    id: 'canyon', name: 'Cactus Canyon', tag: 'Sun-baked sweepers & jumps',
    sky: ['#7dd3fc', '#bae6fd', '#fef3c7'], sun: '#fff7ae',
    ground: ['#c2701d', '#bb6a1a'], road: ['#57534e', '#5f5a55'],
    rumble: ['#fef3c7', '#dc2626'], lane: '#ffffff', fog: '#fde68a',
    decor: 'cactus', hillAmp: 1.7,
    sections: [
      [30,30,30,0,10],[40,40,40,3,35],[25,25,25,-2,-30],[35,35,35,0,45],
      [30,30,30,-5,10],[25,25,25,2,-40],[40,40,40,4,20],[20,20,20,0,-15],
      [35,35,35,-3,30],[30,30,30,1,-25],[25,25,25,6,5],[35,35,35,0,0],
    ],
  },
  {
    id: 'aurora', name: 'Aurora Snowcup', tag: 'Icy night under green ribbons',
    sky: ['#020617', '#0f2a4a', '#14532d'], sun: '#a7f3d0',
    ground: ['#dbe6f2', '#d2dfed'], road: ['#334155', '#3b4a61'],
    rumble: ['#38bdf8', '#f8fafc'], lane: '#a5f3fc', fog: '#0f2a4a',
    decor: 'pine', hillAmp: 1.25,
    sections: [
      [25,25,25,0,0],[35,35,35,-3,22],[30,30,30,3,-18],[20,20,20,0,30],
      [40,40,40,5,-10],[25,25,25,-4,15],[30,30,30,0,-28],[35,35,35,-2,12],
      [25,25,25,4,20],[30,30,30,0,-8],[20,20,20,-6,0],[30,30,30,0,0],
    ],
  },
];

export const ITEMS = {
  boost:  { label: 'Turbo Soda', icon: '⚡', color: '#facc15' },
  banana: { label: 'Banana Peel', icon: '🍌', color: '#fde047' },
  shell:  { label: 'Homing Shell', icon: '🐚', color: '#4ade80' },
  star:   { label: 'Super Star', icon: '★', color: '#fbbf24' },
};

// Item odds by current position (1st .. 8th): leaders get defence,
// the back of the pack gets comebacks. Rows sum to 1.
export const ITEM_TABLE = [
  { banana: .55, boost: .30, shell: .15, star: 0 },
  { banana: .40, boost: .35, shell: .25, star: 0 },
  { banana: .25, boost: .35, shell: .35, star: .05 },
  { banana: .20, boost: .35, shell: .35, star: .10 },
  { banana: .15, boost: .35, shell: .35, star: .15 },
  { banana: .10, boost: .35, shell: .35, star: .20 },
  { banana: .05, boost: .40, shell: .30, star: .25 },
  { banana: .05, boost: .35, shell: .30, star: .30 },
];
