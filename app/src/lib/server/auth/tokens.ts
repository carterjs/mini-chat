/**
 * API Token System
 * For agent authentication via Bearer tokens
 */

import type { D1Database } from '@cloudflare/workers-types';

export interface ApiToken {
	id: string;
	userId: string;
	tokenHash: string;
	name: string;
	lastUsedAt: number | null;
	expiresAt: number | null;
	createdAt: number;
}

/**
 * Generate a cryptographically secure API token
 * Format: mc_live_<32 random hex characters>
 */
export function generateApiToken(): string {
	const randomBytes = new Uint8Array(32);
	crypto.getRandomValues(randomBytes);
	const hex = Array.from(randomBytes)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	return `mc_live_${hex}`;
}

/**
 * Hash an API token for secure storage
 * Uses SHA-256
 */
export async function hashApiToken(token: string): Promise<string> {
	const encoder = new TextEncoder();
	const data = encoder.encode(token);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	const hashArray = Array.from(new Uint8Array(hashBuffer));
	return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Create a new API token for a user
 * Returns the plaintext token (only time it's visible) and the stored record
 */
export async function createApiToken(
	db: D1Database,
	userId: string,
	name: string,
	expiresIn?: string // e.g., "30d", "1y", null for no expiration
): Promise<{ token: string; record: ApiToken }> {
	const token = generateApiToken();
	const tokenHash = await hashApiToken(token);
	const id = crypto.randomUUID();

	let expiresAt: number | null = null;
	if (expiresIn) {
		expiresAt = getExpirationTimestamp(expiresIn);
	}

	const now = Math.floor(Date.now() / 1000);

	await db
		.prepare(
			`INSERT INTO api_tokens (id, user_id, token_hash, name, expires_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(id, userId, tokenHash, name, expiresAt, now)
		.run();

	const record: ApiToken = {
		id,
		userId,
		tokenHash,
		name,
		lastUsedAt: null,
		expiresAt,
		createdAt: now
	};

	return { token, record };
}

/**
 * Validate an API token and return the associated user ID
 * Also updates last_used_at timestamp
 */
export async function validateApiToken(
	db: D1Database,
	token: string
): Promise<string | null> {
	const tokenHash = await hashApiToken(token);
	const now = Math.floor(Date.now() / 1000);

	// Find token and check expiration
	const result = await db
		.prepare(
			`SELECT id, user_id, expires_at FROM api_tokens
			WHERE token_hash = ?`
		)
		.bind(tokenHash)
		.first<{ id: string; user_id: string; expires_at: number | null }>();

	if (!result) {
		return null;
	}

	// Check if expired
	if (result.expires_at && result.expires_at < now) {
		return null;
	}

	// Update last_used_at
	await db
		.prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?')
		.bind(now, result.id)
		.run();

	return result.user_id;
}

/**
 * Revoke an API token by ID
 */
export async function revokeApiToken(db: D1Database, tokenId: string): Promise<boolean> {
	const result = await db.prepare('DELETE FROM api_tokens WHERE id = ?').bind(tokenId).run();

	return result.meta.changes > 0;
}

/**
 * List all API tokens for a user
 */
export async function listApiTokens(db: D1Database, userId: string): Promise<ApiToken[]> {
	const results = await db
		.prepare(
			`SELECT id, user_id, token_hash, name, last_used_at, expires_at, created_at
			FROM api_tokens
			WHERE user_id = ?
			ORDER BY created_at DESC`
		)
		.bind(userId)
		.all<ApiToken>();

	return results.results || [];
}

/**
 * Get expiration timestamp for a duration string
 */
function getExpirationTimestamp(duration: string): number {
	const now = Math.floor(Date.now() / 1000);
	const match = duration.match(/^(\d+)([smhdy])$/);

	if (!match) {
		throw new Error('Invalid duration format. Use format like: 30d, 1y, 24h');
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
		case 'y':
			return now + num * 31536000;
		default:
			throw new Error('Invalid duration unit');
	}
}
