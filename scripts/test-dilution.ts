/**
 * Test suite for the calculator's arithmetic in lib/dilution.ts.
 * Run with `npm run test:dilution`. Exits non-zero on any failure, like
 * scripts/test-merchant-feed.ts.
 *
 * The figures here are the ones printed on /calculator (its answers and its
 * worked-example tables), so a change to the sums that would make the page
 * wrong fails here first.
 */
import {
  concentration,
  formatFigure,
  formatMass,
  formatVolume,
  massInVolume,
  mgPerMlToPercent,
  percentToMgPerMl,
  stockDilution,
  volumeForConcentration,
} from "@/lib/dilution";

let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) return;
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  failures++;
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// ── Mass and volume ──────────────────────────────────────────────
check("5 mg in 2 mL is 2.5 mg/mL", near(concentration(5, 2), 2.5));
check("50 mg in 5 mL is 10 mg/mL", near(concentration(50, 5), 10));
check("5 mg at 2.5 mg/mL needs 2 mL", near(volumeForConcentration(5, 2.5), 2));
check("0.1 mL at 2.5 mg/mL holds 0.25 mg", near(massInVolume(2.5, 0.1), 0.25));
check("zero volume is not a number", Number.isNaN(concentration(5, 0)));
check("negative mass is not a number", Number.isNaN(concentration(-5, 2)));
check("a blank field is not a number", Number.isNaN(concentration(NaN, 2)));
check("zero target is not a number", Number.isNaN(volumeForConcentration(5, 0)));

// ── C1V1 = C2V2 ──────────────────────────────────────────────────
const tenfold = stockDilution(10, 1, 10);
check("10 → 1 mg/mL in 10 mL takes 1 mL of stock", tenfold !== null && near(tenfold.stockVolume, 1));
check("…and 9 mL of diluent", tenfold !== null && near(tenfold.diluentVolume, 9));
check("…which is a 10-fold dilution", tenfold !== null && near(tenfold.factor, 10));

const half = stockDilution(2, 1, 5);
check("a 1:2 dilution to 5 mL is 2.5 mL of each", half !== null && near(half.stockVolume, 2.5) && near(half.diluentVolume, 2.5));

const same = stockDilution(5, 5, 10);
check("an equal target takes the whole volume as stock", same !== null && near(same.stockVolume, 10) && near(same.diluentVolume, 0));

check("a target stronger than the stock has no answer", stockDilution(1, 10, 10) === null);
check("a zero stock has no answer", stockDilution(0, 1, 10) === null);
check("a blank final volume has no answer", stockDilution(10, 1, NaN) === null);

// The stock and the diluent always add back up to the final volume, and the
// solute is conserved: C1 × V1 = C2 × V2.
for (const [c1, c2, v2] of [
  [10, 1, 10],
  [50, 5, 10],
  [100, 10, 5],
  [1000, 10, 100],
  [7.3, 0.4, 12.5],
] as const) {
  const d = stockDilution(c1, c2, v2);
  check(`${c1} → ${c2} in ${v2}: volumes sum to V2`, d !== null && near(d.stockVolume + d.diluentVolume, v2));
  check(`${c1} → ${c2} in ${v2}: solute is conserved`, d !== null && near(c1 * d.stockVolume, c2 * v2));
}

// ── Percent ──────────────────────────────────────────────────────
check("1% w/v is 10 mg/mL", near(percentToMgPerMl(1), 10));
check("0.1% w/v is 1 mg/mL", near(percentToMgPerMl(0.1), 1));
check("10% w/v is 100 mg/mL", near(percentToMgPerMl(10), 100));
check("2.5 mg/mL is 0.25% w/v", near(mgPerMlToPercent(2.5), 0.25));
check("percent and mg/mL round-trip", near(mgPerMlToPercent(percentToMgPerMl(0.37)), 0.37));
check("10 mL at 0.1% w/v holds 10 mg", near(massInVolume(percentToMgPerMl(0.1), 10), 10));
check("2 mL at 10% w/v holds 200 mg", near(massInVolume(percentToMgPerMl(10), 2), 200));
check("zero percent is not a number", Number.isNaN(percentToMgPerMl(0)));

// ── Display ──────────────────────────────────────────────────────
check("figures group thousands", formatFigure(2500) === "2,500");
check("figures trim to three places", formatFigure(1 / 3) === "0.333");
check("not-a-number prints a dash", formatFigure(NaN) === "–");
check("under 1 mg prints in µg", formatMass(0.25) === "250 µg");
check("1 mg to 999 mg prints in mg", formatMass(10) === "10 mg");
check("1,000 mg and over prints in g", formatMass(1000) === "1 g");
check("under 1 mL prints in µL", formatVolume(0.5) === "500 µL");
check("1 mL and over prints in mL", formatVolume(9) === "9 mL");
check("zero volume prints as 0 mL", formatVolume(0) === "0 mL");

if (failures > 0) {
  console.error(`\n${failures} dilution check(s) failed.`);
  process.exit(1);
}
console.log("Dilution checks passed.");
