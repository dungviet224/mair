
/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Space Grotesk"', 'sans-serif'],
                mono: ['"JetBrains Mono"', 'monospace'],
            },
            colors: {
                darkbg: '#1e1e1e',
                darkerbg: '#121212',
                accent: '#3b82f6',
                success: '#22c55e',
                danger: '#ef4444',
            }
        },
    },
    plugins: [],
}
