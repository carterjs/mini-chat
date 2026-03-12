import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

// Get messages for a room
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const { room } = params;
	const limit = parseInt(url.searchParams.get('limit') || '50');
	const before = url.searchParams.get('before');

	// Get room to get ID
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	const messages = await locals.storage.getMessages(
		roomData.id,
		limit,
		before ? parseInt(before) : undefined
	);

	return json({
		messages,
		hasMore: messages.length === limit
	});
};

// Search messages in a room
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const { room } = params;
	const body = await request.json();
	const { query } = body;

	if (!query) {
		throw error(400, 'Missing query');
	}

	// Get room to get ID
	const roomData = await locals.storage.getRoom(room);
	if (!roomData) {
		throw error(404, 'Room not found');
	}

	const messages = await locals.storage.searchMessages(roomData.id, query);

	return json({ messages });
};
