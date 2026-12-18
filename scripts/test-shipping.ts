/**
 * Test suite for postage: the service picker, parcel sizing and the
 * SmartTrack request builder. Run with `npm run test:shipping`. Exits
 * non-zero on any failure, like scripts/test-sale.ts. No network, no
 * database.
 */
import { combineUnits, chargeableGrams, declaredGrams } from "@/lib/shipping/parcel";
import {
  labelGrams,
  parseStandardParcel,
  serializeStandardParcel,
  usesStandardParcel,
  type StandardParcel,
} from "@/lib/shipping/standard-parcel";
import {
  checkService,
  evaluateSizeFormula,
  selectService,
  type ServiceRule,
} from "@/lib/shipping/select-service";
import {
  STANDARD_DELIVERY,
  deliveryDetailAt,
  deliveryMinorFor,
  deliveryOptionById,
  deliveryOptionsFor,
  deliveryOptionsSentence,
  dispatchNoticeAt,
  freeDeliveryName,
  nextDayOffered,
  otherDeliveryOptionsLine,
  quotedDeliveryOption,
} from "@/config/funnel";
import { dispatchDelay, formatDeliveryDay, nextDayDeadline } from "@/lib/delivery-date";
import { buildShipmentRequest, carrierEmail, cleanDeliveryInstructions, labelReference, LIMITS, splitTown, truncateWords, wrapLines, wrapNarrowest, type LabelInput } from "@/lib/smarttrack/payload";
import { labelSender } from "@/lib/shipping/shipments";
import { MAX_ATTEMPTS, isCarrierHiccup, shouldRetryLabel } from "@/lib/shipping/label-retry";
import { brandFor } from "@/brands/registry";
import { registerTestBrand } from "./fixtures/test-brand";

let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) return;
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  failures++;
}

// ── Size formulas ────────────────────────────────────────────────
const sides: [number, number, number] = [300, 200, 100];
check("L+W+H", evaluateSizeFormula("L+W+H", sides) === 600);
check("L+2W+2H (girth)", evaluateSizeFormula("L+2W+2H", sides) === 900);
check("L+2(W+H)", evaluateSizeFormula("L+2(W+H)", sides) === 900);
check("L + 2*(W+H) with spaces", evaluateSizeFormula("L + 2*(W+H)", sides) === 900);
check("2x(W+H)+L", evaluateSizeFormula("2x(W+H)+L", sides) === 900);
check("lower case", evaluateSizeFormula("l+w+h", sides) === 600);
check("L*W*H", evaluateSizeFormula("L*W*H", sides) === 6_000_000);
check("unknown letter is refused", evaluateSizeFormula("L+W+G", sides) === null);
check("unbalanced bracket is refused", evaluateSizeFormula("L+2(W+H", sides) === null);
check("trailing operator is refused", evaluateSizeFormula("L+", sides) === null);
check("empty is refused", evaluateSizeFormula("", sides) === null);

// ── Parcels ──────────────────────────────────────────────────────
const vialBox = { weightGrams: 60, lengthMm: 95, widthMm: 45, heightMm: 30 };
{
  const one = combineUnits([{ parcel: vialBox, quantity: 1 }]);
  check("one unit is its own size, longest first", one.lengthMm === 95 && one.widthMm === 45 && one.heightMm === 30, JSON.stringify(one));
  const three = combineUnits([{ parcel: vialBox, quantity: 3 }]);
  check("three units stack on their smallest side", three.heightMm === 90 && three.lengthMm === 95 && three.weightGrams === 180, JSON.stringify(three));
  const unknown = combineUnits([
    { parcel: vialBox, quantity: 1 },
    { parcel: { weightGrams: 10, lengthMm: 0, widthMm: 0, heightMm: 0 }, quantity: 1 },
  ]);
  check("any unmeasured unit makes the size unknown", unknown.lengthMm === 0 && unknown.weightGrams === 70);
}
check("volumetric weight wins when bulkier than heavy", chargeableGrams({ weightGrams: 100, lengthMm: 400, widthMm: 300, heightMm: 200 }, 5000) === 4800);
check("actual weight wins when heavier", chargeableGrams({ weightGrams: 9000, lengthMm: 400, widthMm: 300, heightMm: 200 }, 5000) === 9000);
check("no divisor means actual weight", chargeableGrams({ weightGrams: 100, lengthMm: 400, widthMm: 300, heightMm: 200 }, null) === 100);

// ── Declared weight ──────────────────────────────────────────────
// 22 Oct 2026: SKUs padded to 2 kg each added up to 4 kg for a 10-pack and
// a free vial. The label declares the service's maximum instead.
check("a light parcel is declared at the service's maximum", declaredGrams(320, 2000) === 2000);
check("a parcel at the maximum is declared at it", declaredGrams(2000, 2000) === 2000);
check("a parcel over the maximum is never declared under its weight", declaredGrams(2400, 2000) === 2400);
check("a service with no maximum declares the packed weight", declaredGrams(320, 0) === 320);
check("an unweighed parcel stays unweighed, so its label is still stopped", declaredGrams(0, 2000) === 0);

// ── Services ─────────────────────────────────────────────────────
const base: ServiceRule = {
  code: "X",
  name: "X",
  active: true,
  priority: 100,
  minWeightGrams: 0,
  maxWeightGrams: 0,
  maxLengthMm: 0,
  maxWidthMm: 0,
  maxHeightMm: 0,
  sizeFormula: "",
  sizeLimitMm: 0,
  volumetricDivisor: null,
  deliveryCountryIsos: [],
  deliveryOption: "",
};
// Shaped on SmartTrack's documented example: @MINI PACK 72, 0–3 kg,
// 25 × 25 × 25 cm, L+W+H ≤ 90 cm, GB only.
const miniPack: ServiceRule = {
  ...base,
  code: "STYDL3HPA",
  name: "Mini Pack 72",
  priority: 20,
  maxWeightGrams: 3000,
  maxLengthMm: 250,
  maxWidthMm: 250,
  maxHeightMm: 250,
  sizeFormula: "L+W+H",
  sizeLimitMm: 900,
  deliveryCountryIsos: ["GB"],
};
const largeLetter: ServiceRule = {
  ...base,
  code: "LL",
  name: "Large Letter",
  priority: 10,
  maxWeightGrams: 750,
  maxLengthMm: 353,
  maxWidthMm: 250,
  maxHeightMm: 25,
};
const parcel2kg: ServiceRule = { ...base, code: "P2", name: "Parcel 2kg", priority: 30, maxWeightGrams: 2000 };
const parcel20kg: ServiceRule = { ...base, code: "P20", name: "Parcel 20kg", priority: 30, maxWeightGrams: 20000 };
const services = [parcel20kg, miniPack, parcel2kg, largeLetter];

{
  const flat = { weightGrams: 100, lengthMm: 200, widthMm: 150, heightMm: 20 };
  const s = selectService(services, flat, "GB");
  check("a flat light item goes Large Letter (lowest priority value)", s.service?.code === "LL", s.note);
  check("choice is automatic", s.choice === "auto");
}
{
  const s = selectService(services, vialBox, "GB");
  check("a 30 mm deep box is too deep for Large Letter", s.service?.code === "STYDL3HPA", s.service?.code);
  const ll = s.checks.find((c) => c.service.code === "LL")!;
  check("the Large Letter rejection says why", ll.reasons.some((r) => r.includes("does not fit within")), ll.reasons.join("; "));
}
{
  const rotated = { weightGrams: 100, lengthMm: 20, widthMm: 150, heightMm: 200 };
  const s = selectService(services, rotated, "GB");
  check("measured on its side, it still fits Large Letter", s.service?.code === "LL", s.note);
}
{
  const s = selectService(services, vialBox, "FR");
  check("a GB-only service is skipped abroad", s.service?.code !== "STYDL3HPA", s.service?.code);
  const mp = s.checks.find((c) => c.service.code === "STYDL3HPA")!;
  check("…with the reason", mp.reasons.includes("does not deliver to FR"), mp.reasons.join("; "));
}
{
  // A courier-style limit where the combined rule binds before any one side.
  const courier: ServiceRule = {
    ...base,
    code: "C",
    name: "Courier",
    maxLengthMm: 600,
    maxWidthMm: 600,
    maxHeightMm: 600,
    sizeFormula: "L+W+H",
    sizeLimitMm: 900,
  };
  const ok = checkService(courier, { weightGrams: 500, lengthMm: 400, widthMm: 300, heightMm: 200 }, "GB");
  check("900 mm of L+W+H fits a 900 mm limit", ok.fits, ok.reasons.join("; "));
  const over = checkService(courier, { weightGrams: 500, lengthMm: 400, widthMm: 300, heightMm: 250 }, "GB");
  check("every side fits but L+W+H does not", !over.fits && over.reasons.length === 1, over.reasons.join("; "));
  check("…and the reason gives the figure", over.reasons[0] === "L+W+H is 950 mm, over the 900 mm limit", over.reasons[0]);
}
{
  const s = selectService(services, { weightGrams: 1500, lengthMm: 300, widthMm: 300, heightMm: 300 }, "GB");
  check("same priority: the tighter weight band wins", s.service?.code === "P2", s.service?.code);
}
{
  const s = selectService(services, { weightGrams: 0, lengthMm: 100, widthMm: 100, heightMm: 100 }, "GB");
  check("an unweighed parcel gets no service", s.service === null, s.note);
}
{
  const s = selectService(services, { weightGrams: 100, lengthMm: 0, widthMm: 0, heightMm: 0 }, "GB");
  check("an unmeasured parcel only fits services with no size limit", s.service?.code === "P2", s.service?.code);
}
{
  const s = selectService(services, vialBox, "GB", "P20");
  check("an assigned service that fits wins", s.service?.code === "P20" && s.choice === "sku", s.note);
}
{
  const s = selectService(services, vialBox, "GB", "LL");
  check("an assigned service that does not fit falls back", s.service?.code === "STYDL3HPA" && s.choice === "auto", s.note);
  check("…and the note says so", s.note.includes("does not fit"), s.note);
}
{
  const s = selectService([{ ...largeLetter, active: false }], { weightGrams: 100, lengthMm: 200, widthMm: 150, heightMm: 20 }, "GB");
  check("a switched-off service is never chosen", s.service === null);
}
{
  const vol: ServiceRule = { ...base, code: "V", name: "Volumetric", maxWeightGrams: 2000, volumetricDivisor: 5000 };
  const c = checkService(vol, { weightGrams: 500, lengthMm: 400, widthMm: 300, heightMm: 200 }, "GB");
  check("volumetric weight can rule a light, bulky parcel out", !c.fits && c.reasons[0]!.startsWith("volumetric weight"), c.reasons.join("; "));
}
{
  const odd: ServiceRule = { ...base, code: "O", name: "Odd", sizeFormula: "L+W+Q", sizeLimitMm: 900 };
  const c = checkService(odd, vialBox, "GB");
  check("an unparseable size rule is refused, not ignored", !c.fits && c.reasons[0]!.includes("not understood"), c.reasons.join("; "));
}
check("no services at all says so", selectService([], vialBox, "GB").note.includes("No postal services"));

// ── The delivery option the customer paid for ────────────────────
{
  const tracked: ServiceRule = { ...base, code: "T48", name: "Tracked 48", priority: 10, deliveryOption: "standard" };
  const nextDay: ServiceRule = { ...base, code: "ND", name: "Amazon Next Day", priority: 30, deliveryOption: "next_day" };
  const linked = [tracked, nextDay];

  const paidNextDay = selectService(linked, vialBox, "GB", null, "next_day");
  check("next day paid for goes next day, though a cheaper service fits", paidNextDay.service?.code === "ND", paidNextDay.note);
  const t48 = paidNextDay.checks.find((c) => c.service.code === "T48")!;
  check("…and the others say why", !t48.fits && t48.reasons[0]!.includes("Next day"), t48.reasons.join("; "));

  const paidStandard = selectService(linked, vialBox, "GB", null, "standard");
  check("standard paid for goes standard", paidStandard.service?.code === "T48", paidStandard.note);

  const noChoice = selectService(linked, vialBox, "GB");
  check("an order with no recorded choice is worked out as before", noChoice.service?.code === "T48", noChoice.note);

  const unlinked = selectService([parcel2kg, parcel20kg], vialBox, "GB", null, "next_day");
  check("with nothing linked to the option, no service is chosen", unlinked.service === null, unlinked.note);
  check("…and the note says to link one", unlinked.note.includes("No service is linked to Next day"), unlinked.note);
  check("…while the order page still sees what fits", unlinked.checks.some((c) => c.fits));

  const skuPinned = selectService(linked, vialBox, "GB", "T48", "next_day");
  check("a SKU's own service does not override the paid option", skuPinned.service?.code === "ND", skuPinned.note);

  const offLinked = selectService([{ ...nextDay, active: false }, tracked], vialBox, "GB", null, "next_day");
  check(
    "a switched-off linked service does not count as linked",
    offLinked.service === null && offLinked.note.includes("No service is linked"),
    offLinked.note
  );
}

// ── Delivery instructions typed by customers and staff ───────────
check("blank instructions are none", cleanDeliveryInstructions("   ") === null && cleanDeliveryInstructions(undefined) === null);
check("instructions are one line with single spaces", cleanDeliveryInstructions("  Leave   with\nneighbour ") === "Leave with neighbour");
{
  const long = cleanDeliveryInstructions("Please leave it with the neighbour at number twelve")!;
  check("long instructions are cut at a word, within 30", long.length <= 30 && long === "Please leave it with the", long);
}

// ── Checkout delivery options and prices ─────────────────────────
{
  delete process.env.NEXT_PUBLIC_DELIVERY_CHOICE;
  check("switched off, no delivery choice is offered", deliveryOptionsFor(2000).length === 0);
  check("…the quoted delivery is the single Stripe rate, £2.99", deliveryMinorFor(2000) === 299, String(deliveryMinorFor(2000)));
  check("…free from £40", deliveryMinorFor(3999) === 299 && deliveryMinorFor(4000) === 0);
  check("…and next day is promised nowhere", !nextDayOffered());
  process.env.NEXT_PUBLIC_DELIVERY_CHOICE = "on";
  const byId = (minor: number) => Object.fromEntries(deliveryOptionsFor(minor).map((o) => [o.option.id, o.priceMinor]));
  const under = byId(3999);
  check("under £40 Standard is £3.90 and next day £5", under.standard === 390 && under.next_day === 500, JSON.stringify(under));
  check("…and they are the only options", Object.keys(under).join() === "standard,next_day", JSON.stringify(under));
  const over = byId(4000);
  check("at £40 next day is the only option", Object.keys(over).join() === "next_day", JSON.stringify(over));
  check("…and it is free", over.next_day === 0, JSON.stringify(over));
  check("the storefront's quoted delivery is the Standard price", deliveryMinorFor(2000) === 390 && deliveryMinorFor(4000) === 0);
  check("Standard is offered first, so Stripe preselects it", deliveryOptionsFor(2000)[0]?.option.id === "standard");
  check(
    "the purchase block quotes Standard under £40 and next day from £40",
    quotedDeliveryOption(3999).id === "standard" && quotedDeliveryOption(4000).id === "next_day",
  );
  check("…lists next day beside Standard under £40", otherDeliveryOptionsLine(3999) === "Next day £5.00", otherDeliveryOptionsLine(3999));
  check("…and nothing beside the free next day", otherDeliveryOptionsLine(4000) === "", otherDeliveryOptionsLine(4000));
  check("the free delivery is named next day", freeDeliveryName() === "next-day delivery", freeDeliveryName());
  check(
    "the FAQ sentence says Standard is under £40 and next day free from £40",
    deliveryOptionsSentence().includes("£3.90 on orders under £40") && deliveryOptionsSentence().includes("£5, free from £40"),
    deliveryOptionsSentence(),
  );
  check("next day is offered", nextDayOffered());
  delete process.env.NEXT_PUBLIC_DELIVERY_CHOICE;
  check("switched off, the free delivery is not named", freeDeliveryName() === "UK delivery", freeDeliveryName());
}

// ── Next-day dates, in UK time ───────────────────────────────────
{
  const at = (iso: string) => nextDayDeadline(new Date(iso));
  const days = (iso: string) => `${at(iso).dispatchDayKey} > ${at(iso).deliveryDayKey}`;
  // 6 Oct 2026 is a Tuesday, in BST (UTC+1).
  check("before 2pm on a weekday: out today, there tomorrow", days("2026-10-06T12:59:00Z") === "2026-10-06 > 2026-10-07", days("2026-10-06T12:59:00Z"));
  check("…to beat today's 2pm, 13:00 UTC in summer", at("2026-10-06T12:59:00Z").cutoff.toISOString() === "2026-10-06T13:00:00.000Z");
  check("at 2pm exactly: out tomorrow, there the day after", days("2026-10-06T13:00:00Z") === "2026-10-07 > 2026-10-08", days("2026-10-06T13:00:00Z"));
  check("…and the cutoff ahead is tomorrow's", at("2026-10-06T13:00:00Z").cutoff.toISOString() === "2026-10-07T13:00:00.000Z");
  check("00:30 in the UK is the next day, though not yet in UTC", days("2026-10-06T23:30:00Z") === "2026-10-07 > 2026-10-08", days("2026-10-06T23:30:00Z"));
  check("Friday before 2pm arrives Monday", days("2026-10-09T10:00:00Z") === "2026-10-09 > 2026-10-12", days("2026-10-09T10:00:00Z"));
  check("Friday after 2pm goes Monday, arrives Tuesday", days("2026-10-09T15:00:00Z") === "2026-10-12 > 2026-10-13", days("2026-10-09T15:00:00Z"));
  check("Saturday goes Monday", days("2026-10-10T12:00:00Z") === "2026-10-12 > 2026-10-13", days("2026-10-10T12:00:00Z"));
  // The clocks go back on Sunday 25 Oct 2026.
  check("across the clock change, Monday's cutoff is 14:00 UTC", at("2026-10-24T22:30:00Z").cutoff.toISOString() === "2026-10-26T14:00:00.000Z", at("2026-10-24T22:30:00Z").cutoff.toISOString());
  check(
    "in winter 2pm UK is 14:00 UTC",
    days("2026-11-03T13:59:00Z") === "2026-11-03 > 2026-11-04" && days("2026-11-03T14:00:00Z") === "2026-11-04 > 2026-11-05"
  );
  check("Christmas Eve morning skips Christmas, the weekend and Boxing Day", days("2026-12-24T10:00:00Z") === "2026-12-24 > 2026-12-29", days("2026-12-24T10:00:00Z"));
  check("Christmas Eve afternoon goes out on the 29th", days("2026-12-24T16:00:00Z") === "2026-12-29 > 2026-12-30", days("2026-12-24T16:00:00Z"));
  check("dates read like Wed 7 Oct", formatDeliveryDay("2026-10-07") === "Wed 7 Oct", formatDeliveryDay("2026-10-07"));

  const nextDayOption = deliveryOptionById("next_day")!;
  const before = deliveryDetailAt(nextDayOption, new Date("2026-10-06T12:00:00Z"));
  check("before the cutoff, checkout says order by 2pm and gives the date", before === "Amazon Shipping. Order by 2pm for delivery Wed 7 Oct", before);
  const after = deliveryDetailAt(nextDayOption, new Date("2026-10-06T15:00:00Z"));
  check("after it, next day is still offered with the later date", after === "Amazon Shipping. Delivery Thu 8 Oct", after);
  check(
    "on a weekday Standard's line has no date",
    deliveryDetailAt(STANDARD_DELIVERY, new Date("2026-10-06T15:00:00Z")) === "Royal Mail Tracked 48, 2–3 working days",
    deliveryDetailAt(STANDARD_DELIVERY, new Date("2026-10-06T15:00:00Z"))
  );

  // ── From 2pm Friday until Monday, and over bank holidays ──
  const delayed = (iso: string) => dispatchDelay(new Date(iso));
  check("Tuesday morning: no delay", delayed("2026-10-06T10:00:00Z") === null);
  check("Tuesday after 2pm, out Wednesday: no delay", delayed("2026-10-06T15:00:00Z") === null);
  check("Friday before 2pm: no delay", delayed("2026-10-09T12:59:00Z") === null);
  const friday = delayed("2026-10-09T13:00:00Z");
  check("Friday at 2pm waits for Monday", friday?.dispatchDayKey === "2026-10-12" && !friday.bankHoliday, JSON.stringify(friday));
  check("Saturday waits for Monday", delayed("2026-10-10T09:00:00Z")?.dispatchDayKey === "2026-10-12");
  check("Sunday night still waits for Monday", delayed("2026-10-11T22:30:00Z")?.dispatchDayKey === "2026-10-12");
  check("Monday after midnight UK: no delay", delayed("2026-10-11T23:30:00Z") === null);
  const xmas = delayed("2026-12-24T16:00:00Z");
  check("Christmas Eve afternoon is a bank-holiday wait", xmas?.dispatchDayKey === "2026-12-29" && xmas.bankHoliday, JSON.stringify(xmas));
  check("Easter Monday is a bank-holiday wait", delayed("2027-03-29T10:00:00Z")?.bankHoliday === true);

  const weekend = dispatchNoticeAt(new Date("2026-10-10T09:00:00Z"));
  check("the weekend notice names Monday", weekend?.title === "Weekend orders ship on Monday", weekend?.title);
  check(
    "…and says why",
    weekend?.detail === "We don't dispatch from 2pm on Friday until Monday.",
    weekend?.detail
  );
  const holiday = dispatchNoticeAt(new Date("2026-12-24T16:00:00Z"));
  check("the bank-holiday notice gives the date", holiday?.title === "Orders placed now ship on Tue 29 Dec", holiday?.title);
  check("no notice on a weekday", dispatchNoticeAt(new Date("2026-10-07T12:00:00Z")) === null);
  const satStandard = deliveryDetailAt(STANDARD_DELIVERY, new Date("2026-10-10T09:00:00Z"));
  check("at the weekend Standard says when it ships", satStandard === "Royal Mail Tracked 48, 2–3 working days. Ships Mon 12 Oct", satStandard);
  const satNextDay = deliveryDetailAt(nextDayOption, new Date("2026-10-10T09:00:00Z"));
  check("at the weekend next day ships Monday, arrives Tuesday", satNextDay === "Amazon Shipping. Ships Mon 12 Oct, delivery Tue 13 Oct", satNextDay);
}

// ── Address wrapping ─────────────────────────────────────────────
check("short lines pass through", JSON.stringify(wrapLines(["1 High St", ""], 30)) === JSON.stringify(["1 High St"]));
{
  const lines = wrapLines(["Flat 4, The Old Granary, 27 Riverside Wharf Industrial Estate"], 30);
  check("a long line wraps at word breaks", lines !== null && lines.every((l) => l.length <= 30), JSON.stringify(lines));
  check("wrapping loses no words", lines?.join(" ") === "Flat 4, The Old Granary, 27 Riverside Wharf Industrial Estate");
}
check("more than three lines is refused", wrapLines(["aaaa bbbb cccc dddd"], 4) === null);
check("a word longer than a line is refused, not cut", wrapLines(["Supercalifragilisticexpialidocious"], 20) === null);
check(
  "a long line breaks after a comma, not mid-phrase",
  JSON.stringify(wrapLines(["Caerphilly sports supplements, unit 14"], 35)) === JSON.stringify(["Caerphilly sports supplements,", "unit 14"])
);
check(
  "…unless the comma break would cost a line too many",
  JSON.stringify(wrapLines(["aa, bbbbbb cc dddddd ee ffff"], 10)) === JSON.stringify(["aa, bbbbbb", "cc dddddd", "ee ffff"])
);
check(
  "lines that wrap past three are run together and repacked",
  JSON.stringify(wrapLines(["aaaa bbbb cc", "dddd eeee ff"], 10)) === JSON.stringify(["aaaa bbbb", "cc, dddd", "eeee ff"])
);
check("the narrowest width that fits wins", JSON.stringify(wrapNarrowest(["aaaa bbbb cccc"], [4, 9, 14])) === JSON.stringify(["aaaa", "bbbb", "cccc"]));
check("…and a wider one is used only when it has to be", JSON.stringify(wrapNarrowest(["aaaa bbbb cccc dddd"], [4, 9, 14])) === JSON.stringify(["aaaa bbbb", "cccc dddd"]));
check("truncateWords cuts at a space", truncateWords("Bacteriostatic Water 10ml vial — 5-pack", 30) === "Bacteriostatic Water 10ml vial");

// ── SmartTrack request ───────────────────────────────────────────
const input: LabelInput = {
  reference: labelReference("3f9a1c2d-0000-4000-8000-000000000000", 1),
  orderRef: "3F9A1C2D",
  serviceCode: "STYDL3HPA",
  labelSize: "100x150",
  sender: {
    contactName: "Dispatch",
    company: "BacLab",
    addressLine1: "Unit 7",
    addressLine2: "Riverside Industrial Estate",
    city: "Manchester",
    postcode: "M1 1AA",
    countryIso: "GB",
    phone: "",
    email: "",
  },
  receiver: {
    name: "Sam Customer",
    email: "sam@example.com",
    phone: "07700900000",
    address: { line1: "22 Acacia Avenue", line2: null, city: "Leeds", country: "gb", postalCode: "LS1 1AA" },
  },
  parcel: { weightGrams: 180, lengthMm: 95, widthMm: 45, heightMm: 90 },
  items: [{ skuCode: "BACLAB-10ML-X5", description: "Bacteriostatic Water 10ml vial — 5-pack", quantity: 2, unitWeightGrams: 90, lineTotalMinor: 4398 }],
  goodsTotalMinor: 4398,
  currency: "GBP",
  deliveryInstructions: "Leave at doorstep",
};
{
  const { request, problems } = buildShipmentRequest(input);
  check("a complete order builds", request !== null && problems.length === 0, problems.join("; "));
  const p = request!.parcel[0]!;
  check("weight goes in kg", p.weight === 0.18, String(p.weight));
  check("sizes go in cm", p.length === 9.5 && p.width === 4.5 && p.height === 9, JSON.stringify(p));
  check("country is upper-cased", request!.receiver_country_iso === "GB");
  check("item value is per unit, in pounds", p.items![0]!.item_value === 21.99, String(p.items![0]!.item_value));
  check("item weight is per unit, in kg", p.items![0]!.weight === 0.09);
  check("declared value is whole pounds", request!.value === 44);
  check("the description carries the delivery instructions", request!.description === "Leave at doorstep", request!.description);
  check("the contents travel per item instead", p.items![0]!.item_description.startsWith("Bacteriostatic Water"), p.items![0]!.item_description);
  check("empty optional fields are left undefined", request!.sender_telephone === undefined);
  check("the order reference is what we sent", request!.order_reference === input.reference);
}
{
  // The address SmartTrack refused on 1 Oct 2026: 38 characters on line 1,
  // inside the 40 its docs allow.
  const { request, problems } = buildShipmentRequest({
    ...input,
    receiver: {
      ...input.receiver,
      address: { line1: "Caerphilly sports supplements, unit 14", line2: "Bedwas house industrial estate", city: "Caerphilly", country: "GB", postalCode: "CF83 8GF" },
    },
  });
  const lines = [request?.receiver_address_line_1, request?.receiver_address_line_2, request?.receiver_address_line_3];
  check(
    "a delivery address is laid out narrower than the documented 40",
    JSON.stringify(lines) === JSON.stringify(["Caerphilly sports supplements,", "unit 14", "Bedwas house industrial estate"]),
    JSON.stringify(lines) + problems.join("; ")
  );
}
{
  const line1 = "The Old Schoolhouse Annexe Upper Flat Twelve";
  const line2 = "Great Northern Industrial Park and Business Centre West Entrance";
  const { request, problems } = buildShipmentRequest({
    ...input,
    receiver: { ...input.receiver, address: { ...input.receiver.address, line1, line2 } },
  });
  const lines = [request?.receiver_address_line_1, request?.receiver_address_line_2, request?.receiver_address_line_3];
  check("an address too long for narrow lines still uses the full 40", lines.every((l) => l && l.length <= 40) && lines.some((l) => l!.length > 35), JSON.stringify(lines) + problems.join("; "));
  check("…with every word kept", lines.join(" ").replace(/,/g, "") === `${line1} ${line2}`, JSON.stringify(lines));
}
{
  const { request } = buildShipmentRequest(input);
  check("a short address goes through as typed", request?.receiver_address_line_1 === "22 Acacia Avenue" && request.receiver_address_line_2 === undefined);
}
{
  // The town refused on 12 Nov 2026: 35 characters for a 25-character field.
  const { request, problems, warnings } = buildShipmentRequest({
    ...input,
    receiver: { ...input.receiver, address: { line1: "72 Dumgoyne Drive", line2: null, city: "Bearsden North, East Dunbartonshire", country: "GB", postalCode: "G61 3AW" } },
  });
  const lines = [request?.receiver_address_line_1, request?.receiver_address_line_2, request?.receiver_address_line_3];
  check("a long town keeps its first part as the town", request?.receiver_city === "Bearsden North", (request?.receiver_city ?? "") + problems.join("; "));
  check("…and the rest goes on the address lines", JSON.stringify(lines) === JSON.stringify(["72 Dumgoyne Drive", "East Dunbartonshire", undefined]), JSON.stringify(lines));
  check("…with a note saying so", warnings.some((w) => w.includes("East Dunbartonshire")), warnings.join("; "));
}
check("a long town with no comma splits between words", JSON.stringify(splitTown("Newcastle upon Tyne City Centre", 25)) === JSON.stringify({ town: "Newcastle upon Tyne City", rest: "Centre" }));
check("a town that fits is left alone", JSON.stringify(splitTown("  Leeds ", 25)) === JSON.stringify({ town: "Leeds", rest: "" }));
check("a single word too long for the field cannot be split", splitTown("Llanfairpwllgwyngyllgogerychwyrndrobwll", 25) === null);
{
  // Three address lines already used: nowhere to move the rest, so it is refused as before.
  const { request, problems } = buildShipmentRequest({
    ...input,
    receiver: {
      ...input.receiver,
      address: {
        line1: "The Old Schoolhouse Annexe Upper Flat Twelve",
        line2: "Great Northern Industrial Park and Business Centre West Entrance",
        city: "Bearsden North, East Dunbartonshire",
        country: "GB",
        postalCode: "G61 3AW",
      },
    },
  });
  check("a long town with no free address line still blocks the label", request === null && problems.some((p) => p.includes("Delivery town or city is 35")), problems.join("; "));
}
{
  const { request, problems } = buildShipmentRequest({
    ...input,
    receiver: { ...input.receiver, address: { ...input.receiver.address, postalCode: "" } },
  });
  check("a missing postcode blocks the label", request === null && problems.some((p) => p.includes("postcode")), problems.join("; "));
}
{
  const { request, problems } = buildShipmentRequest({ ...input, deliveryInstructions: "Leave with neighbour at number 12" });
  check("over-long instructions block the label rather than being cut", request === null && problems.some((p) => p.includes("Delivery instructions")), problems.join("; "));
}
{
  const { problems } = buildShipmentRequest({ ...input, deliveryInstructions: "  " });
  check("empty instructions block the label (SmartTrack requires the field)", problems.some((p) => p.includes("Delivery instructions is missing")), problems.join("; "));
}
{
  const { problems } = buildShipmentRequest({ ...input, parcel: { ...input.parcel, lengthMm: 0 } });
  check("an unmeasured parcel blocks the label", problems.some((p) => p.includes("size is not set")), problems.join("; "));
}
{
  const { problems } = buildShipmentRequest({ ...input, sender: { ...input.sender, addressLine1: "" } });
  check("a warehouse without an address blocks the label", problems.some((p) => p.includes("Warehouse address")), problems.join("; "));
}
{
  // 6 Oct 2026: sent without a company, SmartTrack filled in its own and
  // Royal Mail refused it as over 35 characters.
  const { request, problems } = buildShipmentRequest({ ...input, sender: { ...input.sender, company: "" } });
  check("a warehouse without a company blocks the label", request === null && problems.some((p) => p.includes("Warehouse company")), problems.join("; "));
}
{
  const { request, problems } = buildShipmentRequest({ ...input, sender: { ...input.sender, company: "B".repeat(26) } });
  check("an over-long company blocks the label rather than being left off", request === null && problems.some((p) => p.includes("Warehouse company")), problems.join("; "));
}
{
  // Royal Mail (through SmartTrack) refuses something over 35 characters
  // even with every sender field short; the dashed reference was 38.
  const id = "612e6d61-8a79-4fd6-98d3-4557f86c9011";
  const refs = [1, 9, 10, 99].map((n) => labelReference(id, n));
  check("a label reference fits 35 characters", refs.every((r) => r.length <= 35), refs.join(", "));
  check("…and is still unique per attempt", new Set(refs).size === refs.length && refs[0] === "612e6d618a794fd698d34557f86c9011-1", refs[0]);
  check("…within the limit the request enforces", LIMITS.reference === 35);
  const { problems } = buildShipmentRequest({ ...input, reference: `${id}-1` });
  check("a reference over 35 blocks the label", problems.some((p) => p.includes("Reference")), problems.join("; "));
}
{
  const { request } = buildShipmentRequest(input);
  check("the company is always sent", request?.sender_company === "BacLab", String(request?.sender_company));
}
{
  const { request, warnings } = buildShipmentRequest({
    ...input,
    receiver: { ...input.receiver, email: `${"a".repeat(50)}@example.com` },
  });
  check("an over-long optional email is left off, with a warning", request !== null && request.receiver_email === undefined && warnings.length === 1);
}
{
  // 3 Dec 2026, order 70aec1b9: the carrier refused the label with
  // "recipient: email_address: Enter a valid email address". An address the
  // carrier will not take is never sent; the shop's own goes in its place.
  check("an ordinary address is one a carrier takes", carrierEmail("sam.customer+shop@mail.example.co.uk"));
  for (const bad of ["sam.@example.com", ".sam@example.com", "sam..customer@example.com", "sam@example", "sam@example.c", "sam@-example.com", "sam customer@example.com", "sam@@example.com", "sám@example.com", "sam"]) {
    check(`"${bad}" is not`, !carrierEmail(bad));
  }
  const shopEmail = "contact@baclab.example";
  const good = buildShipmentRequest({ ...input, shopEmail });
  check("a good customer email is sent as it is", good.request?.receiver_email === "sam@example.com" && good.warnings.length === 0, good.warnings.join("; "));
  const bad = buildShipmentRequest({ ...input, shopEmail, receiver: { ...input.receiver, email: "sam.@example.com" } });
  check("a customer email the carrier would refuse is swapped for the shop's", bad.request?.receiver_email === shopEmail, String(bad.request?.receiver_email));
  check("…with a warning that says so", bad.warnings.length === 1 && bad.warnings[0]!.includes("sam.@example.com"), bad.warnings.join("; "));
  const none = buildShipmentRequest({ ...input, shopEmail, receiver: { ...input.receiver, email: "" } });
  check("an order with no customer email carries the shop's too", none.request?.receiver_email === shopEmail && none.warnings.length === 1, none.warnings.join("; "));
  const long = buildShipmentRequest({ ...input, shopEmail, receiver: { ...input.receiver, email: `${"a".repeat(50)}@example.com` } });
  check("…as does one too long for the label", long.request?.receiver_email === shopEmail && long.warnings.length === 1, long.warnings.join("; "));
  const alone = buildShipmentRequest({ ...input, receiver: { ...input.receiver, email: "sam.@example.com" } });
  check("with no shop email it is left off", alone.request !== null && alone.request.receiver_email === undefined && alone.warnings.length === 1, alone.warnings.join("; "));
  const depot = buildShipmentRequest({ ...input, sender: { ...input.sender, email: "dispatch@baclab" } });
  check("a warehouse email the carrier would refuse is left off, with a warning", depot.request !== null && depot.request.sender_email === undefined && depot.warnings.length === 1, depot.warnings.join("; "));
}
{
  // 4 Oct 2026, order fc1f197b to Belfast: Amazon Shipping refused it seven
  // times with "Please enter parcel 1 item 1 HS Code". GB to Northern Ireland
  // carries customs data per item.
  const belfast = { ...input.receiver, address: { line1: "23 Kenard Avenue", line2: null, city: "Belfast", country: "GB", postalCode: "BT11 8LY" } };
  const { request, problems } = buildShipmentRequest({ ...input, receiver: belfast });
  check("a Northern Ireland item without an HS code blocks the label", request === null && problems.some((p) => p.includes("HS code")), problems.join("; "));
  check("…naming the SKU to fix", problems.some((p) => p.includes("BACLAB-10ML-X5")), problems.join("; "));
  const coded = buildShipmentRequest({ ...input, receiver: belfast, items: [{ ...input.items[0]!, hsCode: "2853901000", originCountryIso: "GB" }] });
  check("…and with one it goes through, carrying the code", coded.request?.parcel[0]!.items![0]!.hscode === "2853901000", coded.problems.join("; "));
  check("…and where it was made", coded.request?.parcel[0]!.items![0]!.manufacture_country_iso === "GB", coded.problems.join("; "));
  // 3 Dec 2026: with the HS code set the carrier still refused a label,
  // "country_of_origin: Could not find a country for u''". Customs data
  // names where each item was made as well.
  const unmade = buildShipmentRequest({ ...input, receiver: belfast, items: [{ ...input.items[0]!, hsCode: "2853901000" }] });
  check("a Northern Ireland item with no country of origin blocks the label", unmade.request === null && unmade.problems.some((p) => p.includes("Made in")), unmade.problems.join("; "));
  check("…naming the SKU to fix", unmade.problems.some((p) => p.includes("BACLAB-10ML-X5")), unmade.problems.join("; "));
  check("…and nothing about the HS code it already has", !unmade.problems.some((p) => p.includes("HS code")), unmade.problems.join("; "));
  const lower = { ...belfast, address: { ...belfast.address, postalCode: "bt11 8ly" } };
  check("a lower-case BT postcode counts too", buildShipmentRequest({ ...input, receiver: lower }).request === null);
  check("a mainland GB item needs no HS code", buildShipmentRequest(input).request !== null);
  for (const postalCode of ["JE2 3AB", "GY1 1AA", "IM1 1AA"]) {
    const island = { ...input.receiver, address: { ...belfast.address, city: "St Helier", postalCode } };
    check(`a ${postalCode.slice(0, 2)} item without an HS code blocks the label`, buildShipmentRequest({ ...input, receiver: island }).request === null);
  }
  const dublin = { ...input.receiver, address: { ...belfast.address, city: "Dublin", country: "IE", postalCode: "D02 X285" } };
  check("an item going abroad without an HS code blocks the label", buildShipmentRequest({ ...input, receiver: dublin }).request === null);
}

// ── The label's sender, per brand ────────────────────────────────
// BacLab's label is the warehouse's exactly; another brand's carries its own
// sender company at the same address, and the references never change.
{
  const fx = registerTestBrand();
  const warehouse = input.sender;
  check("baclab's sender is the warehouse, untouched", labelSender(warehouse, brandFor("baclab")) === warehouse);
  const fxSender = labelSender(warehouse, fx);
  check("a brand's sender company replaces the warehouse's", fxSender.company === "Fixture Co");
  check("…at the warehouse's address", fxSender.addressLine1 === warehouse.addressLine1 && fxSender.postcode === warehouse.postcode);
  check("the warehouse row itself is not changed", warehouse.company === "BacLab");
  const baclabLabel = buildShipmentRequest(input).request;
  const fxLabel = buildShipmentRequest({ ...input, sender: fxSender }).request;
  check("the brand's label is bought", fxLabel !== null);
  check("…under the brand's sender company", fxLabel?.sender_company === "Fixture Co", String(fxLabel?.sender_company));
  check(
    "…with the same references as BacLab's",
    fxLabel?.order_reference === baclabLabel?.order_reference,
    `${fxLabel?.order_reference} vs ${baclabLabel?.order_reference}`
  );
  check("a blank sender company falls back to the warehouse's", labelSender(warehouse, { ...fx, shipping: { senderCompany: "  " } }).company === "BacLab");
}

// ── Standard parcel ──────────────────────────────────────────────
// Every order goes in one box unless a SKU on it is listed as needing its
// own. Order 13032f6f (two vials, 110 g) went to Royal Mail declared at
// 20 kg, the synced service's maximum, and was refused "Not Match Product".
{
  const unset = parseStandardParcel(null);
  check("unset: on by default", unset.on);
  check(
    "unset: 45 × 35 × 16 cm, 2 kg — Royal Mail's Small Parcel",
    unset.parcel.lengthMm === 450 && unset.parcel.widthMm === 350 && unset.parcel.heightMm === 160 && unset.parcel.weightGrams === 2000,
    JSON.stringify(unset.parcel)
  );
  check("unset: no SKU needs its own box", unset.ownBoxSkus.length === 0);
  check("garbage in the setting falls back to the default", parseStandardParcel("not json").parcel.weightGrams === 2000);
  check(
    "a nonsense measurement falls back to the default for that field",
    parseStandardParcel(JSON.stringify({ on: true, lengthMm: -5, widthMm: 300, heightMm: 100, weightGrams: 1500, ownBoxSkus: [] })).parcel.lengthMm === 450
  );

  const saved: StandardParcel = {
    on: false,
    parcel: { weightGrams: 1000, lengthMm: 400, widthMm: 300, heightMm: 100 },
    ownBoxSkus: ["BACLAB-10ML-X100"],
  };
  const back = parseStandardParcel(serializeStandardParcel(saved));
  check("round trip keeps everything", JSON.stringify(back) === JSON.stringify(saved), JSON.stringify(back));

  const listed = { ...unset, ownBoxSkus: ["BACLAB-10ML-X100"] };
  check("an ordinary order uses the standard parcel", usesStandardParcel(["BACLAB-10ML-X1", "BACLAB-10ML"], listed));
  check("an order with a listed SKU is sized from its SKUs", !usesStandardParcel(["BACLAB-10ML", "BACLAB-10ML-X100"], listed));
  check("the SKU list ignores case", !usesStandardParcel(["baclab-10ml-x100"], listed));
  check("switched off, nothing uses it", !usesStandardParcel(["BACLAB-10ML-X1"], { ...unset, on: false }));

  // Royal Mail Tracked 48 as SmartTrack syncs it: up to 20 kg.
  check("the standard parcel states its own weight, not the service's 20 kg", labelGrams(2000, 20_000, true) === 2000);
  check("a parcel sized from SKUs keeps the service-maximum rule", labelGrams(320, 2000, false) === 2000);

  const smallParcel: ServiceRule = { ...base, maxWeightGrams: 2000, maxLengthMm: 450, maxWidthMm: 350, maxHeightMm: 160 };
  check("the default fits a 45 × 35 × 16 cm, 2 kg service", checkService(smallParcel, unset.parcel, "GB").fits);
}

{
  // Retrying Royal Mail's mistaken "item hscode is need" (lib/shipping/label-retry.ts).
  const hiccup = "Nenix parcel 1 failed: ... ORIGIN_CODE: GET_HSCODE_FROM_CUSTOMERS, ORIGIN_MESSAGE: item hscode is need'}";
  const now = new Date("2026-12-17T19:00:00Z");
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  const failed = (error: string, min: number) => ({ status: "FAILED", error, createdAt: ago(min) });

  check("the carrier's hscode refusal is a hiccup", isCarrierHiccup(hiccup));
  check("Amazon's six-digit complaint is not", !isCarrierHiccup("Please enter a six-digit number without spaces or special characters in HS Code."));
  check("no error is not", !isCarrierHiccup(null));
  check("one refusal 15 min ago is retried", shouldRetryLabel([failed(hiccup, 15)], now));
  check("one refusal 5 min ago waits", !shouldRetryLabel([failed(hiccup, 5)], now));
  check("two refusals: one more try", shouldRetryLabel([failed(hiccup, 60), failed(hiccup, 20)], now));
  check(`stops at ${MAX_ATTEMPTS} attempts`, !shouldRetryLabel([failed(hiccup, 90), failed(hiccup, 60), failed(hiccup, 20)], now));
  check("a different latest error is left for a person", !shouldRetryLabel([failed(hiccup, 60), failed("The order has no delivery address yet", 20)], now));
  check("a bought or voided label stops it", !shouldRetryLabel([failed(hiccup, 60), { status: "VOIDED", error: null, createdAt: ago(30) }], now));
  check("no labels, nothing to retry", !shouldRetryLabel([], now));
}

if (failures > 0) {
  console.error(`\n${failures} shipping check(s) failed`);
  process.exit(1);
}
console.log("✓ shipping: all checks passed");
