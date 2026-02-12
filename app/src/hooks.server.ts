import type { Handle } from '@sveltejs/kit';
import { D1StorageAdapter } from '$lib/server/storage/d1-adapter';
import type { StorageAdapter } from '$lib/server/storage/types';

export const handle: Handle = async ({ event, resolve }) => {
	// Initialize storage adapter based on environment
	let storage: StorageAdapter;

	if (event.platform?.env?.DB) {
		// Production: Use Cloudflare D1
		storage = new D1StorageAdapter(event.platform.env.DB);
	} else {
		// Local dev: Use in-memory or file-based SQLite
		// For now, throw error with helpful message
		throw new Error(
			'Database not initialized. For local dev, run: npm run dev\n' +
			'For Cloudflare, ensure D1 database is set up: wrangler d1 create mini-chat'
		);
	}

	// Make storage available to all routes via locals
	event.locals.storage = storage;

	return resolve(event);
};
