import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { getAgent, updateAgent, removeAgent } from '$lib/server/agents/registry';
import type { TriggerConfig } from '$lib/server/agents/types';

// Get a specific agent
export const GET: RequestHandler = async ({ params, locals, platform }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const { room, agentId } = params;

	// Get room to verify it exists
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	const agent = await getAgent(platform!.env.DB, agentId);
	if (!agent) {
		throw error(404, 'Agent not found');
	}

	if (agent.roomId !== roomData.id) {
		throw error(404, 'Agent not found in this room');
	}

	return json({ agent });
};

// Update agent configuration
export const PATCH: RequestHandler = async ({ params, locals, platform, request }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const { room, agentId } = params;

	// Get room to verify it exists
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	const agent = await getAgent(platform!.env.DB, agentId);
	if (!agent) {
		throw error(404, 'Agent not found');
	}

	if (agent.roomId !== roomData.id) {
		throw error(404, 'Agent not found in this room');
	}

	// TODO: Check permissions - user should have agent management permission

	const body = await request.json();
	const { webhookUrl, webhookSecret, triggerConfig, isActive } = body;

	const updates: {
		webhookUrl?: string;
		webhookSecret?: string;
		triggerConfig?: TriggerConfig;
		isActive?: boolean;
	} = {};

	if (webhookUrl !== undefined) {
		if (typeof webhookUrl !== 'string') {
			throw error(400, 'Invalid webhookUrl');
		}
		try {
			new URL(webhookUrl);
		} catch {
			throw error(400, 'Invalid webhookUrl');
		}
		updates.webhookUrl = webhookUrl;
	}

	if (webhookSecret !== undefined) {
		if (webhookSecret !== null && typeof webhookSecret !== 'string') {
			throw error(400, 'Invalid webhookSecret');
		}
		updates.webhookSecret = webhookSecret;
	}

	if (triggerConfig !== undefined) {
		if (
			!triggerConfig.type ||
			!['all', 'mentions', 'keywords', 'none'].includes(triggerConfig.type)
		) {
			throw error(400, 'Invalid trigger config type');
		}
		updates.triggerConfig = triggerConfig;
	}

	if (isActive !== undefined) {
		if (typeof isActive !== 'boolean') {
			throw error(400, 'Invalid isActive');
		}
		updates.isActive = isActive;
	}

	const success = await updateAgent(platform!.env.DB, agentId, updates);

	if (!success) {
		throw error(500, 'Failed to update agent');
	}

	// Fetch updated agent
	const updatedAgent = await getAgent(platform!.env.DB, agentId);

	return json({ agent: updatedAgent });
};

// Remove agent from room
export const DELETE: RequestHandler = async ({ params, locals, platform }) => {
	if (!locals.userId) {
		throw error(401, 'Authentication required');
	}

	const { room, agentId } = params;

	// Get room to verify it exists
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	const agent = await getAgent(platform!.env.DB, agentId);
	if (!agent) {
		throw error(404, 'Agent not found');
	}

	if (agent.roomId !== roomData.id) {
		throw error(404, 'Agent not found in this room');
	}

	// TODO: Check permissions - user should have agent management permission

	const success = await removeAgent(platform!.env.DB, agentId);

	if (!success) {
		throw error(500, 'Failed to remove agent');
	}

	return json({ success: true });
};
