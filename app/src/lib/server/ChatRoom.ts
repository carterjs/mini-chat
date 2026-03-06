/**
 * ChatRoom Durable Object
 * Handles WebSocket connections and real-time messaging for a single room
 */

import { getActiveAgents, shouldTriggerAgent, logWebhookDelivery } from './agents/registry';
import { sendWebhook } from './agents/webhook';
import type { WebhookPayload } from './agents/types';

export interface Env {
	DB: D1Database;
	CHATROOM: DurableObjectNamespace;
}

interface Session {
	webSocket: WebSocket;
	userId: string;
	userName: string;
	quit?: boolean;
}

export class ChatRoom implements DurableObject {
	private sessions: Set<Session>;
	private roomName: string;

	constructor(private state: DurableObjectState, private env: Env) {
		this.sessions = new Set();
		this.roomName = state.id.name || 'unknown';
	}

	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);

		// Handle broadcast endpoint (for HTTP-based message posting)
		if (url.pathname === '/broadcast' && request.method === 'POST') {
			const message = await request.json();
			this.broadcast(message);

			// Trigger webhooks for agents
			await this.triggerAgentWebhooks(message);

			return new Response('OK', { status: 200 });
		}

		// Handle WebSocket upgrade
		if (request.headers.get('Upgrade') !== 'websocket') {
			return new Response('Expected WebSocket', { status: 426 });
		}

		// Get user info from URL params
		const userId = url.searchParams.get('userId');
		const userName = url.searchParams.get('userName');

		if (!userId || !userName) {
			return new Response('Missing userId or userName', { status: 400 });
		}

		// Create WebSocket pair
		const pair = new WebSocketPair();
		const [client, server] = Object.values(pair);

		// Accept the WebSocket
		server.accept();

		// Create session
		const session: Session = {
			webSocket: server,
			userId,
			userName
		};

		this.sessions.add(session);

		// Set up message handler
		server.addEventListener('message', async (event) => {
			try {
				const data = JSON.parse(event.data as string);
				await this.handleMessage(session, data);
			} catch (err) {
				console.error('Error handling message:', err);
				session.webSocket.send(JSON.stringify({
					type: 'error',
					message: 'Invalid message format'
				}));
			}
		});

		// Handle close
		server.addEventListener('close', () => {
			this.sessions.delete(session);
			this.broadcast({
				type: 'event',
				content: `${session.userName} left`
			}, session);
		});

		// Get room info and recent messages
		const room = await this.env.DB.prepare(
			`SELECT * FROM rooms WHERE name = ?`
		).bind(this.roomName).first();

		let messages = [];
		if (room) {
			const messagesResult = await this.env.DB.prepare(`
				SELECT m.*, u.display_name as user_name
				FROM messages m
				LEFT JOIN users u ON m.user_id = u.id
				WHERE m.room_id = ?
				ORDER BY m.created_at DESC
				LIMIT 50
			`).bind(room.id).all();

			messages = (messagesResult.results || []).reverse();
		}

		// Send room info with history
		server.send(JSON.stringify({
			type: 'room_info',
			room: this.roomName,
			topic: room?.topic,
			users: Array.from(this.sessions).map(s => ({
				id: s.userId,
				name: s.userName
			})),
			messages
		}));

		// Send join event to others
		this.broadcast({
			type: 'event',
			content: `${userName} joined`
		}, session);

		return new Response(null, {
			status: 101,
			webSocket: client
		});
	}

	private async handleMessage(session: Session, data: any) {
		switch (data.type) {
			case 'chat':
				// Get room from database
				const room = await this.env.DB.prepare(
					`SELECT id FROM rooms WHERE name = ?`
				).bind(this.roomName).first();

				if (!room) {
					session.webSocket.send(JSON.stringify({
						type: 'error',
						message: 'Room not found'
					}));
					return;
				}

				// Persist message to D1
				const messageId = crypto.randomUUID();
				const timestamp = Math.floor(Date.now() / 1000);

				await this.env.DB.prepare(`
					INSERT INTO messages (id, room_id, user_id, content, created_at)
					VALUES (?, ?, ?, ?, ?)
				`).bind(messageId, room.id, session.userId, data.content, timestamp).run();

				// Update room timestamp (keep alive)
				await this.env.DB.prepare(`
					UPDATE rooms SET updated_at = unixepoch() WHERE id = ?
				`).bind(room.id).run();

				// Broadcast to all sessions
				const broadcastMessage = {
					type: 'chat',
					id: messageId,
					userId: session.userId,
					userName: session.userName,
					content: data.content,
					timestamp
				};
				this.broadcast(broadcastMessage);

				// Trigger webhooks for agents
				await this.triggerAgentWebhooks(broadcastMessage);
				break;

			case 'ping':
				session.webSocket.send(JSON.stringify({ type: 'pong' }));
				break;

			default:
				session.webSocket.send(JSON.stringify({
					type: 'error',
					message: 'Unknown message type'
				}));
		}
	}

	private broadcast(message: any, exclude?: Session) {
		const json = JSON.stringify(message);
		for (const session of this.sessions) {
			if (session !== exclude && !session.quit) {
				try {
					session.webSocket.send(json);
				} catch (err) {
					// Mark as quit if send fails
					session.quit = true;
				}
			}
		}
	}

	async alarm() {
		// Periodic cleanup or soft expiration check
		// Can be used to implement auto-expiration for ephemeral rooms
	}

	private async triggerAgentWebhooks(message: any) {
		// Only trigger on chat messages
		if (message.type !== 'chat') {
			return;
		}

		try {
			// Get room ID from database
			const room = await this.env.DB.prepare('SELECT id FROM rooms WHERE name = ?')
				.bind(this.roomName)
				.first<{ id: string }>();

			if (!room) {
				return;
			}

			// Get active agents for this room
			const agents = await getActiveAgents(this.env.DB, room.id);

			if (agents.length === 0) {
				return;
			}

			// Filter agents based on trigger config
			const triggeredAgents = agents.filter((agent) =>
				shouldTriggerAgent(agent, {
					content: message.content,
					userId: message.userId
				})
			);

			if (triggeredAgents.length === 0) {
				return;
			}

			// Prepare webhook payload
			const payload: WebhookPayload = {
				event: 'message.created',
				roomId: room.id,
				roomName: this.roomName,
				message: {
					id: message.id,
					content: message.content,
					userId: message.userId,
					userName: message.userName,
					createdAt: message.timestamp
				},
				agent: {
					id: '', // Will be set per agent
					userId: '' // Will be set per agent
				}
			};

			// Send webhooks in parallel
			const webhookPromises = triggeredAgents.map(async (agent) => {
				const agentPayload = {
					...payload,
					agent: {
						id: agent.id,
						userId: agent.userId
					}
				};

				const result = await sendWebhook(agent, agentPayload, { timeout: 5000 });

				// Log webhook delivery
				await logWebhookDelivery(this.env.DB, {
					roomAgentId: agent.id,
					messageId: message.id,
					statusCode: result.statusCode,
					responseTimeMs: result.responseTimeMs,
					error: result.error
				});

				return result;
			});

			await Promise.allSettled(webhookPromises);
		} catch (err) {
			console.error('Error triggering agent webhooks:', err);
			// Don't fail the message delivery if webhooks fail
		}
	}
}
