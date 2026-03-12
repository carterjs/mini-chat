/**
 * WebSocket store for real-time chat
 */

import { writable } from 'svelte/store';

export interface ChatMessage {
	id: string;
	userId: string;
	userName: string;
	content: string;
	timestamp: number;
}

export interface RoomInfo {
	room: string;
	topic?: string;
	users: Array<{ id: string; name: string }>;
	messages: ChatMessage[];
}

interface WebSocketStore {
	connected: boolean;
	room: string | null;
	topic: string | null;
	users: Array<{ id: string; name: string }>;
	messages: ChatMessage[];
	error: string | null;
}

function createWebSocketStore() {
	const { subscribe, set, update } = writable<WebSocketStore>({
		connected: false,
		room: null,
		topic: null,
		users: [],
		messages: [],
		error: null
	});

	let ws: WebSocket | null = null;
	let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
	let currentRoom: string | null = null;

	function connect(room: string) {
		if (ws && ws.readyState === WebSocket.OPEN) {
			ws.close();
		}

		currentRoom = room;

		// Build WebSocket URL
		const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
		const wsUrl = `${protocol}//${window.location.host}/api/ws?room=${encodeURIComponent(room)}`;

		ws = new WebSocket(wsUrl);

		ws.onopen = () => {
			update((state) => ({ ...state, connected: true, error: null, room }));
			if (reconnectTimer) {
				clearTimeout(reconnectTimer);
				reconnectTimer = null;
			}
		};

		ws.onmessage = (event) => {
			try {
				const data = JSON.parse(event.data);

				switch (data.type) {
					case 'room_info':
						update((state) => ({
							...state,
							room: data.room,
							topic: data.topic,
							users: data.users || [],
							messages: data.messages || []
						}));
						break;

					case 'chat':
						update((state) => ({
							...state,
							messages: [
								...state.messages,
								{
									id: data.id,
									userId: data.userId,
									userName: data.userName,
									content: data.content,
									timestamp: data.timestamp
								}
							]
						}));
						break;

					case 'event':
						// Add system event as special message
						update((state) => ({
							...state,
							messages: [
								...state.messages,
								{
									id: crypto.randomUUID(),
									userId: 'system',
									userName: 'System',
									content: data.content,
									timestamp: Date.now() / 1000
								}
							]
						}));
						break;

					case 'error':
						update((state) => ({ ...state, error: data.message }));
						break;
				}
			} catch (err) {
				console.error('Failed to parse WebSocket message:', err);
			}
		};

		ws.onerror = (err) => {
			console.error('WebSocket error:', err);
			update((state) => ({ ...state, error: 'Connection error' }));
		};

		ws.onclose = () => {
			update((state) => ({ ...state, connected: false }));

			// Attempt reconnection after 3 seconds
			if (currentRoom) {
				reconnectTimer = setTimeout(() => {
					connect(currentRoom!);
				}, 3000);
			}
		};
	}

	function disconnect() {
		currentRoom = null;
		if (reconnectTimer) {
			clearTimeout(reconnectTimer);
			reconnectTimer = null;
		}
		if (ws) {
			ws.close();
			ws = null;
		}
		set({
			connected: false,
			room: null,
			topic: null,
			users: [],
			messages: [],
			error: null
		});
	}

	function sendMessage(content: string) {
		if (ws && ws.readyState === WebSocket.OPEN) {
			ws.send(
				JSON.stringify({
					type: 'chat',
					content
				})
			);
		}
	}

	return {
		subscribe,
		connect,
		disconnect,
		sendMessage
	};
}

export const wsStore = createWebSocketStore();
