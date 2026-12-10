"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession, requireAdminRole } from "@/lib/adminAuth";
import { isAdminBrand } from "@/lib/admin/brand-scope";
import { prisma } from "@/lib/db";
import { adPlatformLabel, isAdPlatform, MAX_AD_SPEND_DAYS } from "@/lib/finance/ad-spend";
import { parsePounds } from "@/lib/finance/rates";
import type { FormState } from "@/lib/form-state";
import { daysInRange, parseDayKey, shopDayKey } from "@/lib/saleTime";

function revalidateFinance() {
  for (const path of ["/admin/finance", "/admin/takings", "/admin"]) revalidatePath(path);
}

/** Ad spend for one day or a run of days, from Meta's or Google's own report. */
export async function saveAdSpendAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdminRole("ADMIN");

  const platform = String(formData.get("platform") ?? "");
  if (!isAdPlatform(platform)) return { error: "Choose Meta Ads or Google Ads" };
  const brand = String(formData.get("brand") ?? "");
  if (!isAdminBrand(brand)) return { error: "Choose the brand the ads were for" };

  const fromDay = parseDayKey(String(formData.get("fromDay") ?? "").trim());
  if (!fromDay) return { error: "Enter the first day the spend covers" };
  const rawTo = String(formData.get("toDay") ?? "").trim();
  const toDay = rawTo ? parseDayKey(rawTo) : fromDay;
  if (!toDay) return { error: "That last day is not a real day" };
  if (toDay < fromDay) return { error: "The last day is before the first" };
  if (toDay > shopDayKey(new Date())) return { error: "Enter spend that has happened, up to today" };
  if (daysInRange(fromDay, toDay) > MAX_AD_SPEND_DAYS) return { error: "Enter at most a year at a time" };

  const amountMinor = parsePounds(String(formData.get("amount") ?? ""));
  if (amountMinor === null || amountMinor <= 0) return { error: "Enter the amount spent in pounds, e.g. 125.40" };
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);

  const overlapping = await prisma.adSpend.count({
    where: { platform, brand, fromDay: { lte: toDay }, toDay: { gte: fromDay } },
  });

  const session = await getAdminSession();
  await prisma.adSpend.create({
    data: { platform, brand, fromDay, toDay, amountMinor, note, actor: session?.adminUserId ?? "admin" },
  });
  revalidateFinance();

  const days = daysInRange(fromDay, toDay);
  const spread = days > 1 ? `, spread over ${days} days` : "";
  return {
    success:
      `Saved ${adPlatformLabel(platform)} spend${spread}.` +
      (overlapping > 0
        ? ` Note: ${overlapping === 1 ? "another entry already covers" : `${overlapping} other entries already cover`} some of these days, and both count. Remove one if it is a duplicate.`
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
