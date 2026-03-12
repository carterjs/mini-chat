# Server Architecture

This app uses abstraction layers to make it easy to swap technologies.

## Storage Layer (`storage/`)

The `StorageAdapter` interface allows swapping database technologies:

- **Current**: `D1StorageAdapter` (Cloudflare D1 / SQLite)
- **Alternatives**: PostgreSQL, MySQL, MongoDB, etc.

To swap storage:
1. Implement the `StorageAdapter` interface
2. Update `platform?.env.DB` initialization
3. No other code changes needed

## Messaging Layer (`messaging/`)

The `MessagingAdapter` interface allows swapping real-time messaging:

- **Current**: Durable Objects (Cloudflare Workers)
- **Alternatives**: Redis Pub/Sub, Socket.io, Server-Sent Events, etc.

To swap messaging:
1. Implement the `MessagingAdapter` interface
2. Update WebSocket handler initialization
3. No other code changes needed

## Auth Layer (future)

Plan to add `AuthAdapter` for:
- WebAuthn/Passkeys
- Phone SMS verification
- Magic links
- OAuth providers

## Local Development

For local dev without Cloudflare:
- Use `sqlite-storage-adapter.ts` (file-based SQLite)
- Use `in-memory-messaging.ts` (no external dependencies)
- Swap in `hooks.server.ts` based on environment

## Example: Swapping to PostgreSQL

```typescript
// Create postgres-adapter.ts
export class PostgresStorageAdapter implements StorageAdapter {
  constructor(private pool: Pool) {}
  // ... implement all methods
}

// Update hooks.server.ts
const storage = new PostgresStorageAdapter(pool);
event.locals.storage = storage;
```

## Example: Swapping to Redis Messaging

```typescript
// Create redis-messaging.ts
export class RedisMessagingAdapter implements MessagingAdapter {
  constructor(private redis: RedisClient) {}
  // ... implement pub/sub
}

// Update WebSocket handler
const messaging = new RedisMessagingAdapter(redisClient);
```
