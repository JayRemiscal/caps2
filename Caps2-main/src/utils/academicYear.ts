/**
 * Utility for determining the Academic Year and copyright text dynamically.
 *
 * In the Philippine academic calendar (including Mindanao Mission Academy),
 * the school year starts around June/July/August and concludes in April/May/June
 * of the subsequent calendar year.
 *
 * Examples:
 * - November 2026 -> "2026–2027"
 * - March 2027    -> "2026–2027"
 * - August 2027   -> "2027–2028"
 * - March 2028    -> "2027–2028"
 */

export function getAcademicYear(date: Date = new Date(), electionTitle?: string): string {
  // If an election title contains an explicit year pattern (e.g. "2027-2028" or "2027–2028"), use it
  if (electionTitle) {
    const match = electionTitle.match(/\b(20\d\d)\s*[-–—]\s*(20\d\d)\b/);
    if (match) {
      return `${match[1]}–${match[2]}`;
    }
  }

  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 0 = Jan, 5 = June, 11 = Dec

  // If month is June or later (month >= 5), current school year started in `year` and ends in `year + 1`
  // If month is before June (month < 5), current school year started in `year - 1` and ends in `year`
  if (month >= 5) {
    return `${year}–${year + 1}`;
  } else {
    return `${year - 1}–${year}`;
  }
}

export function getCopyrightText(date: Date = new Date(), electionTitle?: string): string {
  const ay = getAcademicYear(date, electionTitle);
  return `© ${ay} Mindanao Mission Academy`;
}
