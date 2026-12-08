export interface NoteColor {
  fill: string;
  bg:   string;
}

// Indexed by chroma (0 = C). Class names stay literal so Tailwind can find them.
export const NOTE_COLORS: readonly NoteColor[] = [
  { fill: 'fill-red-400',    bg: 'bg-red-400' },
  { fill: 'fill-orange-400', bg: 'bg-orange-400' },
  { fill: 'fill-amber-300',  bg: 'bg-amber-300' },
  { fill: 'fill-yellow-200', bg: 'bg-yellow-200' },
  { fill: 'fill-lime-400',   bg: 'bg-lime-400' },
  { fill: 'fill-green-400',  bg: 'bg-green-400' },
  { fill: 'fill-teal-300',   bg: 'bg-teal-300' },
  { fill: 'fill-cyan-400',   bg: 'bg-cyan-400' },
  { fill: 'fill-sky-400',    bg: 'bg-sky-400' },
  { fill: 'fill-blue-400',   bg: 'bg-blue-400' },
  { fill: 'fill-violet-400', bg: 'bg-violet-400' },
  { fill: 'fill-pink-400',   bg: 'bg-pink-400' },
];
