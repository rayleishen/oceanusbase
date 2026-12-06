// Vercel entry point: every /api/* request is rewritten here (see vercel.json).
const { handle } = require('../src/api');

module.exports = (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const raw = url.searchParams.get('__path') ?? url.pathname.replace(/^\/api\/?/, '');
  return handle(req, res, raw.split('/').filter(Boolean));
};
