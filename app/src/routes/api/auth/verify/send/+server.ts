import type { RequestHandler } from './$types';
import { json, error } from '@sveltejs/kit';
import { hashPhone, generateVerificationCode, getExpirationTimestamp } from '$lib/server/auth/utils';
import { TwilioSmsProvider, MockSmsProvider } from '$lib/server/auth/sms';

// Send verification code
export const POST: RequestHandler = async ({ request, locals, platform }) => {
	const { phone } = await request.json();

	if (!phone || !/^\+?[1-9]\d{1,14}$/.test(phone.replace(/\D/g, ''))) {
		throw error(400, 'Invalid phone number');
	}

	const phoneHash = await hashPhone(phone);
	const code = generateVerificationCode();
	const expiresAt = getExpirationTimestamp('10m');

	// Store verification code
	const existing = await locals.storage.getVerificationCode?.(phoneHash);

	if (existing && existing.attempts >= 5) {
		throw error(429, 'Too many attempts. Please try again later.');
	}

	await locals.storage.createVerificationCode?.({
		phoneHash,
		code,
		expiresAt,
		attempts: 0
	});

	// Send SMS
	const env = platform?.env;
	let smsProvider;

	if (env?.TWILIO_ACCOUNT_SID && env?.TWILIO_AUTH_TOKEN && env?.TWILIO_PHONE_NUMBER) {
		smsProvider = new TwilioSmsProvider(
			env.TWILIO_ACCOUNT_SID,
			env.TWILIO_AUTH_TOKEN,
			env.TWILIO_PHONE_NUMBER
		);
	} else {
		// Development mode - mock SMS
		smsProvider = new MockSmsProvider();
	}

	try {
		await smsProvider.sendVerificationCode(phone, code);
	} catch (err) {
		console.error('SMS send failed:', err);
		throw error(500, 'Failed to send verification code');
	}

	return json({ success: true });
};
