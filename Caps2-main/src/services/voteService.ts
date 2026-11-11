import { supabase } from '../lib/supabase';

export const voteService = {
  async hasVoted(studentId: string): Promise<boolean> {
    const { data } = await supabase
      .from('votes').select('id').eq('voter_id', studentId).maybeSingle();
    return !!data;
  },

  async castVote(studentId: string, choices: Record<string, string>): Promise<void> {
    // Insert vote record
    const { data: vote, error: voteError } = await supabase
      .from('votes').insert({ voter_id: studentId }).select('id').maybeSingle();
    if (voteError || !vote) throw voteError ?? new Error('Vote insert failed');

    // Insert individual choices
    const choiceRows = Object.entries(choices).map(([position, candidateId]) => ({
      vote_id: vote.id,
      position,
      candidate_id: candidateId,
    }));
    if (choiceRows.length > 0) {
      const { error: choiceError } = await supabase.from('vote_choices').insert(choiceRows);
      if (choiceError) throw choiceError;
    }

    // Increment vote counts on candidates
    for (const candidateId of Object.values(choices)) {
      await supabase.rpc('increment_vote_count', { candidate_id_param: candidateId });
    }

    // Synchronize has_voted flag in students table
    try {
      await supabase.from('students').update({ has_voted: true }).eq('student_id', studentId);
    } catch (e) {
      console.warn('Failed to update student has_voted flag:', e);
    }
  },

  async getTally(): Promise<{ position: string; candidateId: string; candidateName: string; partyAffiliation: string | null; totalVotes: number }[]> {
    const { data, error } = await supabase.from('v_vote_tally').select('*');
    if (error) throw error;
    return (data ?? []).map(r => ({
      position: r.position,
      candidateId: r.candidate_id,
      candidateName: r.candidate_name,
      partyAffiliation: r.party_affiliation ?? null,
      totalVotes: Number(r.total_votes),
    }));
  },

  async getTotalVoters(): Promise<number> {
    const { count } = await supabase.from('votes').select('*', { count: 'exact', head: true });
    return count ?? 0;
  },

  async getAll(): Promise<{ id: number; voterId: string; timestamp: string }[]> {
    const { data, error } = await supabase.from('votes').select('id, voter_id, voted_at');
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id,
      voterId: r.voter_id,
      timestamp: r.voted_at,
    }));
  },
};
