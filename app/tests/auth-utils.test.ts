/**
 * Tests for auth utilities
 */

import { describe, it, expect } from 'vitest';
import {
	hashPhone,
	generateVerificationCode,
	createSessionToken,
	verifySessionToken,
	getExpirationTimestamp
} from '../src/lib/server/auth/utils';

describe('Auth Utils', () => {
	describe('hashPhone', () => {
		it('should hash phone numbers consistently', async () => {
			const phone1 = '+15551234567';
			const phone2 = '+1 (555) 123-4567'; // Different format, same number

			const hash1 = await hashPhone(phone1);
			const hash2 = await hashPhone(phone2);

			// Should produce same hash for same number
			expect(hash1).toBe(hash2);
		});

		it('should produce different hashes for different numbers', async () => {
			const hash1 = await hashPhone('+15551234567');
			const hash2 = await hashPhone('+15559876543');

			expect(hash1).not.toBe(hash2);
		});

		it('should strip non-digits', async () => {
			const hash = await hashPhone('+1 (555) 123-4567');
			expect(hash).toMatch(/^[a-f0-9]{64}$/); // SHA-256 produces 64 hex chars
		});
	});

	describe('generateVerificationCode', () => {
		it('should generate 6-digit codes', () => {
			const code = generateVerificationCode();
			expect(code).toMatch(/^\d{6}$/);
			expect(parseInt(code)).toBeGreaterThanOrEqual(100000);
			expect(parseInt(code)).toBeLessThan(1000000);
		});

		it('should generate different codes', () => {
			const code1 = generateVerificationCode();
			const code2 = generateVerificationCode();
			const code3 = generateVerificationCode();

			// Very unlikely to be all the same
			expect(
				code1 === code2 && code2 === code3
			).toBe(false);
		});
	});

	describe('JWT tokens', () => {
		const secret = 'test-secret-key';

		it('should create and verify valid tokens', async () => {
			const payload = {
				userId: 'user-123',
				displayName: 'Test User'
			};

			const token = await createSessionToken(payload, secret);
			const verified = await verifySessionToken(token, secret);

			expect(verified.userId).toBe(payload.userId);
			expect(verified.displayName).toBe(payload.displayName);
			expect(verified.iat).toBeDefined();
			expect(verified.exp).toBeDefined();
		});

		it('should reject tokens with wrong secret', async () => {
			const payload = { userId: 'user-123' };
			const token = await createSessionToken(payload, secret);

			await expect(
				verifySessionToken(token, 'wrong-secret')
			).rejects.toThrow();
		});

		it('should respect custom expiration', async () => {
			const payload = { userId: 'user-123' };
			const token = await createSessionToken(payload, secret, '1h');
			const verified = await verifySessionToken(token, secret);

			const now = Math.floor(Date.now() / 1000);
			const expectedExp = now + 3600; // 1 hour

			expect(verified.exp).toBeGreaterThan(now);
			expect(verified.exp).toBeLessThanOrEqual(expectedExp + 5); // Allow 5s slack
		});
	});

	describe('getExpirationTimestamp', () => {
		it('should calculate seconds correctly', () => {
			const now = Math.floor(Date.now() / 1000);
			const exp = getExpirationTimestamp('30s');

			expect(exp).toBeGreaterThanOrEqual(now + 30);
			expect(exp).toBeLessThanOrEqual(now + 31);
		});

		it('should calculate minutes correctly', () => {
			const now = Math.floor(Date.now() / 1000);
			const exp = getExpirationTimestamp('10m');

			expect(exp).toBeGreaterThanOrEqual(now + 600);
			expect(exp).toBeLessThanOrEqual(now + 601);
		});

		it('should calculate hours correctly', () => {
			const now = Math.floor(Date.now() / 1000);
			const exp = getExpirationTimestamp('2h');

			expect(exp).toBeGreaterThanOrEqual(now + 7200);
			expect(exp).toBeLessThanOrEqual(now + 7201);
		});

		it('should calculate days correctly', () => {
			const now = Math.floor(Date.now() / 1000);
			const exp = getExpirationTimestamp('7d');

			expect(exp).toBeGreaterThanOrEqual(now + 604800);
			expect(exp).toBeLessThanOrEqual(now + 604801);
		});

		it('should throw on invalid format', () => {
			expect(() => getExpirationTimestamp('invalid')).toThrow();
			expect(() => getExpirationTimestamp('10')).toThrow();
			expect(() => getExpirationTimestamp('10x')).toThrow();
		});
	});
});
