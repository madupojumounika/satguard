/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        space: {
          bg: '#020713',
          secondary: '#061326',
          panel: '#07182B',
          cyan: '#13AAFF',
          blue: '#0755DB',
          text: '#EEF6FF',
          muted: '#91A9C1',
          border: '#153E63',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
