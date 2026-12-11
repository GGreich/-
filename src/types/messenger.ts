import type { Timestamp } from 'firebase/firestore';

export const SCHEMA_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MAX: 80,
  USERNAME_MIN: 3,
  USERNAME_MAX: 32,
  USERNAME_PATTERN: /^[a-zA-Z0-9_]{3,32}$/,
  BIO_MAX: 200,
  PHOTO_URL_MAX: 500,
  CHAT_TITLE_MAX: 100,
  CHAT_DESC_MAX: 300,
  MAX_PARTICIPANTS: 25,
  CIPHERTEXT_MAX: 450000,
  PREVIEW_CIPHERTEXT_MAX: 1024,
  TTL_MAX: 604800,
  VIDEO_TITLE_MAX: 100,
  VIDEO_DESC_MAX: 300,
  VIDEO_URL_MAX: 750000,
  BOT_NAME_MAX: 64,
  BOT_DESC_MAX: 250,
} as const;

export interface PublicKeyJwk {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
  ext?: boolean;
  key_ops?: string[];
}

export type UserRole = 'user' | 'admin';

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  username: string;
  usernameLower: string;
  bio: string;
  photoURL: string;
  avatarColor: string;
  fontColor: string;
  isPremium: boolean;
  role: UserRole;
  publicKeyJwk: PublicKeyJwk;
  keyFingerprint: string;
  discoverable: boolean;
  isOnline: boolean;
  lastSeen: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ChatType = 'direct' | 'secret' | 'group' | 'saved' | 'bot';
export type MessageType = 'text' | 'image' | 'voice' | 'file' | 'sticker' | 'call' | 'system';

export interface Chat {
  id: string;
  type: ChatType;
  title: string;
  description: string;
  avatarColor: string;
  createdBy: string;
  participantIds: string[];
  isEncrypted: boolean;
  ttlSeconds: number;
  lastMessageCiphertext: string;
  lastMessageIv: string;
  lastMessageSenderId: string;
  lastMessageSenderName: string;
  lastMessageType: MessageType;
  lastMessageAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatMember {
  uid: string;
  role: 'owner' | 'admin' | 'member';
  displayName: string;
  username: string;
  avatarColor: string;
  encryptedRoomKey: string;
  encryptedRoomKeyIv: string;
  keySenderUid: string;
  typingAt: Timestamp;
  lastReadAt: Timestamp;
  joinedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MediaMeta {
  mimeType: string;
  fileName: string;
  fileSize: number;
  durationSec: number;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  isFromBot: boolean;
  type: MessageType;
  isEncrypted: boolean;
  ciphertext: string;
  iv: string;
  algorithm: string;
  senderKeyFingerprint: string;
  plaintextFallback: string;
  replyToId: string;
  replyToSender: string;
  replyToCiphertext: string;
  replyToIv: string;
  mediaMeta: MediaMeta;
  reactions: Record<string, string>;
  edited: boolean;
  deleted: boolean;
  expiresAtMs: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DecryptedMessage extends ChatMessage {
  decryptedText: string;
  decryptedMediaDataUrl?: string;
  decryptedStickerId?: string;
  decryptedReplyText?: string;
  decryptionError?: boolean;
}

export interface VideoPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorIsPremium: boolean;
  title: string;
  description: string;
  sourceType: 'data' | 'url';
  videoUrl: string;
  adultContentAttested: boolean;
  likes: Record<string, boolean>;
  reports: Record<string, string>;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CreatedBot {
  id: string;
  ownerUid: string;
  name: string;
  username: string;
  usernameLower: string;
  description: string;
  token: string;
  greeting: string;
  commands: Record<string, string>;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface SdpPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallSession {
  id: string;
  chatId: string;
  callerUid: string;
  callerName: string;
  calleeUid: string;
  calleeName: string;
  participantIds: string[];
  callType: CallType;
  status: CallStatus;
  offer: SdpPayload;
  answer: SdpPayload | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface IceCandidateDoc {
  uid: string;
  candidate: string;
  sdpMid: string;
  sdpMLineIndex: number;
  createdAt: Timestamp;
}
