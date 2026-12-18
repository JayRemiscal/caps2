import { supabase } from '../lib/supabase';

export type ActivityAction =
  // Auth
  | 'LOGIN'
  | 'LOGOUT'
  // Sub-admin management
  | 'CREATE_SUBADMIN'
  | 'DELETE_SUBADMIN'
  | 'EDIT_SUBADMIN'
  // Student CRUD
  | 'ADD_STUDENT'
  | 'EDIT_STUDENT'
  | 'DELETE_STUDENT'
  | 'DELETE_ALL_STUDENTS'
  | 'BULK_IMPORT_STUDENTS'
  // Candidacy
  | 'APPROVE_CANDIDATE'
  | 'REJECT_CANDIDATE'
  | 'APPLY_CANDIDACY'
  | 'WITHDRAW_CANDIDACY'
  | 'DELETE_CANDIDATE'
  // Position management
  | 'ADD_POSITION'
  | 'EDIT_POSITION'
  | 'DELETE_POSITION'
  // Election
  | 'CONFIGURE_ELECTION'
  | 'CANCEL_ELECTION'
  | 'UPDATE_FORM_OFFICIALS'
  // Results
  | 'PUBLISH_RESULTS'
  | 'ARCHIVE_ELECTION'
  // Recommendations
  | 'SUBMIT_RECOMMENDATION'
  | 'UPDATE_RECOMMENDATION'
  // Voting
  | 'CAST_VOTE';

export interface ActivityLog {
  id: number;
  actor: string;
  actorRole: string;
  action: ActivityAction;
  description: string;
  createdAt: string;
}

function toActivityLog(row: any): ActivityLog {
  return {
    id: row.id,
    actor: row.actor,
    actorRole: row.actor_role,
    action: row.action,
    description: row.description,
    createdAt: row.created_at,
  };
}

export const activityLogService = {
  /** Write a log entry — silently ignores errors so it never blocks the user. */
  async log(
    actor: string,
    actorRole: string,
    action: ActivityAction,
    description: string,
  ): Promise<void> {
    try {
      await supabase.from('activity_logs').insert({
        actor,
        actor_role: actorRole,
        action,
        description,
      });
    } catch {
      // Intentionally silent — logging must never break the main flow
    }
  },

  /** Fetch latest logs, newest first. */
  async getLogs(limit = 200): Promise<ActivityLog[]> {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map(toActivityLog);
  },
};
