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

		// Send join event
		this.broadcast({
			type: 'event',
			content: `${userName} joined`
		}, session);

		// Send room info
		server.send(JSON.stringify({
			type: 'room_info',
			room: this.roomName,
			users: Array.from(this.sessions).map(s => ({
				id: s.userId,
				name: s.userName
			}))
		}));

		return new Response(null, {
			status: 101,
			webSocket: client
		});
	}

	private async handleMessage(session: Session, data: any) {
		switch (data.type) {
			case 'chat':
				// Persist message to D1
				const messageId = crypto.randomUUID();
				await this.env.DB.prepare(`
					INSERT INTO messages (id, room_id, user_id, content)
					VALUES (?, ?, ?, ?)
				`).bind(messageId, this.roomName, session.userId, data.content).run();

				// Broadcast to all sessions
				this.broadcast({
					type: 'chat',
					id: messageId,
					userId: session.userId,
					userName: session.userName,
					content: data.content,
					timestamp: Date.now()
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
