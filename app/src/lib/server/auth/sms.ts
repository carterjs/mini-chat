/**
 * SMS provider interface
 * Allows swapping Twilio, AWS SNS, etc.
 */

export interface SmsProvider {
	sendVerificationCode(phone: string, code: string): Promise<void>;
}

/**
 * Twilio SMS provider
 */
export class TwilioSmsProvider implements SmsProvider {
	constructor(
		private accountSid: string,
		private authToken: string,
		private fromNumber: string
	) {}

	async sendVerificationCode(phone: string, code: string): Promise<void> {
		const url = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`;

		const body = new URLSearchParams({
			To: phone,
			From: this.fromNumber,
			Body: `Your Mini Chat verification code is: ${code}. Valid for 10 minutes.`
		});

		const response = await fetch(url, {
			method: 'POST',
			headers: {
				Authorization:
					'Basic ' + btoa(`${this.accountSid}:${this.authToken}`),
				'Content-Type': 'application/x-www-form-urlencoded'
			},
			body: body.toString()
		});

		if (!response.ok) {
			const error = await response.text();
			throw new Error(`Failed to send SMS: ${error}`);
		}
	}
}

/**
 * Mock SMS provider for development
 */
export class MockSmsProvider implements SmsProvider {
	async sendVerificationCode(phone: string, code: string): Promise<void> {
		console.log(`[MOCK SMS] Sending to ${phone}: Your code is ${code}`);
		// In dev, you can store this in memory or log it
	}
}
