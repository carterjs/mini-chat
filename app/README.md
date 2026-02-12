# Mini Chat v2

A modern, minimalist chat application built with SvelteKit and Cloudflare. Features ephemeral rooms, WebAuthn authentication, and AI agent integration via MCP.

## Features

- **Ephemeral by default**: Rooms expire after inactivity
- **Optional persistence**: Mark important chats as durable
- **Full-text search**: Search through durable chats
- **Modern auth**: WebAuthn/Passkeys with SMS fallback
- **AI-ready**: MCP server for agent integration
- **Edge deployment**: Runs on Cloudflare Workers + Durable Objects

## Tech Stack

- **Frontend**: SvelteKit 2 + Svelte 5 Runes
- **Backend**: Cloudflare Workers
- **Real-time**: Durable Objects (WebSocket)
- **Database**: D1 (distributed SQLite)
- **Auth**: WebAuthn + Twilio SMS
- **Deployment**: Cloudflare Pages

## Local Development

### Prerequisites

- Node.js 18+
- Wrangler CLI: `npm install -g wrangler`
- Cloudflare account (for D1 database)

### Setup

1. **Install dependencies**:
   ```bash
   cd app
   npm install
   ```

2. **Create D1 database**:
   ```bash
   wrangler d1 create mini-chat
   ```

   Copy the `database_id` from output and update `wrangler.toml`

3. **Initialize database schema**:
   ```bash
   wrangler d1 execute mini-chat --file=schema.sql
   ```

4. **Set up environment variables**:
   ```bash
   cp .dev.vars.example .dev.vars
   # Edit .dev.vars with your secrets
   ```

5. **Run dev server**:
   ```bash
   npm run dev
   ```

   Visit http://localhost:5173

## Architecture

This app uses **abstraction layers** to make it easy to swap technologies:

### Storage Layer (`src/lib/server/storage/`)
- `StorageAdapter` interface
- Current: `D1StorageAdapter` (Cloudflare D1)
- Easy to swap: PostgreSQL, MySQL, MongoDB

### Messaging Layer (`src/lib/server/messaging/`)
- `MessagingAdapter` interface
- Current: Durable Objects (WebSocket)
- Easy to swap: Redis, Socket.io, SSE

See `src/lib/server/README.md` for details on swapping technologies.

## Deployment

### Cloudflare

1. **Create D1 database in production**:
   ```bash
   wrangler d1 create mini-chat --remote
   wrangler d1 execute mini-chat --file=schema.sql --remote
   ```

2. **Set secrets**:
   ```bash
   wrangler secret put JWT_SECRET
   wrangler secret put TWILIO_AUTH_TOKEN
   ```

3. **Deploy**:
   ```bash
   npm run build
   npm run deploy
   ```

## API Endpoints

- `GET /api/ws?room=NAME&userId=ID&userName=NAME` - WebSocket connection
- `GET /api/rooms/[room]` - Get room info
- `POST /api/rooms/[room]` - Create/update room
- `GET /api/rooms/[room]/messages` - Get messages
- `POST /api/rooms/[room]/messages` - Search messages

## MCP Integration

AI agents can connect via Model Context Protocol:

```json
{
  "mcpServers": {
    "mini-chat": {
      "url": "https://your-domain.com/mcp"
    }
  }
}
```

Agents can:
- Join/create rooms
- Send/receive messages
- Search chat history
- See public user info (not phone numbers)

## Project Structure

```
app/
├── src/
│   ├── lib/
│   │   └── server/
│   │       ├── storage/        # Database abstraction
│   │       ├── messaging/      # Real-time messaging abstraction
│   │       ├── ChatRoom.ts     # Durable Object for WebSocket
│   │       └── README.md       # Architecture docs
│   ├── routes/
│   │   ├── api/                # API endpoints
│   │   └── +page.svelte        # Main chat UI
│   ├── app.css                 # Global styles (ported from v1)
│   └── app.html                # HTML template
├── schema.sql                   # D1 database schema
├── wrangler.toml               # Cloudflare config
└── package.json
```

## Original Project

This is a modernized rewrite of the original Deno-based mini-chat. The original used:
- Deno runtime
- Redis for state + pub/sub
- Custom command protocol
- JWT sessions

See `../src/` for original implementation.
