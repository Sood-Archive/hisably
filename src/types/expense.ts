export interface Expense {
  id: string;
  user_id: string;
  amount_paise: number;
  description: string | null;
  expense_date: string; // 'YYYY-MM-DD', server-assigned (IST)
  created_at: string;
  updated_at: string;
}

export interface HistoricalSummary {
  year: number;
  month: number; // 1-12
  total_paise: number;
}
