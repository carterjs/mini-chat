/**
 * ChatRoom Durable Object
 * Handles WebSocket connections and real-time messaging for a single room
 */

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
		// Handle WebSocket upgrade
		if (request.headers.get('Upgrade') !== 'websocket') {
			return new Response('Expected WebSocket', { status: 426 });
		}

		// Get user info from URL params
		const url = new URL(request.url);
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
				this.broadcast({
					type: 'chat',
					id: messageId,
					userId: session.userId,
					userName: session.userName,
					content: data.content,
					timestamp
				});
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
}
