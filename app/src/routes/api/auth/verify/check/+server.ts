import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { hashPhone, createSessionToken, getExpirationTimestamp } from '$lib/server/auth/utils';

// Verify code and create session
export const POST: RequestHandler = async ({ request, locals, platform, cookies }) => {
	const { phone, code } = await request.json();

	if (!phone || !code) {
		throw error(400, 'Missing phone or code');
	}

	const phoneHash = await hashPhone(phone);

	// Get verification code
	const verification = await locals.storage.getVerificationCode?.(phoneHash);

	if (!verification) {
		throw error(404, 'No verification code found');
	}

	// Check expiration
	const now = Math.floor(Date.now() / 1000);
	if (verification.expiresAt < now) {
		await locals.storage.deleteVerificationCode?.(phoneHash);
		throw error(400, 'Verification code expired');
	}

	// Check attempts
	if (verification.attempts >= 5) {
		throw error(429, 'Too many attempts');
	}

	// Verify code
	if (verification.code !== code) {
		await locals.storage.incrementVerificationAttempts?.(phoneHash);
		throw error(400, 'Invalid verification code');
	}

	// Delete verification code
	await locals.storage.deleteVerificationCode?.(phoneHash);

	// Get or create user
	let user = await locals.storage.getUserByPhone(phoneHash);

	if (!user) {
		user = await locals.storage.createUser({
			id: crypto.randomUUID(),
			phoneHash
		});
	}

	// Create session
	const sessionId = crypto.randomUUID();
	const expiresAt = getExpirationTimestamp('30d');

	await locals.storage.createSession({
		id: sessionId,
		userId: user.id,
		expiresAt
	});

	// Create JWT token
	const env = platform?.env;
	const jwtSecret = env?.JWT_SECRET || 'dev-secret-key';

	const token = await createSessionToken(
		{
			userId: user.id,
			displayName: user.displayName
		},
		jwtSecret
	);

	// Set cookie
	cookies.set('session', token, {
		path: '/',
		httpOnly: true,
		secure: true,
		sameSite: 'lax',
		maxAge: 60 * 60 * 24 * 30 // 30 days
	});

	return json({
		success: true,
		user: {
			id: user.id,
			displayName: user.displayName
		},
		token
	});
};
