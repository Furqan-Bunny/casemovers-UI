import { adminDb } from './firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter?: number;
}

export async function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  try {
    const docRef = adminDb.collection('rateLimits').doc(key.replace(/[\/\.]/g, '_'));
    const now = Date.now();
    const windowMs = windowSeconds * 1000;

    // Use Firestore transaction for atomic read+write (prevents race conditions)
    const result = await adminDb.runTransaction(async (transaction) => {
      const doc = await transaction.get(docRef);

      if (doc.exists) {
        const data = doc.data()!;
        const windowStart = data.windowStart?.toMillis?.() ?? data.windowStart ?? 0;
        const attempts = data.attempts ?? 0;

        // Check if we're still within the rate limit window
        if (now - windowStart < windowMs) {
          if (attempts >= maxAttempts) {
            const elapsed = now - windowStart;
            const retryAfter = Math.ceil((windowMs - elapsed) / 1000);
            return { allowed: false, remaining: 0, retryAfter };
          }

          // Atomically increment attempts within existing window
          transaction.update(docRef, {
            attempts: FieldValue.increment(1),
            lastAttempt: new Date()
          });

          return {
            allowed: true,
            remaining: maxAttempts - attempts - 1
          };
        }
      }

      // New window or expired window — reset counter
      transaction.set(docRef, {
        key,
        attempts: 1,
        windowStart: new Date(),
        lastAttempt: new Date()
      });

      return {
        allowed: true,
        remaining: maxAttempts - 1
      };
    });

    return result;
  } catch (error) {
    // Fail CLOSED — if rate limiting breaks, deny the request
    console.error('Rate limit check failed:', error);
    return {
      allowed: false,
      remaining: 0,
      retryAfter: windowSeconds
    };
  }
}
