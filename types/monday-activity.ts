export interface MondayUserActivity {
  name: string;
  email: string;
  lastActiveDate: string | null; // null for "Never logged in"
  daysSinceActive: number | null;
  isNewUser?: boolean;
}

export interface ReferralChartData {
  name: string;
  mvapi: number;
  workcomp: number;
  total: number;
}

export interface DailyReferralData {
  date: string;
  count: number;
}

export interface MondayActivityReport {
  id: string;
  reportDate: string; // YYYY-MM-DD
  adminNotes: string; // Rich text notes from admin
  highlights: string[]; // Array of highlight strings
  userActivities: MondayUserActivity[];
  topReferralSources: ReferralChartData[];
  topRefersThisMonth: ReferralChartData[];
  topRefersThisWeek: ReferralChartData[];
  topRefersYesterday: ReferralChartData[];
  newReferralsByDate: DailyReferralData[];
  totalReferralsCount: number; // Total count of all referrals in board
  createdBy: string; // Admin user ID
  createdAt: Date;
  updatedAt: Date;
  published: boolean;
}

export interface CreateReportInput {
  reportDate: string;
  adminNotes: string;
  highlights: string[];
  userActivities: MondayUserActivity[];
  topReferralSources: ReferralChartData[];
  topRefersThisMonth: ReferralChartData[];
  topRefersThisWeek: ReferralChartData[];
  topRefersYesterday: ReferralChartData[];
  newReferralsByDate: DailyReferralData[];
}
