import { adminDb } from './firebase-admin';
import { randomBytes } from 'crypto';
import { encryptApiKey, decryptApiKey } from '@/lib/decrypt-api-key';

export interface IntakeToken {
  token: string;
  clientId: string;
  mondayItemId: string;
  mondayBoardId: string;
  patientName: string;
  patientPhone: string;
  attorneyName: string;
  status: 'pending' | 'completed' | 'expired';
  createdAt: Date;
  expiresAt: Date;
  completedAt: Date | null;
  formData: object | null;
  smsSentAt?: Date;
  smsSid?: string;
}

export interface CreateIntakeTokenParams {
  clientId: string;
  mondayItemId: string;
  mondayBoardId: string;
  patientName: string;
  patientPhone: string;
  attorneyName: string;
}

/**
 * Generate a secure random token for patient intake
 */
export function generateIntakeToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Create an intake token and store in Firestore
 * Token expires in 30 days
 */
export async function createIntakeToken(
  params: CreateIntakeTokenParams
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    const token = generateIntakeToken();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    // Encrypt PHI fields before storing
    const tokenData: IntakeToken = {
      token,
      clientId: params.clientId,
      mondayItemId: params.mondayItemId,
      mondayBoardId: params.mondayBoardId,
      patientName: encryptApiKey(params.patientName),
      patientPhone: encryptApiKey(params.patientPhone),
      attorneyName: encryptApiKey(params.attorneyName),
      status: 'pending',
      createdAt: new Date(),
      expiresAt,
      completedAt: null,
      formData: null,
    };

    await adminDb.collection('intakeTokens').doc(token).set(tokenData);

    return { success: true, token };
  } catch (error: any) {
    console.error('Error creating intake token:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Verify if an intake token is valid and return token data
 */
export async function verifyIntakeToken(
  token: string
): Promise<{ success: boolean; data?: IntakeToken; error?: string; errorType?: string }> {
  try {
    const tokenDoc = await adminDb.collection('intakeTokens').doc(token).get();

    if (!tokenDoc.exists) {
      return { success: false, error: 'This link is not valid.', errorType: 'invalid' };
    }

    const tokenData = tokenDoc.data() as IntakeToken;

    // Check if already completed
    if (tokenData.status === 'completed') {
      return { success: false, error: 'This intake form has already been submitted.', errorType: 'completed' };
    }

    // Check if expired
    const now = new Date();
    const expiresAt = tokenData.expiresAt instanceof Date
      ? tokenData.expiresAt
      : (tokenData.expiresAt as any).toDate();

    if (now > expiresAt) {
      return { success: false, error: 'This link has expired. Please contact your attorney for a new link.', errorType: 'expired' };
    }

    // Decrypt PHI fields before returning
    try {
      tokenData.patientName = decryptApiKey(tokenData.patientName);
      tokenData.patientPhone = decryptApiKey(tokenData.patientPhone);
      tokenData.attorneyName = decryptApiKey(tokenData.attorneyName);
    } catch (decryptError) {
      // If decryption fails, the data may be stored unencrypted (legacy data)
      // Leave as-is to maintain backward compatibility
      console.warn('Could not decrypt intake token PHI fields - may be legacy unencrypted data');
    }

    return { success: true, data: tokenData };
  } catch (error: any) {
    console.error('Error verifying intake token:', error);
    return { success: false, error: 'Failed to verify link.', errorType: 'error' };
  }
}

/**
 * Mark an intake token as completed and save form data
 */
export async function markIntakeTokenCompleted(
  token: string,
  formData: object
): Promise<boolean> {
  try {
    await adminDb.collection('intakeTokens').doc(token).update({
      status: 'completed',
      completedAt: new Date(),
      formData,
    });
    return true;
  } catch (error: any) {
    console.error('Error marking intake token as completed:', error);
    return false;
  }
}
