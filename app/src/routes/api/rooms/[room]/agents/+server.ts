import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { registerAgent, getActiveAgents } from '$lib/server/agents/registry';
import type { TriggerConfig } from '$lib/server/agents/types';

// List all agents in a room
export const GET: RequestHandler = async ({ params, locals, platform }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const { room } = params;

	// Get room to verify it exists and get ID
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	// TODO: Check permissions - user should be able to view room members

	const agents = await getActiveAgents(platform!.env.DB, roomData.id);

	return json({ agents });
};

// Register a new agent in the room
export const POST: RequestHandler = async ({ params, locals, platform, request }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const { room } = params;

	// Get room to verify it exists and get ID
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	// TODO: Check permissions - user should have agent management permission

	const body = await request.json();
	const { agentUserId, webhookUrl, webhookSecret, triggerConfig, displayName } = body;

	// Validate required fields
	if (!agentUserId || typeof agentUserId !== 'string') {
		throw error(400, 'agentUserId is required');
	}

	if (!webhookUrl || typeof webhookUrl !== 'string') {
		throw error(400, 'webhookUrl is required');
	}

	// Validate URL
	try {
		new URL(webhookUrl);
	} catch {
		throw error(400, 'Invalid webhookUrl');
	}

	// Validate trigger config if provided
	let parsedTriggerConfig: TriggerConfig | undefined;
	if (triggerConfig) {
		if (
			!triggerConfig.type ||
			!['all', 'mentions', 'keywords', 'none'].includes(triggerConfig.type)
		) {
			throw error(400, 'Invalid trigger config type');
		}
		parsedTriggerConfig = triggerConfig;
	}

	// Verify agent user exists
	const agentUser = await platform!.env.DB.prepare('SELECT id, user_type FROM users WHERE id = ?')
		.bind(agentUserId)
		.first<{ id: string; user_type: string }>();

	if (!agentUser) {
		throw error(404, 'Agent user not found');
	}

	if (agentUser.user_type !== 'agent') {
		throw error(400, 'User is not an agent account');
	}

	try {
		const agent = await registerAgent(platform!.env.DB, {
			roomId: roomData.id,
			userId: agentUserId,
			webhookUrl,
			webhookSecret,
			triggerConfig: parsedTriggerConfig,
			createdBy: locals.userId
		});

		// If display name provided, update the agent user's display name
		if (displayName && typeof displayName === 'string') {
			await platform!.env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?')
				.bind(displayName.trim(), agentUserId)
				.run();
		}

		return json({ agent }, { status: 201 });
	} catch (err: any) {
		if (err.message?.includes('UNIQUE constraint failed')) {
			throw error(409, 'Agent already registered in this room');
		}
		console.error('Failed to register agent:', err);
		throw error(500, 'Failed to register agent');
	}
};
