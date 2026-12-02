import { MondayUserActivity, ReferralChartData, DailyReferralData } from '@/types/monday-activity';

// Fetch with timeout and retry
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  retries = 3,
  timeoutMs = 30000
): Promise<Response> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('retry-after') || '5', 10);
        console.warn(`[Monday API] Rate limited. Waiting ${retryAfter}s (attempt ${attempt}/${retries})`);
        await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
        continue;
      }

      if (response.ok) {
        const cloned = response.clone();
        const data = await cloned.json();
        if (data.errors?.some((e: any) => e.message?.includes('complexity'))) {
          console.warn(`[Monday API] Complexity limit. Waiting 10s (attempt ${attempt}/${retries})`);
          await new Promise(resolve => setTimeout(resolve, 10000));
          continue;
        }
      }

      return response;
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.warn(`[Monday API] Timeout after ${timeoutMs}ms (attempt ${attempt}/${retries})`);
      } else {
        console.warn(`[Monday API] Failed (attempt ${attempt}/${retries}):`, error.message);
      }

      if (attempt === retries) {
        throw new Error(`Monday.com API failed after ${retries} attempts: ${error.message}`);
      }

      const backoff = Math.pow(2, attempt) * 1000;
      await new Promise(resolve => setTimeout(resolve, backoff));
    }
  }

  throw new Error('Monday.com API request failed after all retries');
}

export class MondayActivityAPI {
  private apiKey: string;
  private apiUrl = 'https://api.monday.com/v2';

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private getHeaders() {
    return {
      'Content-Type': 'application/json',
      'Authorization': this.apiKey,
      'API-Version': '2024-01'
    };
  }

  /**
   * Quick check: get the board's total item count (1 fast API call)
   */
  async getBoardItemsCount(boardId: string): Promise<number> {
    const query = `query { boards(ids: [${boardId}]) { items_count } }`;

    const response = await fetchWithRetry(this.apiUrl, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ query }),
    }, 2, 10000);

    if (!response.ok) {
      throw new Error(`Monday.com API error: ${response.status}`);
    }

    const data = await response.json();
    if (data.errors) {
      throw new Error(`Monday.com GraphQL error: ${data.errors[0]?.message}`);
    }

    return data.data?.boards?.[0]?.items_count || 0;
  }

  /**
   * Fetch user activity data from Monday.com (single fast call)
   */
  async fetchUserActivity(): Promise<MondayUserActivity[]> {
    const query = `
      query {
        users {
          id
          name
          email
          last_activity
          created_at
        }
      }
    `;

    const response = await fetchWithRetry(this.apiUrl, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      throw new Error(`Monday.com API error: ${response.status}`);
    }

    const data = await response.json();

    if (data.errors) {
      throw new Error(`Monday.com GraphQL error: ${data.errors[0]?.message}`);
    }

    const users = data.data?.users || [];

    return users.map((user: any) => {
      const lastActive = user.last_activity ? new Date(user.last_activity) : null;
      const daysSince = lastActive
        ? Math.floor((Date.now() - lastActive.getTime()) / (1000 * 60 * 60 * 24))
        : null;

      return {
        name: user.name,
        email: user.email,
        lastActiveDate: lastActive ? lastActive.toLocaleDateString('en-US') : null,
        daysSinceActive: daysSince,
        isNewUser: false
      };
    });
  }

  /**
   * Fetch referral data from Monday.com boards (slow - paginated)
   * Only fetches the 3 columns we need
   */
  async fetchReferralData(boardId: string): Promise<{
    topReferralSources: ReferralChartData[];
    topRefersThisMonth: ReferralChartData[];
    topRefersThisWeek: ReferralChartData[];
    topRefersYesterday: ReferralChartData[];
    newReferralsByDate: DailyReferralData[];
    totalReferralsCount: number;
  }> {
    try {
      let allItems: any[] = [];
      let cursor: string | null = null;
      let hasMore = true;
      let pageCount = 0;

      const REFERRAL_SOURCE_COL = 'board_relation_mksdk142';
      const DATE_ADDED_COL = 'pulse_log_mksd383d';
      const CASE_TYPE_COL = 'color_mksdbcsz';

      while (hasMore) {
        pageCount++;

        const query = cursor
          ? `query {
              next_items_page(limit: 500, cursor: "${cursor}") {
                cursor
                items {
                  id
                  name
                  created_at
                  column_values(ids: ["${REFERRAL_SOURCE_COL}", "${DATE_ADDED_COL}", "${CASE_TYPE_COL}"]) {
                    id
                    text
                    value
                    type
                    ... on BoardRelationValue {
                      linked_item_ids
                      display_value
                    }
                  }
                }
              }
            }`
          : `query {
              boards(ids: [${boardId}]) {
                items_page(limit: 500) {
                  cursor
                  items {
                    id
                    name
                    created_at
                    column_values(ids: ["${REFERRAL_SOURCE_COL}", "${DATE_ADDED_COL}", "${CASE_TYPE_COL}"]) {
                      id
                      text
                      value
                      type
                      ... on BoardRelationValue {
                        linked_item_ids
                        display_value
                      }
                    }
                  }
                }
              }
            }`;

        const response = await fetchWithRetry(this.apiUrl, {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({ query }),
        });

        if (!response.ok) {
          throw new Error(`Monday.com API error: ${response.status}`);
        }

        const data = await response.json();

        if (data.errors) {
          throw new Error(`Monday.com GraphQL error: ${data.errors[0]?.message}`);
        }

        let itemsPage;
        if (cursor) {
          itemsPage = data.data?.next_items_page;
        } else {
          itemsPage = data.data?.boards?.[0]?.items_page;
        }

        const items = itemsPage?.items || [];
        allItems = allItems.concat(items);
        cursor = itemsPage?.cursor || null;
        hasMore = items.length === 500 && cursor !== null;

        console.log(`[Monday API] Page ${pageCount}: fetched ${items.length} items (total: ${allItems.length})`);
      }

      return this.processReferralData(allItems);
    } catch (error) {
      console.error('[Monday API] Error fetching referral data:', error);
      throw error;
    }
  }

  /**
   * Process raw Monday.com items into referral statistics
   */
  private processReferralData(items: any[]): {
    topReferralSources: ReferralChartData[];
    topRefersThisMonth: ReferralChartData[];
    topRefersThisWeek: ReferralChartData[];
    topRefersYesterday: ReferralChartData[];
    newReferralsByDate: DailyReferralData[];
    totalReferralsCount: number;
  } {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const referralCounts: Record<string, { mvapi: number; workcomp: number }> = {};
    const monthCounts: Record<string, { mvapi: number; workcomp: number }> = {};
    const weekCounts: Record<string, { mvapi: number; workcomp: number }> = {};
    const yesterdayCounts: Record<string, { mvapi: number; workcomp: number }> = {};
    const dateCounts: Record<string, number> = {};

    const REFERRAL_SOURCE_COL = 'board_relation_mksdk142';
    const DATE_ADDED_COL = 'pulse_log_mksd383d';
    const CASE_TYPE_COL = 'color_mksdbcsz';

    items.forEach(item => {
      const dateAddedCol = item.column_values.find((col: any) => col.id === DATE_ADDED_COL);
      let itemDate: Date;

      if (dateAddedCol?.text) {
        itemDate = new Date(dateAddedCol.text);
      } else if (dateAddedCol?.value) {
        try {
          const parsed = JSON.parse(dateAddedCol.value);
          itemDate = parsed?.date ? new Date(parsed.date) : new Date(item.created_at);
        } catch {
          itemDate = new Date(item.created_at);
        }
      } else {
        itemDate = new Date(item.created_at);
      }

      const referralSourceCol = item.column_values.find((col: any) => col.id === REFERRAL_SOURCE_COL);
      const caseTypeCol = item.column_values.find((col: any) => col.id === CASE_TYPE_COL);

      let referralSource = '';

      if (referralSourceCol) {
        if (referralSourceCol.display_value) {
          referralSource = referralSourceCol.display_value;
        } else if (referralSourceCol.text && referralSourceCol.text !== 'null') {
          referralSource = referralSourceCol.text;
        }
      }

      if (!referralSource || referralSource === 'null') {
        referralSource = 'Unknown';
      }

      const caseType = caseTypeCol?.text?.toLowerCase() || '';
      const isMVAPI = !caseType.includes('workcomp') && !caseType.includes('work comp');

      if (!referralCounts[referralSource]) referralCounts[referralSource] = { mvapi: 0, workcomp: 0 };
      if (!monthCounts[referralSource]) monthCounts[referralSource] = { mvapi: 0, workcomp: 0 };
      if (!weekCounts[referralSource]) weekCounts[referralSource] = { mvapi: 0, workcomp: 0 };
      if (!yesterdayCounts[referralSource]) yesterdayCounts[referralSource] = { mvapi: 0, workcomp: 0 };

      if (isMVAPI) {
        referralCounts[referralSource].mvapi++;
        if (itemDate >= monthAgo) monthCounts[referralSource].mvapi++;
        if (itemDate >= weekAgo) weekCounts[referralSource].mvapi++;
        if (itemDate >= yesterday && itemDate < now) yesterdayCounts[referralSource].mvapi++;
      } else {
        referralCounts[referralSource].workcomp++;
        if (itemDate >= monthAgo) monthCounts[referralSource].workcomp++;
        if (itemDate >= weekAgo) weekCounts[referralSource].workcomp++;
        if (itemDate >= yesterday && itemDate < now) yesterdayCounts[referralSource].workcomp++;
      }

      const dateKey = itemDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dateCounts[dateKey] = (dateCounts[dateKey] || 0) + 1;
    });

    const toChartData = (counts: Record<string, { mvapi: number; workcomp: number }>, limit = 10): ReferralChartData[] => {
      return Object.entries(counts)
        .map(([name, { mvapi, workcomp }]) => ({
          name,
          mvapi,
          workcomp,
          total: mvapi + workcomp
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, limit);
    };

    const newReferralsByDate = Object.entries(dateCounts)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-30);

    return {
      topReferralSources: toChartData(referralCounts, 10),
      topRefersThisMonth: toChartData(monthCounts, 10),
      topRefersThisWeek: toChartData(weekCounts, 10),
      topRefersYesterday: toChartData(yesterdayCounts, 10),
      newReferralsByDate,
      totalReferralsCount: items.length
    };
  }

  /**
   * Get complete activity report data
   */
  async getActivityReport(boardId: string) {
    const [userActivity, referralData] = await Promise.all([
      this.fetchUserActivity(),
      this.fetchReferralData(boardId)
    ]);

    return {
      userActivities: userActivity,
      ...referralData
    };
  }
}

export function getMondayActivityAPI(): MondayActivityAPI {
  const apiKey = process.env.MONDAY_API_KEY;

  if (!apiKey) {
    throw new Error('MONDAY_API_KEY not configured');
  }

  return new MondayActivityAPI(apiKey);
}
