import { supabase } from '../lib/supabase';

export interface ElectionConfig {
  id?: number;
  electionName: string;
  description?: string;
  preElectionStart: string;
  preElectionEnd: string;
  votingStart: string;
  votingEnd: string;
  postElectionStart: string;
  postElectionEnd?: string;
  ballotPublished: boolean;
  resultsPublished: boolean;
}

function toConfig(row: any): ElectionConfig {
  return {
    id: row.id,
    electionName: row.election_name,
    description: row.description ?? undefined,
    preElectionStart: row.pre_election_start,
    preElectionEnd: row.pre_election_end,
    votingStart: row.voting_start,
    votingEnd: row.voting_end,
    postElectionStart: row.post_election_start,
    postElectionEnd: row.post_election_end ?? undefined,
    ballotPublished: row.ballot_published ?? false,
    resultsPublished: row.results_published ?? false,
  };
}

let cachedConfig: ElectionConfig | null = null;
let lastConfigFetch = 0;

export const electionService = {
  invalidateCache(): void {
    cachedConfig = null;
    lastConfigFetch = 0;
  },

  getElectionPhase(config: ElectionConfig | null): string {
    if (!config) return 'No Active Election';
    try {
      const now = new Date();
      const preStart = config.preElectionStart ? new Date(config.preElectionStart) : null;
      const preEnd = config.preElectionEnd ? new Date(config.preElectionEnd) : null;
      const votingStart = config.votingStart ? new Date(config.votingStart) : null;
      const votingEnd = config.votingEnd ? new Date(config.votingEnd) : null;
      const postStart = config.postElectionStart ? new Date(config.postElectionStart) : null;
      const postEnd = config.postElectionEnd ? new Date(config.postElectionEnd) : null;

      if (!preStart || isNaN(preStart.getTime())) return 'No Active Election';

      if (postEnd && now > postEnd) return 'Result (Ended - Ready to Archive)';
      if (now < preStart) return 'Election Not Started';
      if (preEnd && now >= preStart && now <= preEnd) return 'Filing of Candidacy';
      if (preEnd && votingStart && now > preEnd && now < votingStart) return 'Between Phases';
      if (votingStart && votingEnd && now >= votingStart && now <= votingEnd) return 'Voting';
      if (votingEnd && postStart && now > votingEnd && now < postStart) return 'Between Phases';
      if (postStart && now >= postStart) return (!postEnd || now <= postEnd) ? 'Result' : 'No Active Election';
      return 'Between Phases';
    } catch {
      return 'No Active Election';
    }
  },

  async getCurrentPhase(forceRefresh = false): Promise<string> {
    const config = await this.getConfig(forceRefresh);
    return this.getElectionPhase(config);
  },

  async getConfig(forceRefresh = false): Promise<ElectionConfig | null> {
    if (!forceRefresh && cachedConfig && (Date.now() - lastConfigFetch < 10000)) {
      return { ...cachedConfig };
    }
    const { data, error } = await supabase
      .from('election_config').select('*').order('id', { ascending: false }).limit(1).maybeSingle();
    if (error || !data) {
      cachedConfig = null;
      return null;
    }
    cachedConfig = toConfig(data);
    lastConfigFetch = Date.now();
    return { ...cachedConfig };
  },

  async saveConfig(config: ElectionConfig): Promise<void> {
    cachedConfig = null;
    lastConfigFetch = 0;
    const row = {
      election_name: config.electionName,
      description: config.description ?? null,
      pre_election_start: config.preElectionStart || null,
      pre_election_end: config.preElectionEnd || null,
      voting_start: config.votingStart || null,
      voting_end: config.votingEnd || null,
      post_election_start: config.postElectionStart || null,
      post_election_end: config.postElectionEnd || null,
      ballot_published: config.ballotPublished ?? false,
    };
    if (config.id) {
      const { error } = await supabase.from('election_config').update(row).eq('id', config.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('election_config').insert(row);
      if (error) throw error;
    }
  },

  async setPublished(id: number, published: boolean): Promise<void> {
    cachedConfig = null;
    lastConfigFetch = 0;
    const { error } = await supabase
      .from('election_config').update({ ballot_published: published }).eq('id', id);
    if (error) throw error;
  },

  async setResultsPublished(id: number, published: boolean): Promise<void> {
    cachedConfig = null;
    lastConfigFetch = 0;
    const { error } = await supabase
      .from('election_config').update({ results_published: published }).eq('id', id);
    if (error) throw error;
  },

  // Positions
  async getPositions(): Promise<{ id: string; title: string; displayOrder: number }[]> {
    const { data, error } = await supabase
      .from('positions').select('*').order('display_order');
    if (error) throw error;
    return (data ?? []).map(r => ({ id: r.id, title: r.title, displayOrder: r.display_order }));
  },

  async savePositions(positions: { id: string; title: string }[]): Promise<void> {
    // Delete all and re-insert
    await supabase.from('positions').delete().neq('id', '');
    if (positions.length === 0) return;
    const rows = positions.map((p, i) => ({ id: p.id, title: p.title, display_order: i }));
    const { error } = await supabase.from('positions').insert(rows);
    if (error) throw error;
  },
};
