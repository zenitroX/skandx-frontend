/**
 * Browser-side Hybrid RSA-OAEP (SHA-256) + AES-256-GCM encryption
 * using the native Web Crypto API (zero external dependencies).
 */

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function pemToArrayBuffer(pem) {
  const b64 = String(pem || '')
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function supportsHybridCrypto() {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}

export async function encryptHybridPayload(payload, publicKeyPem) {
  const subtle = window.crypto.subtle;
  const rsaKey = await subtle.importKey(
    'spki',
    pemToArrayBuffer(publicKeyPem),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );

  const aesKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt']
  );
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  const rawAesKey = await subtle.exportKey('raw', aesKey);
  const encryptedKey = await subtle.encrypt({ name: 'RSA-OAEP' }, rsaKey, rawAesKey);

  return {
    v: 1,
    alg: 'RSA-OAEP-256+AES-256-GCM',
    ek: bytesToBase64(new Uint8Array(encryptedKey)),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ciphertext)),
  };
}
