/**
 * D1 (Cloudflare) storage adapter implementation
 */

import type {
	StorageAdapter,
	User,
	Room,
	Message,
	Session,
	Credential,
	VerificationCode
} from './types';

export class D1StorageAdapter implements StorageAdapter {
	constructor(private db: D1Database) {}

	// Users
	async getUser(id: string): Promise<User | null> {
		const result = await this.db
			.prepare('SELECT * FROM users WHERE id = ?')
			.bind(id)
			.first();
		return result ? this.mapUser(result) : null;
	}

	async getUserByPhone(phoneHash: string): Promise<User | null> {
		const result = await this.db
			.prepare('SELECT * FROM users WHERE phone_hash = ?')
			.bind(phoneHash)
			.first();
		return result ? this.mapUser(result) : null;
	}

	async createUser(user: Omit<User, 'createdAt' | 'updatedAt'>): Promise<User> {
		await this.db
			.prepare(
				'INSERT INTO users (id, phone_hash, display_name) VALUES (?, ?, ?)'
			)
			.bind(user.id, user.phoneHash, user.displayName || null)
			.run();
		return this.getUser(user.id) as Promise<User>;
	}

	async updateUser(id: string, updates: Partial<User>): Promise<void> {
		const fields: string[] = [];
		const values: any[] = [];

		if (updates.displayName !== undefined) {
			fields.push('display_name = ?');
			values.push(updates.displayName);
		}

		if (fields.length === 0) return;

		fields.push('updated_at = unixepoch()');
		values.push(id);

		await this.db
			.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`)
			.bind(...values)
			.run();
	}

	// Rooms
	async getRoom(name: string): Promise<Room | null> {
		const result = await this.db
			.prepare('SELECT * FROM rooms WHERE name = ?')
			.bind(name)
			.first();
		return result ? this.mapRoom(result) : null;
	}

	async createRoom(room: Omit<Room, 'createdAt' | 'updatedAt'>): Promise<Room> {
		await this.db
			.prepare(
				'INSERT INTO rooms (id, name, owner_id, topic, is_durable, soft_expired_at) VALUES (?, ?, ?, ?, ?, ?)'
			)
			.bind(
				room.id,
				room.name,
				room.ownerId || null,
				room.topic || null,
				room.isDurable ? 1 : 0,
				room.softExpiredAt || null
			)
			.run();
		return this.getRoom(room.name) as Promise<Room>;
	}

	async updateRoom(name: string, updates: Partial<Room>): Promise<void> {
		const fields: string[] = [];
		const values: any[] = [];

		if (updates.topic !== undefined) {
			fields.push('topic = ?');
			values.push(updates.topic);
		}
		if (updates.isDurable !== undefined) {
			fields.push('is_durable = ?');
			values.push(updates.isDurable ? 1 : 0);
		}
		if (updates.softExpiredAt !== undefined) {
			fields.push('soft_expired_at = ?');
			values.push(updates.softExpiredAt);
		}

		if (fields.length === 0) return;

		fields.push('updated_at = unixepoch()');
		values.push(name);

		await this.db
			.prepare(`UPDATE rooms SET ${fields.join(', ')} WHERE name = ?`)
			.bind(...values)
			.run();
	}

	async listRooms(filters?: { isDurable?: boolean }): Promise<Room[]> {
		let query = 'SELECT * FROM rooms WHERE 1=1';
		const bindings: any[] = [];

		if (filters?.isDurable !== undefined) {
			query += ' AND is_durable = ?';
			bindings.push(filters.isDurable ? 1 : 0);
		}

		query += ' ORDER BY updated_at DESC';

		const result = await this.db.prepare(query).bind(...bindings).all();
		return (result.results || []).map(this.mapRoom);
	}

	// Messages
	async getMessages(
		roomId: string,
		limit = 50,
		before?: number
	): Promise<Message[]> {
		let query = `
			SELECT m.*, u.display_name as user_name
			FROM messages m
			LEFT JOIN users u ON m.user_id = u.id
			WHERE m.room_id = ?
		`;
		const bindings: any[] = [roomId];

		if (before) {
			query += ' AND m.created_at < ?';
			bindings.push(before);
		}

		query += ' ORDER BY m.created_at DESC LIMIT ?';
		bindings.push(limit);

		const result = await this.db.prepare(query).bind(...bindings).all();
		return ((result.results || []) as any[]).reverse().map(this.mapMessage);
	}

	async createMessage(message: Omit<Message, 'createdAt'>): Promise<Message> {
		await this.db
			.prepare(
				'INSERT INTO messages (id, room_id, user_id, content) VALUES (?, ?, ?, ?)'
			)
			.bind(message.id, message.roomId, message.userId || null, message.content)
			.run();

		const result = await this.db
			.prepare('SELECT * FROM messages WHERE id = ?')
			.bind(message.id)
			.first();

		return this.mapMessage(result!);
	}

	async searchMessages(roomId: string, query: string): Promise<Message[]> {
		const result = await this.db
			.prepare(
				`
			SELECT m.*, u.display_name as user_name
			FROM messages_fts fts
			JOIN messages m ON fts.rowid = m.rowid
			LEFT JOIN users u ON m.user_id = u.id
			WHERE fts MATCH ? AND m.room_id = ?
			ORDER BY m.created_at DESC
			LIMIT 50
		`
			)
			.bind(query, roomId)
			.all();

		return (result.results || []).map(this.mapMessage);
	}

	// Sessions
	async getSession(id: string): Promise<Session | null> {
		const result = await this.db
			.prepare('SELECT * FROM sessions WHERE id = ?')
			.bind(id)
			.first();
		return result ? this.mapSession(result) : null;
	}

	async createSession(
		session: Omit<Session, 'createdAt'>
	): Promise<Session> {
		await this.db
			.prepare(
				'INSERT INTO sessions (id, user_id, expires_at, device_info) VALUES (?, ?, ?, ?)'
			)
			.bind(
				session.id,
				session.userId,
				session.expiresAt,
				session.deviceInfo || null
			)
			.run();
		return this.getSession(session.id) as Promise<Session>;
	}

	async deleteSession(id: string): Promise<void> {
		await this.db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
	}

	async cleanExpiredSessions(): Promise<void> {
		await this.db
			.prepare('DELETE FROM sessions WHERE expires_at < unixepoch()')
			.run();
	}

	// Credentials
	async getCredential(credentialId: string): Promise<Credential | null> {
		const result = await this.db
			.prepare('SELECT * FROM credentials WHERE credential_id = ?')
			.bind(credentialId)
			.first();
		return result ? this.mapCredential(result) : null;
	}

	async getCredentialsByUser(userId: string): Promise<Credential[]> {
		const result = await this.db
			.prepare('SELECT * FROM credentials WHERE user_id = ?')
			.bind(userId)
			.all();
		return (result.results || []).map(this.mapCredential);
	}

	async createCredential(
		credential: Omit<Credential, 'createdAt'>
	): Promise<Credential> {
		// Convert ArrayBuffer to base64 for storage
		const publicKeyBase64 = Buffer.from(credential.credentialPublicKey).toString(
			'base64'
		);

		await this.db
			.prepare(
				`INSERT INTO credentials
				(id, user_id, credential_id, credential_public_key, counter, device_type, backed_up)
				VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				credential.id,
				credential.userId,
				credential.credentialId,
				publicKeyBase64,
				credential.counter,
				credential.deviceType || null,
				credential.backedUp ? 1 : 0
			)
			.run();

		return this.getCredential(credential.credentialId) as Promise<Credential>;
	}

	async updateCredential(
		id: string,
		updates: Partial<Credential>
	): Promise<void> {
		const fields: string[] = [];
		const values: any[] = [];

		if (updates.counter !== undefined) {
			fields.push('counter = ?');
			values.push(updates.counter);
		}
		if (updates.lastUsedAt !== undefined) {
			fields.push('last_used_at = ?');
			values.push(updates.lastUsedAt);
		}

		if (fields.length === 0) return;

		values.push(id);

		await this.db
			.prepare(`UPDATE credentials SET ${fields.join(', ')} WHERE id = ?`)
			.bind(...values)
			.run();
	}

	// Verification codes
	async getVerificationCode(phoneHash: string): Promise<VerificationCode | null> {
		const result = await this.db
			.prepare('SELECT * FROM verification_codes WHERE phone_hash = ?')
			.bind(phoneHash)
			.first();
		return result ? this.mapVerificationCode(result) : null;
	}

	async createVerificationCode(
		code: Omit<VerificationCode, 'createdAt'>
	): Promise<VerificationCode> {
		await this.db
			.prepare(
				`INSERT OR REPLACE INTO verification_codes
				(phone_hash, code, expires_at, attempts)
				VALUES (?, ?, ?, ?)`
			)
			.bind(code.phoneHash, code.code, code.expiresAt, code.attempts)
			.run();
		return this.getVerificationCode(code.phoneHash) as Promise<VerificationCode>;
	}

	async deleteVerificationCode(phoneHash: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM verification_codes WHERE phone_hash = ?')
			.bind(phoneHash)
			.run();
	}

	async incrementVerificationAttempts(phoneHash: string): Promise<void> {
		await this.db
			.prepare(
				'UPDATE verification_codes SET attempts = attempts + 1 WHERE phone_hash = ?'
			)
			.bind(phoneHash)
			.run();
	}

	// Cleanup
	async cleanupExpiredRooms(): Promise<void> {
		await this.db
			.prepare(
				`DELETE FROM rooms
				WHERE is_durable = 0
				AND soft_expired_at IS NOT NULL
				AND soft_expired_at < unixepoch()`
			)
			.run();
	}

	// Mappers
	private mapUser(row: any): User {
		return {
			id: row.id,
			phoneHash: row.phone_hash,
			displayName: row.display_name,
			createdAt: row.created_at,
			updatedAt: row.updated_at
		};
	}

	private mapRoom(row: any): Room {
		return {
			id: row.id,
			name: row.name,
			ownerId: row.owner_id,
			topic: row.topic,
			isDurable: Boolean(row.is_durable),
			softExpiredAt: row.soft_expired_at,
			createdAt: row.created_at,
			updatedAt: row.updated_at
		};
	}

	private mapMessage(row: any): Message {
		return {
			id: row.id,
			roomId: row.room_id,
			userId: row.user_id,
			userName: row.user_name,
			content: row.content,
			createdAt: row.created_at
		};
	}

	private mapSession(row: any): Session {
		return {
			id: row.id,
			userId: row.user_id,
			expiresAt: row.expires_at,
			deviceInfo: row.device_info,
			createdAt: row.created_at
		};
	}

	private mapCredential(row: any): Credential {
		return {
			id: row.id,
			userId: row.user_id,
			credentialId: row.credential_id,
			credentialPublicKey: Buffer.from(row.credential_public_key, 'base64'),
			counter: row.counter,
			deviceType: row.device_type,
			backedUp: Boolean(row.backed_up),
			createdAt: row.created_at,
			lastUsedAt: row.last_used_at
		};
	}

	private mapVerificationCode(row: any): VerificationCode {
		return {
			phoneHash: row.phone_hash,
			code: row.code,
			expiresAt: row.expires_at,
			attempts: row.attempts,
			createdAt: row.created_at
		};
	}
}
