import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from './firebase-admin';
import jwt from 'jsonwebtoken';
import { extensionTokenRevokedReason } from './extension-token-revocation';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

// In-memory throttle for extension access tracking: userId -> last update ms
const extensionAccessThrottle = new Map<string, number>();
const THROTTLE_MS = 60 * 60 * 1000; // 1 hour

export interface AuthenticatedRequest extends NextRequest {
  user?: {
    uid: string;
    email?: string;
    role?: string;
    internalUserId?: string;
    externalUserId?: string;
    clientId?: string;
    companyId?: string;
    clientIds?: string[];
    clients?: Array<{ clientId: string; clientName: string }>;
  };
}

export async function verifyToken(token: string) {
  // First try to verify as a custom JWT (from portal login)
  let decoded: any = null;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (jwtError) {
    // Not a valid JWT, try Firebase token
  }
  if (decoded && decoded.uid) {
    // A valid signature is not enough (F-14): refuse the token when its account was
    // removed, locked or disabled, or its password changed after the token was issued.
    if (await extensionTokenRevokedReason(decoded)) return null;
    return {
      uid: decoded.uid,
      email: decoded.email,
      role: decoded.role || 'user',
      internalUserId: decoded.internalUserId,
      externalUserId: decoded.externalUserId,
      clientId: decoded.clientId,
      companyId: decoded.companyId,
      clientIds: Array.isArray(decoded.clientIds) ? decoded.clientIds : undefined,
      clients: Array.isArray(decoded.clients) ? decoded.clients : undefined,
    };
  }

  // Try to verify as Firebase token
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    return {
      uid: decodedToken.uid,
      email: decodedToken.email,
      role: decodedToken.role || decodedToken.customClaims?.role,
    };
  } catch (error) {
    return null;
  }
}

/**
 * Track extension access - updates lastAccessAt and lastExtensionAccessAt.
 * Fire-and-forget, throttled to once per hour per user. Never blocks the request.
 */
function trackExtensionAccess(user: NonNullable<AuthenticatedRequest['user']>, origin: string | null) {
  // Only track for Chrome extension requests
  if (!origin || !origin.startsWith('chrome-extension://')) return;

  const now = Date.now();
  const lastUpdate = extensionAccessThrottle.get(user.uid);
  if (lastUpdate && (now - lastUpdate) < THROTTLE_MS) return;

  // Set throttle immediately to prevent parallel requests from triggering multiple updates
  extensionAccessThrottle.set(user.uid, now);

  // Clean up old throttle entries if map grows too large
  if (extensionAccessThrottle.size > 10000) {
    const cutoff = now - THROTTLE_MS;
    for (const [key, ts] of extensionAccessThrottle) {
      if (ts < cutoff) extensionAccessThrottle.delete(key);
    }
  }

  const accessNow = new Date();
  const updateData = { lastAccessAt: accessNow, lastExtensionAccessAt: accessNow };

  try {
    const role = (user.role || '').toLowerCase();

    if (role === 'internal' && user.internalUserId) {
      adminDb.collection('internalUsers').doc(user.internalUserId)
        .update(updateData).catch(() => {});
    } else if (role === 'super_admin' && user.email) {
      adminDb.collection('admins').doc(user.email)
        .update(updateData).catch(() => {});
    } else if (role === 'medical_practice' && user.clientId) {
      adminDb.collection('clients').doc(user.clientId)
        .update(updateData).catch(() => {});
    } else if (user.externalUserId) {
      adminDb.collection('externalUsers').doc(user.externalUserId)
        .update(updateData).catch(() => {});
    } else if (user.email) {
      // Fallback: user authenticated via Firebase token without role-specific IDs
      // Find them by email in user collections
      resolveAndTrackByEmail(user.email, updateData);
    }
  } catch {
    // Silently ignore - never block the request
  }
}

/**
 * Fallback: find user by email and update access timestamps.
 * Used when auth is via Firebase token without custom JWT fields.
 */
async function resolveAndTrackByEmail(
  email: string,
  updateData: { lastAccessAt: Date; lastExtensionAccessAt: Date }
) {
  try {
    // Check internalUsers first
    const internalSnap = await adminDb.collection('internalUsers')
      .where('email', '==', email).limit(1).get();
    if (!internalSnap.empty) {
      internalSnap.docs[0].ref.update(updateData).catch(() => {});
      return;
    }

    // Check externalUsers
    const externalSnap = await adminDb.collection('externalUsers')
      .where('email', '==', email).limit(1).get();
    if (!externalSnap.empty) {
      externalSnap.docs[0].ref.update(updateData).catch(() => {});
      return;
    }

    // Check clients (medical practices)
    const clientSnap = await adminDb.collection('clients')
      .where('email', '==', email).limit(1).get();
    if (!clientSnap.empty) {
      clientSnap.docs[0].ref.update(updateData).catch(() => {});
      return;
    }
  } catch {
    // Silently ignore
  }
}

export async function withAuth(
  request: NextRequest,
  handler: (req: AuthenticatedRequest) => Promise<NextResponse>
) {
  const origin = request.headers.get('origin');
  const corsHeaders = createCORSHeaders(origin);

  const authHeader = request.headers.get('authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'Missing or invalid authorization header' },
      { status: 401, headers: corsHeaders }
    );
  }

  const token = authHeader.substring(7);
  const user = await verifyToken(token);

  if (!user) {
    return NextResponse.json(
      { error: 'Invalid or expired token' },
      { status: 401, headers: corsHeaders }
    );
  }

  // Track extension access (fire-and-forget, throttled)
  trackExtensionAccess(user, origin);

  (request as AuthenticatedRequest).user = user;
  return handler(request as AuthenticatedRequest);
}

export function createCORSHeaders(origin?: string | null) {
  const headers = new Headers();

  // Allow Chrome extensions and specific origins
  const allowedOrigins = [
    process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  ];

  if (origin) {
    // Check if origin is a Chrome extension
    if (origin.startsWith('chrome-extension://')) {
      const extensionId = process.env.CHROME_EXTENSION_ID;
      if (extensionId) {
        // If extension ID is configured, only allow that specific extension
        if (origin === `chrome-extension://${extensionId}`) {
          headers.set('Access-Control-Allow-Origin', origin);
        }
      } else {
        // Fallback: allow all extensions until CHROME_EXTENSION_ID is configured
        headers.set('Access-Control-Allow-Origin', origin);
      }
    } else if (allowedOrigins.some(allowed =>
      allowed === origin
    )) {
      headers.set('Access-Control-Allow-Origin', origin);
    }
    // If no matching origin, don't set Access-Control-Allow-Origin (browser will block)
  }
  // When no origin header is present, don't set a wildcard - omit the header entirely

  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  // If-None-Match / ETag: conditional polling of /api/extension/me/configs.
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-csrf-token, If-None-Match');
  headers.set('Access-Control-Expose-Headers', 'ETag, X-Config-Sha256, X-Config-Version');
  headers.set('Access-Control-Allow-Credentials', 'true');
  headers.set('Access-Control-Max-Age', '86400');

  return headers;
}
