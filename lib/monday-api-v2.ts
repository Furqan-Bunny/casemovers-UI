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
    display_value?: string;
  }>;
}

export class MondayAPIv2 {
  private apiKey: string;
  private boardId: string;
  private attorneyBoardId?: string;
  private apiUrl = 'https://api.monday.com/v2';

  constructor(apiKey: string, boardId: string, attorneyBoardId?: string) {
    this.apiKey = apiKey;
    this.boardId = boardId;
    this.attorneyBoardId = attorneyBoardId || process.env.MONDAY_ATTORNEY_BOARD_ID;
  }

  async fetchAllCases(): Promise<MondayCase[]> {
    // This method is not used anymore as filtering happens on the server
    // Keeping it for backward compatibility
    return [];
  }
  
  async fetchCasesForAttorney(attorneyEmail: string): Promise<MondayCase[]> {
    try {
      const response = await fetch(`/api/monday/cases?attorneyEmail=${encodeURIComponent(attorneyEmail)}`);
      
      if (!response.ok) {
        let errorMessage = `Failed to fetch cases: ${response.status}`;
        try {
          const error = await response.json();
          errorMessage = error.error || errorMessage;
        } catch (e) {
          // If response is not JSON
        }
        throw new Error(errorMessage);
      }
      
      const data = await response.json();
      return data.cases || [];
    } catch (error) {
      throw error;
    }
  }

  filterCasesByAttorneyEmail(cases: MondayCase[], attorneyEmail: string): MondayCase[] {
    if (!attorneyEmail) return [];
    
    return cases.filter(caseItem => {
      // Find the Mirror column - this should contain the attorney email from the linked Attorney Contact
      const mirrorColumn = caseItem.column_values.find(
        col => col.id === 'lookup_mktbne6v'
      );
      
      // Check display_value for Mirror columns (this contains the mirrored email)
      if (mirrorColumn?.display_value) {
        return mirrorColumn.display_value.toLowerCase().includes(attorneyEmail.toLowerCase());
      }
      
      // Also check text field as fallback for mirror column
      if (mirrorColumn?.text) {
        return mirrorColumn.text.toLowerCase().includes(attorneyEmail.toLowerCase());
      }
      
      // Do NOT check patient email column or any other columns
      // Only cases with attorney email in the mirror column should be shown
      return false;
    });
  }


  transformCaseData(mondayCase: MondayCase) {
    const getColumnValue = (columnId: string) => {
      const column = mondayCase.column_values.find(col => col.id === columnId);
      return column?.text || column?.value || '';
    };

    return {
      id: mondayCase.id,
      name: mondayCase.name,
      status: mondayCase.group?.title || 'Unknown',
      group: mondayCase.group?.title || 'Unknown',
      pulse_id_mksmg70b: getColumnValue('pulse_id_mksmg70b'),
      person: [], // We'll need a separate query for person details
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
      board_relation_mkt1drn2: [],
      priority: 'Medium' as 'High' | 'Medium' | 'Low',
      syncStatus: 'synced' as const,
    };
  }

  async createCase(caseData: {
    name: string;
    dob: string;
    doi: string;
    referralType: string;
    phone: string;
    address: string;
    attorneyEmail: string;
    patientEmail?: string;
  }): Promise<string> {
    try {
      const response = await fetch('/api/monday/cases/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(caseData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || `Failed to create case: ${response.status}`);
      }

      const data = await response.json();
      return data.id || '';
    } catch (error) {
      throw error;
    }
  }
}