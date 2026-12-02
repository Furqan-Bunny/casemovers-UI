// Case Submission Types - For storing case submissions in Firestore
// This supports multiple stakeholder types (attorney, provider, etc.)

import { Timestamp } from 'firebase-admin/firestore';

// Referral types as defined in Monday.com board
export type ReferralType =
  | 'MVA/PI'           // Motor Vehicle Accident / Personal Injury
  | 'MVA'              // Motor Vehicle Accident only
  | 'PI'               // Personal Injury only
  | 'Workcomp'         // Workers Compensation
  | 'WC';              // Workers Compensation (short)

// Phone region/country codes
export interface PhoneRegion {
  code: string;        // e.g., "+1"
  country: string;     // e.g., "US"
  label: string;       // e.g., "United States (+1)"
}

// Common phone regions
export const PHONE_REGIONS: PhoneRegion[] = [
  { code: '+1', country: 'US', label: 'United States (+1)' },
  { code: '+1', country: 'CA', label: 'Canada (+1)' },
  { code: '+44', country: 'GB', label: 'United Kingdom (+44)' },
  { code: '+92', country: 'PK', label: 'Pakistan (+92)' },
  { code: '+91', country: 'IN', label: 'India (+91)' },
  { code: '+52', country: 'MX', label: 'Mexico (+52)' },
];

// Referral type options for dropdown (must match Monday.com status labels exactly)
export const REFERRAL_TYPE_OPTIONS: { value: ReferralType; label: string }[] = [
  { value: 'MVA/PI', label: 'MVA/PI (Motor Vehicle Accident / Personal Injury)' },
  { value: 'MVA', label: 'MVA (Motor Vehicle Accident)' },
  { value: 'PI', label: 'PI (Personal Injury)' },
  { value: 'Workcomp', label: 'Workcomp (Workers Compensation)' },
  { value: 'WC', label: 'WC (Workers Compensation)' },
];

// Stakeholder types who can submit cases
export type SubmitterType = 'attorney' | 'provider' | 'non-provider' | 'company_admin' | 'medical_practice';

// Case submission status
export type CaseSubmissionStatus =
  | 'pending'          // Submitted, waiting to sync to Monday
  | 'synced'           // Successfully created in Monday.com
  | 'failed'           // Failed to sync to Monday.com
  | 'retry_pending';   // Will retry sync

// Form data for case submission
export interface CaseSubmissionFormData {
  // Patient information
  patientName: string;
  dateOfBirth: string;        // ISO date string YYYY-MM-DD
  dateOfInjury: string;       // ISO date string YYYY-MM-DD
  referralType: string;       // Dynamic - fetched from Monday.com board

  // Contact information
  phoneRegion: string;        // Country code like "+1"
  phoneNumber: string;        // Phone number without country code
  address: string;            // Full address
  patientEmail?: string;      // Optional patient email
}

// Full case submission document in Firestore
export interface CaseSubmission {
  // Document ID (auto-generated)
  id?: string;

  // Client/Practice this case belongs to
  clientId: string;
  clientName: string;

  // Submitter information
  submitterId: string;        // User ID of submitter
  submitterEmail: string;     // Email of submitter
  submitterType: SubmitterType;
  submitterName?: string;     // Optional name

  // Patient/Case information
  patientName: string;
  dateOfBirth: Timestamp | string;
  dateOfInjury: Timestamp | string;
  referralType: string;         // Dynamic - depends on client's Monday.com board

  // Contact
  phone: string;              // Full phone with country code
  phoneRegion: string;        // Country code
  phoneNumber: string;        // Number without code
  address: string;
  patientEmail?: string;

  // Monday.com sync status
  status: CaseSubmissionStatus;
  mondayItemId?: string;      // ID of created item in Monday
  mondayBoardId?: string;     // Board ID where item was created
  mondayError?: string;       // Error message if sync failed
  syncAttempts: number;       // Number of sync attempts
  lastSyncAttempt?: Timestamp;

  // Timestamps
  createdAt: Timestamp;
  updatedAt: Timestamp;
  syncedAt?: Timestamp;       // When successfully synced to Monday
}

// API request body for case submission
export interface CaseSubmissionRequest {
  clientId: string;
  patientName: string;
  dateOfBirth: string;
  dateOfInjury: string;
  referralType: string;       // Dynamic - from Monday.com board
  phoneRegion: string;
  phoneNumber: string;
  address: string;
  patientEmail?: string;
}

// API response for case submission
export interface CaseSubmissionResponse {
  success: boolean;
  submissionId: string;
  mondayItemId?: string;
  message: string;
  error?: string;
}

// Monday.com column mappings for case-management board
export const MONDAY_CASE_COLUMNS = {
  name: 'name',                           // Patient name (item name)
  dateOfBirth: 'date_mksdtyd8',           // DOB column
  dateOfInjury: 'date_mksd1w4r',          // DOI column
  referralType: 'color_mksdbcsz',         // Referral type status column
  address: 'text_mksd272z',               // Address text column
  phone: 'phone_mksmjt87',                // Phone column
  email: 'email_mksvmc5x',                // Email column
  attorneyLink: 'board_relation_mktb1v1m', // Link to Attorney Contact board
};
