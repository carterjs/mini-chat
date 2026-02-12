import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import {
	generateAuthenticationOptions,
	type PublicKeyCredentialRequestOptionsJSON
} from '@simplewebauthn/server';

// Generate WebAuthn authentication options
export const POST: RequestHandler = async ({ request, locals, platform }) => {
	const { phoneHash } = await request.json();

	if (!phoneHash) {
		throw error(400, 'Missing phoneHash');
	}

	// Get user by phone
	const user = await locals.storage.getUserByPhone(phoneHash);

	if (!user) {
		throw error(404, 'User not found');
	}

	// Get credentials for this user
	const credentials = await locals.storage.getCredentialsByUser(user.id);

	if (credentials.length === 0) {
		throw error(404, 'No credentials registered');
	}

	const env = platform?.env;
	const rpID = env?.WEBAUTHN_RP_ID || 'localhost';

	const options: PublicKeyCredentialRequestOptionsJSON =
		await generateAuthenticationOptions({
			rpID,
			allowCredentials: credentials.map((cred) => ({
				id: cred.credentialId,
				type: 'public-key'
			})),
			userVerification: 'preferred'
		});

	return json({ options, userId: user.id });
};
