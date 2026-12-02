import crypto from 'crypto';

const SIGNING_KEY = process.env.JWT_SECRET || process.env.ENCRYPTION_KEY || 'fallback-signing-key';

/**
 * Create HMAC signature for a session ID (Node.js runtime — for login routes)
 */
export function signSessionId(sessionId: string): string {
  return crypto.createHmac('sha256', SIGNING_KEY).update(sessionId).digest('hex');
}
