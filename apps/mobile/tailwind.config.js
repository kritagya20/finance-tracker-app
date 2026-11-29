/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        theme: {
          app: 'var(--bg-app)',
          card: 'var(--bg-card)',
          subtle: 'var(--bg-card-subtle)',
          hover: 'var(--bg-card-hover)',
          input: 'var(--bg-input)',
          elevated: 'var(--bg-elevated)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Inter_400Regular', 'sans-serif'],
        'sans-medium': ['Inter-Medium', 'Inter_500Medium', 'sans-serif'],
        'sans-semibold': ['Inter-SemiBold', 'Inter_600SemiBold', 'sans-serif'],
        'sans-bold': ['Inter-Bold', 'Inter_700Bold', 'sans-serif'],
        mono: ['JetBrainsMono', 'JetBrainsMono_400Regular', 'monospace'],
        'mono-medium': ['JetBrainsMono-Medium', 'JetBrainsMono_500Medium', 'monospace'],
        'mono-bold': ['JetBrainsMono-Bold', 'JetBrainsMono_700Bold', 'monospace'],
      },
    },
  },
  plugins: [],
};
