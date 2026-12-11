import type { PublicKeyJwk } from '../types/messenger';

export interface StoredIdentityKeys {
  publicKeyJwk: PublicKeyJwk;
  privateKeyJwk: JsonWebKey;
  fingerprint: string;
}

const KEY_STORAGE_PREFIX = 'gramline_e2ee_v1_';

const SAFETY_EMOJIS = [
  '🔑', '🛡️', '💎', '🧭',
  '🌊', '🔥', '🌿', '⚡',
  '🌙', '⭐', '🦋', '🦉',
  '🏔️', '⚓', '🔔', '❄️',
];

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function canonicalPublicKeyString(jwk: PublicKeyJwk): string {
  return `${jwk.kty}:${jwk.crv}:${jwk.x}:${jwk.y}`;
}

export async function computeKeyFingerprint(jwk: PublicKeyJwk): Promise<string> {
  const data = new TextEncoder().encode(canonicalPublicKeyString(jwk));
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashHex = bytesToHex(new Uint8Array(hashBuffer));
  return hashHex.slice(0, 32).toUpperCase().match(/.{1,4}/g)?.join('-') ?? hashHex.slice(0, 32);
}

export async function generateIdentityKeyPair(): Promise<StoredIdentityKeys> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits'],
  );

  const rawPub = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const rawPriv = await crypto.subtle.exportKey('jwk', keyPair.privateKey);

  const publicKeyJwk: PublicKeyJwk = {
    kty: 'EC',
    crv: 'P-256',
    x: rawPub.x ?? '',
    y: rawPub.y ?? '',
  };
  const fingerprint = await computeKeyFingerprint(publicKeyJwk);
  return {
    publicKeyJwk,
    privateKeyJwk: rawPriv,
    fingerprint,
  };
}

export function loadLocalIdentityKeys(uid: string): StoredIdentityKeys | null {
  try {
    const raw = localStorage.getItem(`${KEY_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredIdentityKeys;
    if (!parsed?.publicKeyJwk?.x || !parsed?.privateKeyJwk?.d) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalIdentityKeys(uid: string, keys: StoredIdentityKeys): void {
  localStorage.setItem(`${KEY_STORAGE_PREFIX}${uid}`, JSON.stringify(keys));
}

export async function getOrCreateLocalIdentityKeys(uid: string): Promise<StoredIdentityKeys> {
  const existing = loadLocalIdentityKeys(uid);
  if (existing) return existing;
  const created = await generateIdentityKeyPair();
  saveLocalIdentityKeys(uid, created);
  return created;
}

export async function importIdentityBackup(uid: string, backupString: string): Promise<StoredIdentityKeys> {
  const decoded = JSON.parse(atob(backupString.trim())) as StoredIdentityKeys;
  if (!decoded?.publicKeyJwk?.x || !decoded?.publicKeyJwk?.y || !decoded?.privateKeyJwk?.d) {
    throw new Error('Неверный формат резервного ключа');
  }
  const cleanPub: PublicKeyJwk = {
    kty: 'EC',
    crv: 'P-256',
    x: decoded.publicKeyJwk.x,
    y: decoded.publicKeyJwk.y,
  };
  const fingerprint = await computeKeyFingerprint(cleanPub);
  const normalized: StoredIdentityKeys = {
    publicKeyJwk: cleanPub,
    privateKeyJwk: decoded.privateKeyJwk,
    fingerprint,
  };
  saveLocalIdentityKeys(uid, normalized);
  return normalized;
}

export function exportIdentityBackup(keys: StoredIdentityKeys): string {
  return btoa(JSON.stringify(keys));
}

export async function deriveSharedAesKey(
  myPrivateJwk: JsonWebKey,
  peerPublicJwk: PublicKeyJwk,
): Promise<CryptoKey> {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    myPrivateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey'],
  );

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: peerPublicJwk.kty,
      crv: peerPublicJwk.crv,
      x: peerPublicJwk.x,
      y: peerPublicJwk.y,
      ext: true,
    },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: publicKey },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function generateGroupRoomKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
}

export async function exportAesKeyBase64(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey('raw', key);
  return bytesToBase64(new Uint8Array(raw));
}

export async function importAesKeyBase64(base64Key: string): Promise<CryptoKey> {
  const raw = base64ToBytes(base64Key);
  return crypto.subtle.importKey(
    'raw',
    raw.buffer as ArrayBuffer,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(
  aesKey: CryptoKey,
  plaintext: string,
): Promise<{ ciphertext: string; iv: string }> {
  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    encoded,
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    iv: bytesToBase64(ivBytes),
  };
}

export async function decryptText(
  aesKey: CryptoKey,
  ciphertextB64: string,
  ivB64: string,
): Promise<string> {
  const ivBytes = base64ToBytes(ivB64);
  const cipherBytes = base64ToBytes(ciphertextB64);
  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
    aesKey,
    cipherBytes.buffer as ArrayBuffer,
  );
  return new TextDecoder().decode(decryptedBuffer);
}

export async function computeSharedSafetyCode(
  jwkA: PublicKeyJwk,
  jwkB: PublicKeyJwk,
): Promise<{ hex: string; emojis: string[] }> {
  const strA = canonicalPublicKeyString(jwkA);
  const strB = canonicalPublicKeyString(jwkB);
  const combined = [strA, strB].sort().join('|');
  const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(combined));
  const bytes = new Uint8Array(hashBuffer);
  const hex = bytesToHex(bytes).slice(0, 32).toUpperCase().match(/.{1,4}/g)?.join(' ') ?? '';
  const emojis = [
    SAFETY_EMOJIS[bytes[0] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[bytes[1] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[bytes[2] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[bytes[3] % SAFETY_EMOJIS.length],
  ];
  return { hex, emojis };
}

export async function computeSdpCallSafetyEmojis(sdpA: string, sdpB: string): Promise<string[]> {
  const extractFp = (sdp: string) => {
    const match = sdp.match(/a=fingerprint:[^\r\n]+/);
    return match ? match[0] : sdp.slice(0, 128);
  };
  const combined = [extractFp(sdpA), extractFp(sdpB)].sort().join('|');
  const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(combined));
  const bytes = new Uint8Array(hashBuffer);
  return [
    SAFETY_EMOJIS[bytes[4] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[bytes[5] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[bytes[6] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[bytes[7] % SAFETY_EMOJIS.length],
  ];
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1200,
  maxBytes = 240000,
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось загрузить изображение'));
    };
    image.src = url;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let quality = 0.82;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxBytes && quality > 0.35) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > maxBytes) {
    throw new Error('Изображение слишком большое после сжатия');
  }
  return dataUrl;
}

export async function fileToDataUrl(file: File, maxBytes = 240000): Promise<string> {
  if (file.size > maxBytes) {
    throw new Error('Размер файла превышает лимит 240 КБ для шифрованной пересылки');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.readAsDataURL(file);
  });
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Ошибка чтения аудио'));
    reader.readAsDataURL(blob);
  });
}
