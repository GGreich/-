# Security Specification & Threat Model (Gramline)

## 1. Data Invariants

1. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info` and are readable/writable only by `request.auth.uid == userId`. Public profiles in `/users/{userId}` contain zero PII.
2. **Identity Integrity**: Every user profile, chat creation, message, member cursor update, and WebRTC signaling record binds the creator/sender/owner field to `request.auth.uid` and verifies `request.auth.token.email_verified == true`.
3. **Master Gate Membership**: Access to `/chats/{chatId}/messages/{messageId}` and `/chats/{chatId}/members/{memberId}` is strictly gated on the caller being present in the parent `/chats/{chatId}` `participantIds` list.
4. **End-to-End Encryption Confidentiality**: Message content is encrypted client-side (ECDH P-256 + AES-256-GCM) before hitting Firestore. Size limits prevent resource exhaustion (Denial of Wallet).
5. **Terminal State Locking**: Once a WebRTC call session `/calls/{callId}` reaches `'ended'`, `'declined'`, or `'missed'`, no further mutations are permitted.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps are strictly enforced to equal `request.time`, and `createdAt` / `createdBy` / `senderId` / `callerUid` fields are immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing (Profile)**: User `attacker` attempts `create` on `/users/victim` with `uid: "victim"`. -> `PERMISSION_DENIED`.
2. **PII Leak (Read)**: User `attacker` attempts `get` on `/users/victim/private/info`. -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field**: User `attacker` creates `/users/attacker` with extra ghost field `isAdmin: true`. -> `PERMISSION_DENIED`.
4. **Email Verification Spoof**: Unverified account (`email_verified: false`) attempts to send a message or create a profile. -> `PERMISSION_DENIED`.
5. **Orphaned Message / Unauthorized Room Access**: User `attacker` (not in `chat.participantIds`) writes to `/chats/chat_1/messages/msg_1`. -> `PERMISSION_DENIED`.
6. **Sender Impersonation**: Member `alice` sends a message in `/chats/chat_1/messages/msg_2` with `senderId: "bob"`. -> `PERMISSION_DENIED`.
7. **Unbounded Array Attack (Denial of Wallet)**: User `attacker` creates `/chats/spam` with 100 entries in `participantIds`. -> `PERMISSION_DENIED`.
8. **ID Poisoning**: User `attacker` attempts to write `/chats/..invalid$id../messages/msg_1` or a 1.5KB document ID. -> `PERMISSION_DENIED`.
9. **Type / Value Poisoning on Update**: Member `alice` updates `ttlSeconds` to `"infinite"` or `lastMessageCiphertext` to a 50KB string. -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Sender `alice` updates an existing message attempting to mutate `createdAt` or `senderId`. -> `PERMISSION_DENIED`.
11. **Call Terminal State Bypass**: User `alice` attempts to reactivate a call whose status is `'ended'` back to `'active'`. -> `PERMISSION_DENIED`.
12. **Blanket Query Scraping**: User `attacker` lists `/chats` without filtering by `participantIds array-contains attacker`. -> `PERMISSION_DENIED`.
