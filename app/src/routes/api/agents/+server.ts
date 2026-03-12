import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

// Create a new agent user account
export const POST: RequestHandler = async ({ locals, platform, request }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const body = await request.json();
	const { displayName } = body;

	if (!displayName || typeof displayName !== 'string' || displayName.trim().length === 0) {
		throw error(400, 'Display name is required');
	}

	// Create agent user account
	const agentId = crypto.randomUUID();
	const now = Math.floor(Date.now() / 1000);

	// Generate a unique phone_hash for the agent (we use a UUID since agents don't have phones)
	const phoneHash = `agent_${agentId}`;

	try {
		await platform!.env.DB.prepare(
			`INSERT INTO users (id, phone_hash, display_name, user_type, created_at, updated_at)
			VALUES (?, ?, ?, 'agent', ?, ?)`
		)
			.bind(agentId, phoneHash, displayName.trim(), now, now)
			.run();

		return json(
			{
				user: {
					id: agentId,
					displayName: displayName.trim(),
					userType: 'agent',
					createdAt: now
				}
			},
			{ status: 201 }
		);
	} catch (err: any) {
		console.error('Failed to create agent user:', err);
		throw error(500, 'Failed to create agent user');
	}
};
