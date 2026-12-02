interface MondayCase {
  id: string;
  name: string;
  group: {
    id: string;
    title: string;
  };
  column_values: Array<{
    id: string;
    text?: string;
    value?: string;
    linked_items?: Array<{
      id: string;
      name: string;
      column_values?: Array<{
        id: string;
        text?: string;
        value?: string;
      }>;
    }>;
  }>;
}

interface MondayResponse {
  data: {
    boards: Array<{
      items_page: {
        items: MondayCase[];
      };
    }>;
  };
}

export class MondayAPI {
  private apiKey: string;
  private boardId: string;
  private apiUrl = 'https://api.monday.com/v2';

  constructor(apiKey: string, boardId: string) {
    this.apiKey = apiKey;
    this.boardId = boardId;
  }

  async fetchCasesForAttorney(attorneyEmail: string): Promise<MondayCase[]> {
    const query = `
      query GetCasesWithAttorneyDetails {
        boards(ids: [${this.boardId}]) {
          items_page(limit: 50) {
            items {
              id
              name
              group {
                id
                title
              }
              column_values(ids: ["lookup_mktbne6v", "board_relation_mktb1v1m", "person", "date_mksd1w4r", "date_mksdtyd8", "email_mksvmc5x", "phone_mksmjt87", "text_mksdstkq", "pulse_id_mksmg70b", "text_mksd272z", "numeric_mkt375jm", "pulse_updated_mksdm74b"]) {
                id
                text
                value
                ... on MirrorValue {
                  text
                }
              }
            }
          }
        }
      }
    `;

    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': this.apiKey,
          'API-Version': '2024-01'
        },
        body: JSON.stringify({ query }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Monday.com API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      if (data.errors) {
        throw new Error(`Monday.com GraphQL error: ${data.errors[0]?.message || 'Unknown error'}`);
      }
      
      const allCases = data.data?.boards?.[0]?.items_page?.items || [];

      // Filter cases by attorney email
      const filteredCases = allCases.filter(caseItem => {
        // Find the Mirror column that contains attorney email
        const mirrorColumn = caseItem.column_values.find(
          col => col.id === 'lookup_mktbne6v'
        );

        // Check if the mirror column's text value matches the attorney email
        if (mirrorColumn?.text) {
          return mirrorColumn.text.toLowerCase().includes(attorneyEmail.toLowerCase());
        }

        // Check email column directly
        const emailColumn = caseItem.column_values.find(
          col => col.id === 'email_mksvmc5x'
        );
        
        if (emailColumn?.text) {
          return emailColumn.text.toLowerCase().includes(attorneyEmail.toLowerCase());
        }

        // Also check if any column contains the attorney email
        return caseItem.column_values.some(col => {
          const value = col.text || col.value || '';
          return value.toLowerCase().includes(attorneyEmail.toLowerCase());
        });
      });

      return filteredCases;
    } catch (error) {
      throw error;
    }
  }

  // Transform Monday.com case data to match our UI format
  transformCaseData(mondayCase: MondayCase) {
    const getColumnValue = (columnId: string) => {
      const column = mondayCase.column_values.find(col => col.id === columnId);
      return column?.text || column?.value || '';
    };

    const getLinkedItems = (columnId: string) => {
      const column = mondayCase.column_values.find(col => col.id === columnId);
      return column?.linked_items?.map(item => item.name) || [];
    };

    return {
      id: mondayCase.id,
      name: mondayCase.name,
      group: mondayCase.group,
      pulse_id_mksmg70b: getColumnValue('pulse_id_mksmg70b'),
      person: getLinkedItems('person'),
      date_mksdtyd8: getColumnValue('date_mksdtyd8'),
      date_mksmjjpz: getColumnValue('date_mksmjjpz'),
      text_mksdstkq: getColumnValue('text_mksdstkq'),
      date_mksd1w4r: getColumnValue('date_mksd1w4r'),
      board_relation_mksdk142: getColumnValue('board_relation_mksdk142'),
      board_relation_mktbzv5y: getColumnValue('board_relation_mktbzv5y'),
      board_relation_mktb1v1m: getColumnValue('board_relation_mktb1v1m'),
      board_relation_mktbeeq7: getColumnValue('board_relation_mktbeeq7'),
      email_mksvmc5x: getColumnValue('email_mksvmc5x'),
      phone_mksmjt87: getColumnValue('phone_mksmjt87'),
      text_mksd272z: getColumnValue('text_mksd272z'),
      color_mksdbcsz: getColumnValue('color_mksdbcsz'),
      color_mkspvhy3: getColumnValue('color_mkspvhy3'),
      board_relation_mksmb7fm: getColumnValue('board_relation_mksmb7fm'),
      color_mkt3py0r: getColumnValue('color_mkt3py0r'),
      numeric_mkt375jm: parseFloat(getColumnValue('numeric_mkt375jm')) || 0,
      numeric_mksmdwtb: parseInt(getColumnValue('numeric_mksmdwtb')) || 0,
      file_mks2st7s: parseInt(getColumnValue('file_mks2st7s')) || 0,
      pulse_updated_mksdm74b: getColumnValue('pulse_updated_mksdm74b'),
      pulse_log_mksd383d: getColumnValue('pulse_log_mksd383d'),
      date_mkt356p0: getColumnValue('date_mkt356p0'),
      color_mkszgmyq: getColumnValue('color_mkszgmyq'),
      text_mkt1qcn7: getColumnValue('text_mkt1qcn7'),
      board_relation_mkt1drn2: getLinkedItems('board_relation_mkt1drn2'),
      // Additional UI fields
      priority: 'Medium', // You might want to determine this from Monday.com data
      syncStatus: 'synced' as const,
    };
  }
}