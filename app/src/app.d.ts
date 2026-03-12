// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
import type { StorageAdapter } from '$lib/server/storage/types';
import type { PermissionsAdapter } from '$lib/server/permissions/types';

declare global {
	namespace App {
		interface Error {
			message: string;
			code?: string;
		}

		interface Locals {
			storage: StorageAdapter;
			permissions: PermissionsAdapter;
			userId?: string;
		}

		interface PageData {}

		interface PageState {}

		interface Platform {
			env: {
				DB: D1Database;
				CHATROOM: DurableObjectNamespace;
				JWT_SECRET?: string;
				TWILIO_ACCOUNT_SID?: string;
				TWILIO_AUTH_TOKEN?: string;
				TWILIO_PHONE_NUMBER?: string;
				WEBAUTHN_RP_ID?: string;
				WEBAUTHN_RP_NAME?: string;
				WEBAUTHN_ORIGIN?: string;
			};
			context: {
				waitUntil(promise: Promise<any>): void;
			};
			caches: CacheStorage & { default: Cache };
		}
	}
}

export {};
