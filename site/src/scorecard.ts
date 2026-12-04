// A one-slide scorecard image (1600 by 900, the shape of a slide) for a board or team update: the
// headline numbers from this check and, when there are earlier checks, problems found in each one.
import type { Report } from '../../src/core/types.js';

export interface TrendPoint {
  date: string;
  high: number;
  medium: number;
}

const INK = '#241d22';
const SOFT = '#564b52';
const PAPER = '#fffdf8';
const RULE = '#e0dacd';
const BRAND = '#6e1846';
const MUST = '#b4231a';
const SHOULD = '#8a4f00';

export function headline(r: Report) {
  const t = r.totals;
  const clean = r.results.filter((x) => !x.findings.some((f) => f.severity !== 'low')).length;
  return { clean, answers: t.answers, must: t.bySeverity.high, should: t.bySeverity.medium, named: t.mentionedIn, cited: t.citedIn };
}

const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export async function scorecardPng(r: Report, trend: TrendPoint[], when: string): Promise<Blob> {
  await document.fonts.ready;
  const W = 1600;
  const H = 900;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const sans = (size: number, weight = 400) => `${weight} ${size}px Lexend, system-ui, sans-serif`;
  const serif = (size: number) => `500 ${size}px Newsreader, Georgia, serif`;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  g.fillStyle = BRAND;
  g.fillRect(0, 0, W, 14);

  const h = headline(r);
  g.fillStyle = SOFT;
  g.font = sans(30);
  g.fillText(`What AI assistants say about ${r.brand.name}`, 90, 110);
  g.fillStyle = INK;
  g.font = serif(76);
  // The headline is what needs doing, with the sample size beside it, not a grade.
  g.fillText(h.must ? `${h.must} must-fix ${h.must === 1 ? 'problem' : 'problems'} to correct` : 'No must-fix problems found', 90, 205);
  g.fillStyle = SOFT;
  g.font = sans(28);
  g.fillText(`From ${h.answers} ${h.answers === 1 ? 'answer' : 'answers'} checked ${when} against ${r.brand.name}'s own facts. ${h.clean} had nothing to fix.`, 90, 260);

  const tiles: [string, string, string][] = [
    [String(h.must), 'must fix', MUST],
    [String(h.should), 'should fix', SHOULD],
    [`${h.named} of ${h.answers}`, `answers name ${r.brand.name}`, INK],
    [`${h.cited} of ${h.answers}`, 'cite its website', INK],
  ];
  const tw = (W - 180 - 3 * 30) / 4;
  tiles.forEach(([v, l, col], i) => {
    const x = 90 + i * (tw + 30);
    g.strokeStyle = RULE;
    g.lineWidth = 2;
    g.strokeRect(x, 320, tw, 170);
    g.fillStyle = col;
    g.font = sans(64, 600);
    g.fillText(v, x + 28, 412);
    g.fillStyle = SOFT;
    // Long brand names get a smaller label rather than squeezed letters.
    let size = 26;
    g.font = sans(size);
    while (g.measureText(l).width > tw - 56 && size > 18) g.font = sans(--size);
    g.fillText(l, x + 28, 462, tw - 56);
  });

  // Problems found in each check, as bars, most recent on the right.
  const pts = trend.slice(-6);
  if (pts.length > 1) {
    g.fillStyle = INK;
    g.font = sans(28, 600);
    g.fillText('Problems found in each check', 90, 570);
    const max = Math.max(1, ...pts.map((p) => p.high + p.medium));
    const bw = 110;
    const gap = 70;
    const base = 800;
    const top = 650;
    pts.forEach((p, i) => {
      const x = 90 + i * (bw + gap);
      const hh = ((p.high + p.medium) / max) * (base - top);
      const mh = (p.high / max) * (base - top);
      g.fillStyle = '#e9c48f';
      g.fillRect(x, base - hh, bw, hh - mh);
      g.fillStyle = MUST;
      g.fillRect(x, base - mh, bw, mh);
      g.fillStyle = INK;
      g.font = sans(26, 600);
      g.fillText(String(p.high + p.medium), x + 6, base - hh - 12);
      g.fillStyle = SOFT;
      g.font = sans(22);
      g.fillText(shortDate(p.date), x, base + 34);
    });
    g.fillStyle = SOFT;
    g.font = sans(22);
    g.fillText('Darker: must fix. Lighter: should fix.', 90, 870);
  } else {
    g.fillStyle = SOFT;
    g.font = sans(26);
    g.fillText('Check again next month to see the trend here.', 90, 600);
  }
  g.fillStyle = SOFT;
  g.font = sans(22);
  g.textAlign = 'right';
  g.fillText('Made with FairAnswer', W - 90, 870);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The image could not be made.'))), 'image/png'));
}
