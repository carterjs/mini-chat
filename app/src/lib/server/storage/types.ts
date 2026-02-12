/**
 * Storage abstraction layer
 * Allows swapping D1, PostgreSQL, SQLite, etc.
 */

export interface User {
	id: string;
	phoneHash: string;
	displayName?: string;
	createdAt: number;
	updatedAt: number;
}

export interface Room {
	id: string;
	name: string;
	ownerId?: string;
	topic?: string;
	isDurable: boolean;
	softExpiredAt?: number;
	createdAt: number;
	updatedAt: number;
}

export interface Message {
	id: string;
	roomId: string;
	userId?: string;
	userName?: string;
	content: string;
	createdAt: number;
}

export interface Session {
	id: string;
	userId: string;
	expiresAt: number;
	deviceInfo?: string;
	createdAt: number;
}

export interface Credential {
	id: string;
	userId: string;
	credentialId: string;
	credentialPublicKey: ArrayBuffer;
	counter: number;
	deviceType?: string;
	backedUp: boolean;
	createdAt: number;
	lastUsedAt?: number;
}

export interface VerificationCode {
	phoneHash: string;
	code: string;
	expiresAt: number;
	attempts: number;
	createdAt: number;
}

export interface StorageAdapter {
	// Users
	getUser(id: string): Promise<User | null>;
	getUserByPhone(phoneHash: string): Promise<User | null>;
	createUser(user: Omit<User, 'createdAt' | 'updatedAt'>): Promise<User>;
	updateUser(id: string, updates: Partial<User>): Promise<void>;

	// Rooms
	getRoom(name: string): Promise<Room | null>;
	createRoom(room: Omit<Room, 'createdAt' | 'updatedAt'>): Promise<Room>;
	updateRoom(name: string, updates: Partial<Room>): Promise<void>;
	listRooms(filters?: { isDurable?: boolean }): Promise<Room[]>;

	// Messages
	getMessages(roomId: string, limit?: number, before?: number): Promise<Message[]>;
	createMessage(message: Omit<Message, 'createdAt'>): Promise<Message>;
	searchMessages(roomId: string, query: string): Promise<Message[]>;

	// Sessions
	getSession(id: string): Promise<Session | null>;
	createSession(session: Omit<Session, 'createdAt'>): Promise<Session>;
	deleteSession(id: string): Promise<void>;
	cleanExpiredSessions(): Promise<void>;

	// Credentials (WebAuthn)
	getCredential(credentialId: string): Promise<Credential | null>;
	getCredentialsByUser(userId: string): Promise<Credential[]>;
	createCredential(credential: Omit<Credential, 'createdAt'>): Promise<Credential>;
	updateCredential(id: string, updates: Partial<Credential>): Promise<void>;

	// Verification codes
	getVerificationCode(phoneHash: string): Promise<VerificationCode | null>;
	createVerificationCode(code: Omit<VerificationCode, 'createdAt'>): Promise<VerificationCode>;
	deleteVerificationCode(phoneHash: string): Promise<void>;
	incrementVerificationAttempts(phoneHash: string): Promise<void>;

	// Cleanup
	cleanupExpiredRooms(): Promise<void>;
}
