/**
 * Agent Registry
 * Manages agent registration, configuration, and lifecycle
 */

import type { D1Database } from '@cloudflare/workers-types';
import type { RoomAgent, TriggerConfig, WebhookLog } from './types';

/**
 * Register a new agent in a room
 */
export async function registerAgent(
	db: D1Database,
	params: {
		roomId: string;
		userId: string; // The agent's user account
		webhookUrl: string;
		webhookSecret?: string;
		triggerConfig?: TriggerConfig;
		createdBy: string;
	}
): Promise<RoomAgent> {
	const id = crypto.randomUUID();
	const now = Math.floor(Date.now() / 1000);

	const triggerConfig = params.triggerConfig || { type: 'all' };
	const triggerConfigJson = JSON.stringify(triggerConfig);

	await db
		.prepare(
			`INSERT INTO room_agents
			(id, room_id, user_id, webhook_url, webhook_secret, trigger_config, is_active, created_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
		)
		.bind(
			id,
			params.roomId,
			params.userId,
			params.webhookUrl,
			params.webhookSecret || null,
			triggerConfigJson,
			params.createdBy,
			now,
			now
		)
		.run();

	return {
		id,
		roomId: params.roomId,
		userId: params.userId,
		webhookUrl: params.webhookUrl,
		webhookSecret: params.webhookSecret || null,
		triggerConfig,
		isActive: true,
		createdBy: params.createdBy,
		createdAt: now,
		updatedAt: now
	};
}

/**
 * Get all active agents in a room
 */
export async function getActiveAgents(db: D1Database, roomId: string): Promise<RoomAgent[]> {
	const results = await db
		.prepare(
			`SELECT id, room_id, user_id, webhook_url, webhook_secret, trigger_config,
			is_active, created_by, created_at, updated_at
			FROM room_agents
			WHERE room_id = ? AND is_active = 1`
		)
		.bind(roomId)
		.all<{
			id: string;
			room_id: string;
			user_id: string;
			webhook_url: string;
			webhook_secret: string | null;
			trigger_config: string;
			is_active: number;
			created_by: string;
			created_at: number;
			updated_at: number;
		}>();

	return (results.results || []).map((row) => ({
		id: row.id,
		roomId: row.room_id,
		userId: row.user_id,
		webhookUrl: row.webhook_url,
		webhookSecret: row.webhook_secret,
		triggerConfig: JSON.parse(row.trigger_config),
		isActive: row.is_active === 1,
		createdBy: row.created_by,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	}));
}

/**
 * Get a specific agent by ID
 */
export async function getAgent(db: D1Database, agentId: string): Promise<RoomAgent | null> {
	const row = await db
		.prepare(
			`SELECT id, room_id, user_id, webhook_url, webhook_secret, trigger_config,
			is_active, created_by, created_at, updated_at
			FROM room_agents
			WHERE id = ?`
		)
		.bind(agentId)
		.first<{
			id: string;
			room_id: string;
			user_id: string;
			webhook_url: string;
			webhook_secret: string | null;
			trigger_config: string;
			is_active: number;
			created_by: string;
			created_at: number;
			updated_at: number;
		}>();

	if (!row) return null;

	return {
		id: row.id,
		roomId: row.room_id,
		userId: row.user_id,
		webhookUrl: row.webhook_url,
		webhookSecret: row.webhook_secret,
		triggerConfig: JSON.parse(row.trigger_config),
		isActive: row.is_active === 1,
		createdBy: row.created_by,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	};
}

/**
 * Update agent configuration
 */
export async function updateAgent(
	db: D1Database,
	agentId: string,
	updates: {
		webhookUrl?: string;
		webhookSecret?: string;
		triggerConfig?: TriggerConfig;
		isActive?: boolean;
	}
): Promise<boolean> {
	const setParts: string[] = [];
	const values: unknown[] = [];

	if (updates.webhookUrl !== undefined) {
		setParts.push('webhook_url = ?');
		values.push(updates.webhookUrl);
	}

	if (updates.webhookSecret !== undefined) {
		setParts.push('webhook_secret = ?');
		values.push(updates.webhookSecret);
	}

	if (updates.triggerConfig !== undefined) {
		setParts.push('trigger_config = ?');
		values.push(JSON.stringify(updates.triggerConfig));
	}

	if (updates.isActive !== undefined) {
		setParts.push('is_active = ?');
		values.push(updates.isActive ? 1 : 0);
	}

	if (setParts.length === 0) {
		return false;
	}

	setParts.push('updated_at = ?');
	values.push(Math.floor(Date.now() / 1000));

	values.push(agentId);

	const sql = `UPDATE room_agents SET ${setParts.join(', ')} WHERE id = ?`;

	const result = await db.prepare(sql).bind(...values).run();

	return result.meta.changes > 0;
}

/**
 * Remove an agent from a room
 */
export async function removeAgent(db: D1Database, agentId: string): Promise<boolean> {
	const result = await db.prepare('DELETE FROM room_agents WHERE id = ?').bind(agentId).run();

	return result.meta.changes > 0;
}

/**
 * Log a webhook delivery attempt
 */
export async function logWebhookDelivery(
	db: D1Database,
	params: {
		roomAgentId: string;
		messageId?: string;
		statusCode?: number;
		responseTimeMs: number;
		error?: string;
	}
): Promise<void> {
	const id = crypto.randomUUID();
	const now = Math.floor(Date.now() / 1000);

	await db
		.prepare(
			`INSERT INTO webhook_logs
			(id, room_agent_id, message_id, status_code, response_time_ms, error, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			params.roomAgentId,
			params.messageId || null,
			params.statusCode || null,
			params.responseTimeMs,
			params.error || null,
			now
		)
		.run();
}

/**
 * Get recent webhook logs for an agent
 */
export async function getWebhookLogs(
	db: D1Database,
	agentId: string,
	limit: number = 50
): Promise<WebhookLog[]> {
	const results = await db
		.prepare(
			`SELECT id, room_agent_id, message_id, status_code, response_time_ms, error, created_at
			FROM webhook_logs
			WHERE room_agent_id = ?
			ORDER BY created_at DESC
			LIMIT ?`
		)
		.bind(agentId, limit)
		.all<{
			id: string;
			room_agent_id: string;
			message_id: string | null;
			status_code: number | null;
			response_time_ms: number;
			error: string | null;
			created_at: number;
		}>();

	return (results.results || []).map((row) => ({
		id: row.id,
		roomAgentId: row.room_agent_id,
		messageId: row.message_id,
		statusCode: row.status_code,
		responseTimeMs: row.response_time_ms,
		error: row.error,
		createdAt: row.created_at
	}));
}

/**
 * Check if a message should trigger an agent based on its trigger config
 */
export function shouldTriggerAgent(
	agent: RoomAgent,
	message: {
		content: string;
		userId: string | null;
	}
): boolean {
	// Don't trigger on agent's own messages unless explicitly configured
	if (!agent.triggerConfig.includeOwnMessages && message.userId === agent.userId) {
		return false;
	}

	switch (agent.triggerConfig.type) {
		case 'all':
			return true;

		case 'mentions':
			// Check if message contains @agentname or similar
			// For now, simplified - just check if agent user ID is in message
			return message.content.includes(`@${agent.userId}`);

		case 'keywords':
			if (!agent.triggerConfig.keywords || agent.triggerConfig.keywords.length === 0) {
				return false;
			}
			const lowerContent = message.content.toLowerCase();
			return agent.triggerConfig.keywords.some((keyword) =>
				lowerContent.includes(keyword.toLowerCase())
			);

		case 'none':
			return false;

		default:
			return false;
	}
}
