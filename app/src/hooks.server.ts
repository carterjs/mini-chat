import type { Handle } from '@sveltejs/kit';
import { D1StorageAdapter } from '$lib/server/storage/d1-adapter';
import type { StorageAdapter } from '$lib/server/storage/types';
import { D1PermissionsAdapter } from '$lib/server/permissions/d1-permissions';
import type { PermissionsAdapter } from '$lib/server/permissions/types';
import { verifySessionToken } from '$lib/server/auth/utils';
import { validateApiToken } from '$lib/server/auth/tokens';

export const handle: Handle = async ({ event, resolve }) => {
	// Initialize storage adapter based on environment
	let storage: StorageAdapter;
	let permissions: PermissionsAdapter;

	if (event.platform?.env?.DB) {
		// Production: Use Cloudflare D1
		storage = new D1StorageAdapter(event.platform.env.DB);
		permissions = new D1PermissionsAdapter(event.platform.env.DB);
	} else {
		// Local dev: Use in-memory or file-based SQLite
		// For now, throw error with helpful message
		throw new Error(
			'Database not initialized. For local dev, run: npm run dev\n' +
			'For Cloudflare, ensure D1 database is set up: wrangler d1 create mini-chat'
		);
	}

	// Make storage and permissions available to all routes via locals
	event.locals.storage = storage;
	event.locals.permissions = permissions;

	// Check for API token (Bearer token) first
	const authHeader = event.request.headers.get('Authorization');
	if (authHeader?.startsWith('Bearer ')) {
		const token = authHeader.slice(7); // Remove 'Bearer ' prefix
		try {
			const userId = await validateApiToken(event.platform!.env.DB, token);
			if (userId) {
				event.locals.userId = userId;
			}
		} catch (err) {
			// Invalid API token - ignore and continue
		}
	}

	// If no API token, check for session token
	if (!event.locals.userId) {
		const sessionToken = event.cookies.get('session');
		if (sessionToken) {
			try {
				const jwtSecret = event.platform?.env?.JWT_SECRET || 'dev-secret-key';
				const payload = await verifySessionToken(sessionToken, jwtSecret);
				event.locals.userId = payload.userId;
			} catch (err) {
				// Invalid or expired token - clear cookie
				event.cookies.delete('session', { path: '/' });
			}
		}
	}

	return resolve(event);
};
