// Turns the spreadsheet's shorthand variant lists into individual references.
//   "OCW-T100TD-1AJF/7AJF"  -> OCW-T100TD-1AJF, OCW-T100TD-7AJF
//   "OCW-T400TD/TB/TG"      -> OCW-T400TD, OCW-T400TB, OCW-T400TG
//   "OCW-S1250TC-1A/TT-1A"  -> OCW-S1250TC-1A, OCW-S1250TT-1A
//   "OCW-S4000C-1AJF (Edo Kiriko)" -> code OCW-S4000C-1AJF, note "Edo Kiriko"
// Best effort: anything odd is kept as typed so nothing is lost.

function expandOne(token) {
  let note = '';
  const m = token.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (m) { token = m[1]; note = m[2]; }
  const parts = token.replace(/\s*\/\s*/g, '/').split('/').map(s => s.trim()).filter(Boolean);
  if (!parts.length) return [];
  const base = parts[0];
  const out = [base];
  for (const p of parts.slice(1)) {
    const dash = base.lastIndexOf('-');
    const lastSeg = base.slice(dash + 1);
    if (/^OCW-/i.test(p)) out.push(p);
    else if (!p.includes('-') && /^\d/.test(p) && /^\d/.test(lastSeg)) out.push(base.slice(0, dash + 1) + p); // swap dial/colour code
    else if (p.length < base.length) out.push(base.slice(0, base.length - p.length) + p); // swap equal-length tail
    else out.push(p);
  }
  return out.map(code => ({ code, note }));
}

function expandReferences(text) {
  if (!text) return [];
  return text.split(',').map(s => s.trim()).filter(Boolean).flatMap(expandOne);
}

module.exports = { expandReferences };
