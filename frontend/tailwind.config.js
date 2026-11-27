/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Sora Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        paper: "#F5F6FB",
        ink: { DEFAULT: "#151833", soft: "#464B6E", mute: "#7B80A0" },
        brand: { 50: "#EEF0FF", 100: "#DCE0FF", 500: "#5560E0", 600: "#3F49C2", 700: "#313A9C", 900: "#1A1E52" },
        marigold: { 50: "#FFF0E6", 500: "#F08A3C", 700: "#9A4A0E" },
        brick: { 50: "#FBEAE6", 600: "#C2412D", 700: "#8F2C1D" },
        leaf: { 50: "#E4F4EB", 600: "#1F8A5B", 700: "#166843" },
        river: { 50: "#E6EEF9", 600: "#2D5FA8" },
        line: "#E0E3F1",
      },
      boxShadow: { card: "0 1px 2px rgba(21,24,51,.06)", pop: "0 12px 32px -8px rgba(21,24,51,.28)" },
    },
  },
  plugins: [],
};
