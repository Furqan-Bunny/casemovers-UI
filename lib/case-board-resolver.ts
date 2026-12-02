// Resolves which Monday board + which columns a client's case submission should
// target. Different clients structure their case board differently (e.g. OneTree
// Health uses a "Case Management" board with a "Referral Type" column, while Sport
// Ortho uses a "Personal Injury - Combined Board" with an "Injury Type" column).
//
// Strategy: prefer the known hardcoded OneTree column IDs (so existing clients are
// byte-identical and never regress); if those IDs aren't present on the board, fall
// back to detecting columns by their Monday title + type.

import { MONDAY_CASE_COLUMNS } from '@/lib/case-submission-types';

export interface SelectedBoard {
  boardId: string;
  boardName?: string;
  boardSlug?: string;
}

export interface ResolvedCaseColumns {
  dateOfBirth?: string;
  dateOfInjury?: string;
  referralType?: string;   // the status/color column for referral / injury / case type
  address?: string;
  phone?: string;
  email?: string;
}

const lc = (s: any): string => (typeof s === 'string' ? s.toLowerCase() : '');

// Pick the board a client uses for case submissions. Ranks candidates so a real
// "Case Management" board always beats a "Personal Injury" board when both exist.
export function resolveCaseBoard<T extends SelectedBoard>(selectedBoards: T[]): T | null {
  if (!Array.isArray(selectedBoards)) return null;

  const score = (b: SelectedBoard): number => {
    const slug = lc(b.boardSlug);
    const name = lc(b.boardName);
    if (slug === 'case-management') return 100;
    if (name.includes('case management')) return 90;
    if (name.includes('case')) return 80;
    if (name.includes('personal injury') || slug.includes('personal-injury')) return 70;
    if (name.includes('intake')) return 60;
    if (name.includes('injury')) return 50;
    return 0;
  };

  const ranked = selectedBoards
    .map(b => ({ b, s: score(b) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s);

  return ranked.length > 0 ? ranked[0].b : null;
}

interface MondayColumn {
  id: string;
  title?: string;
  type?: string;
}

// Find the first column matching a type predicate AND one of the keywords (keywords
// are tried in priority order so the most specific title wins).
function detectByTitle(
  columns: MondayColumn[],
  typeMatch: (t: string) => boolean,
  keywords: string[]
): string | undefined {
  for (const kw of keywords) {
    const col = columns.find(c => typeMatch(lc(c.type)) && lc(c.title).includes(kw));
    if (col) return col.id;
  }
  return undefined;
}

const isDate = (t: string) => t === 'date';
const isStatus = (t: string) => t === 'status' || t === 'color';
const isPhone = (t: string) => t === 'phone';
const isEmail = (t: string) => t === 'email';
const isTextLike = (t: string) => t === 'text' || t === 'long_text' || t === 'location';

// Resolve the case columns on a board. Each field uses the hardcoded OneTree column
// ID when that column exists on the board, otherwise auto-detects by title + type.
export function resolveCaseColumns(columns: MondayColumn[]): ResolvedCaseColumns {
  const has = (id: string) => columns.some(c => c.id === id);
  const pick = (hardId: string, detect: () => string | undefined): string | undefined =>
    has(hardId) ? hardId : detect();

  return {
    dateOfBirth: pick(MONDAY_CASE_COLUMNS.dateOfBirth, () =>
      detectByTitle(columns, isDate, ['date of birth', 'birth', 'dob'])),
    dateOfInjury: pick(MONDAY_CASE_COLUMNS.dateOfInjury, () =>
      detectByTitle(columns, isDate, ['date of injury', 'injury', 'doi', 'accident', 'date of loss', 'loss'])),
    referralType: pick(MONDAY_CASE_COLUMNS.referralType, () =>
      detectByTitle(columns, isStatus, ['referral type', 'injury type', 'case type', 'referral', 'injury'])),
    address: pick(MONDAY_CASE_COLUMNS.address, () =>
      detectByTitle(columns, isTextLike, ['address'])),
    phone: pick(MONDAY_CASE_COLUMNS.phone, () =>
      detectByTitle(columns, isPhone, ['phone', 'mobile', 'cell']) || columns.find(c => isPhone(lc(c.type)))?.id),
    email: pick(MONDAY_CASE_COLUMNS.email, () =>
      detectByTitle(columns, isEmail, ['email']) || columns.find(c => isEmail(lc(c.type)))?.id),
  };
}
