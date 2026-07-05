/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#0f1729",
        panel: "#161f38",
        edge: "#26304d",
      },
    },
  },
  plugins: [],
};
