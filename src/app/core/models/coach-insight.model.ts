export interface CoachInsight {
  id: string;
  session_id: string | null;
  created_at: string;
  insight_type?: string | null;
  content?: string | null;
  payload?: Record<string, unknown> | null;
}
