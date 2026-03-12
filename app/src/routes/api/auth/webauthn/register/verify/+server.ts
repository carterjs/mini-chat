import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import {
	verifyRegistrationResponse,
	type RegistrationResponseJSON
} from '@simplewebauthn/server';

// Verify WebAuthn registration
export const POST: RequestHandler = async ({ request, locals, platform }) => {
	const userId = locals.userId;

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const body = await request.json();
	const { response, expectedChallenge } = body as {
		response: RegistrationResponseJSON;
		expectedChallenge: string;
	};

	const env = platform?.env;
	const rpID = env?.WEBAUTHN_RP_ID || 'localhost';
	const origin = env?.WEBAUTHN_ORIGIN || 'http://localhost:5173';

	try {
		const verification = await verifyRegistrationResponse({
			response,
			expectedChallenge,
			expectedOrigin: origin,
			expectedRPID: rpID
		});

		if (!verification.verified || !verification.registrationInfo) {
			throw error(400, 'Registration verification failed');
		}

		const { credential } = verification.registrationInfo;

		// Store credential
		await locals.storage.createCredential({
			id: crypto.randomUUID(),
			userId,
			credentialId: Buffer.from(credential.id).toString('base64'),
			credentialPublicKey: credential.publicKey,
			counter: credential.counter,
			backedUp: credential.backedUp,
			deviceType: credential.deviceType
		});

		return json({ verified: true });
	} catch (err: any) {
		console.error('WebAuthn registration error:', err);
		throw error(400, err.message || 'Registration failed');
	}
};
