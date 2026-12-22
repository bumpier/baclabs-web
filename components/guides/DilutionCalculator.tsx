"use client";

import { useId, useState } from "react";
import {
  concentration as concentrationOf,
  formatFigure as fmt,
  formatMass,
  formatVolume,
  massInVolume,
  mgPerMlToPercent,
  percentToMgPerMl,
  stockDilution,
  volumeForConcentration,
} from "@/lib/dilution";

/**
 * Four pieces of laboratory arithmetic behind one set of tabs:
 *
 *   concentration   mass and volume added give mg/mL
 *   volume          mass and a target concentration give the volume to add
 *   stock           C1V1 = C2V2: diluting a stock solution to a weaker one
 *   percent         % w/v to mg/mL and back, and the mass in a given volume
 *
 * The last two were added on 22 Dec 2026. The page is called a dilution
 * calculator and Search Console shows it being found for exactly those sums
 * ("10% of 2ml", "0.1% of 10 ml", "1:2 dilution", "mg/ml to ug/ml"), which
 * the first two modes alone could not answer.
 *
 * Everything is client-side and nothing is stored. The sums themselves are
 * in lib/dilution.ts, which the worked-example tables on the page share.
 *
 * The words are deliberate. A vial holds a "substance"; the liquid is a
 * "diluent"; an amount withdrawn is an "aliquot". This is a laboratory
 * calculator, and it never suggests what any figure should be.
 */

type Mode = "concentration" | "volume" | "stock" | "percent";

const MODES: readonly (readonly [Mode, string])[] = [
  ["concentration", "Concentration, from the volume added"],
  ["volume", "Volume to add, for a target concentration"],
  ["stock", "Dilute a stock solution (C1V1 = C2V2)"],
  ["percent", "Percent (% w/v) and mg/mL"],
];

const PRESET_MG = [1, 2, 5, 10, 50];
const PRESET_ML = [0.5, 1, 2, 3, 5];
/** Units a stock and its dilution are commonly written in. Labels only: the unit cancels. */
const STOCK_UNITS = ["mg/mL", "µg/mL", "% w/v", "mM", "×"];

const FIELD =
  "mt-1 w-full rounded-control border border-line bg-surface px-3 py-2.5 text-base text-ink tabular focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30";
const LABEL = "block text-sm font-medium text-ink";
const PRESET =
  "rounded-control border border-line px-2.5 py-1 text-xs text-ink-soft hover:border-brand/40 hover:text-ink";
const RESULT_TERM = "text-xs font-semibold uppercase tracking-wide text-ink-soft";
const RESULT_FIGURE = "mt-1 font-display text-3xl font-bold text-ink";
const RESULT_UNIT = "text-base font-medium text-ink-soft";

function NumberField({
  id,
  label,
  value,
  onChange,
  hint,
  presets,
  presetUnit,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  presets?: readonly number[];
  presetUnit?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD}
      />
      {hint ? <p className="mt-1 text-xs text-ink-soft">{hint}</p> : null}
      {presets ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {presets.map((v) => (
            <button key={v} type="button" onClick={() => onChange(String(v))} className={PRESET}>
              {v} {presetUnit}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DilutionCalculator() {
  const [mode, setMode] = useState<Mode>("concentration");
  // Mass and volume: shared by the first two modes, so switching between
  // them keeps what was typed.
  const [mg, setMg] = useState("5");
  const [ml, setMl] = useState("2");
  const [target, setTarget] = useState("2.5");
  const [aliquot, setAliquot] = useState("0.1");
  // Stock dilution.
  const [stock, setStock] = useState("10");
  const [working, setWorking] = useState("1");
  const [finalMl, setFinalMl] = useState("10");
  const [unit, setUnit] = useState(STOCK_UNITS[0]);
  // Percent.
  const [percent, setPercent] = useState("0.1");
  const [percentMl, setPercentMl] = useState("10");
  const id = useId();

  return (
    <div className="surface-card p-6 sm:p-8">
      <fieldset>
        <legend className="text-sm font-semibold text-ink">What do you want to find?</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {MODES.map(([value, text]) => (
            <label
              key={value}
              className={[
                "cursor-pointer rounded-control border px-3 py-2 text-sm",
                mode === value ? "border-brand bg-brand-tint text-ink" : "border-line text-ink-soft",
              ].join(" ")}
            >
              <input
                type="radio"
                name={`${id}-mode`}
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
                className="sr-only"
              />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      {mode === "concentration" || mode === "volume" ? (
        <MassAndVolume
          id={id}
          mode={mode}
          mg={mg}
          setMg={setMg}
          ml={ml}
          setMl={setMl}
          target={target}
          setTarget={setTarget}
          aliquot={aliquot}
          setAliquot={setAliquot}
        />
      ) : null}

      {mode === "stock" ? (
        <Stock
          id={id}
          stock={stock}
          setStock={setStock}
          working={working}
          setWorking={setWorking}
          finalMl={finalMl}
          setFinalMl={setFinalMl}
          unit={unit}
          setUnit={setUnit}
        />
      ) : null}

      {mode === "percent" ? (
        <Percent id={id} percent={percent} setPercent={setPercent} ml={percentMl} setMl={setPercentMl} />
      ) : null}

      <p className="mt-4 text-xs text-ink-soft">
        Arithmetic only. It assumes the substance dissolves fully and adds no volume of its own. What
        any figure should be is a matter for your own laboratory protocol.
      </p>
    </div>
  );
}

/** Modes one and two: a mass dissolved in a volume of diluent. */
function MassAndVolume({
  id,
  mode,
  mg,
  setMg,
  ml,
  setMl,
  target,
  setTarget,
  aliquot,
  setAliquot,
}: {
  id: string;
  mode: "concentration" | "volume";
  mg: string;
  setMg: (v: string) => void;
  ml: string;
  setMl: (v: string) => void;
  target: string;
  setTarget: (v: string) => void;
  aliquot: string;
  setAliquot: (v: string) => void;
}) {
  const mgN = parseFloat(mg);
  const aliquotN = parseFloat(aliquot);

  const conc = mode === "concentration" ? concentrationOf(mgN, parseFloat(ml)) : parseFloat(target);
  const volumeToAdd = mode === "volume" ? volumeForConcentration(mgN, conc) : parseFloat(ml);
  const valid = mgN > 0 && conc > 0 && Number.isFinite(conc) && volumeToAdd > 0 && Number.isFinite(volumeToAdd);

  const perAliquotMg = valid ? massInVolume(conc, aliquotN) : NaN;
  const aliquotsPerVial = valid && aliquotN > 0 ? Math.floor(volumeToAdd / aliquotN) : NaN;

  return (
    <>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <NumberField
          id={`${id}-mg`}
          label="Substance in the vial (mg)"
          value={mg}
          onChange={setMg}
          presets={PRESET_MG}
          presetUnit="mg"
        />
        {mode === "concentration" ? (
          <NumberField
            id={`${id}-ml`}
            label="Diluent added (mL)"
            value={ml}
            onChange={setMl}
            presets={PRESET_ML}
            presetUnit="mL"
          />
        ) : (
          <NumberField
            id={`${id}-target`}
            label="Target concentration (mg/mL)"
            value={target}
            onChange={setTarget}
          />
        )}
        <NumberField
          id={`${id}-aliquot`}
          label="Aliquot volume (mL), optional"
          value={aliquot}
          onChange={setAliquot}
          hint="The volume withdrawn each time, to see what each aliquot contains."
        />
      </div>

      <div className="mt-8 rounded-panel border border-brand/25 bg-brand-tint p-5" aria-live="polite">
        {valid ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className={RESULT_TERM}>
                {mode === "concentration" ? "Concentration" : "Volume of diluent to add"}
              </dt>
              <dd className={RESULT_FIGURE}>
                {mode === "concentration" ? (
                  <>
                    {fmt(conc)} <span className={RESULT_UNIT}>mg/mL</span>
                  </>
                ) : (
                  <>
                    {fmt(volumeToAdd)} <span className={RESULT_UNIT}>mL</span>
                  </>
                )}
              </dd>
              <dd className="mt-1 text-sm text-ink-soft">
                {mode === "concentration"
                  ? `${fmt(conc * 1000, 1)} µg/mL, or ${fmt(mgPerMlToPercent(conc), 4)}% w/v`
                  : `giving ${fmt(conc)} mg/mL`}
              </dd>
            </div>
            {aliquotN > 0 ? (
              <div>
                <dt className={RESULT_TERM}>Each {fmt(aliquotN)} mL aliquot contains</dt>
                <dd className={RESULT_FIGURE}>
                  {fmt(perAliquotMg)} <span className={RESULT_UNIT}>mg</span>
                </dd>
                <dd className="mt-1 text-sm text-ink-soft">
                  {fmt(perAliquotMg * 1000, 1)} µg; about {fmt(aliquotsPerVial, 0)} aliquots from{" "}
                  {fmt(volumeToAdd)} mL
                </dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <p className="text-sm text-ink-soft">Enter a mass and a volume greater than zero.</p>
        )}
      </div>
    </>
  );
}

/** Mode three: C1V1 = C2V2. */
function Stock({
  id,
  stock,
  setStock,
  working,
  setWorking,
  finalMl,
  setFinalMl,
  unit,
  setUnit,
}: {
  id: string;
  stock: string;
  setStock: (v: string) => void;
  working: string;
  setWorking: (v: string) => void;
  finalMl: string;
  setFinalMl: (v: string) => void;
  unit: string;
  setUnit: (v: string) => void;
}) {
  const stockN = parseFloat(stock);
  const workingN = parseFloat(working);
  const result = stockDilution(stockN, workingN, parseFloat(finalMl));
  const tooStrong = stockN > 0 && workingN > stockN;

  return (
    <>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-unit`} className={LABEL}>
            Concentration unit
          </label>
          <select id={`${id}-unit`} value={unit} onChange={(e) => setUnit(e.target.value)} className={FIELD}>
            {STOCK_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-ink-soft">
            Any unit works, as long as the stock and the target use the same one.
          </p>
        </div>
        <NumberField
          id={`${id}-stock`}
          label={`Stock concentration, C1 (${unit})`}
          value={stock}
          onChange={setStock}
        />
        <NumberField
          id={`${id}-working`}
          label={`Target concentration, C2 (${unit})`}
          value={working}
          onChange={setWorking}
        />
        <NumberField
          id={`${id}-final`}
          label="Final volume, V2 (mL)"
          value={finalMl}
          onChange={setFinalMl}
          presets={[1, 2, 5, 10, 100]}
          presetUnit="mL"
        />
      </div>

      <div className="mt-8 rounded-panel border border-brand/25 bg-brand-tint p-5" aria-live="polite">
        {result ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className={RESULT_TERM}>Stock solution to take, V1</dt>
              <dd className={RESULT_FIGURE}>{formatVolume(result.stockVolume)}</dd>
              <dd className="mt-1 text-sm text-ink-soft">
                V1 = C2 × V2 ÷ C1 = {fmt(workingN)} × {fmt(parseFloat(finalMl))} ÷ {fmt(stockN)}
              </dd>
            </div>
            <div>
              <dt className={RESULT_TERM}>Diluent to add</dt>
              <dd className={RESULT_FIGURE}>{formatVolume(result.diluentVolume)}</dd>
              <dd className="mt-1 text-sm text-ink-soft">
                A {fmt(result.factor, 2)}-fold dilution: 1 part stock in {fmt(result.factor, 2)} parts
                in total.
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-ink-soft">
            {tooStrong
              ? "The target is stronger than the stock. Dilution can only make a solution weaker."
              : "Enter a stock concentration, a target concentration and a final volume greater than zero."}
          </p>
        )}
      </div>
    </>
  );
}

/** Mode four: percent weight/volume and mg/mL. */
function Percent({
  id,
  percent,
  setPercent,
  ml,
  setMl,
}: {
  id: string;
  percent: string;
  setPercent: (v: string) => void;
  ml: string;
  setMl: (v: string) => void;
}) {
  const percentN = parseFloat(percent);
  const mlN = parseFloat(ml);
  const mgPerMl = percentToMgPerMl(percentN);
  const valid = Number.isFinite(mgPerMl);
  const contained = massInVolume(mgPerMl, mlN);

  return (
    <>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <NumberField
          id={`${id}-percent`}
          label="Concentration (% w/v)"
          value={percent}
          onChange={setPercent}
          presets={[0.01, 0.1, 0.5, 1, 5, 10]}
          presetUnit="%"
        />
        <NumberField
          id={`${id}-percent-ml`}
          label="Volume of solution (mL), optional"
          value={ml}
          onChange={setMl}
          hint="To see the mass of solute that volume contains."
        />
      </div>

      <div className="mt-8 rounded-panel border border-brand/25 bg-brand-tint p-5" aria-live="polite">
        {valid ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className={RESULT_TERM}>{fmt(percentN, 4)}% w/v is</dt>
              <dd className={RESULT_FIGURE}>
                {fmt(mgPerMl)} <span className={RESULT_UNIT}>mg/mL</span>
              </dd>
              <dd className="mt-1 text-sm text-ink-soft">
                {fmt(mgPerMl * 1000, 1)} µg/mL, or {fmt(percentN, 4)} g in every 100 mL
              </dd>
            </div>
            {mlN > 0 ? (
              <div>
                <dt className={RESULT_TERM}>{fmt(mlN)} mL of it contains</dt>
                <dd className={RESULT_FIGURE}>{formatMass(contained)}</dd>
                <dd className="mt-1 text-sm text-ink-soft">
                  {fmt(mgPerMl)} mg/mL × {fmt(mlN)} mL
                </dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <p className="text-sm text-ink-soft">Enter a percentage greater than zero.</p>
        )}
      </div>
    </>
  );
}
