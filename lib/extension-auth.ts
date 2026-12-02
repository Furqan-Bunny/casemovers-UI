import { NextRequest } from 'next/server';
import jwt from 'jsonwebtoken';
import { extensionTokenRevokedReason } from '@/lib/extension-token-revocation';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

export interface ExtensionUser {
  uid: string;
  email: string;
  name?: string;
  role?: string;
  emailVerified?: boolean;
  clientId?: string;
  clientName?: string;
  externalUserId?: string;
}

export async function verifyExtensionToken(request: NextRequest): Promise<ExtensionUser | null> {
  try {
    const authHeader = request.headers.get('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }

    const token = authHeader.substring(7);

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;

      // Reject tokens of removed/locked accounts and tokens issued before the user's
      // last password change/reset (shared with withAuth, F-14).
      if (await extensionTokenRevokedReason(decoded)) {
        return null;
      }

      return {
        uid: decoded.uid,
        email: decoded.email,
        name: decoded.name || '',
        role: decoded.role || 'user',
        emailVerified: decoded.emailVerified || false,
        clientId: decoded.clientId || '',
        clientName: decoded.clientName || '',
        externalUserId: decoded.externalUserId || '',
      };
    } catch (error) {
      return null;
    }
  } catch (error) {
    return null;
  }
}

export function createExtensionToken(user: ExtensionUser, expiresIn: string = '24h'): string {
  return jwt.sign(
    {
      uid: user.uid,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
    },
    JWT_SECRET,
    { expiresIn }
  );
}

export function verifyToken(token: string): ExtensionUser | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
      emailVerified: decoded.emailVerified,
    };
  } catch (error) {
    return null;
  }
}