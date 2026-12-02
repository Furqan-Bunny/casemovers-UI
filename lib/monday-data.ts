import { MondayUserActivity, ReferralChartData, DailyReferralData, MondayActivityReport } from '@/types/monday-activity';

// Mock user activity data based on the PDF
export const mockUserActivities: MondayUserActivity[] = [
  { name: 'CaseMovers', email: 'alex@casemovers.com', lastActiveDate: '10/8/2025', daysSinceActive: 0 },
  { name: 'Arely Lizbeth Perez', email: 'arely@rpspine.com', lastActiveDate: '10/8/2025', daysSinceActive: 0 },
  { name: 'Esthela P', email: 'esthela@rpspine.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Diandra Alexa Villamar', email: 'alexa.rpspine@gmail.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Daniel Escobar', email: 'daniel@rpspine.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Mariana Urrutia', email: 'mariana.rpspine@gmail.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Vera Z', email: 'vera.rpspine@gmail.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Emanuel García Cabral Durán', email: 'emanuel.rpspine@gmail.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Estephania Acosta', email: 'estephania.rpspine@gmail.com', lastActiveDate: '10/7/2025', daysSinceActive: 1 },
  { name: 'Arturo Negrete', email: 'arturorpspine@gmail.com', lastActiveDate: '10/7/2025', daysSinceActive: 1, isNewUser: true },
  { name: 'Andrea', email: 'andrea@rpspine.com', lastActiveDate: '10/6/2025', daysSinceActive: 2 },
  { name: 'Melanie Velasquez', email: 'melanie.rpspine@gmail.com', lastActiveDate: '10/4/2025', daysSinceActive: 4 },
  { name: 'Mirela Tugui', email: 'mirela@rpspine.com', lastActiveDate: '10/2/2025', daysSinceActive: 6 },
  { name: 'Selena Negrete', email: 'selena.rpspine@gmail.com', lastActiveDate: '10/2/2025', daysSinceActive: 6 },
  { name: 'Tennessee Guadarrama', email: 'tess.rpspine@gmail.com', lastActiveDate: '9/30/2025', daysSinceActive: 8 },
  { name: 'Merissa McAfee', email: 'merissa@rpspine.com', lastActiveDate: '9/29/2025', daysSinceActive: 9 },
  { name: 'Thomas Ruzga', email: 'thomasr@globalbillinggroup.com', lastActiveDate: '9/29/2025', daysSinceActive: 9 },
  { name: 'Amir Baker', email: 'amirbaker75@gmail.com', lastActiveDate: '9/27/2025', daysSinceActive: 11 },
  { name: 'Shoeb Mohiuddin', email: 'shoeb@rpspine.com', lastActiveDate: '9/25/2025', daysSinceActive: 13 },
  { name: 'Julia Negrete', email: 'julia@rpspine.com', lastActiveDate: '9/24/2025', daysSinceActive: 14 },
  { name: 'Alexandra Chapa', email: 'alexandrac@rpspine.com', lastActiveDate: '9/18/2025', daysSinceActive: 20 },
  { name: 'Kimberly Olvera', email: 'kimberly.rpspine.com@gmail.com', lastActiveDate: '9/11/2025', daysSinceActive: 27 },
  { name: 'courtney Hanson', email: 'courtneyh@rpspine.com', lastActiveDate: '9/10/2025', daysSinceActive: 28 },
  { name: 'Alex Nicholson', email: 'anicholson7227@gmail.com', lastActiveDate: '9/2/2025', daysSinceActive: 36 },
  { name: 'David Ryczek', email: 'davidr@rpspine.com', lastActiveDate: '7/25/2025', daysSinceActive: 75 },
  { name: 'marianaurrutia98@gmail.com', email: 'marianaurrutia98@gmail.com', lastActiveDate: null, daysSinceActive: null },
  { name: 'melissac@rpspine.com', email: 'melissac@rpspine.com', lastActiveDate: null, daysSinceActive: null },
  { name: 'brandon.rpspine@gmail.com', email: 'brandon.rpspine@gmail.com', lastActiveDate: null, daysSinceActive: null },
  { name: 'tenng@rpspine.com', email: 'tenng@rpspine.com', lastActiveDate: null, daysSinceActive: null },
  { name: 'courtney.rpspine@gmail.com', email: 'courtney.rpspine@gmail.com', lastActiveDate: null, daysSinceActive: null },
];

// Top 10 Referral Sources Overall
export const mockTopReferralSources: ReferralChartData[] = [
  { name: 'Pisman (Powell & ...)', mvapi: 121, workcomp: 0, total: 121 },
  { name: 'McCready/Riden', mvapi: 127, workcomp: 0, total: 127 },
  { name: 'Alvarez Law Group', mvapi: 55, workcomp: 5, total: 60 },
  { name: 'Walner', mvapi: 0, workcomp: 23, total: 23 },
  { name: 'Witherite Law Gr...', mvapi: 12, workcomp: 0, total: 12 },
  { name: 'Goldstein Aiossa ...', mvapi: 8, workcomp: 0, total: 8 },
  { name: 'Flanagan Law', mvapi: 8, workcomp: 0, total: 8 },
  { name: 'Disparti', mvapi: 8, workcomp: 0, total: 8 },
  { name: 'Pisman (SAP LAW)', mvapi: 6, workcomp: 0, total: 6 },
  { name: 'Staver Law', mvapi: 6, workcomp: 0, total: 6 },
];

// Top Refers this Month
export const mockTopRefersThisMonth: ReferralChartData[] = [
  { name: 'McCready/Riden', mvapi: 11, workcomp: 8, total: 19 },
  { name: 'Alvarez Law Group', mvapi: 11, workcomp: 8, total: 19 },
  { name: 'Pisman (SAP LAW)', mvapi: 3, workcomp: 2, total: 5 },
  { name: 'Miller &McGing', mvapi: 3, workcomp: 0, total: 3 },
  { name: 'Dworking & Maci...', mvapi: 2, workcomp: 0, total: 2 },
  { name: 'Walner', mvapi: 2, workcomp: 0, total: 2 },
];

// Top Refers this Week
export const mockTopRefersThisWeek: ReferralChartData[] = [
  { name: 'McCready/Riden', mvapi: 13, workcomp: 0, total: 13 },
  { name: 'Pisman (Powell & ...)', mvapi: 0, workcomp: 3, total: 3 },
  { name: 'Witherite Law Gr...', mvapi: 2, workcomp: 0, total: 2 },
  { name: 'Alvarez Law Group', mvapi: 2, workcomp: 0, total: 2 },
  { name: 'Miller &McGing', mvapi: 2, workcomp: 0, total: 2 },
];

// Top Refers Yesterday
export const mockTopRefersYesterday: ReferralChartData[] = [
  { name: 'McCready/Riden', mvapi: 9, workcomp: 0, total: 9 },
  { name: 'Katz, Friedman, El...', mvapi: 1, workcomp: 0, total: 1 },
  { name: 'Chepov & Scott, ...', mvapi: 1, workcomp: 0, total: 1 },
  { name: 'Witherite Law Gr...', mvapi: 1, workcomp: 0, total: 1 },
  { name: 'Pisman (Powell & ...)', mvapi: 1, workcomp: 0, total: 1 },
];

// New Referrals by Date Added (last 30 days sample)
export const mockNewReferralsByDate: DailyReferralData[] = [
  { date: 'Sep 25', count: 11 },
  { date: 'Sep 26', count: 38 },
  { date: 'Sep 27', count: 23 },
  { date: 'Sep 28', count: 3 },
  { date: 'Sep 29', count: 30 },
  { date: 'Sep 30', count: 14 },
  { date: 'Oct 1', count: 7 },
  { date: 'Oct 2', count: 76 },
  { date: 'Oct 3', count: 53 },
  { date: 'Oct 4', count: 39 },
  { date: 'Oct 5', count: 28 },
  { date: 'Oct 6', count: 27 },
  { date: 'Oct 7', count: 19 },
  { date: 'Oct 8', count: 41 },
  { date: 'Oct 9', count: 32 },
  { date: 'Oct 10', count: 27 },
  { date: 'Oct 11', count: 29 },
  { date: 'Oct 12', count: 37 },
  { date: 'Oct 13', count: 17 },
  { date: 'Oct 14', count: 1 },
  { date: 'Oct 15', count: 30 },
  { date: 'Oct 16', count: 44 },
  { date: 'Oct 17', count: 30 },
  { date: 'Oct 18', count: 35 },
  { date: 'Oct 19', count: 15 },
  { date: 'Oct 20', count: 21 },
  { date: 'Oct 21', count: 2 },
  { date: 'Oct 22', count: 21 },
  { date: 'Oct 23', count: 19 },
];

// Mock complete activity report
export const mockActivityReport: MondayActivityReport = {
  id: 'report-2025-10-08',
  reportDate: '2025-10-08',
  adminNotes: 'Below is the activity report from yesterday:\n\nI also spoke with Arely, and she mentioned she\'s meeting with the MAs today, so we should expect to see more activity from them today.',
  highlights: [
    'New user: Arturo Negrete (first login yesterday)',
    'All other users who logged in previously are still active',
  ],
  userActivities: mockUserActivities,
  topReferralSources: mockTopReferralSources,
  topRefersThisMonth: mockTopRefersThisMonth,
  topRefersThisWeek: mockTopRefersThisWeek,
  topRefersYesterday: mockTopRefersYesterday,
  newReferralsByDate: mockNewReferralsByDate,
  createdBy: 'admin-user-id',
  createdAt: new Date('2025-10-08T09:01:00'),
  updatedAt: new Date('2025-10-08T09:01:00'),
  published: true,
};

export function getActivityReport(date?: string): MondayActivityReport {
  // In real implementation, this would fetch from Firestore
  // For now, return mock data
  return mockActivityReport;
}

export function getLatestActivityReport(): MondayActivityReport {
  return mockActivityReport;
}
