/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        syne:   ["Syne", "sans-serif"],
        "dm-mono": ["DM Mono", "monospace"],
      },
      colors: {
        primary:  "#1D9E75",
        danger:   "#E24B4A",
        warning:  "#EF9F27",
        info:     "#185FA5",
        "bg-map": "#F1EFE8",
        "bg-page":"#F7F6F3",
      },
      borderRadius: {
        card: "10px",
        pill: "20px",
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,0.05), 0 1px 2px rgba(0,0,0,0.03)",
      },
    },
  },
  plugins: [],
};