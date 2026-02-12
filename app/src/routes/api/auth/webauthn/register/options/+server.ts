import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import {
	generateRegistrationOptions,
	type PublicKeyCredentialCreationOptionsJSON
} from '@simplewebauthn/server';

// Generate WebAuthn registration options
export const POST: RequestHandler = async ({ locals, platform }) => {
	const userId = locals.userId;

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const user = await locals.storage.getUser(userId);

	if (!user) {
		throw error(404, 'User not found');
	}

	const env = platform?.env;
	const rpName = env?.WEBAUTHN_RP_NAME || 'Mini Chat';
	const rpID = env?.WEBAUTHN_RP_ID || 'localhost';

	// Get existing credentials for this user
	const existingCredentials = await locals.storage.getCredentialsByUser(userId);

	const options: PublicKeyCredentialCreationOptionsJSON =
		await generateRegistrationOptions({
			rpName,
			rpID,
			userID: new TextEncoder().encode(userId),
			userName: user.displayName || userId,
			attestationType: 'none',
			excludeCredentials: existingCredentials.map((cred) => ({
				id: cred.credentialId,
				type: 'public-key'
			})),
			authenticatorSelection: {
				residentKey: 'preferred',
				userVerification: 'preferred',
				authenticatorAttachment: 'platform'
			}
		});

	// Store challenge in session (or platform KV for Cloudflare)
	// For simplicity, we'll return it and expect client to send it back
	// In production, store in a temporary cache

	return json(options);
};
