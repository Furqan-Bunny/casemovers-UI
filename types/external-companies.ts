/**
 * External Companies - Database Schema Types
 * These types define the structure for company-based external user management
 */

// External Company Schema (Firestore: externalCompanies collection)
export interface ExternalCompany {
  // Document ID (auto-generated)
  id?: string;

  // Company Identifiers
  companyId: string; // EXTCO-timestamp-hash
  clientId: string; // Medical practice ID (FK to clients collection) — first client for backward compat
  clients?: Array<{ clientId: string; clientName: string; assignedAt: Date }>; // Multi-client support

  // Company Information
  companyName: string;
  companyDomain: string; // e.g., "windycity.com"
  companyType: 'law_firm' | 'insurance' | 'medical_group' | 'other';

  // Company Admin Information
  adminName: string;
  adminEmail: string;
  adminUserId: string | null; // Firebase Auth UID (null until admin accepts invitation)

  // Status & Settings
  status: 'pending' | 'active' | 'suspended' | 'revoked';
  accessLevel: 'company_wide' | 'user_specific' | 'team_based'; // For Phase 2

  // Invitation & Security
  invitationToken: string;
  tokenExpiresAt: Date;
  temporaryPassword: string; // Deleted after first login
  mustChangePassword: boolean;

  // Audit Fields
  invitedBy: string; // Medical practice admin email
  invitedByUserId: string;
  createdAt: Date;
  updatedAt: Date;
  activatedAt: Date | null;
  suspendedAt: Date | null;
  suspendedBy: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;

  // Statistics
  totalUsers: number;
  activeUsers: number;
  lastActivityAt: Date | null;

  // Email tracking
  emailSentAt: Date | null;
}

// Updated External User Schema (Add new fields to existing externalUsers collection)
export interface ExternalUserUpdate {
  // New fields to add to existing externalUsers
  companyId?: string | null; // FK to externalCompanies (null for legacy users)
  companyName?: string | null; // Denormalized for quick access
  isCompanyAdmin?: boolean; // Is this user the company admin?

  // Phase 2 fields (optional for now)
  teamId?: string | null;
  teamName?: string | null;
}

// Complete External User (with company fields)
export interface ExternalUser {
  // Existing fields
  id?: string;
  userId: string;
  externalUserId: string;
  clientId: string;
  name: string;
  email: string;
  role: 'provider' | 'non-provider';
  status: 'pending' | 'active' | 'revoked';
  temporaryPassword?: string;
  invitationToken: string;
  tokenExpiresAt: Date;
  mustChangePassword: boolean;
  invitedBy: string;
  invitedByUserId: string;
  emailSentAt: Date | null;
  firstLoginAt: Date | null;
  lastAccessAt: Date | null;
  documentsAccessed: number;
  loginCount: number;
  createdAt: Date;
  updatedAt: Date;
  revokedAt: Date | null;
  revokedBy: string | null;
  restoredAt: Date | null;
  restoredBy: string | null;

  // New company fields
  companyId?: string | null;
  companyName?: string | null;
  isCompanyAdmin?: boolean;
  clients?: Array<{ clientId: string; clientName: string; assignedAt: Date }>; // Multi-client support
  teamId?: string | null;
  teamName?: string | null;
}

// External Company Activity Logs (Firestore: externalCompanyLogs collection)
export interface ExternalCompanyLog {
  id?: string;
  logId: string; // LOG-timestamp-hash
  companyId: string; // FK to externalCompanies
  clientId: string; // FK to clients

  // Action details
  action: string; // 'company_invited', 'admin_activated', 'user_added', 'access_granted', etc.
  description: string;

  // Who performed the action
  performedBy: string; // Email
  performedByUserId: string;

  // Affected entities
  affectedUserId?: string | null;
  affectedUserEmail?: string | null;

  // Additional data
  metadata: Record<string, any>;

  // Request info
  ipAddress: string;
  userAgent: string;

  // Timestamp
  timestamp: Date;
}

// API Request/Response Types

export interface InviteCompanyRequest {
  companyName: string;
  companyDomain: string;
  companyType: 'law_firm' | 'insurance' | 'medical_group' | 'other';
  adminName: string;
  adminEmail: string;
  accessLevel?: 'company_wide'; // Default for now
}

export interface InviteCompanyResponse {
  success: boolean;
  message?: string;
  error?: string;
  company?: {
    companyId: string;
    companyName: string;
    adminEmail: string;
    status: string;
  };
  emailSent?: boolean;
}

export interface ListCompaniesResponse {
  success: boolean;
  companies: Array<{
    id: string;
    companyId: string;
    companyName: string;
    companyDomain: string;
    companyType: string;
    adminName: string;
    adminEmail: string;
    status: string;
    totalUsers: number;
    activeUsers: number;
    createdAt: Date;
    lastActivityAt: Date | null;
  }>;
  error?: string;
}

export interface CompanyDetailsResponse {
  success: boolean;
  company?: {
    id: string;
    companyId: string;
    companyName: string;
    companyDomain: string;
    companyType: string;
    adminName: string;
    adminEmail: string;
    adminUserId: string | null;
    status: string;
    totalUsers: number;
    activeUsers: number;
    createdAt: Date;
    activatedAt: Date | null;
    lastActivityAt: Date | null;
    invitedBy: string;
    users: ExternalUser[];
  };
  error?: string;
}

export interface AddUserToCompanyRequest {
  name: string;
  email: string;
  role: 'provider' | 'non-provider';
}

export interface AddUserToCompanyResponse {
  success: boolean;
  message?: string;
  error?: string;
  user?: {
    externalUserId: string;
    email: string;
    status: string;
  };
  emailSent?: boolean;
}

// Helper Types
export type CompanyStatus = 'pending' | 'active' | 'suspended' | 'revoked';
export type CompanyType = 'law_firm' | 'insurance' | 'medical_group' | 'other';
export type AccessLevel = 'company_wide' | 'user_specific' | 'team_based';
export type CompanyAction =
  | 'company_invited'
  | 'admin_activated'
  | 'user_added'
  | 'user_revoked'
  | 'user_restored'
  | 'company_suspended'
  | 'company_activated'
  | 'company_revoked';
