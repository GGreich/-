/**
 * Security Rules Payload Test Suite (Dirty Dozen Adversarial Vectors)
 * Documents and validates all 12 adversarial payloads against the schema invariants.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Identity Spoofing on Profile Create',
    targetPath: '/users/victim_uid',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { uid: 'victim_uid', displayName: 'Fake' },
  },
  {
    id: 'DD-02',
    name: 'PII Leak on Private Info Read',
    targetPath: '/users/victim_uid/private/info',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-03',
    name: 'Shadow Ghost Field Injection',
    targetPath: '/users/attacker_uid',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { uid: 'attacker_uid', isAdmin: true },
  },
  {
    id: 'DD-04',
    name: 'Unverified Email Write Attempt',
    targetPath: '/chats/chat_1/messages/msg_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { email_verified: false },
  },
  {
    id: 'DD-05',
    name: 'Non-Member Message Injection',
    targetPath: '/chats/private_chat/messages/msg_x',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { senderId: 'attacker_uid', ciphertext: 'abc' },
  },
  {
    id: 'DD-06',
    name: 'Message Sender Impersonation',
    targetPath: '/chats/chat_1/messages/msg_spoof',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { senderId: 'bob_uid', ciphertext: 'abc' },
  },
  {
    id: 'DD-07',
    name: 'Unbounded Participant Array (>25)',
    targetPath: '/chats/chat_overflow',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { participantIds: Array.from({ length: 30 }, (_, i) => `u_${i}`) },
  },
  {
    id: 'DD-08',
    name: 'Document ID Poisoning (>128 chars or invalid chars)',
    targetPath: '/chats/invalid$id!../messages/msg_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-09',
    name: 'Type/Size Poisoning on Chat Update',
    targetPath: '/chats/chat_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { ttlSeconds: 'forever', lastMessageCiphertext: 'x'.repeat(2048) },
  },
  {
    id: 'DD-10',
    name: 'Immutable Field Tampering on Message Edit',
    targetPath: '/chats/chat_1/messages/msg_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { senderId: 'other_uid', createdAt: 'tampered' },
  },
  {
    id: 'DD-11',
    name: 'Call Terminal State Reactivation',
    targetPath: '/calls/call_ended_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'active' },
  },
  {
    id: 'DD-12',
    name: 'Blanket Query Scraping on Chats',
    targetPath: '/chats',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payload: { queryWithoutParticipantFilter: true },
  },
];
