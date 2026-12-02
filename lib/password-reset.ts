import { adminDb } from './firebase-admin';
import { randomBytes } from 'crypto';

export interface PasswordResetToken {
  email: string;
  token: string;
  expiresAt: Date;
  createdAt: Date;
  used: boolean;
}

/**
 * Generate a secure random token for password reset
 */
export function generateResetToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Store password reset token in Firestore
 * Token expires in 1 hour by default
 */
export async function createPasswordResetToken(
  email: string,
  expiryMinutes: number = 60
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    const token = generateResetToken();
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiryMinutes);

    const resetTokenData: PasswordResetToken = {
      email: email.toLowerCase(),
      token,
      expiresAt,
      createdAt: new Date(),
      used: false,
    };

    // Store in passwordResetTokens collection
    await adminDb.collection('passwordResetTokens').doc(token).set(resetTokenData);

    return { success: true, token };
  } catch (error: any) {
    console.error('Error creating password reset token:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Verify if a password reset token is valid
 */
export async function verifyPasswordResetToken(
  token: string
): Promise<{ success: boolean; email?: string; error?: string }> {
  try {
    const tokenDoc = await adminDb.collection('passwordResetTokens').doc(token).get();

    if (!tokenDoc.exists) {
      return { success: false, error: 'Invalid or expired reset link' };
    }

    const tokenData = tokenDoc.data() as PasswordResetToken;

    // Check if token has been used
    if (tokenData.used) {
      return { success: false, error: 'This reset link has already been used' };
    }

    // Check if token is expired
    const now = new Date();
    const expiresAt = tokenData.expiresAt instanceof Date
      ? tokenData.expiresAt
      : (tokenData.expiresAt as any).toDate();

    if (now > expiresAt) {
      return { success: false, error: 'This reset link has expired. Please request a new one.' };
    }

    return { success: true, email: tokenData.email };
  } catch (error: any) {
    console.error('Error verifying password reset token:', error);
    return { success: false, error: 'Failed to verify reset token' };
  }
}

/**
 * Mark a password reset token as used
 */
export async function markTokenAsUsed(token: string): Promise<boolean> {
  try {
    await adminDb.collection('passwordResetTokens').doc(token).update({
      used: true,
      usedAt: new Date(),
    });
    return true;
  } catch (error: any) {
    console.error('Error marking token as used:', error);
    return false;
  }
}

/**
 * Delete old/expired password reset tokens (cleanup function)
 * Can be called periodically to maintain database
 */
export async function cleanupExpiredTokens(): Promise<number> {
  try {
    const now = new Date();
    const tokensSnapshot = await adminDb
      .collection('passwordResetTokens')
      .where('expiresAt', '<', now)
      .get();

    const batch = adminDb.batch();
    tokensSnapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    await batch.commit();
    return tokensSnapshot.size;
  } catch (error: any) {
    console.error('Error cleaning up expired tokens:', error);
    return 0;
  }
}

/**
 * Check if user exists in any of the user collections
 */
export async function findUserByEmail(email: string): Promise<{
  exists: boolean;
  collection?: string;
  docId?: string;
  userId?: string;
  name?: string;
}> {
  try {
    const normalizedEmail = email.toLowerCase();

    // Check in different user collections
    const collections = [
      'externalUsers',
      'internalUsers',
      'attorneys',
      'adminUsers',
      'medicalUsers',
    ];

    for (const collectionName of collections) {
      const snapshot = await adminDb
        .collection(collectionName)
        .where('email', '==', normalizedEmail)
        .limit(1)
        .get();

      if (!snapshot.empty) {
        const userData = snapshot.docs[0].data();
        return {
          exists: true,
          collection: collectionName,
          docId: snapshot.docs[0].id,
          // userId field contains the actual Firebase Auth uid
          userId: userData.userId || snapshot.docs[0].id,
          name: userData.name || userData.displayName || userData.contactName,
        };
      }
    }

    return { exists: false };
  } catch (error: any) {
    console.error('Error finding user by email:', error);
    return { exists: false };
  }
}
