'use strict';

// This file is the whole server on Vercel.
// Vercel turns every file in /api into one serverless function, and a file that
// exports an Express app becomes that function's handler. The app itself lives
// in lib/app.js so it can also be started locally by scripts/local.js.
const app = require('../lib/app');

// CommonJS default export: Vercel uses module.exports as the handler.
module.exports = app;
module.exports.default = app;
