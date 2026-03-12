import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import {
	verifyAuthenticationResponse,
	type AuthenticationResponseJSON
} from '@simplewebauthn/server';
import { createSessionToken, getExpirationTimestamp } from '$lib/server/auth/utils';

// Verify WebAuthn authentication
export const POST: RequestHandler = async ({
	request,
	locals,
	platform,
	cookies
}) => {
	const body = await request.json();
	const { response, expectedChallenge, userId } = body as {
		response: AuthenticationResponseJSON;
		expectedChallenge: string;
		userId: string;
	};

	if (!userId) {
		throw error(400, 'Missing userId');
	}

	// Get credential
	const credentialId = Buffer.from(response.id, 'base64').toString('base64');
	const credential = await locals.storage.getCredential(credentialId);

	if (!credential || credential.userId !== userId) {
		throw error(404, 'Credential not found');
	}

	const env = platform?.env;
	const rpID = env?.WEBAUTHN_RP_ID || 'localhost';
	const origin = env?.WEBAUTHN_ORIGIN || 'http://localhost:5173';

	try {
		const verification = await verifyAuthenticationResponse({
			response,
			expectedChallenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
			credential: {
				id: credential.credentialId,
				publicKey: new Uint8Array(credential.credentialPublicKey),
				counter: credential.counter
			}
		});

		if (!verification.verified) {
			throw error(400, 'Authentication verification failed');
		}

		// Update credential counter
		await locals.storage.updateCredential(credential.id, {
			counter: verification.authenticationInfo.newCounter,
			lastUsedAt: Math.floor(Date.now() / 1000)
		});

		// Get user
		const user = await locals.storage.getUser(userId);

		if (!user) {
			throw error(404, 'User not found');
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
			verified: true,
			user: {
				id: user.id,
				displayName: user.displayName
			},
			token
		});
	} catch (err: any) {
		console.error('WebAuthn authentication error:', err);
		throw error(400, err.message || 'Authentication failed');
	}
};
