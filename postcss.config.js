// PostCSS processes your CSS files
// Tailwind is a PostCSS plugin - it transforms @tailwind directives into actual CSS
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},  // Adds vendor prefixes for browser compatibility
  },
};
