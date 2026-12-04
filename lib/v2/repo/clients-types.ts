// Shapes shared by the clients / Monday / entity live pages and their repos.
// Types only (no runtime code), so client components can `import type` from here safely.
import type { CompanyMember, MBoard, OAuthApp, PreviewClient, PreviewCompany } from '@/app/ui-preview/_mock/admin';

/** Same shape as the mock LOGS rows (app/ui-preview/_mock/data.ts). */
export interface LiveLog {
  id: string; at: string; user: string; email: string; role: string; practice: string;
  action: string; category: string; ip: string; result: 'OK' | 'Denied';
}

/** One person attached to a practice, for the Clients drawer "Users" tab. */
export interface ClientUserRow { id: string; name: string; email: string; subRole: string; status: string; type: 'internal' | 'external' | 'attorney' }

export interface ClientDrawerData { users: ClientUserRow[]; logs: LiveLog[]; oauthApps: number }

/** Clients page extra fields the mock does not have. */
export interface LiveClient extends PreviewClient { hasApiKey: boolean; apiKeyLast4: string | null; oauthApps: number }

/* ---------- Client settings ---------- */

export interface BoardCfg {
  boardId: string; enabled: boolean; primary: boolean; sidebar: boolean;
  visible: string[]; editable: string[]; searchable: string[];
  filterType: 'none' | 'email'; filterColumn: string; cascadeFrom: string; cascadeVia: string;
}

export interface ClientSettingsForm {
  details: { name: string; email: string; phone: string; website: string; address: string; emr: string };
  mode: 'default' | 'custom';
  boards: BoardCfg[];
  updates: { enabled: boolean; mode: 'all' | 'tagged'; tags: string[] };
  timeline: { enabled: boolean; milestone: boolean; notes: boolean; boards: string[] };
  features: { submitCase: boolean; extension: boolean; exportEnabled: boolean; require2fa: boolean; patientPage: boolean };
  intake: { sms: boolean; template: string; reminder: boolean; reminderHours: string };
  submit: { companies: string[]; defaultBoard: string };
}

export interface SettingsCompany { id: string; name: string; type: string; status: string }

export interface ClientSettingsData {
  client: LiveClient;
  settings: ClientSettingsForm;
  boards: MBoard[];
  companies: SettingsCompany[];
}

/* ---------- Monday configuration ---------- */

export interface LiveOAuthApp extends OAuthApp { hasSecret: boolean }

export interface LiveMondayState {
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  fetched: boolean;
  fetchedAt: string | null;
  selected: Record<string, string>; // boardId -> purpose label
  apps: LiveOAuthApp[];
  boards: MBoard[];                 // board catalog known for this practice
  dashboards: number;
}

export interface MondayPageData { clients: LiveClient[]; monday: Record<string, LiveMondayState> }

/* ---------- Entity detail ---------- */

export interface PracticeOption { id: string; name: string; status: string }

export interface CompanyDetailData {
  company: PreviewCompany;
  members: CompanyMember[];
  logs: LiveLog[];
  practices: PracticeOption[]; // every practice (names for linked ones + options to link)
}

export interface UserDetailData {
  user: {
    id: string; name: string; email: string; subRole: string; status: string; practice: string; company?: string;
    dashboard: string; mfa: boolean; lastSignIn: string | null; lastExtension: string | null; created: string | null; isCompanyAdmin: boolean;
  };
  logs: LiveLog[];
}
