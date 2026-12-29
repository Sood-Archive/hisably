import { supabase, isPreviewMode } from "@/lib/supabase";
import type { Expense, HistoricalSummary } from "@/types/expense";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function client() {
  if (!supabase) throw new ApiError("Hisably is not configured yet.", 500);
  return supabase;
}

async function currentUserId(): Promise<string> {
  const { data } = await client().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new ApiError("Unauthorized", 401);
  return id;
}

// Dev-only mock data for preview screenshots; never used in production builds.
const today = new Date().toISOString().slice(0, 10);
const previewExpenses: Expense[] = [
  { id: "p1", user_id: "preview", amount_paise: 45000, description: "Groceries", expense_date: today, created_at: "", updated_at: "" },
  { id: "p2", user_id: "preview", amount_paise: 12000, description: "Coffee", expense_date: today, created_at: "", updated_at: "" },
  { id: "p3", user_id: "preview", amount_paise: 200000, description: "Petrol", expense_date: today.slice(0, 8) + "01", created_at: "", updated_at: "" },
];

// --- Expenses (RLS: each user only ever sees their own rows) ---

export async function listExpenses(): Promise<{ expenses: Expense[] }> {
  if (isPreviewMode) return { expenses: previewExpenses };
  const { data, error } = await client()
    .from("expenses")
    .select("*")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new ApiError("Failed to fetch expenses");
  return { expenses: (data ?? []) as Expense[] };
}

export async function addExpense(input: {
  amount_paise: number;
  description?: string;
}): Promise<Expense> {
  if (isPreviewMode) return previewExpenses[0];
  const userId = await currentUserId();
  // expense_date is set by the database trigger (today in IST), never by the client.
  const { data, error } = await client()
    .from("expenses")
    .insert({ user_id: userId, amount_paise: input.amount_paise, description: input.description ?? null })
    .select("*")
    .single();
  if (error) throw new ApiError("Failed to create expense");
  return data as Expense;
}

export async function updateExpense(
  id: string,
  input: { amount_paise?: number; description?: string },
): Promise<Expense> {
  if (isPreviewMode) return previewExpenses[0];
  const updates: { amount_paise?: number; description?: string | null } = {};
  if (input.amount_paise !== undefined) updates.amount_paise = input.amount_paise;
  if (input.description !== undefined) updates.description = input.description || null;
  const { data, error } = await client()
    .from("expenses")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new ApiError("Failed to update expense");
  if (!data) throw new ApiError("Expense not found", 404);
  return data as Expense;
}

export async function deleteExpense(id: string): Promise<{ deleted: true; id: string }> {
  if (isPreviewMode) return { deleted: true, id };
  const { data, error } = await client()
    .from("expenses")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw new ApiError("Failed to delete expense");
  if (!data) throw new ApiError("Expense not found", 404);
  return { deleted: true, id: data.id };
}

export async function getHistoricalSummaries(): Promise<{ summaries: HistoricalSummary[] }> {
  if (isPreviewMode) return { summaries: [] };
  const { data, error } = await client()
    .from("historical_monthly_summaries")
    .select("year, month, total_paise")
    .order("year", { ascending: true })
    .order("month", { ascending: true });
  if (error) throw new ApiError("Failed to fetch summaries");
  return { summaries: (data ?? []) as HistoricalSummary[] };
}

// --- Push subscriptions (per user/device) ---

export async function savePushSubscription(sub: {
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<{ success: true }> {
  if (isPreviewMode) return { success: true };
  const userId = await currentUserId();
  const { error } = await client().from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh: sub.p256dh,
      auth_key: sub.auth,
      user_agent: navigator.userAgent ?? null,
    },
    { onConflict: "endpoint" },
  );
  if (error) throw new ApiError("Failed to save subscription");
  return { success: true };
}

export async function removePushSubscription(endpoint: string): Promise<{ success: true }> {
  if (isPreviewMode) return { success: true };
  const { error } = await client().from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) throw new ApiError("Failed to remove subscription");
  return { success: true };
}
