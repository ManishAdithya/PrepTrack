// PrepTrack's own emojis: exam-life stickers drawn as SVG, in the app's ink + electric-yellow style.
// In a post or reply they are written as a shortcode, ":pt-<id>:" (e.g. ":pt-pyq-saviour:"),
// and drawn as a picture wherever forum text is shown. They also work as reactions.
// The id list must match Backend/config/ptEmojis.js, which the server checks reactions against.

const INK = "#09090B";
const Y = "#FFD60A";
const O = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const SPARK = "M0 -5 L1.1 -1.1 L5 0 L1.1 1.1 L0 5 L-1.1 1.1 L-5 0 L-1.1 -1.1Z";
const spark = (x, y, s = 1, fill = "#fff") => `<path d="${SPARK}" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
const face = (cx = 32, cy = 34, r = 24) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${Y}" ${O}/>`;
const BRAIN =
  "M14 40 C6 38 6 26 14 24 C12 14 24 10 30 15 C34 9 46 10 48 18 C58 18 60 30 54 34 C60 40 54 50 46 48 C42 54 30 54 26 49 C18 52 12 47 14 40Z";
const FOLDS = "M24 21 q5 4 0 9 M38 17 q-4 5 2 9 M47 29 q-6 2 -4 8 M19 34 q6 -1 7 5 M33 40 q3 -4 8 -2";

const EMOJIS = [
  {
    id: "pyq-saviour",
    name: "PYQ Saviour",
    svg: `<ellipse cx="32" cy="8" rx="12" ry="3.6" fill="none" stroke="${Y}" stroke-width="3"/>
      <path d="M17 30 C3 22 1 40 9 45 C3 48 8 55 18 50Z" fill="#fff" ${O}/>
      <path d="M47 30 C61 22 63 40 55 45 C61 48 56 55 46 50Z" fill="#fff" ${O}/>
      <rect x="17" y="15" width="30" height="42" rx="4" fill="#fff" ${O}/>
      <path d="M17 26 V19 a4 4 0 0 1 4 -4 h22 a4 4 0 0 1 4 4 V26Z" fill="${Y}" ${O}/>
      <text x="32" y="24.5" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="9" text-anchor="middle" fill="${INK}">PYQ</text>
      <path d="M22 34h20M22 41h20M22 48h12" stroke="#A1A1AA" stroke-width="2.6" stroke-linecap="round"/>
      ${spark(53, 13, 1, Y)}${spark(11, 17, 0.7, "#fff")}`,
  },
  {
    id: "exam-tomorrow",
    name: "Exam Tomorrow",
    svg: `<path d="M8 34 A24 24 0 0 1 56 34 L56 46 Q56 52 51 52 Q47 52 47 47 L47 55 Q47 61 42 61 Q37 61 37 55 L37 51 Q37 55 33 55 Q29 55 29 51 L29 56 Q29 61 24 61 Q19 61 19 56 L19 48 Q19 52 14 52 Q8 52 8 46Z" fill="${Y}" ${O}/>
      <circle cx="23" cy="30" r="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/><circle cx="41" cy="30" r="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="23" cy="31" r="1.8" fill="${INK}"/><circle cx="41" cy="31" r="1.8" fill="${INK}"/>
      <ellipse cx="32" cy="45" rx="5" ry="6" fill="${INK}"/>
      <path d="M11 22 q-3 6 0 8 q3 -2 0 -8Z" fill="#3DDCFF" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="50" cy="13" r="10" fill="#fff" ${O}/><path d="M50 7 V13 L54 16" stroke="#F43F5E" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M43 3 l-3 -2 M57 3 l3 -2" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  },
  {
    id: "brain-fried",
    name: "Brain Fried",
    svg: `<circle cx="22" cy="9" r="4.5" fill="#71717A"/><circle cx="28" cy="6" r="5.5" fill="#A1A1AA"/><circle cx="40" cy="8" r="4" fill="#71717A"/>
      <path d="${BRAIN}" fill="#FF8FB1" ${O}/>
      <path d="${FOLDS}" fill="none" stroke="#D9467A" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M22 31 l6 6 M28 31 l-6 6 M36 31 l6 6 M42 31 l-6 6" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M27 44 q5 4 10 0" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M33 45 q0 6 3 6 q3 0 2 -6" fill="#F43F5E" stroke="${INK}" stroke-width="2"/>
      <path d="M50 52 q-4 -6 1 -10 q0 4 3 4 q2 -3 1 -6 q6 5 1 12Z" fill="#FF8A00" stroke="${INK}" stroke-width="2"/>`,
  },
  {
    id: "all-nighter",
    name: "All-Nighter",
    svg: `<path d="M9 12 a7 7 0 1 0 8 -8 a6 6 0 0 1 -8 8Z" fill="${Y}" stroke="${INK}" stroke-width="2"/>
      <path d="M26 14 q-4 -5 0 -10 M34 14 q-4 -5 0 -10 M42 14 q-4 -5 0 -10" stroke="#A1A1AA" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M47 30 h5 a8 8 0 0 1 0 16 h-5" fill="none" ${O}/>
      <path d="M13 20 h36 v30 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8Z" fill="#B45309" ${O}/>
      <rect x="13" y="20" width="36" height="6" fill="#7C2D12" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="24" cy="37" r="6.5" fill="#fff" stroke="${INK}" stroke-width="2.2"/><circle cx="39" cy="37" r="6.5" fill="#fff" stroke="${INK}" stroke-width="2.2"/>
      <path d="M19 35 l3 1 M27 33 l-2 2 M34 34 l3 2 M43 33 l-2 3" stroke="#F43F5E" stroke-width="1.3"/>
      <circle cx="25" cy="38" r="1.5" fill="${INK}"/><circle cx="38" cy="36" r="1.5" fill="${INK}"/>
      <path d="M18 45 q6 3 12 0 M33 45 q6 3 12 0" stroke="#A78BFA" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M27 51 h9" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
  },
  {
    id: "cr-approved",
    name: "CR Approved",
    svg: `<g transform="rotate(-14 32 32)">
      <circle cx="32" cy="32" r="27" fill="#052E16" stroke="#22C55E" stroke-width="4"/>
      <circle cx="32" cy="32" r="21" fill="none" stroke="#22C55E" stroke-width="1.6" stroke-dasharray="3 3"/>
      <path d="M22 20 l5 5 l10 -10" stroke="#22C55E" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(4 -2)"/>
      <text x="32" y="40" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="17" text-anchor="middle" fill="#22C55E">CR</text>
      <text x="32" y="49" font-family="Arial,sans-serif" font-weight="800" font-size="6.4" letter-spacing="0.6" text-anchor="middle" fill="#86EFAC">APPROVED</text>
      </g>`,
  },
  {
    id: "xp-up",
    name: "XP Up",
    svg: `<path d="M32 4 L46 20 H38 V30 H26 V20 H18Z" fill="#22C55E" ${O}/>
      <text x="32" y="54" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="25" text-anchor="middle" fill="${Y}" stroke="${INK}" stroke-width="5" paint-order="stroke" stroke-linejoin="round">+XP</text>
      ${spark(9, 14, 1, Y)}${spark(56, 34, 0.9, "#fff")}${spark(8, 36, 0.6, "#fff")}${spark(54, 8, 0.6, Y)}`,
  },
  {
    id: "notes-pls",
    name: "Notes Pls",
    svg: `${face(32, 27, 21)}
      <circle cx="23" cy="25" r="7.5" fill="${INK}"/><circle cx="41" cy="25" r="7.5" fill="${INK}"/>
      <circle cx="25.5" cy="22" r="2.8" fill="#fff"/><circle cx="43.5" cy="22" r="2.8" fill="#fff"/><circle cx="21" cy="28" r="1.3" fill="#fff"/><circle cx="39" cy="28" r="1.3" fill="#fff"/>
      <path d="M27 37 q2.5 -2 5 0 q2.5 2 5 0" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <g transform="rotate(-8 32 52)"><rect x="18" y="42" width="28" height="19" rx="3" fill="#3DDCFF" ${O}/>
      <path d="M23 42 v19" stroke="${INK}" stroke-width="2"/>
      <text x="34.5" y="54.5" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="5.8" text-anchor="middle" fill="${INK}">NOTES</text></g>
      <circle cx="15" cy="51" r="5" fill="${Y}" stroke="${INK}" stroke-width="2.5"/><circle cx="49" cy="49" r="5" fill="${Y}" stroke="${INK}" stroke-width="2.5"/>`,
  },
  {
    id: "syllabus-shock",
    name: "Syllabus Shock",
    svg: `<path d="M44 14 h12 v44 q0 4 -4 4 h-8Z" fill="#FDE68A" ${O}/>
      <path d="M47 22h6M47 28h6M47 34h6M47 40h6M47 46h6M47 52h4" stroke="#A16207" stroke-width="1.8" stroke-linecap="round"/>
      ${face(26, 36, 21)}
      <circle cx="18" cy="24" r="8" fill="#fff" ${O}/><circle cx="34" cy="24" r="8" fill="#fff" ${O}/>
      <circle cx="20" cy="25" r="2" fill="${INK}"/><circle cx="36" cy="25" r="2" fill="${INK}"/>
      <path d="M21 41 h10 v12 q-5 5 -10 0Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M23 49 q3 -3 6 0" fill="#F43F5E"/>
      <path d="M6 14 l4 4 M12 8 l2 5 M3 22 l5 1" stroke="${Y}" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  {
    id: "topper",
    name: "Topper",
    svg: `${face(32, 37, 22)}
      <path d="M17 19 L20 6 L26 13 L32 4 L38 13 L44 6 L47 19Z" fill="${Y}" ${O}/>
      <circle cx="32" cy="12" r="2.6" fill="#F43F5E" stroke="${INK}" stroke-width="1.5"/>
      <circle cx="23" cy="35" r="7" fill="#fff" stroke="${INK}" stroke-width="3.4"/><circle cx="41" cy="35" r="7" fill="#fff" stroke="${INK}" stroke-width="3.4"/>
      <path d="M30 35 h4" stroke="${INK}" stroke-width="3.4"/>
      <circle cx="24" cy="36" r="2.2" fill="${INK}"/><circle cx="42" cy="36" r="2.2" fill="${INK}"/>
      <path d="M23 46 q9 8 18 0Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M32 46 v4" stroke="${INK}" stroke-width="1.6"/>
      ${spark(55, 14, 1, Y)}${spark(9, 16, 0.7, "#fff")}`,
  },
  {
    id: "bunk-ghost",
    name: "Bunk Mode",
    svg: `<path d="M4 30 h9 M2 38 h9 M6 46 h8" stroke="#A1A1AA" stroke-width="2.6" stroke-linecap="round"/>
      <rect x="44" y="26" width="13" height="20" rx="4" fill="#FF8A00" ${O}/>
      <path d="M18 54 V28 A16 16 0 0 1 50 28 V54 l-5 -4 l-5 4 l-6 -4 l-6 4 l-5 -4Z" fill="#fff" ${O}/>
      <path d="M44 28 l4 18" stroke="#B45309" stroke-width="3"/>
      <ellipse cx="28" cy="27" rx="3" ry="4.2" fill="${INK}"/>
      <path d="M36 27 q3 -3 6 0" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M27 36 q6 5 12 0" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M34 38 q0 6 3 6 q3 0 2 -6" fill="#FF8FB1" stroke="${INK}" stroke-width="1.8"/>`,
  },
  {
    id: "last-bench",
    name: "Last Bench",
    svg: `<rect x="2" y="48" width="60" height="9" rx="2" fill="#92400E" ${O}/>
      <ellipse cx="28" cy="36" rx="21" ry="15" fill="${Y}" ${O}/>
      <path d="M15 33 q4 3 8 0 M30 33 q4 3 8 0" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="27" cy="42" rx="3" ry="2.2" fill="${INK}"/>
      <path d="M30 43 q2 5 0 8 q-2 -3 0 -8Z" fill="#3DDCFF" stroke="${INK}" stroke-width="1.4"/>
      <text x="46" y="20" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="12" fill="#A78BFA" stroke="${INK}" stroke-width="3" paint-order="stroke">Z</text>
      <text x="54" y="11" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="8.5" fill="#A78BFA" stroke="${INK}" stroke-width="2.5" paint-order="stroke">z</text>`,
  },
  {
    id: "doubt",
    name: "Doubt",
    svg: `<path d="M20 22 A12 12 0 1 1 36 33 Q32 36 32 43" fill="none" stroke="${INK}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M20 22 A12 12 0 1 1 36 33 Q32 36 32 43" fill="none" stroke="${Y}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="32" cy="55" r="5.5" fill="${Y}" ${O}/>
      <circle cx="25" cy="14" r="3.2" fill="#fff" stroke="${INK}" stroke-width="1.6"/><circle cx="36" cy="12" r="3.2" fill="#fff" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="25.5" cy="14.5" r="1.3" fill="${INK}"/><circle cx="36.5" cy="12.5" r="1.3" fill="${INK}"/>
      <path d="M50 10 q-3 6 0 8 q3 -2 0 -8Z" fill="#3DDCFF" stroke="${INK}" stroke-width="1.6"/>`,
  },
  {
    id: "galaxy-brain",
    name: "Galaxy Brain",
    svg: `<ellipse cx="32" cy="34" rx="30" ry="9" fill="none" stroke="#3DDCFF" stroke-width="2.6" transform="rotate(-18 32 34)" opacity="0.9"/>
      <path d="${BRAIN}" fill="#7C3AED" ${O}/>
      <path d="${FOLDS}" fill="none" stroke="#C4B5FD" stroke-width="2.4" stroke-linecap="round"/>
      ${spark(28, 30, 0.8, "#fff")}${spark(42, 40, 0.6, Y)}${spark(20, 42, 0.5, "#fff")}${spark(56, 10, 1, Y)}${spark(7, 14, 0.8, "#fff")}${spark(52, 56, 0.6, "#fff")}`,
  },
  {
    id: "lab-boom",
    name: "Lab Boom",
    svg: `<polygon points="32.0 2.0 37.4 13.8 48.2 6.8 46.4 19.6 59.3 19.5 50.8 29.3 61.7 36.3 49.3 39.9 54.7 51.6 42.3 48.0 40.5 60.8 32.0 51.0 23.5 60.8 21.7 48.0 9.3 51.6 14.7 39.9 2.3 36.3 13.2 29.3 4.7 19.5 17.6 19.6 15.8 6.8 26.6 13.8" fill="#FF8A00" ${O}/>
      <polygon points="37.9 12.9 39.3 22.4 48.8 21.2 43.7 29.3 51.8 34.5 42.7 37.5 45.6 46.7 36.7 43.1 33.0 52.0 28.5 43.5 19.9 47.9 21.9 38.5 12.5 36.4 20.1 30.5 14.2 22.9 23.8 23.2 24.2 13.6 31.4 20.0" fill="${Y}"/>
      <path d="M12 33 h8 M44 33 h8" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <rect x="20" y="27" width="24" height="12" rx="5" fill="#3F3F46" ${O}/>
      <path d="M26 27 v12 M31 27 v12 M38 27 v12" stroke="#F43F5E" stroke-width="2.4"/>
      <path d="M24 22 l-2 -5 M32 21 v-5 M40 22 l2 -5" stroke="#52525B" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  {
    id: "volt-hype",
    name: "Volt Hype",
    svg: `<path d="M38 2 L12 36 H28 L22 62 L52 24 H36 L44 2Z" fill="${Y}" ${O}/>
      <path d="M17 26 h30 l-2 6 a4 4 0 0 1 -4 3 h-5 a4 4 0 0 1 -4 -3 l-1 -3 l-1 3 a4 4 0 0 1 -4 3 h-5 a4 4 0 0 1 -4 -3Z" fill="${INK}"/>
      <path d="M21 28 l3 0 M38 28 l3 0" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M27 42 q4 3 7 -1" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M8 12 l5 3 M4 22 l5 1 M56 40 l4 3 M54 50 l5 0" stroke="#3DDCFF" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  {
    id: "deadline",
    name: "Deadline",
    svg: `<path d="M12 30 C6 18 16 14 14 4 C24 10 22 18 26 16 C26 8 32 6 34 2 C38 10 36 16 42 14 C42 8 48 8 50 4 C56 14 58 22 52 30Z" fill="#FF8A00" ${O}/>
      <path d="M20 30 C18 22 24 20 24 14 C28 20 30 22 32 18 C34 22 38 24 40 18 C44 22 46 26 44 30Z" fill="${Y}"/>
      <rect x="12" y="22" width="40" height="38" rx="5" fill="#fff" ${O}/>
      <path d="M12 34 V27 a5 5 0 0 1 5 -5 h30 a5 5 0 0 1 5 5 V34Z" fill="#F43F5E" ${O}/>
      <path d="M22 18 v8 M42 18 v8" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
      <text x="32" y="53" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="15" text-anchor="middle" fill="${INK}">DUE</text>`,
  },
  {
    id: "locked-in",
    name: "Locked In",
    svg: `<path d="M6 26 q-4 -10 4 -16 q0 8 6 6 q-2 -8 6 -12 q-2 8 4 8" fill="#FF8A00" stroke="${INK}" stroke-width="2" stroke-linejoin="round" opacity="0.95"/>
      ${face(32, 35, 23)}
      <path d="M10 25 Q32 17 54 25 L54 31 Q32 23 10 31Z" fill="#F43F5E" ${O}/>
      <path d="M54 27 l7 -4 l-2 7Z M54 29 l6 6 l-7 0Z" fill="#F43F5E" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <text x="32" y="28.5" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="5.6" letter-spacing="0.8" text-anchor="middle" fill="#fff">PREP</text>
      <path d="M18 36 l10 3 M46 36 l-10 3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="24" cy="42" r="2.4" fill="${INK}"/><circle cx="40" cy="42" r="2.4" fill="${INK}"/>
      <path d="M27 50 h10" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: "passed",
    name: "Passed!!",
    svg: `${face(32, 34, 24)}
      <path d="M17 29 q5 -6 10 0 M37 29 q5 -6 10 0" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M16 31 q-6 10 -4 22 l6 -1 q-1 -10 2 -19Z M48 31 q6 10 4 22 l-6 -1 q1 -10 -2 -19Z" fill="#3DDCFF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M20 38 Q32 58 44 38Z" fill="${INK}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M24 47 q8 6 16 0 q-8 -3 -16 0Z" fill="#F43F5E"/>
      <rect x="6" y="6" width="5" height="5" fill="#F43F5E" transform="rotate(20 8 8)"/><rect x="52" y="5" width="5" height="5" fill="#3DDCFF" transform="rotate(-25 54 7)"/>
      <rect x="30" y="1" width="4" height="4" fill="#22C55E" transform="rotate(35 32 3)"/>
      ${spark(56, 20, 0.7, Y)}${spark(8, 20, 0.7, "#fff")}`,
  },
];

const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inner}</svg>`;

// [{ id, name, code: ":pt-id:", src: data URL }]
export const PT_EMOJIS = EMOJIS.map((e) => ({
  id: e.id,
  name: e.name,
  code: `:pt-${e.id}:`,
  src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wrap(e.svg))}`,
}));

const BY_CODE = new Map(PT_EMOJIS.map((e) => [e.code, e]));
export const ptEmoji = (code) => BY_CODE.get(code) || null;
export const isPtEmoji = (s) => BY_CODE.has(s);

// Splits text into plain strings and PrepTrack emojis: ["Thanks ", {emoji}, "!"]
const CODE_RE = /(:pt-[a-z0-9-]+:)/g;
export function splitPtEmojis(text = "") {
  return String(text)
    .split(CODE_RE)
    .filter((p) => p !== "")
    .map((p) => BY_CODE.get(p) || p);
}

// 1–3 of our emojis and nothing else (spaces aside): shown big, like a sticker
export function onlyPtEmojis(text = "") {
  const parts = splitPtEmojis(text).filter((p) => typeof p !== "string" || p.trim() !== "");
  return parts.length > 0 && parts.length <= 3 && parts.every((p) => typeof p !== "string");
}

// Puts `code` (a shortcode or a regular emoji) into a text box at the cursor and returns the new text
export function insertAtCursor(el, value, code) {
  const start = el?.selectionStart ?? value.length;
  const end = el?.selectionEnd ?? value.length;
  const before = value.slice(0, start);
  const after = value.slice(end);
  // our shortcodes need spaces around them to be read back; a regular emoji goes in as it is
  const pt = code.startsWith(":pt-");
  const pad = pt && before && !/\s$/.test(before) ? " " : "";
  const tail = pt ? " " : "";
  const next = `${before}${pad}${code}${tail}${pt ? after.replace(/^ /, "") : after}`;
  const caret = before.length + pad.length + code.length + tail.length;
  requestAnimationFrame(() => {
    el?.focus();
    el?.setSelectionRange(caret, caret);
  });
  return next;
}
