'use strict';

// Local entry point, used only by `npm start` and `npm run dev`.
// On Vercel the app is loaded from api/index.js instead.
const app = require('../lib/app');

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`TODO API listening on http://localhost:${port}`);
  console.log(`Tester page:  http://localhost:${port}/`);
  console.log(`Health check: http://localhost:${port}/api/health`);
});
