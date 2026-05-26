import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#1d1d1f',
        body: '#1d1d1f',
        muted: '#6e6e73',
        faint: '#86868b',
        rule: '#d2d2d7',
        panel: '#ffffff',
        bg2: '#f5f5f7',
        bg3: '#e8e8ed',
        accent: '#0071e3',
        'accent-hover': '#0077ed',
      },
    },
  },
  plugins: [],
};

export default config;
