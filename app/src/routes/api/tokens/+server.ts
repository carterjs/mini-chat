import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { createApiToken, listApiTokens } from '$lib/server/auth/tokens';

// List all API tokens for the authenticated user
export const GET: RequestHandler = async ({ locals, platform }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const tokens = await listApiTokens(platform!.env.DB, locals.userId);

	// Don't return the token hashes
	const sanitized = tokens.map((t) => ({
		id: t.id,
		name: t.name,
		lastUsedAt: t.lastUsedAt,
		expiresAt: t.expiresAt,
		createdAt: t.createdAt
	}));

	return json({ tokens: sanitized });
};

// Create a new API token
export const POST: RequestHandler = async ({ locals, platform, request }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const body = await request.json();
	const { name, expiresIn } = body;

	if (!name || typeof name !== 'string' || name.trim().length === 0) {
		throw error(400, 'Token name is required');
	}

	if (expiresIn && typeof expiresIn !== 'string') {
		throw error(400, 'Invalid expiresIn format. Use format like: 30d, 1y, 24h');
	}

	try {
		const { token, record } = await createApiToken(
			platform!.env.DB,
			locals.userId,
			name.trim(),
			expiresIn
		);

		return json(
			{
				token, // Only time this is visible!
				id: record.id,
				name: record.name,
				expiresAt: record.expiresAt,
				createdAt: record.createdAt,
				warning: 'Save this token now. You will not be able to see it again.'
			},
			{ status: 201 }
		);
	} catch (err) {
		console.error('Failed to create API token:', err);
		throw error(500, 'Failed to create API token');
	}
};
