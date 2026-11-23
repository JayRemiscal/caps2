/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx,vue}',
    './components/**/*.{ts,tsx,vue}',
    './app/**/*.{ts,tsx,vue}',
    './src/**/*.{ts,tsx,vue}',
  ],
  safelist: [
    // Modal max-widths
    'max-w-xs', 'max-w-sm', 'max-w-md', 'max-w-lg', 'max-w-xl',
    'max-w-2xl', 'max-w-3xl', 'max-w-4xl', 'max-w-5xl', 'max-w-6xl', 'max-w-7xl', 'max-w-full',
    // Gradient directions
    'bg-gradient-to-r', 'bg-gradient-to-br', 'bg-gradient-to-bl', 'bg-gradient-to-tr',
    // Purple / Violet shades
    { pattern: /^(from|to|via)-(purple|violet)-(50|100|200|300|400|500|600|700|800|900)$/ },
    // Pink / Fuchsia
    { pattern: /^(from|to|via)-(pink|fuchsia)-(50|100|200|300|400|500|600|700|800|900)$/ },
    // Amber / Yellow / Orange
    { pattern: /^(from|to|via)-(amber|yellow|orange)-(50|100|200|300|400|500|600|700|800|900)$/ },
    // Emerald / Green
    { pattern: /^(from|to|via)-(emerald|green|teal)-(50|100|200|300|400|500|600|700|800|900)$/ },
    // Indigo / Sky / Blue
    { pattern: /^(from|to|via)-(indigo|sky|blue)-(50|100|200|300|400|500|600|700|800|900)$/ },
    // Rose / Red
    { pattern: /^(from|to|via)-(rose|red)-(50|100|200|300|400|500|600|700|800|900)$/ },
    // bg / text / border purge-prone colors
    { pattern: /^bg-(purple|violet|pink|fuchsia|amber|rose|emerald|indigo|violet)-(50|100|200|300|400|500|600|700|800|900)$/ },
    { pattern: /^(text|border)-(purple|violet|pink|fuchsia|amber|rose|emerald|indigo)-(50|100|200|300|400|500|600|700|800|900)$/ },
  ],
  theme: {
    extend: {
      screens: {
        'xs': '480px',
      },
    },
  },
  plugins: [],
}
