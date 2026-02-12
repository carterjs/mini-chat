import type { RequestHandler } from './$types';
import type { Env } from '$lib/server/ChatRoom';

export const GET: RequestHandler = async ({ request, platform, url }) => {
	// Cloudflare platform object
	const env = platform?.env as Env;

	if (!env?.CHATROOM) {
		return new Response('Durable Objects not available', { status: 500 });
	}

	// Get room name from query params
	const roomName = url.searchParams.get('room');
	const userId = url.searchParams.get('userId');
	const userName = url.searchParams.get('userName');

	if (!roomName || !userId || !userName) {
		return new Response('Missing required parameters', { status: 400 });
	}

	// Get or create Durable Object for this room
	const id = env.CHATROOM.idFromName(roomName);
	const room = env.CHATROOM.get(id);

	// Forward the WebSocket upgrade request to the Durable Object
	return room.fetch(request);
};
