/** @type {import('tailwindcss').Config} */
// Giao diện mới (đồng bộ app GTI Control): xanh thương hiệu #1D8DFD (website #0B84D8),
// xám lạnh trung tính, font Be Vietnam Pro. Thang "blue" và "gray" được thay để mọi
// class cũ (bg-blue-600, text-gray-500, ...) tự theo bảng màu mới.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        blue: {
          50: '#E8F4FF',
          100: '#DCEEFF',
          200: '#BCDFFF',
          300: '#8CC8FF',
          400: '#5AADFF',
          500: '#1D8DFD', // màu nhấn: icon, viền chọn, vòng sơ đồ
          600: '#0B84D8', // nền nút có chữ trắng (màu website)
          700: '#0A6BC0', // chữ xanh trên nền trắng / xanh nhạt
          800: '#0A5A9E',
          900: '#0B4A80',
          950: '#082F52',
        },
        gray: {
          50: '#F7F8FA',
          100: '#F1F3F6',
          200: '#E3E6EB',
          300: '#D5DAE1',
          400: '#9AA4B2',
          500: '#6B7482',
          600: '#4F5966',
          700: '#3F4954',
          800: '#262E38',
          900: '#0F1419',
          950: '#090C10',
        },
        canvas: '#FAFBFC',
        energy: {
          solar: '#C98A00',
          'solar-soft': '#FFF5DC',
          battery: '#0E9F6E',
          'battery-soft': '#E7F6EF',
          grid: '#4F5BD5',
          'grid-soft': '#ECEEFC',
          home: '#E0663B',
          'home-soft': '#FDEEE8',
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      // Bo góc như app: nút / ô nhập / thẻ con 8, thẻ 12, hộp thoại 20.
      borderRadius: {
        lg: '8px',
        xl: '12px',
        '2xl': '12px',
        '3xl': '20px',
      },
      boxShadow: {
        sm: '0 1px 3px rgba(16,20,26,0.05), 0 8px 24px -8px rgba(16,20,26,0.08)',
        card: '0 1px 3px rgba(16,20,26,0.05), 0 8px 24px -8px rgba(16,20,26,0.08)',
      },
    },
  },
  plugins: [],
};
