/** Types of `shots.mjs` for the unit tests (ADR 0027). */
export interface Shot {
  id: string;
  chapter: string;
  project?: boolean;
  annotate: { kind: 'frame' | 'arrow'; target: string; from?: 'left' | 'right' | 'above' | 'below' }[];
}
export interface Video {
  id: string;
  chapter: string;
  project?: boolean;
}
export const SHOTS: Shot[];
export const VIDEOS: Video[];
