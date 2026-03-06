import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

/**
 * POST /api/rooms/:room/send
 * Send a message to a room (for agents using API tokens)
 * Requires Bearer token authentication
 */
export const POST: RequestHandler = async ({ params, request, locals, platform }) => {
	// Must be authenticated with API token
	if (!locals.userId) {
		throw error(401, 'Authentication required. Use Bearer token.');
	}

	const { room } = params;

	// Get room to verify it exists
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	const body = await request.json();
	const { content } = body;

	if (!content || typeof content !== 'string' || content.trim().length === 0) {
		throw error(400, 'Message content is required');
	}

	if (content.length > 4000) {
		throw error(400, 'Message content too long (max 4000 characters)');
	}

	// Get user info
	const user = await platform!.env.DB.prepare('SELECT display_name FROM users WHERE id = ?')
		.bind(locals.userId)
		.first<{ display_name: string }>();

	if (!user) {
		throw error(404, 'User not found');
	}

	// Create message in database
	const messageId = crypto.randomUUID();
	const timestamp = Math.floor(Date.now() / 1000);

	await platform!.env.DB.prepare(
		`INSERT INTO messages (id, room_id, user_id, content, created_at)
		VALUES (?, ?, ?, ?, ?)`
	)
		.bind(messageId, roomData.id, locals.userId, content.trim(), timestamp)
		.run();

	// Update room timestamp
	await platform!.env.DB.prepare('UPDATE rooms SET updated_at = ? WHERE id = ?')
		.bind(timestamp, roomData.id)
		.run();

	// Get the Durable Object to broadcast the message
	const roomId = platform!.env.CHATROOM.idFromName(room);
	const roomStub = platform!.env.CHATROOM.get(roomId);

	// Send broadcast request to the Durable Object
	try {
		await roomStub.fetch('http://internal/broadcast', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				type: 'chat',
				id: messageId,
				userId: locals.userId,
				userName: user.display_name || 'Unknown',
				content: content.trim(),
				timestamp
			})
		});
	} catch (err) {
		console.error('Failed to broadcast message to room:', err);
		// Message is still persisted, just not broadcast in real-time
	}

	return json(
		{
			message: {
				id: messageId,
				roomId: roomData.id,
				userId: locals.userId,
				content: content.trim(),
				createdAt: timestamp
			}
		},
		{ status: 201 }
	);
};
