/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                scanner: {
                    bg: '#0A0E17',
                    surface: '#111827',
                    card: '#1A2036',
                    border: '#252D44',
                    accent: '#00E5FF',
                    'accent-dim': '#00B8D4',
                    'accent-glow': 'rgba(0, 229, 255, 0.15)',
                    text: '#E8ECF4',
                    'text-dim': '#8892A8',
                    danger: '#FF4D6A',
                    success: '#00E676',
                },
            },
            fontFamily: {
                display: ['Sora', 'sans-serif'],
                mono: ['DM Mono', 'monospace'],
            },
            animation: {
                'fade-in': 'fadeIn 0.5s ease-out forwards',
                'slide-up': 'slideUp 0.5s ease-out forwards',
                'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
                'scan-line': 'scanLine 2s ease-in-out infinite',
            },
            keyframes: {
                fadeIn: {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
                slideUp: {
                    '0%': { opacity: '0', transform: 'translateY(20px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                pulseGlow: {
                    '0%, 100%': { boxShadow: '0 0 20px rgba(0, 229, 255, 0.1)' },
                    '50%': { boxShadow: '0 0 40px rgba(0, 229, 255, 0.3)' },
                },
                scanLine: {
                    '0%': { transform: 'translateY(-100%)' },
                    '50%': { transform: 'translateY(100%)' },
                    '100%': { transform: 'translateY(-100%)' },
                },
            },
            backdropBlur: {
                xs: '2px',
            },
        },
    },
    plugins: [],
}
