"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession, requireAdminRole } from "@/lib/adminAuth";
import { isAdminBrand } from "@/lib/admin/brand-scope";
import { prisma } from "@/lib/db";
import { AD_PLATFORMS, adPlatformLabel, MAX_AD_SPEND_DAYS } from "@/lib/finance/ad-spend";
import { parsePounds } from "@/lib/finance/rates";
import type { FormState } from "@/lib/form-state";
import { daysInRange, parseDayKey, shopDayKey } from "@/lib/saleTime";

function revalidateFinance() {
  for (const path of ["/admin/finance", "/admin/takings", "/admin"]) revalidatePath(path);
}

/**
 * Ad spend for one day or a run of days, from Meta's and Google's own
 * reports: one amount box per platform, either or both filled in. Saving the
 * same platform, brand and days again replaces the figure — a correction —
 * so typing a day in twice never counts it twice. An empty box is left as it
 * was; a 0 is saved, for a day with no ads or to clear a wrong figure.
 */
export async function saveAdSpendAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdminRole("ADMIN");

  const brand = String(formData.get("brand") ?? "");
  if (!isAdminBrand(brand)) return { error: "Choose the brand the ads were for" };

  const fromDay = parseDayKey(String(formData.get("fromDay") ?? "").trim());
  if (!fromDay) return { error: "Choose the day the ads ran" };
  const rawTo = String(formData.get("toDay") ?? "").trim();
  const toDay = rawTo ? parseDayKey(rawTo) : fromDay;
  if (!toDay) return { error: "That last day is not a real day" };
  if (toDay < fromDay) return { error: "The last day is before the first" };
  if (toDay > shopDayKey(new Date())) return { error: "Enter spend that has happened, up to today" };
  if (daysInRange(fromDay, toDay) > MAX_AD_SPEND_DAYS) return { error: "Enter at most a year at a time" };

  const spends: { platform: string; amountMinor: number }[] = [];
  for (const p of AD_PLATFORMS) {
    const raw = String(formData.get(p.id) ?? "").trim();
    if (!raw) continue;
    const amountMinor = parsePounds(raw);
    if (amountMinor === null) return { error: `${p.label}: enter the amount in pounds, e.g. 125.40` };
    spends.push({ platform: p.id, amountMinor });
  }
  if (spends.length === 0) return { error: "Type in what was spent on Meta, Google or both. Type 0 if it was nothing." };
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);

  const session = await getAdminSession();
  const actor = session?.adminUserId ?? "admin";
  let replaced = 0;
  let overlapping = 0;
  for (const { platform, amountMinor } of spends) {
    const same = { platform, brand, fromDay, toDay };
    const [gone] = await prisma.$transaction([
      prisma.adSpend.deleteMany({ where: same }),
      prisma.adSpend.create({ data: { ...same, amountMinor, note, actor } }),
    ]);
    replaced += gone.count;
    // Other entries covering some of the same days still count alongside.
    overlapping +=
      (await prisma.adSpend.count({ where: { platform, brand, fromDay: { lte: toDay }, toDay: { gte: fromDay } } })) - 1;
  }
  revalidateFinance();

  const days = daysInRange(fromDay, toDay);
  const saved = spends.map((s) => adPlatformLabel(s.platform)).join(" and ");
  return {
    success:
      `Saved ${saved}${days > 1 ? `, spread over ${days} days` : ""}.` +
      (replaced > 0 ? " It replaced the figure already saved for those days." : "") +
      (overlapping > 0
        ? ` Note: ${overlapping === 1 ? "another entry also covers" : `${overlapping} other entries also cover`} some of these days, and both count. Remove one below if it is a duplicate.`
        : ""),
  };
}

export async function deleteAdSpendAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdminRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  const { count } = await prisma.adSpend.deleteMany({ where: { id } });
  if (count === 0) return { error: "That entry was already removed" };
  revalidateFinance();
  return { success: "Removed." };
}
