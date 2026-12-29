import webpush from "web-push";
import { withSupabase } from "@supabase/server";
import { todayInIST, isLastDayOfMonthIST } from "../_shared/dates.ts";
import { formatPaiseINR } from "../_shared/money.ts";

// Daily + month-end push notifications, computed and sent per user:
// each user only ever receives totals from their own expenses, on their
// own subscribed devices.

interface NotificationPayload {
  title: string;
  body: string;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Sends one payload to every given subscription. Returns the ids of subscriptions
 *  that are dead (404/410 from the push service) so the caller can remove them. */
async function sendPushToSubscriptions(
  subscriptions: PushSubscriptionRow[],
  payload: NotificationPayload,
): Promise<string[]> {
  const staleIds: string[] = [];
  const payloadJson = JSON.stringify(payload);

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
          payloadJson,
        );
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        } else {
          console.error(`Push failed for subscription ${sub.id}:`, err);
        }
      }
    }),
  );

  return staleIds;
}

export default {
  fetch: withSupabase({ auth: "none", cors: "disabled" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const cronSecret = req.headers.get("x-cron-secret");
    if (!cronSecret || cronSecret !== Deno.env.get("CRON_SECRET")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    webpush.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT")!,
      Deno.env.get("VAPID_PUBLIC_KEY")!,
      Deno.env.get("VAPID_PRIVATE_KEY")!,
    );

    const supabaseAdmin = ctx.supabaseAdmin;
    const today = todayInIST();
    const currentMonth = today.slice(0, 7);
    const monthEnd = isLastDayOfMonthIST();

    const { data: profiles, error: profilesError } = await supabaseAdmin
      .from("profiles")
      .select("id, is_disabled");
    if (profilesError) return jsonResponse({ error: "Failed to load users" }, 500);

    const { data: subscriptions, error: subsError } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth_key");
    if (subsError) return jsonResponse({ error: "Failed to load subscriptions" }, 500);
    if (!subscriptions || subscriptions.length === 0) {
      return jsonResponse({ sent: false, reason: "No push subscriptions registered" }, 200);
    }

    const staleIds = new Set<string>();
    const results: Record<string, unknown> = {};

    for (const profile of profiles ?? []) {
      if (profile.is_disabled) continue;
      const userSubs = subscriptions.filter((s) => s.user_id === profile.id);
      if (userSubs.length === 0) continue;

      const { data: todayExpenses, error: todayError } = await supabaseAdmin
        .from("expenses")
        .select("amount_paise")
        .eq("user_id", profile.id)
        .eq("expense_date", today);
      if (todayError) continue;

      const dailyTotalPaise = (todayExpenses ?? []).reduce((sum, e) => sum + e.amount_paise, 0);
      const dailyStale = await sendPushToSubscriptions(userSubs, {
        title: "Hisably",
        body: `Today's spending: ${formatPaiseINR(dailyTotalPaise)}`,
      });
      dailyStale.forEach((id) => staleIds.add(id));

      let monthlyTotalPaise: number | null = null;
      if (monthEnd) {
        const { data: monthExpenses } = await supabaseAdmin
          .from("expenses")
          .select("amount_paise")
          .eq("user_id", profile.id)
          .gte("expense_date", `${currentMonth}-01`)
          .lte("expense_date", today);
        monthlyTotalPaise = (monthExpenses ?? []).reduce((sum, e) => sum + e.amount_paise, 0);
        const monthLabel = new Date(
          Date.UTC(Number(currentMonth.slice(0, 4)), Number(currentMonth.slice(5, 7)) - 1, 1),
        ).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
        const monthlyStale = await sendPushToSubscriptions(userSubs, {
          title: "Hisably",
          body: `${monthLabel} spending: ${formatPaiseINR(monthlyTotalPaise)}`,
        });
        monthlyStale.forEach((id) => staleIds.add(id));
      }

      results[profile.id] = {
        daily_total_paise: dailyTotalPaise,
        monthly_total_paise: monthlyTotalPaise,
        devices: userSubs.length,
      };
    }

    if (staleIds.size > 0) {
      await supabaseAdmin.from("push_subscriptions").delete().in("id", Array.from(staleIds));
    }

    return jsonResponse({ success: true, users: results, removed_stale: staleIds.size }, 200);
  }),
};
