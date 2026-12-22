/** @type {import('tailwindcss').Config} */
// PrepTrack theme, "Circuit": a deep green circuit board, copper for everything that is live or
// clickable, and electric yellow kept for the logo and PrepTrack Intelligence (the .volt scope).
// emerald = good, rose = problem. The neutrals ("zinc") are tinted green so text sits on the board.
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Plex'", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Shoulders'", "'Arial Narrow'", "ui-sans-serif", "sans-serif"],
      },
      colors: {
        // copper by default; yellow inside .volt (see index.css)
        accent: {
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          soft: "rgb(var(--accent-soft) / <alpha-value>)",
          deep: "rgb(var(--accent-deep) / <alpha-value>)",
        },
        zinc: {
          100: "#EAF6F0",
          200: "#D2E6DC",
          300: "#B4D0C4",
          400: "#93B5A7",
          500: "#7A9E90",
          600: "#4F7264",
          700: "#24493E",
          800: "#12342B",
          900: "#08241D",
        },
        // backgrounds and surfaces, darkest to lightest
        ink: {
          950: "#031713",
          900: "#02110E",
          800: "#06221C",
          700: "#0B3029",
          600: "#134338",
        },
      },
      // hairlines are mint, like solder mask catching light
      borderColor: { white: "#8FE3C4" },
      // machined corners instead of soft ones
      borderRadius: { md: "3px", lg: "3px", xl: "4px", "2xl": "6px", "3xl": "8px" },
      boxShadow: {
        glow: "0 0 0 1px rgb(var(--accent) / 0.35)",
        "glow-cyan": "0 0 0 1px rgba(143,227,196,0.14)",
        card: "0 1px 2px rgba(0,0,0,0.4)",
      },
      keyframes: { shimmer: { "100%": { transform: "translateX(100%)" } } },
      animation: { shimmer: "shimmer 1.6s infinite" },
    },
  },
  plugins: [],
};
