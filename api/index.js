// Vercel entry point: the whole Express API runs as this one function.
// `npm run vercel-build` compiles backend/ to backend/dist first; vercel.json routes /api/* here.
const { createApp } = require('../backend/dist/app');

module.exports = createApp();
