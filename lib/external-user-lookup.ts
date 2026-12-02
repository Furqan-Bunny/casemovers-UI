/**
 * Shared lookup for resolving an external user's Firestore document.
 *
 * IMPORTANT: External user documents are created with auto-generated IDs
 * (`adminDb.collection('externalUsers').doc()`), and the Firebase Auth UID is
 * stored in the `userId` FIELD — NOT as the document ID. Some older documents
 * may have used the Firebase UID as the document ID.
 *
 * Logged-in sessions carry `session.userId` = the Firebase Auth UID. Looking up
 * `externalUsers.doc(session.userId)` therefore MISSES users whose document ID is
 * auto-generated, which silently breaks custom dashboard configs and row-level
 * data filtering (identifiers). This helper resolves both cases.
 */
import { adminDb } from '@/lib/firebase-admin';

/**
 * Resolve an external user's document from a Firebase Auth UID.
 * Returns the matching DocumentSnapshot (with .exists / .data() / .id / .ref) or
 * null if no document is found.
 */
export async function getExternalUserDocByUid(uid: string) {
  if (!uid || uid.trim() === '') return null;

  // Fast path: legacy docs where the document ID equals the Firebase UID.
  const byId = await adminDb.collection('externalUsers').doc(uid).get();
  if (byId.exists) return byId;

  // Current docs: auto-generated document ID, Firebase UID stored in `userId`.
  const snap = await adminDb
    .collection('externalUsers')
    .where('userId', '==', uid)
    .limit(1)
    .get();

  return snap.empty ? null : snap.docs[0];
}
