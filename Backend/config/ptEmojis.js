// PrepTrack's own emojis (drawn in Frontend/src/utils/ptEmojis.js). In forum text and reactions
// they travel as shortcodes, ":pt-<id>:". Keep this list in step with the frontend's.
export const PT_EMOJI_IDS = [
  "pyq-saviour", "exam-tomorrow", "brain-fried", "all-nighter", "cr-approved", "xp-up",
  "notes-pls", "syllabus-shock", "topper", "bunk-ghost", "last-bench", "doubt",
  "galaxy-brain", "lab-boom", "volt-hype", "deadline", "locked-in", "passed",
];
const CODES = new Set(PT_EMOJI_IDS.map((id) => `:pt-${id}:`));
export const isPtEmoji = (s) => typeof s === "string" && CODES.has(s);
