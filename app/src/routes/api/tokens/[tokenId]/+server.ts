import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { revokeApiToken } from '$lib/server/auth/tokens';

// Revoke an API token
export const DELETE: RequestHandler = async ({ params, locals, platform }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const { tokenId } = params;

	// Verify the token belongs to this user
	const tokenRecord = await platform!.env.DB.prepare(
		'SELECT user_id FROM api_tokens WHERE id = ?'
	)
		.bind(tokenId)
		.first<{ user_id: string }>();

	if (!tokenRecord) {
		throw error(404, 'Token not found');
	}

	if (tokenRecord.user_id !== locals.userId) {
		throw error(403, 'You do not own this token');
	}

	const success = await revokeApiToken(platform!.env.DB, tokenId);

	if (!success) {
		throw error(500, 'Failed to revoke token');
	}

	return json({ success: true });
};
