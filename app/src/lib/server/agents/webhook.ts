/**
 * Webhook Dispatcher
 * Handles sending webhooks to agents
 */

import type { RoomAgent, WebhookPayload, WebhookResponse } from './types';

/**
 * Sign a webhook payload with HMAC-SHA256
 */
async function signWebhook(payload: string, secret: string): Promise<string> {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);

	const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
	const hashArray = Array.from(new Uint8Array(signature));
	return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Send a webhook to an agent
 * Returns the response or null if failed
 */
export async function sendWebhook(
	agent: RoomAgent,
	payload: WebhookPayload,
	options: {
		timeout?: number; // milliseconds, default 5000
	} = {}
): Promise<{
	success: boolean;
	statusCode?: number;
	responseTimeMs: number;
	response?: WebhookResponse;
	error?: string;
}> {
	const startTime = Date.now();
	const timeout = options.timeout || 5000;

	try {
		const payloadJson = JSON.stringify(payload);

		// Create headers
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			'User-Agent': 'MiniChat-Webhook/1.0'
		};

		// Add signature if secret is configured
		if (agent.webhookSecret) {
			const signature = await signWebhook(payloadJson, agent.webhookSecret);
			headers['X-Webhook-Signature'] = signature;
			headers['X-Webhook-Timestamp'] = Date.now().toString();
		}

		// Send webhook with timeout
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), timeout);

		const response = await fetch(agent.webhookUrl, {
			method: 'POST',
			headers,
			body: payloadJson,
			signal: controller.signal
		});

		clearTimeout(timeoutId);

		const responseTimeMs = Date.now() - startTime;

		// Read response body if present
		let webhookResponse: WebhookResponse | undefined;
		const contentType = response.headers.get('content-type');
		if (contentType?.includes('application/json')) {
			try {
				webhookResponse = await response.json();
			} catch (e) {
				// Invalid JSON response, ignore
			}
		}

		return {
			success: response.ok,
			statusCode: response.status,
			responseTimeMs,
			response: webhookResponse,
			error: response.ok ? undefined : `HTTP ${response.status}: ${response.statusText}`
		};
	} catch (error) {
		const responseTimeMs = Date.now() - startTime;

		let errorMessage = 'Unknown error';
		if (error instanceof Error) {
			errorMessage = error.name === 'AbortError' ? 'Request timeout' : error.message;
		}

		return {
			success: false,
			responseTimeMs,
			error: errorMessage
		};
	}
}

/**
 * Send webhooks to multiple agents in parallel
 */
export async function broadcastWebhook(
	agents: RoomAgent[],
	payload: WebhookPayload,
	options: {
		timeout?: number;
	} = {}
): Promise<
	Array<{
		agent: RoomAgent;
		result: Awaited<ReturnType<typeof sendWebhook>>;
	}>
> {
	const promises = agents.map(async (agent) => {
		const result = await sendWebhook(agent, payload, options);
		return { agent, result };
	});

	return Promise.all(promises);
}
