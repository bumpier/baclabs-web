/**
 * The arithmetic behind /calculator, as pure functions.
 *
 * It lives here rather than inside the component so that it can be tested
 * with a tsx script (scripts/test-dilution.ts) and so the worked-example
 * tables on the page are computed by the same code the calculator runs: a
 * table that disagreed with the tool beside it would be worse than no table.
 *
 * Laboratory arithmetic only. Nothing here suggests what any figure should
 * be, and no function knows what the substance is.
 *
 * Units: mass in mg, volume in mL, concentration in mg/mL unless a function
 * says otherwise. Every function returns NaN for input it cannot use, so a
 * caller can test one value instead of validating each field.
 */

const positive = (n: number): boolean => Number.isFinite(n) && n > 0;

/** mg/mL from a mass dissolved in a volume of diluent. */
export function concentration(massMg: number, volumeMl: number): number {
  return positive(massMg) && positive(volumeMl) ? massMg / volumeMl : NaN;
}

/** mL of diluent that brings a mass to a target concentration. */
export function volumeForConcentration(massMg: number, targetMgPerMl: number): number {
  return positive(massMg) && positive(targetMgPerMl) ? massMg / targetMgPerMl : NaN;
}

/** mg contained in a volume of a solution of known concentration. */
export function massInVolume(mgPerMl: number, volumeMl: number): number {
  return positive(mgPerMl) && positive(volumeMl) ? mgPerMl * volumeMl : NaN;
}

export interface StockDilution {
  /** Volume of stock solution to take (V1), in the unit V2 was given in. */
  stockVolume: number;
  /** Volume of diluent to add to it: V2 − V1. */
  diluentVolume: number;
  /** C1 ÷ C2. A factor of 10 is a "1 in 10" dilution. */
  factor: number;
}

/**
 * Diluting a stock solution: C1 × V1 = C2 × V2, solved for V1.
 *
 * C1 and C2 must be in the same unit as each other, whatever that unit is;
 * the unit cancels. Null when the target is not weaker than the stock, since
 * no amount of diluent makes a solution stronger.
 */
export function stockDilution(stockConc: number, targetConc: number, finalVolume: number): StockDilution | null {
  if (!positive(stockConc) || !positive(targetConc) || !positive(finalVolume)) return null;
  if (targetConc > stockConc) return null;
  const stockVolume = (targetConc * finalVolume) / stockConc;
  return {
    stockVolume,
    diluentVolume: finalVolume - stockVolume,
    factor: stockConc / targetConc,
  };
}

/**
 * Percent weight/volume to mg/mL. 1% w/v is 1 g in 100 mL, which is 10 mg in
 * 1 mL, so the conversion is a factor of ten in either direction.
 */
export function percentToMgPerMl(percentWv: number): number {
  return positive(percentWv) ? percentWv * 10 : NaN;
}

/** mg/mL to percent weight/volume. */
export function mgPerMlToPercent(mgPerMl: number): number {
  return positive(mgPerMl) ? mgPerMl / 10 : NaN;
}

/**
 * A figure for display: up to `dp` decimal places, UK digit grouping, and an
 * en dash for anything that is not a number.
 */
export function formatFigure(n: number, dp = 3): string {
  if (!Number.isFinite(n)) return "–";
  return n.toLocaleString("en-GB", { maximumFractionDigits: dp });
}

/**
 * A mass in the unit a reader would write it in: µg below 1 mg, g from
 * 1,000 mg, mg in between.
 */
export function formatMass(mg: number): string {
  if (!Number.isFinite(mg)) return "–";
  if (mg >= 1000) return `${formatFigure(mg / 1000)} g`;
  if (mg < 1) return `${formatFigure(mg * 1000, 1)} µg`;
  return `${formatFigure(mg)} mg`;
}

/** A volume in µL below 1 mL, mL otherwise. */
export function formatVolume(ml: number): string {
  if (!Number.isFinite(ml)) return "–";
  if (ml > 0 && ml < 1) return `${formatFigure(ml * 1000, 1)} µL`;
  return `${formatFigure(ml)} mL`;
}
