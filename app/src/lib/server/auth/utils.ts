/**
 * Auth utilities
 * JWT, hashing, and session management
 */

import { SignJWT, jwtVerify } from 'jose';

export interface SessionPayload {
	userId: string;
	displayName?: string;
	iat?: number;
	exp?: number;
}

// Hash phone number for privacy (SHA-256)
export async function hashPhone(phone: string): Promise<string> {
	const normalized = phone.replace(/\D/g, ''); // Remove non-digits
	const encoder = new TextEncoder();
	const data = encoder.encode(normalized);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	const hashArray = Array.from(new Uint8Array(hashBuffer));
	return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Generate 6-digit verification code
export function generateVerificationCode(): string {
	return Math.floor(100000 + Math.random() * 900000).toString();
}

// Create JWT session token
export async function createSessionToken(
	payload: SessionPayload,
	secret: string,
	expiresIn: string = '30d'
): Promise<string> {
	const secretKey = new TextEncoder().encode(secret);

	return new SignJWT(payload)
		.setProtectedHeader({ alg: 'HS256' })
		.setIssuedAt()
		.setExpirationTime(expiresIn)
		.sign(secretKey);
}

// Verify JWT session token
export async function verifySessionToken(
	token: string,
	secret: string
): Promise<SessionPayload> {
	const secretKey = new TextEncoder().encode(secret);

	const { payload } = await jwtVerify(token, secretKey, {
		algorithms: ['HS256']
	});

	return payload as SessionPayload;
}

// Get expiration timestamp for a duration
export function getExpirationTimestamp(duration: string): number {
	const now = Math.floor(Date.now() / 1000);
	const match = duration.match(/^(\d+)([smhd])$/);

	if (!match) {
		throw new Error('Invalid duration format');
	}

	const [, value, unit] = match;
	const num = parseInt(value);

	switch (unit) {
		case 's':
			return now + num;
		case 'm':
			return now + num * 60;
		case 'h':
			return now + num * 3600;
		case 'd':
			return now + num * 86400;
		default:
			throw new Error('Invalid duration unit');
	}
}
