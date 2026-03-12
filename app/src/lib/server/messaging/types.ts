/**
 * Messaging abstraction layer
 * Allows swapping Durable Objects, Redis, in-memory, etc.
 */

export interface BroadcastMessage {
	type: 'chat' | 'event' | 'system' | 'error';
	userId?: string;
	userName?: string;
	content: string;
	timestamp?: number;
	[key: string]: any;
}

export interface MessagingAdapter {
	/**
	 * Broadcast a message to all connections in a room
	 */
	broadcast(roomName: string, message: BroadcastMessage): Promise<void>;

	/**
	 * Send a direct message to a specific user
	 */
	sendToUser(userId: string, message: BroadcastMessage): Promise<void>;

	/**
	 * Subscribe to messages for a room (for server-side listeners)
	 */
	subscribe(
		roomName: string,
		callback: (message: BroadcastMessage) => void
	): Promise<() => void>;
}
