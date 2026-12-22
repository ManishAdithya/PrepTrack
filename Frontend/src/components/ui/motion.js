// Shared framer-motion variants: wrap a page in `container`, give children `item`.
// Parts drop onto the board one after another, like components being placed.
export const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};

export const item = {
  hidden: { opacity: 0, y: 34, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 230, damping: 24 } },
};

export const pop = {
  hidden: { opacity: 0, scale: 0.7, rotate: -8 },
  show: { opacity: 1, scale: 1, rotate: 0, transition: { type: "spring", stiffness: 300, damping: 17 } },
};
