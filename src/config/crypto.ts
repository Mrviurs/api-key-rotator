/**
 * Cryptography utilities for secure data storage
 * Uses AES-256-GCM for authenticated encryption
 */

import * as crypto from 'crypto';
import { EncryptedData, DEFAULT_ENCRYPTION_CONFIG, EncryptionConfig } from './types.js';

/**
 * Generate a random salt
 */
export function generateSalt(length: number): Buffer {
  return crypto.randomBytes(length);
}

/**
 * Generate a random IV (Initialization Vector)
 */
export function generateIV(length: number): Buffer {
  return crypto.randomBytes(length);
}

/**
 * Derive a key from password using PBKDF2
 */
export function deriveKey(
  password: string,
  salt: Buffer,
  iterations: number,
  keyLength: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, keyLength, 'sha256', (err, derivedKey) => {
      if (err) {
        reject(err);
      } else {
        resolve(derivedKey);
      }
    });
  });
}

/**
 * Encrypt data using AES-256-GCM
 */
export async function encrypt(
  plaintext: string,
  password: string,
  config: EncryptionConfig = DEFAULT_ENCRYPTION_CONFIG
): Promise<string> {
  // Generate salt and IV
  const salt = generateSalt(config.saltLength);
  const iv = generateIV(config.ivLength);

  // Derive key from password
  const key = await deriveKey(password, salt, config.iterations, config.keyLength);

  // Create cipher (GCM mode)
  const cipher = crypto.createCipheriv(config.algorithm, key, iv) as crypto.CipherGCM;

  // Encrypt the data
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  // Get authentication tag
  const authTag = cipher.getAuthTag();

  // Create encrypted data object
  const encryptedData: EncryptedData = {
    version: 1,
    algorithm: config.algorithm,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    data: encrypted,
  };

  return JSON.stringify(encryptedData);
}

/**
 * Decrypt data using AES-256-GCM
 */
export async function decrypt(
  encryptedJson: string,
  password: string,
  config: EncryptionConfig = DEFAULT_ENCRYPTION_CONFIG
): Promise<string> {
  let encryptedData: EncryptedData;

  try {
    encryptedData = JSON.parse(encryptedJson);
  } catch (error) {
    throw new Error('Invalid encrypted data format');
  }

  // Validate encrypted data structure
  if (!encryptedData.salt || !encryptedData.iv || !encryptedData.authTag || !encryptedData.data) {
    throw new Error('Invalid encrypted data structure');
  }

  // Convert base64 strings back to buffers
  const salt = Buffer.from(encryptedData.salt, 'base64');
  const iv = Buffer.from(encryptedData.iv, 'base64');
  const authTag = Buffer.from(encryptedData.authTag, 'base64');

  // Derive key from password
  const key = await deriveKey(password, salt, config.iterations, config.keyLength);

  // Create decipher (GCM mode)
  const decipher = crypto.createDecipheriv(config.algorithm, key, iv) as crypto.DecipherGCM;
  decipher.setAuthTag(authTag);

  // Decrypt the data
  try {
    let decrypted = decipher.update(encryptedData.data, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    throw new Error('Decryption failed. Invalid password or corrupted data.');
  }
}

/**
 * Hash a password for verification (using PBKDF2)
 */
export async function hashPassword(password: string, salt?: Buffer): Promise<{ hash: string; salt: string }> {
  const actualSalt = salt || generateSalt(16);
  const hash = await deriveKey(password, actualSalt, 100000, 32);
  return {
    hash: hash.toString('hex'),
    salt: actualSalt.toString('base64'),
  };
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string, saltBase64: string): Promise<boolean> {
  try {
    const salt = Buffer.from(saltBase64, 'base64');
    const derivedKey = await deriveKey(password, salt, 100000, 32);
    return derivedKey.toString('hex') === hash;
  } catch {
    return false;
  }
}
