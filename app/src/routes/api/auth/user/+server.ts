import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

// Update user profile
export const PATCH: RequestHandler = async ({ request, locals }) => {
	const userId = locals.userId;

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const { displayName } = await request.json();

	if (!displayName || displayName.length < 1 || displayName.length > 50) {
		throw error(400, 'Display name must be 1-50 characters');
	}

	await locals.storage.updateUser(userId, { displayName });

	return json({ success: true });
};

// Get current user
export const GET: RequestHandler = async ({ locals }) => {
	const userId = locals.userId;

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const user = await locals.storage.getUser(userId);

	if (!user) {
		throw error(404, 'User not found');
	}

	return json({
		id: user.id,
		displayName: user.displayName,
		createdAt: user.createdAt
	});
};
