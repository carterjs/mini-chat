import type { RequestHandler } from './$types';
import type { Env } from '$lib/server/ChatRoom';
import { error } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ request, platform, url, locals }) => {
	// Check authentication
	const userId = locals.userId;
	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	// Get user info
	const user = await locals.storage.getUser(userId);
	if (!user) {
		throw error(404, 'User not found');
	}

	// Cloudflare platform object
	const env = platform?.env as Env;

	if (!env?.CHATROOM) {
		throw error(500, 'Durable Objects not available');
	}

	// Get room name from query params
	const roomName = url.searchParams.get('room');

	if (!roomName) {
		throw error(400, 'Missing room parameter');
	}

	// Ensure room exists in database
	let room = await locals.storage.getRoom(roomName);
	if (!room) {
		// Create room
		room = await locals.storage.createRoom({
			id: crypto.randomUUID(),
			name: roomName,
			ownerId: userId,
			isDurable: false
		});
	}

	// Get or create Durable Object for this room
	const durableId = env.CHATROOM.idFromName(roomName);
	const durableRoom = env.CHATROOM.get(durableId);

	// Build request URL with authenticated user info
	const wsUrl = new URL(request.url);
	wsUrl.searchParams.set('userId', userId);
	wsUrl.searchParams.set('userName', user.displayName || 'Anonymous');

	// Create new request with auth info
	const authedRequest = new Request(wsUrl.toString(), request);

	// Forward the WebSocket upgrade request to the Durable Object
	return durableRoom.fetch(authedRequest);
};
