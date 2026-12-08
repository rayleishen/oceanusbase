// Drawn stand-in for watches without a photo. It reads the Casio reference
// code so the placeholder still says something true about the watch:
//   dial colour from the digit after the dash (-1 black, -2 blue, -5 brown, -7 white)
//   case finish from the letters before it (B/TB/BJ black IP, G/PG gold accents, else titanium)
const DIALS = { 1: ['#1b1f27', '#3a414d'], 2: ['#0d3b8c', '#2d6fd6'], 5: ['#4a2f1d', '#7a5236'], 7: ['#e9ecef', '#ffffff'] };
const LINE_ACCENT = { early: '#6b7f99', 'three-hands': '#7a6bd1', classic: '#2d6fd6', manta: '#4fb3ff', gps: '#e0a526', cachalot: '#1aa39a', ladies: '#c77dab' };

function parseCode(code = '') {
  const c = code.toUpperCase();
  const segs = c.split('-');
  const colour = segs.length >= 3 ? (segs[segs.length - 1].match(/^\d/) || [])[0] : undefined;
  const suffix = (c.match(/^OCW-[A-Z]?\d+([A-Z]*)/) || [])[1] || '';
  let finish = 'ti';
  if (/^(B|BJ|TB|TLB|SB|PB|DB|BR)/.test(suffix) || /TB/.test(suffix)) finish = 'black';
  else if (/^(G|PG|SG)$/.test(suffix)) finish = 'gold';
  return { colour, finish };
}

let __ph = 0;
function watchPlaceholder(code, line, { label = true } = {}) {
  const id = 'ph' + (++__ph);
  const { colour, finish } = parseCode(code);
  const [d1, d2] = DIALS[colour] || ['#132a4a', '#24467a'];
  const lightDial = colour === '7';
  const hand = lightDial ? '#1b1f27' : '#e8edf3';
  const accent = LINE_ACCENT[line] || '#4fb3ff';
  const caseStops = finish === 'black' ? ['#2a2d33', '#55595f'] : finish === 'gold' ? ['#8d7a52', '#d9c48f'] : ['#9aa3ad', '#e3e7eb'];
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180, r1 = i % 3 ? 33 : 30, r2 = 37;
    return `<line x1="${50 + r1 * Math.sin(a)}" y1="${50 - r1 * Math.cos(a)}" x2="${50 + r2 * Math.sin(a)}" y2="${50 - r2 * Math.cos(a)}" stroke="${hand}" stroke-width="${i % 3 ? 1 : 2}" stroke-linecap="round"/>`;
  }).join('');
  const short = (code || '').replace(/^OCW-/i, '');
  return `
  <svg class="ph" viewBox="0 0 100 100" role="img" aria-label="No photo yet for ${code}">
    <defs>
      <linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${caseStops[1]}"/><stop offset="1" stop-color="${caseStops[0]}"/></linearGradient>
      <radialGradient id="${id}d" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${d2}"/><stop offset="1" stop-color="${d1}"/></radialGradient>
    </defs>
    <rect x="38" y="2" width="24" height="16" rx="3" fill="url(#${id}c)" opacity=".85"/>
    <rect x="38" y="82" width="24" height="16" rx="3" fill="url(#${id}c)" opacity=".85"/>
    <rect x="88" y="46" width="5" height="8" rx="1.5" fill="url(#${id}c)"/>
    <circle cx="50" cy="50" r="44" fill="url(#${id}c)"/>
    <circle cx="50" cy="50" r="39.5" fill="none" stroke="${accent}" stroke-width="2"/>
    <circle cx="50" cy="50" r="38" fill="url(#${id}d)"/>
    ${ticks}
    <text x="50" y="34" text-anchor="middle" font-size="5" letter-spacing=".8" fill="${hand}" opacity=".85" font-family="system-ui">OCEANUS</text>
    ${label ? `<text x="50" y="70" text-anchor="middle" font-size="${short.length > 12 ? 4 : 5}" fill="${hand}" opacity=".7" font-family="ui-monospace,monospace">${short.replace(/[<&]/g, '')}</text>` : ''}
    <line x1="50" y1="50" x2="50" y2="22" stroke="${hand}" stroke-width="2.2" stroke-linecap="round" transform="rotate(305 50 50)"/>
    <line x1="50" y1="50" x2="50" y2="17" stroke="${hand}" stroke-width="1.5" stroke-linecap="round" transform="rotate(60 50 50)"/>
    <line x1="50" y1="56" x2="50" y2="16" stroke="${accent}" stroke-width=".8" transform="rotate(160 50 50)"/>
    <circle cx="50" cy="50" r="2" fill="${accent}"/>
  </svg>`;
}
