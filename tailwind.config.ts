import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Farbpalette
        ink: {
          DEFAULT: "#091413",
          900: "#091413",
          800: "#0d1c1a",
          700: "#122624",
          600: "#1a3330",
        },
        forest: "#285A48",
        jade: "#408A71",
        mint: "#B0E4CC",
        danger: "#F2A1A1",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
        brand: ["var(--font-brand)", "ui-monospace", "monospace"],
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.6)" },
          "70%": { opacity: "1", transform: "scale(1.08)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "ring-out": {
          from: { opacity: "0.6", transform: "scale(1)" },
          to: { opacity: "0", transform: "scale(1.9)" },
        },
        float: {
          "0%, 100%": { transform: "translate3d(0, 0, 0)" },
          "50%": { transform: "translate3d(0, -18px, 0)" },
        },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
      },
      animation: {
        "fade-up": "fade-up 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.5s ease-out both",
        "scale-in": "scale-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both",
        "ring-out": "ring-out 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite",
        float: "float 14s ease-in-out infinite",
        shimmer: "shimmer 2.5s linear infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
