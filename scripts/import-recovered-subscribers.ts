/**
 * Put the mailing-list signups lost with the database on 6 Nov 2026 back on
 * BacLab's list, ON HOLD: status "held". Every marketing sender picks status
 * "subscribed", so nobody held is emailed. They stay held until someone has
 * checked who unsubscribed before 6 Nov, which no source records.
 *
 * Reads a CSV on stdin: email,evidence,signed_up_at,vial_order_id
 * (vial_order_id empty when the welcome vial was not used). A used vial is
 * recorded, so signing up again does not give a second one.
 *
 * Left exactly as they are: anyone already on the list, by mailbox (Gmail
 * dots and "+" variants are one mailbox), and anyone opted out.
 * Dry run unless --apply. Sends nothing. Safe to run twice.
 *
 *   docker compose -f /srv/baclab/docker-compose.yml exec -T baclab \
 *     npx tsx scripts/import-recovered-subscribers.ts [--apply] < import.csv
 */
import { readFileSync } from "node:fs";
import { prisma } from "@/lib/db";
import { MAILING_LIST } from "@/config/funnel";
import { DEFAULT_BRAND } from "@/brands/types";
import { canonicalEmail, normEmail } from "@/lib/mailing-list";
import { optedOutEmails } from "@/lib/opt-outs";

const APPLY = process.argv.includes("--apply");
const HEADER = "email,evidence,signed_up_at,vial_order_id";

async function main() {
  const [header, ...lines] = readFileSync(0, "utf8").replace(/^﻿/, "").trim().split(/\r?\n/);
  if (header !== HEADER) throw new Error(`The first line must be: ${HEADER}`);
  const people = lines.map((line, n) => {
    const [email, evidence, at, orderId, ...rest] = line.split(",");
    const consentAt = new Date(at);
    if (rest.length || !/^[^\s@"]+@[^\s@"]+\.[^\s@"]+$/.test(email) || !evidence || Number.isNaN(consentAt.getTime())) {
      throw new Error(`Line ${n + 2} is not in that form`);
    }
    return { email: normEmail(email), evidence, consentAt, orderId: orderId || null };
  });

  const existing = await prisma.subscriber.findMany({
    where: { brand: DEFAULT_BRAND },
    select: { email: true, welcomeOrderId: true },
  });
  const onList = new Set(existing.map((s) => canonicalEmail(s.email)));
  const usedOrders = new Set(existing.map((s) => s.welcomeOrderId));
  const optedOut = new Set([...(await optedOutEmails(DEFAULT_BRAND))].map(canonicalEmail));

  const add: typeof people = [];
  let already = 0;
  let out = 0;
  for (const p of people) {
    const key = canonicalEmail(p.email);
    if (optedOut.has(key)) out++;
    else if (onList.has(key)) already++;
    else {
      if (p.orderId && usedOrders.has(p.orderId)) throw new Error("A vial order is already on another subscriber");
      onList.add(key);
      usedOrders.add(p.orderId);
      add.push(p);
    }
  }

  if (APPLY) {
    // All or nothing.
    await prisma.$transaction(
      add.map((p) =>
        prisma.subscriber.create({
          data: {
            brand: DEFAULT_BRAND,
            email: p.email,
            status: "held",
            source: "recovered",
            consentText: `Rebuilt after the 6 Nov 2026 data loss from ${p.evidence} records; the original consent record was lost. Wording on the form: ${MAILING_LIST.consentText}`,
            consentAt: p.consentAt,
            createdAt: p.consentAt,
            welcomeOrderId: p.orderId,
            welcomeClaimedAt: p.orderId ? p.consentAt : null,
          },
        })
      )
    );
  }
  console.log(`${people.length} in the file`);
  console.log(`${add.length} ${APPLY ? "added" : "would be added"}, on hold (${add.filter((p) => p.orderId).length} with the free vial used)`);
  console.log(`${already} already on the list, ${out} opted out: left alone`);
  console.log(APPLY ? "Nobody was emailed." : "Dry run: nothing was changed. Add --apply to write.");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
