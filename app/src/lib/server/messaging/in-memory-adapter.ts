/**
 * In-memory messaging adapter for local development
 * Single-instance only (not distributed)
 */

import type { MessagingAdapter, BroadcastMessage } from './types';

type Callback = (message: BroadcastMessage) => void;

export class InMemoryMessagingAdapter implements MessagingAdapter {
	private roomSubscriptions = new Map<string, Set<Callback>>();
	private userSubscriptions = new Map<string, Set<Callback>>();

	async broadcast(roomName: string, message: BroadcastMessage): Promise<void> {
		const callbacks = this.roomSubscriptions.get(roomName);
		if (callbacks) {
			callbacks.forEach((cb) => {
				try {
					cb(message);
				} catch (err) {
					console.error('Error in broadcast callback:', err);
				}
			});
		}
	}

	async sendToUser(userId: string, message: BroadcastMessage): Promise<void> {
		const callbacks = this.userSubscriptions.get(userId);
		if (callbacks) {
			callbacks.forEach((cb) => {
				try {
					cb(message);
				} catch (err) {
					console.error('Error in user message callback:', err);
				}
			});
		}
	}

	async subscribe(
		roomName: string,
		callback: Callback
	): Promise<() => void> {
		if (!this.roomSubscriptions.has(roomName)) {
			this.roomSubscriptions.set(roomName, new Set());
		}

		const callbacks = this.roomSubscriptions.get(roomName)!;
		callbacks.add(callback);

		// Return unsubscribe function
		return () => {
			callbacks.delete(callback);
			if (callbacks.size === 0) {
				this.roomSubscriptions.delete(roomName);
			}
		};
	}

	subscribeToUser(userId: string, callback: Callback): () => void {
		if (!this.userSubscriptions.has(userId)) {
			this.userSubscriptions.set(userId, new Set());
		}

		const callbacks = this.userSubscriptions.get(userId)!;
		callbacks.add(callback);

		return () => {
			callbacks.delete(callback);
			if (callbacks.size === 0) {
				this.userSubscriptions.delete(userId);
			}
		};
	}
}
