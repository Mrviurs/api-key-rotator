/**
 * Unit tests for cryptography utilities
 */

import { describe, it, expect } from '@jest/globals';
import {
  generateSalt,
  generateIV,
  deriveKey,
  encrypt,
  decrypt,
  hashPassword,
  verifyPassword,
} from '../crypto.js';

describe('Crypto Utilities', () => {
  describe('generateSalt', () => {
    it('should generate a random salt of specified length', () => {
      const salt = generateSalt(16);
      expect(salt).toBeInstanceOf(Buffer);
      expect(salt.length).toBe(16);
    });

    it('should generate different salts each time', () => {
      const salt1 = generateSalt(16);
      const salt2 = generateSalt(16);
      expect(salt1.toString('hex')).not.toBe(salt2.toString('hex'));
    });
  });

  describe('generateIV', () => {
    it('should generate a random IV of specified length', () => {
      const iv = generateIV(12);
      expect(iv).toBeInstanceOf(Buffer);
      expect(iv.length).toBe(12);
    });

    it('should generate different IVs each time', () => {
      const iv1 = generateIV(12);
      const iv2 = generateIV(12);
      expect(iv1.toString('hex')).not.toBe(iv2.toString('hex'));
    });
  });

  describe('deriveKey', () => {
    it('should derive a key from password', async () => {
      const password = 'test-password';
      const salt = generateSalt(16);
      const key = await deriveKey(password, salt, 100000, 32);

      expect(key).toBeInstanceOf(Buffer);
      expect(key.length).toBe(32);
    });

    it('should derive same key for same password and salt', async () => {
      const password = 'test-password';
      const salt = generateSalt(16);
      const key1 = await deriveKey(password, salt, 100000, 32);
      const key2 = await deriveKey(password, salt, 100000, 32);

      expect(key1.toString('hex')).toBe(key2.toString('hex'));
    });

    it('should derive different keys for different passwords', async () => {
      const salt = generateSalt(16);
      const key1 = await deriveKey('password1', salt, 100000, 32);
      const key2 = await deriveKey('password2', salt, 100000, 32);

      expect(key1.toString('hex')).not.toBe(key2.toString('hex'));
    });
  });

  describe('encrypt and decrypt', () => {
    const password = 'test-password';
    const plaintext = 'This is a secret message';

    it('should encrypt and decrypt correctly', async () => {
      const encrypted = await encrypt(plaintext, password);
      const decrypted = await decrypt(encrypted, password);

      expect(decrypted).toBe(plaintext);
    });

    it('should produce different ciphertext for same plaintext', async () => {
      const encrypted1 = await encrypt(plaintext, password);
      const encrypted2 = await encrypt(plaintext, password);

      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should fail to decrypt with wrong password', async () => {
      const encrypted = await encrypt(plaintext, password);

      await expect(decrypt(encrypted, 'wrong-password')).rejects.toThrow();
    });

    it('should handle special characters', async () => {
      const specialText = '特殊字符 🚀 emoji \n\t\r\n "quotes"';
      const encrypted = await encrypt(specialText, password);
      const decrypted = await decrypt(encrypted, password);

      expect(decrypted).toBe(specialText);
    });

    it('should handle empty string', async () => {
      const encrypted = await encrypt('', password);
      const decrypted = await decrypt(encrypted, password);

      expect(decrypted).toBe('');
    });

    it('should handle large data', async () => {
      const largeText = 'x'.repeat(10000);
      const encrypted = await encrypt(largeText, password);
      const decrypted = await decrypt(encrypted, password);

      expect(decrypted).toBe(largeText);
    });
  });

  describe('hashPassword and verifyPassword', () => {
    const password = 'test-password';

    it('should hash and verify password correctly', async () => {
      const { hash, salt } = await hashPassword(password);
      const isValid = await verifyPassword(password, hash, salt);

      expect(isValid).toBe(true);
    });

    it('should reject wrong password', async () => {
      const { hash, salt } = await hashPassword(password);
      const isValid = await verifyPassword('wrong-password', hash, salt);

      expect(isValid).toBe(false);
    });

    it('should generate different hashes for same password', async () => {
      const result1 = await hashPassword(password);
      const result2 = await hashPassword(password);

      expect(result1.hash).not.toBe(result2.hash);
      expect(result1.salt).not.toBe(result2.salt);
    });

    it('should verify password with provided salt', async () => {
      const salt = Buffer.from('fixed-salt-16-byte');
      const { hash } = await hashPassword(password, salt);
      const isValid = await verifyPassword(password, hash, salt.toString('base64'));

      expect(isValid).toBe(true);
    });
  });
});
