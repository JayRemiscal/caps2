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
  // Publishing & Tie-Breaker & Archiving
  | 'TIE_BREAKER'
  | 'PUBLISH_BALLOT'
  | 'UNPUBLISH_BALLOT'
  | 'PUBLISH_RESULTS'
  | 'UNPUBLISH_RESULTS'
  | 'ARCHIVE_ELECTION'
  // Internal archive snapshot fallback when election_archives.audit_logs column is not yet added
  | 'ARCHIVED_AUDIT_LOGS'
  // Recommendations
  | 'SUBMIT_RECOMMENDATION'
  | 'UPDATE_RECOMMENDATION'
  // Voting
  | 'CAST_VOTE';

/** Critical election-integrity actions tracked in the Admin Audit Logs module. */
export type ElectionAuditAction =
  | 'CONFIGURE_ELECTION'
  | 'APPROVE_CANDIDATE'
  | 'REJECT_CANDIDATE'
  | 'DELETE_CANDIDATE'
  | 'TIE_BREAKER'
  | 'PUBLISH_BALLOT'
  | 'UNPUBLISH_BALLOT'
  | 'PUBLISH_RESULTS'
  | 'UNPUBLISH_RESULTS';

export const ELECTION_AUDIT_ACTIONS: readonly ElectionAuditAction[] = [
  'CONFIGURE_ELECTION',
  'APPROVE_CANDIDATE',
  'REJECT_CANDIDATE',
  'DELETE_CANDIDATE',
  'TIE_BREAKER',
  'PUBLISH_BALLOT',
  'UNPUBLISH_BALLOT',
  'PUBLISH_RESULTS',
  'UNPUBLISH_RESULTS',
] as const;

export interface ActivityLog {
  id: number;
  actor: string;
  actorRole: string;
  action: ActivityAction;
  description: string;
  createdAt: string;
}

export interface ArchivedAuditLogBundle {
  archiveId: string;
  electionTitle: string;
  academicYear: string;
  electionDate: string;
  archivedAt: string;
  totalVotes: number;
  turnoutRate: string;
  logs: ActivityLog[];
}

export interface ElectionArchiveInsertPayload {
  id: string;
  title: string;
  date: string;
  academic_year: string;
  total_votes: number;
  valid_votes: number;
  invalid_votes: number;
  turnout_rate: string;
  results: any[];
}

/** Normalize legacy tie-breaker rows that were previously saved under PUBLISH_RESULTS. */
export function normalizeAuditAction(action: string, description = ''): ActivityAction {
  if (action === 'PUBLISH_RESULTS' && /^resolved tie\b/i.test(description.trim())) {
    return 'TIE_BREAKER';
  }
  return action as ActivityAction;
}

function toActivityLog(row: any): ActivityLog {
  const description = row.description ?? '';
  return {
    id: Number(row.id ?? 0),
    actor: row.actor ?? 'CeSA Admin',
    actorRole: row.actor_role ?? row.actorRole ?? 'admin',
    action: normalizeAuditAction(row.action ?? 'CONFIGURE_ELECTION', description),
    description,
    createdAt: row.created_at ?? row.createdAt ?? new Date().toISOString(),
  };
}

function isMissingAuditLogsColumnError(error: any): boolean {
  const msg = `${error?.message ?? ''} ${error?.details ?? ''} ${error?.hint ?? ''}`.toLowerCase();
  const code = String(error?.code ?? '');
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    (msg.includes('audit_logs') && (msg.includes('column') || msg.includes('schema cache')))
  );
}

function parseFallbackArchiveRow(row: any): { archiveId: string; logs: ActivityLog[]; meta?: any } | null {
  try {
    const parsed = JSON.parse(row.description);
    if (!parsed || typeof parsed !== 'object') return null;
    const archiveId = String(parsed.archiveId || row.actor || '');
    if (!archiveId) return null;
    const logs = Array.isArray(parsed.logs) ? parsed.logs.map(toActivityLog) : [];
    return { archiveId, logs, meta: parsed };
  } catch {
    return null;
  }
}

function emitAuditLogsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auditLogsUpdated'));
  }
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
        actor: actor || 'CeSA Admin',
        actor_role: actorRole || 'admin',
        action,
        description,
      });
      if ((ELECTION_AUDIT_ACTIONS as readonly string[]).includes(action) || action === 'ARCHIVE_ELECTION') {
        emitAuditLogsUpdated();
      }
    } catch {
      // Intentionally silent — logging must never break the main flow
    }
  },

  /** Fetch all raw activity logs, newest first. */
  async getLogs(limit = 200): Promise<ActivityLog[]> {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .neq('action', 'ARCHIVED_AUDIT_LOGS')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map(toActivityLog);
  },

  /** Fetch fallback archive audit log snapshots keyed by election_archives.id. */
  async getFallbackArchiveLogsMap(): Promise<Map<string, ActivityLog[]>> {
    const map = new Map<string, ActivityLog[]>();
    try {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('action', 'ARCHIVED_AUDIT_LOGS')
        .order('created_at', { ascending: false });
      if (error || !data) return map;
      for (const row of data) {
        const parsed = parseFallbackArchiveRow(row);
        if (parsed && !map.has(parsed.archiveId)) {
          map.set(parsed.archiveId, parsed.logs);
        }
      }
    } catch {
      // Ignore fallback read errors
    }
    return map;
  },

  /**
   * Fetch all archived elections together with their preserved audit logs, newest first.
   * Supports both native `election_archives.audit_logs` JSONB column and fallback snapshots.
   */
  async getArchivedAuditLogBundles(): Promise<ArchivedAuditLogBundle[]> {
    const [archivesRes, fallbackMap] = await Promise.all([
      supabase
        .from('election_archives')
        .select('*')
        .order('created_at', { ascending: false }),
      this.getFallbackArchiveLogsMap(),
    ]);

    if (archivesRes.error) throw archivesRes.error;

    return (archivesRes.data ?? []).map((row: any) => {
      const nativeLogs = Array.isArray(row.audit_logs) ? row.audit_logs.map(toActivityLog) : null;
      const fallbackLogs = fallbackMap.get(String(row.id)) ?? [];
      const resolvedLogs = nativeLogs && nativeLogs.length > 0 ? nativeLogs : fallbackLogs;

      return {
        archiveId: String(row.id),
        electionTitle: row.title ?? 'Archived Election',
        academicYear: row.academic_year ?? '',
        electionDate: row.date ?? '',
        archivedAt: row.created_at ?? new Date().toISOString(),
        totalVotes: row.total_votes ?? 0,
        turnoutRate: row.turnout_rate ?? '0.0%',
        logs: resolvedLogs,
      };
    });
  },

  /**
   * Fetch active (current election) critical audit logs only, newest first.
   * Excludes any log IDs that were already archived (defensive guard if DB RLS ever blocks DELETE).
   */
  async getAuditLogs(limit = 500): Promise<ActivityLog[]> {
    const [logsRes, archivedBundles] = await Promise.all([
      supabase
        .from('activity_logs')
        .select('*')
        .in('action', [...ELECTION_AUDIT_ACTIONS])
        .order('created_at', { ascending: false })
        .limit(limit),
      this.getArchivedAuditLogBundles().catch(() => [] as ArchivedAuditLogBundle[]),
    ]);

    if (logsRes.error) throw logsRes.error;

    const archivedIds = new Set<number>();
    for (const bundle of archivedBundles) {
      for (const entry of bundle.logs) {
        if (entry.id) archivedIds.add(entry.id);
      }
    }

    return (logsRes.data ?? [])
      .map(toActivityLog)
      .filter(entry => !archivedIds.has(entry.id));
  },

  /**
   * Insert a new election_archives row AND automatically archive all current election audit logs
   * into that archive, then clear the archived active audit logs so the next election starts fresh.
   */
  async archiveElectionWithAuditLogs(
    archiveRow: ElectionArchiveInsertPayload,
  ): Promise<{ archivedLogs: ActivityLog[]; usedNativeColumn: boolean }> {
    const activeLogs = await this.getAuditLogs(1000).catch(() => [] as ActivityLog[]);
    const snapshotLogs = activeLogs.map(entry => ({
      id: entry.id,
      actor: entry.actor,
      actorRole: entry.actorRole,
      action: entry.action,
      description: entry.description,
      createdAt: entry.createdAt,
    }));

    let usedNativeColumn = false;

    // 1. Attempt insert with native `audit_logs` JSONB column on election_archives
    const { error: nativeInsertError } = await supabase
      .from('election_archives')
      .insert({
        ...archiveRow,
        audit_logs: snapshotLogs,
      });

    if (!nativeInsertError) {
      usedNativeColumn = true;
    } else if (isMissingAuditLogsColumnError(nativeInsertError)) {
      // 2. Graceful fallback when `audit_logs` column hasn't been added via SQL yet
      const { error: baseInsertError } = await supabase
        .from('election_archives')
        .insert(archiveRow);
      if (baseInsertError) throw baseInsertError;

      // Preserve the audit logs snapshot linked to this election archive ID
      const { error: snapshotError } = await supabase.from('activity_logs').insert({
        actor: archiveRow.id,
        actor_role: 'archive',
        action: 'ARCHIVED_AUDIT_LOGS',
        description: JSON.stringify({
          archiveId: archiveRow.id,
          electionTitle: archiveRow.title,
          academicYear: archiveRow.academic_year,
          electionDate: archiveRow.date,
          archivedAt: new Date().toISOString(),
          logs: snapshotLogs,
        }),
      });
      if (snapshotError) {
        console.warn('Failed to persist fallback archived audit logs snapshot:', snapshotError);
      }
    } else {
      throw nativeInsertError;
    }

    // 3. Clear the snapshotted active audit log rows from activity_logs so the next election starts fresh
    const idsToDelete = activeLogs.map(l => l.id).filter(id => Number.isFinite(id) && id > 0);
    if (idsToDelete.length > 0) {
      const { error: deleteError } = await supabase
        .from('activity_logs')
        .delete()
        .in('id', idsToDelete);
      if (deleteError) {
        console.warn('Could not delete archived active audit logs from activity_logs:', deleteError);
      }
    }

    emitAuditLogsUpdated();
    return { archivedLogs: activeLogs, usedNativeColumn };
  },

  /**
   * Archive active audit logs when an automated cleanup archives an election without a manual archive card.
   */
  async archiveActiveAuditLogsOnly(
    archiveId: string,
    electionTitle: string,
    academicYear: string,
    electionDate: string,
  ): Promise<ActivityLog[]> {
    const activeLogs = await this.getAuditLogs(1000).catch(() => [] as ActivityLog[]);
    if (activeLogs.length === 0) return [];

    await supabase.from('activity_logs').insert({
      actor: archiveId,
      actor_role: 'archive',
      action: 'ARCHIVED_AUDIT_LOGS',
      description: JSON.stringify({
        archiveId,
        electionTitle,
        academicYear,
        electionDate,
        archivedAt: new Date().toISOString(),
        logs: activeLogs,
      }),
    });

    const idsToDelete = activeLogs.map(l => l.id).filter(id => Number.isFinite(id) && id > 0);
    if (idsToDelete.length > 0) {
      await supabase.from('activity_logs').delete().in('id', idsToDelete);
    }

    emitAuditLogsUpdated();
    return activeLogs;
  },
};
