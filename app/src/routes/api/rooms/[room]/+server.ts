import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';

// Get room info
export const GET: RequestHandler = async ({ params, locals }) => {
	const { room } = params;
	const roomData = await locals.storage.getRoom(room);

	if (!roomData) {
		throw error(404, 'Room not found');
	}

	return json(roomData);
};

// Create or update room
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const { room } = params;
	const body = await request.json();

	const { userId, topic, isDurable } = body;

	// Check if room exists
	const existing = await locals.storage.getRoom(room);

	if (existing) {
		// Update existing room
		await locals.storage.updateRoom(room, {
			topic,
			isDurable: Boolean(isDurable)
		});
	} else {
		// Create new room
		await locals.storage.createRoom({
			id: crypto.randomUUID(),
			name: room,
			ownerId: userId,
			topic,
			isDurable: Boolean(isDurable)
		});
	}

	return json({ success: true });
};
