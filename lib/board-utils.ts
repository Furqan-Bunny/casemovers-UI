/**
 * Utility functions for Monday.com board operations
 */

/**
 * Convert board name to URL-friendly slug
 * @param boardName - The name of the board
 * @returns URL-friendly slug
 *
 * @example
 * generateBoardSlug("Case Management") // "case-management"
 * generateBoardSlug("Appointments & Scheduling") // "appointments-scheduling"
 * generateBoardSlug("Patient Records (2024)") // "patient-records-2024"
 */
export function generateBoardSlug(boardName: string): string {
  return boardName
    .toLowerCase()
    .trim()
    // Replace spaces and special characters with hyphens
    .replace(/[\s&()[\]{}]+/g, '-')
    // Remove any remaining special characters except hyphens
    .replace(/[^a-z0-9-]/g, '')
    // Remove multiple consecutive hyphens
    .replace(/-+/g, '-')
    // Remove leading/trailing hyphens
    .replace(/^-|-$/g, '');
}

/**
 * Get board display name from database board object
 */
export function getBoardDisplayName(board: any): string {
  return board.boardName || board.name || 'Untitled Board';
}

/**
 * Get board type icon and color based on board purpose/type
 */
export function getBoardTypeInfo(boardType: string) {
  const types: Record<string, { color: string; icon: string }> = {
    cases: { color: 'blue', icon: 'Briefcase' },
    appointments: { color: 'green', icon: 'Calendar' },
    scheduling: { color: 'purple', icon: 'Clock' },
    contacts: { color: 'orange', icon: 'Users' },
    companies: { color: 'indigo', icon: 'Building2' },
    locations: { color: 'red', icon: 'MapPin' },
    orders: { color: 'yellow', icon: 'ClipboardList' },
    depositions: { color: 'pink', icon: 'Gavel' },
    documents: { color: 'gray', icon: 'FileText' },
    custom: { color: 'slate', icon: 'Settings' }
  };

  return types[boardType] || types.custom;
}
