// Define all Monday.com columns with their types and display settings
export interface MondayColumn {
  id: string;
  title: string;
  type: string;
  visible: boolean;
  width?: string;
}

export const mondayColumns: MondayColumn[] = [
  { id: 'name', title: 'Name', type: 'name', visible: true },
  { id: 'person', title: 'Person', type: 'people', visible: true },
  { id: 'status', title: 'Status', type: 'status', visible: true },
  { id: 'date_mksd1w4r', title: 'DOI', type: 'date', visible: true },
  { id: 'date_mksdtyd8', title: 'DOB', type: 'date', visible: true },
  { id: 'pulse_id_mksmg70b', title: 'CaseID', type: 'item_id', visible: true },
  { id: 'email_mksvmc5x', title: 'Patient Email', type: 'email', visible: true },
  { id: 'phone_mksmjt87', title: 'Patient Phone #', type: 'phone', visible: true },
  { id: 'text_mksd272z', title: 'Address', type: 'text', visible: false },
  { id: 'text_mksdstkq', title: 'ChartID', type: 'text', visible: false },
  { id: 'date_mksmjjpz', title: 'Requested Scheduling Time', type: 'date', visible: false },
  { id: 'board_relation_mksdk142', title: 'Referral Source Directory', type: 'board_relation', visible: true },
  { id: 'color_mksdbcsz', title: 'Referral Type', type: 'status', visible: true },
  { id: 'color_mkspvhy3', title: 'Conversion Lost Reason', type: 'status', visible: false },
  { id: 'board_relation_mksmb7fm', title: 'Location Directory', type: 'board_relation', visible: false },
  { id: 'color_mkt3py0r', title: 'Policy Limits Status', type: 'status', visible: false },
  { id: 'numeric_mkt375jm', title: 'Policy Limits', type: 'numbers', visible: true },
  { id: 'numeric_mksmdwtb', title: 'Appointment Count', type: 'numbers', visible: true },
  { id: 'file_mks2st7s', title: 'Files', type: 'file', visible: true },
  { id: 'pulse_updated_mksdm74b', title: 'Last updated', type: 'last_updated', visible: true },
  { id: 'pulse_log_mksd383d', title: 'Creation log', type: 'creation_log', visible: false },
  { id: 'date_mkt356p0', title: 'Date Added', type: 'date', visible: false },
  { id: 'color_mkszgmyq', title: 'Imported Date', type: 'status', visible: false },
  { id: 'text_mkt1qcn7', title: 'Gmail-ThreadID', type: 'text', visible: false },
  { id: 'board_relation_mkt1drn2', title: 'Appointments', type: 'board_relation', visible: false },
  { id: 'subtasks_mksdmave', title: 'Subitems', type: 'subtasks', visible: false },
  { id: 'lookup_mkt8webn', title: 'Subitems Mirror', type: 'mirror', visible: false },
  { id: 'lookup_mkt8mdqp', title: 'Appointments Mirror', type: 'mirror', visible: false },
  { id: 'lookup_mkt8gw2', title: 'Procedures', type: 'mirror', visible: false },
  { id: 'formula_mkt88rkg', title: 'Formula 1', type: 'formula', visible: false },
  { id: 'formula_mkt1x0w3', title: 'Formula', type: 'formula', visible: false },
  { id: 'button_mksecdvp', title: 'Schedule', type: 'button', visible: false },
  { id: 'button_mkseh3qj', title: 'Add Appt', type: 'button', visible: false },
  { id: 'button_mksez5bz', title: 'Add Order/Procedure', type: 'button', visible: false },
];

// Mock data for all columns
export interface CaseData {
  id: string;
  name: string;
  person: string[];
  status: string;
  group: string; // Maps to status groups
  date_mksd1w4r: string | null; // DOI
  date_mksdtyd8: string | null; // DOB
  pulse_id_mksmg70b: string; // CaseID
  email_mksvmc5x: string;
  phone_mksmjt87: string;
  text_mksd272z: string; // Address
  text_mksdstkq: string; // ChartID
  date_mksmjjpz: string | null; // Requested Scheduling Time
  board_relation_mksdk142: string; // Referral Source
  color_mksdbcsz: string; // Referral Type
  color_mkspvhy3: string | null; // Conversion Lost Reason
  board_relation_mksmb7fm: string; // Location
  color_mkt3py0r: string; // Policy Limits Status
  numeric_mkt375jm: number; // Policy Limits amount
  numeric_mksmdwtb: number; // Appointment Count
  file_mks2st7s: number; // Files count
  pulse_updated_mksdm74b: string; // Last updated
  pulse_log_mksd383d: string; // Creation log
  date_mkt356p0: string | null; // Date Added
  color_mkszgmyq: string | null; // Imported Date
  text_mkt1qcn7: string | null; // Gmail-ThreadID
  board_relation_mkt1drn2: string[]; // Appointments
  // Additional fields for UI
  priority: 'High' | 'Medium' | 'Low';
  syncStatus: 'synced' | 'pending' | 'discrepancy';
}