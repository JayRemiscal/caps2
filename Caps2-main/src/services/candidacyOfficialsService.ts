import { supabase } from '../lib/supabase';

export interface OfficialEntry {
  name: string;
  title: string;
}

export interface SponsorEntry {
  name: string;
  role: string;
  department: string;
}

export interface CandidacyOfficialsConfig {
  registrars: OfficialEntry[];
  certificationSignatories: OfficialEntry[];
  recommendationsAddressee: string;
  sponsorHead: SponsorEntry;
  sponsors: SponsorEntry[];
  comelecSignatories: OfficialEntry[];
}

const STORAGE_KEY = 'candidacy_form_officials';
const SETTINGS_ROW_ID = 'candidacy_form_officials';

export const DEFAULT_CANDIDACY_OFFICIALS: CandidacyOfficialsConfig = {
  registrars: [
    { name: 'Feelyn C. Abesta, LPT', title: 'JHS School Registrar' },
    { name: 'Darlene C. Dulanas, LPT, MAT', title: 'SHS School Registrar' },
  ],
  certificationSignatories: [
    { name: 'Ihsar Dan S. Ompoc, LPT', title: 'Chairperson, CeSA' },
    { name: 'Romel E. Barte, LPT', title: 'Students Affair Coordinator' },
    { name: 'Jeaneffer L. Blanza, JD', title: 'School Principal' },
  ],
  recommendationsAddressee: 'Mr. Ihsar Dan S. Ompoc, CeSA Chairperson',
  sponsorHead: {
    name: 'Ihsar Dan S. Ompoc, LPT',
    role: 'CeSA Sponsor',
    department: 'Head',
  },
  sponsors: [
    { name: 'Milbert U. Balat, LPT', role: 'CeSA Sponsor', department: "Dean, Boys' Dorm" },
    { name: 'Elvera O. Cardente, LPT', role: 'CeSA Sponsor', department: "Dean, Ladies' Hall" },
    { name: 'Queenie Ann J. Buhia, LPT', role: 'CeSA Sponsor', department: 'Program' },
    { name: 'Junna May S. Arado, LPT', role: 'CeSA Sponsor', department: 'Records' },
    { name: 'Gayle Coleen W. Orbesido, LPT', role: 'CeSA Sponsor', department: 'Finance' },
    { name: 'Reeman Jayme Marc B. Aligabo', role: 'CeSA Sponsor', department: 'Sports' },
    { name: 'Bill Ray L. Manua', role: 'CeSA Sponsor', department: 'Literary & Music' },
    { name: 'Keirven Diehl E. Taotao', role: 'CeSA Sponsor', department: 'Graphics Layout' },
  ],
  comelecSignatories: [
    { name: 'Glebech Angelic Elaine C. Setto, LPT', title: 'Chairperson, COMELEC' },
    { name: 'Scott L. Gaha', title: 'Co-Chairperson, COMELEC' },
  ],
};

function cloneOfficials(src: CandidacyOfficialsConfig): CandidacyOfficialsConfig {
  return {
    registrars: src.registrars.map(r => ({ ...r })),
    certificationSignatories: src.certificationSignatories.map(c => ({ ...c })),
    recommendationsAddressee: src.recommendationsAddressee,
    sponsorHead: { ...src.sponsorHead },
    sponsors: src.sponsors.map(s => ({ ...s })),
    comelecSignatories: src.comelecSignatories.map(c => ({ ...c })),
  };
}

export function getDefaultOfficials(): CandidacyOfficialsConfig {
  return cloneOfficials(DEFAULT_CANDIDACY_OFFICIALS);
}

export function formatRecommendationsAddressee(rawValue: unknown, emptyValue = ''): string {
  const str = String(rawValue ?? '').trim();
  if (!str) return emptyValue;
  const personOnly = str.replace(/,\s*CeSA Chairperson\s*$/i, '').trim();
  return personOnly ? `${personOnly}, CeSA Chairperson` : emptyValue;
}

export function extractAddresseePerson(addressee: string): string {
  return String(addressee ?? '').replace(/,\s*CeSA Chairperson\s*$/i, '').trim();
}

function normalizeEntryList(list: any, fallback: OfficialEntry[], fallbackOnEmptyName = false): OfficialEntry[] {
  const source = Array.isArray(list) ? list : [];
  return fallback.map((defaultItem, idx) => {
    const matched = source[idx];
    const trimmedName = String(matched?.name ?? defaultItem.name).trim();
    return {
      name: trimmedName || (fallbackOnEmptyName ? defaultItem.name : ''),
      title: defaultItem.title,
    };
  });
}

function normalizeSponsorsList(list: any, fallback: SponsorEntry[], fallbackOnEmptyName = false): SponsorEntry[] {
  const source = Array.isArray(list) ? list : [];
  return fallback.map((defaultItem, idx) => {
    const matched = source[idx];
    const trimmedName = String(matched?.name ?? defaultItem.name).trim();
    return {
      name: trimmedName || (fallbackOnEmptyName ? defaultItem.name : ''),
      role: defaultItem.role,
      department: defaultItem.department,
    };
  });
}

export function normalizeOfficials(raw: any, fallbackOnEmptyName = false): CandidacyOfficialsConfig {
  const defaults = DEFAULT_CANDIDACY_OFFICIALS;
  if (!raw || typeof raw !== 'object') {
    return getDefaultOfficials();
  }
  const headName = String(raw.sponsorHead?.name ?? defaults.sponsorHead.name).trim();
  const addresseeFallback = fallbackOnEmptyName ? defaults.recommendationsAddressee : '';
  return {
    registrars: normalizeEntryList(raw.registrars, defaults.registrars, fallbackOnEmptyName),
    certificationSignatories: normalizeEntryList(
      raw.certificationSignatories,
      defaults.certificationSignatories,
      fallbackOnEmptyName
    ),
    recommendationsAddressee:
      raw.recommendationsAddressee === undefined || raw.recommendationsAddressee === null
        ? defaults.recommendationsAddressee
        : formatRecommendationsAddressee(raw.recommendationsAddressee, addresseeFallback),
    sponsorHead: {
      name: headName || (fallbackOnEmptyName ? defaults.sponsorHead.name : ''),
      role: defaults.sponsorHead.role,
      department: defaults.sponsorHead.department,
    },
    sponsors: normalizeSponsorsList(raw.sponsors, defaults.sponsors, fallbackOnEmptyName),
    comelecSignatories: normalizeEntryList(
      raw.comelecSignatories,
      defaults.comelecSignatories,
      fallbackOnEmptyName
    ),
  };
}

let cachedOfficials: CandidacyOfficialsConfig | null = null;
let lastFetch = 0;

export const candidacyOfficialsService = {
  invalidateCache(): void {
    cachedOfficials = null;
    lastFetch = 0;
  },

  async getOfficials(forceRefresh = false): Promise<CandidacyOfficialsConfig> {
    if (!forceRefresh && cachedOfficials && Date.now() - lastFetch < 30000) {
      return cloneOfficials(cachedOfficials);
    }

    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('message')
        .eq('id', SETTINGS_ROW_ID)
        .maybeSingle();

      if (!error && data?.message) {
        const parsed = normalizeOfficials(JSON.parse(data.message), true);
        cachedOfficials = parsed;
        lastFetch = Date.now();
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        } catch {}
        return cloneOfficials(parsed);
      }
    } catch (err) {
      console.warn('[candidacyOfficialsService] Error reading officials from DB:', err);
    }

    try {
      const localRaw = localStorage.getItem(STORAGE_KEY);
      if (localRaw) {
        const parsed = normalizeOfficials(JSON.parse(localRaw), true);
        cachedOfficials = parsed;
        lastFetch = Date.now();
        return cloneOfficials(parsed);
      }
    } catch {}

    const defaults = getDefaultOfficials();
    cachedOfficials = defaults;
    lastFetch = Date.now();
    return cloneOfficials(defaults);
  },

  async saveOfficials(config: CandidacyOfficialsConfig): Promise<CandidacyOfficialsConfig> {
    const normalized = normalizeOfficials(config, true);

    const { error } = await supabase.from('notifications').upsert({
      id: SETTINGS_ROW_ID,
      recipient_type: 'admin',
      recipient_id: 'admin_settings',
      title: SETTINGS_ROW_ID,
      message: JSON.stringify(normalized),
      is_read: true,
      notification_type: 'announcement',
    });

    if (error) throw error;

    cachedOfficials = normalized;
    lastFetch = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('candidacyOfficialsUpdated'));
    }

    return cloneOfficials(normalized);
  },

  async resetToDefaults(): Promise<CandidacyOfficialsConfig> {
    return this.saveOfficials(getDefaultOfficials());
  },
};
