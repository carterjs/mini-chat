/**
 * Agent system types
 */

export interface RoomAgent {
	id: string;
	roomId: string;
	userId: string; // The agent's user account
	webhookUrl: string;
	webhookSecret: string | null;
	triggerConfig: TriggerConfig;
	isActive: boolean;
	createdBy: string;
	createdAt: number;
	updatedAt: number;
}

export interface TriggerConfig {
	type: 'all' | 'mentions' | 'keywords' | 'none';
	keywords?: string[]; // For keyword triggers
	includeOwnMessages?: boolean; // Whether to trigger on agent's own messages
}

export interface WebhookPayload {
	event: 'message.created';
	roomId: string;
	roomName: string;
	message: {
		id: string;
		content: string;
		userId: string | null;
		userName: string | null;
		createdAt: number;
	};
	agent: {
		id: string;
		userId: string;
	};
}

export interface WebhookResponse {
	// Agent can optionally respond with a message
	reply?: {
		content: string;
	};
}

export interface WebhookLog {
	id: string;
	roomAgentId: string;
	messageId: string | null;
	statusCode: number | null;
	responseTimeMs: number;
	error: string | null;
	createdAt: number;
}
