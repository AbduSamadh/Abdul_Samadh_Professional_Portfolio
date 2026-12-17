// Layout of the competition table on the home page. Coordinates are in "mat units":
// the mat is 2000 x 1000 (about 2362 x 1143 mm), x to the right, y toward the visitor.
// The words on each mission come from content/site.ts.
import { route as career } from './site';

export type MissionId =
  | 'who'
  | 'books'
  | 'builds'
  | 'briefs'
  | 'contact'
  | 'stack'
  | 'scale'
  | 'words'
  | 'route';

export type Mission = {
  id: MissionId;
  /** Name on the standing sign and the button. */
  name: string;
  /** Footprint on the mat. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where the robot stops, and the heading it ends on (degrees, 0 = right, -90 = away from you). */
  ax: number;
  ay: number;
  hd: number;
};

export const MAT = { w: 2000, h: 1000, lane: 500, mm: 1.18 };

export const missions: Mission[] = [
  { id: 'who', name: 'Launch', x: 40, y: 610, w: 330, h: 350, ax: 205, ay: 800, hd: -90 },
  { id: 'books', name: 'Books', x: 220, y: 70, w: 270, h: 250, ax: 355, ay: 410, hd: -90 },
  { id: 'builds', name: 'Builds', x: 620, y: 60, w: 380, h: 260, ax: 810, ay: 410, hd: -90 },
  { id: 'briefs', name: 'Briefs', x: 1120, y: 70, w: 310, h: 250, ax: 1275, ay: 410, hd: -90 },
  { id: 'contact', name: 'Finish', x: 1570, y: 40, w: 390, h: 310, ax: 1765, ay: 215, hd: -90 },
  { id: 'stack', name: 'Stack', x: 610, y: 680, w: 360, h: 250, ax: 790, ay: 590, hd: 90 },
  { id: 'scale', name: 'Scale', x: 1100, y: 680, w: 320, h: 250, ax: 1260, ay: 590, hd: 90 },
  { id: 'words', name: 'Words', x: 1560, y: 680, w: 360, h: 250, ax: 1740, ay: 590, hd: 90 },
  { id: 'route', name: 'Route', x: 395, y: 455, w: 1250, h: 90, ax: 420, ay: 500, hd: 0 },
];

/** The order "Run the whole match" visits them in. */
export const tour: MissionId[] = ['who', 'route', 'books', 'builds', 'briefs', 'stack', 'scale', 'words', 'contact'];

/** One stop on the printed route line per role in content/site.ts. */
export const stops = career.map((s, i) => ({
  x: 420 + (i * 1200) / Math.max(1, career.length - 1),
  city: s.city ?? s.country,
  year: s.years === 'Now' ? 'Now' : (s.years.match(/\d{4}/)?.[0] ?? s.years),
}));
