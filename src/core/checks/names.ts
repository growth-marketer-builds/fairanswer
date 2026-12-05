// The names of regulators and deposit protection schemes, as people write them. A leaf module: it imports only text helpers.
import { anyWord } from '../text.js';

/** How people write each regulator's name, short and in full. */
export const REGULATOR_NAMES: Record<string, string[]> = {
  FCA: ['FCA', 'Financial Conduct Authority'],
  PRA: ['PRA', 'Prudential Regulation Authority'],
  SEC: ['SEC', 'Securities and Exchange Commission', 'U.S. Securities and Exchange Commission'],
  FINRA: ['FINRA', 'Financial Industry Regulatory Authority'],
  CFTC: ['CFTC', 'Commodity Futures Trading Commission'],
  FinCEN: ['FinCEN', 'Financial Crimes Enforcement Network'],
  MAS: ['MAS', 'Monetary Authority of Singapore'],
  ASIC: ['ASIC', 'Australian Securities and Investments Commission'],
  AUSTRAC: ['AUSTRAC', 'Australian Transaction Reports and Analysis Centre'],
  SFC: ['SFC', 'Securities and Futures Commission'],
  VARA: ['VARA', 'Virtual Assets Regulatory Authority'],
  BaFin: ['BaFin', 'Federal Financial Supervisory Authority', 'Bundesanstalt für Finanzdienstleistungsaufsicht'],
  CySEC: ['CySEC', 'Cyprus Securities and Exchange Commission'],
  AMF: ['AMF', 'Autorité des marchés financiers', 'Autorite des marches financiers'],
  CIRO: ['CIRO', 'Canadian Investment Regulatory Organization'],
};

/**
 * Each regulator named in the text, first mention only, with where it sits. A name inside a longer one is not
 * counted, so "Cyprus Securities and Exchange Commission" is CySEC and not also the SEC.
 */
export function regulatorsIn(text: string): { reg: string; index: number; text: string }[] {
  const all = Object.entries(REGULATOR_NAMES).flatMap(([reg, names]) =>
    [...text.matchAll(new RegExp(anyWord(names).source, 'g'))].map((m) => ({ reg, index: m.index!, text: m[0] })),
  );
  const inside = (a: (typeof all)[number]) =>
    all.some(
      (b) =>
        b !== a &&
        b.reg !== a.reg &&
        b.index <= a.index &&
        a.index + a.text.length <= b.index + b.text.length &&
        b.text.length > a.text.length,
    );
  const out: typeof all = [];
  for (const x of all.filter((a) => !inside(a)).sort((a, b) => a.index - b.index))
    if (!out.some((o) => o.reg === x.reg)) out.push(x);
  return out;
}

export const PROTECTION_NAMES: Record<string, string[]> = {
  FSCS: ['FSCS', 'Financial Services Compensation Scheme'],
  FDIC: ['FDIC', 'Federal Deposit Insurance Corporation'],
  SIPC: ['SIPC', 'Securities Investor Protection Corporation'],
  NCUA: ['NCUA', 'National Credit Union Administration', 'National Credit Union Share Insurance Fund'],
  CDIC: ['CDIC', 'Canada Deposit Insurance Corporation'],
};
