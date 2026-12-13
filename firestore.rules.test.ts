/**
 * WaitZero Firestore Security Rules Specification Tests (Phase 0 TDD)
 * Documents the Dirty Dozen assertions evaluated against firestore.rules.
 */

export interface SecurityAssertion {
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_ASSERTIONS: SecurityAssertion[] = [
  { name: 'Self-assign admin role on signup', path: '/users/u1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on user doc', path: '/users/u1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email booking write', path: '/bookings/WZ-1001', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII get', path: '/users/u2', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin list users', path: '/users', operation: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Restaurant owner self-approves Go Live', path: '/restaurants/r1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Customer reads restaurant WhatsApp token', path: '/restaurants/r1/whatsappSettings/w1', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Orphan booking referencing missing restaurant', path: '/bookings/WZ-9999', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Modify booking after Completed terminal state', path: '/bookings/WZ-1001', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Spoofed customerId on booking create', path: '/bookings/WZ-1002', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid/oversized document ID poisoning', path: '/restaurants/bad$id', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin announcement write', path: '/announcements/a1', operation: 'create', expected: 'PERMISSION_DENIED' },
];
