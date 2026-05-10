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

export const electionService = {
  async getConfig(): Promise<ElectionConfig | null> {
    const { data, error } = await supabase
      .from('election_config').select('*').order('id', { ascending: false }).limit(1).maybeSingle();
    if (error || !data) return null;
    return toConfig(data);
  },

  async saveConfig(config: ElectionConfig): Promise<void> {
    const row = {
      election_name: config.electionName,
      description: config.description ?? null,
      pre_election_start: config.preElectionStart,
      pre_election_end: config.preElectionEnd,
      voting_start: config.votingStart,
      voting_end: config.votingEnd,
      post_election_start: config.postElectionStart,
      post_election_end: config.postElectionEnd ?? null,
      ballot_published: config.ballotPublished,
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
    const { error } = await supabase
      .from('election_config').update({ ballot_published: published }).eq('id', id);
    if (error) throw error;
  },

  async setResultsPublished(id: number, published: boolean): Promise<void> {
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
