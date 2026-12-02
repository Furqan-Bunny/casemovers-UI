import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':
          'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgb(16 36 63 / 0.05)',
        surface: '0 1px 2px 0 rgb(16 36 63 / 0.04), 0 1px 1px 0 rgb(16 36 63 / 0.03)',
        raised: '0 4px 16px -4px rgb(16 36 63 / 0.12), 0 2px 4px -2px rgb(16 36 63 / 0.06)',
        overlay: '0 24px 48px -12px rgb(16 36 63 / 0.28)',
      },
      colors: {
        // CaseMovers brand. DEFAULT/foreground come from CSS variables (shadcn);
        // the numbered steps are fixed so classes like bg-primary-50 resolve.
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          50: '#EEF2F8',
          100: '#DCE4F0',
          200: '#B6C6DE',
          300: '#8AA3C7',
          400: '#5679A8',
          500: '#1A365D',
          600: '#162F52',
          700: '#122847',
          800: '#0E213C',
          900: '#0A1A31',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
          50: '#EAF6F4',
          100: '#D2EDE9',
          200: '#A6DAD2',
          300: '#72C0B5',
          400: '#45A497',
          500: '#2B8C82',
          600: '#22736B',
          700: '#1C5C56',
          800: '#164641',
          900: '#0F2F2C',
        },
        neutral: {
          DEFAULT: '#E0E2E5',
          50: '#FFFFFF',
          100: '#F8F9FA',
          200: '#F1F3F5',
          300: '#E0E2E5',
          400: '#C6CAD0',
          500: '#A8AEB6',
          600: '#8A929C',
          700: '#6C7682',
          800: '#4E5A68',
          900: '#303E4E',
        },
        // Sidebar ink (deep navy) used by the app shell.
        ink: {
          DEFAULT: '#0F2240',
          50: '#E9EEF6',
          100: '#C9D4E6',
          200: '#93A6C7',
          300: '#6C83AB',
          400: '#4A6491',
          500: '#2E4A78',
          600: '#203A63',
          700: '#182E51',
          800: '#122544',
          900: '#0F2240',
          950: '#0A1830',
        },
        // Links / info accents across the app use `blue-*`; tune that scale toward
        // the brand navy so existing pages pick up the new palette without edits.
        blue: {
          50: '#EEF4FB',
          100: '#DAE6F5',
          200: '#B7CDEA',
          300: '#89ABDA',
          400: '#5A87C5',
          500: '#3A68AD',
          600: '#2C5494',
          700: '#244579',
          800: '#1E3963',
          900: '#192F51',
          950: '#101E35',
        },
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
        },
      },
      keyframes: {
        'page-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'accordion-down': {
          from: {
            height: '0',
          },
          to: {
            height: 'var(--radix-accordion-content-height)',
          },
        },
        'accordion-up': {
          from: {
            height: 'var(--radix-accordion-content-height)',
          },
          to: {
            height: '0',
          },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'page-in': 'page-in 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
export default config;
