/**
 * SQLite storage adapter for local development
 * Uses better-sqlite3 or similar for file-based SQLite
 */

import type { StorageAdapter, User, Room, Message, Session, Credential } from './types';

// This would use better-sqlite3 or similar in production
// For now, it's a placeholder showing the structure
export class SQLiteStorageAdapter implements StorageAdapter {
	// In real implementation, initialize with: new Database('chat.db')
	constructor(private dbPath: string) {
		// Initialize SQLite connection
		// Run schema.sql to create tables
	}

	// Implementation would be nearly identical to D1StorageAdapter
	// but using better-sqlite3 APIs instead of D1 APIs

	async getUser(id: string): Promise<User | null> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async getUserByPhone(phoneHash: string): Promise<User | null> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async createUser(user: Omit<User, 'createdAt' | 'updatedAt'>): Promise<User> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async updateUser(id: string, updates: Partial<User>): Promise<void> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async getRoom(name: string): Promise<Room | null> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async createRoom(room: Omit<Room, 'createdAt' | 'updatedAt'>): Promise<Room> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async updateRoom(name: string, updates: Partial<Room>): Promise<void> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async listRooms(filters?: { isDurable?: boolean }): Promise<Room[]> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async getMessages(roomId: string, limit?: number, before?: number): Promise<Message[]> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async createMessage(message: Omit<Message, 'createdAt'>): Promise<Message> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async searchMessages(roomId: string, query: string): Promise<Message[]> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async getSession(id: string): Promise<Session | null> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async createSession(session: Omit<Session, 'createdAt'>): Promise<Session> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async deleteSession(id: string): Promise<void> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async cleanExpiredSessions(): Promise<void> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async getCredential(credentialId: string): Promise<Credential | null> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async getCredentialsByUser(userId: string): Promise<Credential[]> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async createCredential(credential: Omit<Credential, 'createdAt'>): Promise<Credential> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async updateCredential(id: string, updates: Partial<Credential>): Promise<void> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}

	async cleanupExpiredRooms(): Promise<void> {
		throw new Error('SQLite adapter not yet implemented - use D1 adapter');
	}
}
