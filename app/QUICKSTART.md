# Quick Start Guide

Get up and running with Mini Chat v2 in 5 minutes.

## Option 1: Cloudflare (Full Features)

### 1. Install Wrangler
```bash
npm install -g wrangler
wrangler login
```

### 2. Create D1 Database
```bash
cd app
wrangler d1 create mini-chat
```

Copy the `database_id` from the output and update `wrangler.toml`:
```toml
[[d1_databases]]
binding = "DB"
database_name = "mini-chat"
database_id = "YOUR_DATABASE_ID_HERE"  # Replace this
```

### 3. Initialize Schema
```bash
wrangler d1 execute mini-chat --local --file=schema.sql
```

### 4. Set Up Environment
```bash
cp .dev.vars.example .dev.vars
# Edit .dev.vars with your secrets
```

### 5. Run Dev Server
```bash
npm install
npm run dev
```

Visit http://localhost:5173

## Option 2: Local Only (Limited Features)

For quick testing without Cloudflare setup:

```bash
cd app
npm install

# Use Wrangler's local mode (includes local D1)
npx wrangler d1 execute mini-chat --local --file=schema.sql
npm run dev
```

Note: This uses Wrangler's local D1 emulation. Some Cloudflare-specific features may not work.

## What's Working

✅ SvelteKit app structure
✅ CSS design system ported
✅ Database schema (D1/SQLite)
✅ Storage abstraction layer
✅ API routes for rooms & messages
✅ Durable Object for WebSocket (structure ready)

## What's Next

The foundation is solid! Next steps:

1. **Finish WebSocket UI** - Connect frontend to Durable Objects
2. **Add Auth** - WebAuthn + SMS verification
3. **Build MCP Server** - AI agent integration
4. **Add Cleanup Jobs** - Expire old ephemeral rooms

## Architecture Highlights

### Abstraction Layers

The app uses clean interfaces so you can swap technologies:

- **Storage**: `StorageAdapter` interface
  - Current: D1 (Cloudflare SQLite)
  - Easy swap to: PostgreSQL, MySQL, MongoDB

- **Messaging**: `MessagingAdapter` interface
  - Current: Durable Objects
  - Easy swap to: Redis, Socket.io, SSE

See `src/lib/server/README.md` for details.

### Project Structure

```
app/
├── src/
│   ├── lib/server/          # Backend abstractions
│   │   ├── storage/         # DB layer (swappable)
│   │   ├── messaging/       # Real-time layer (swappable)
│   │   └── ChatRoom.ts      # Durable Object
│   ├── routes/
│   │   ├── api/             # REST endpoints
│   │   └── +page.svelte     # Main UI
│   └── app.css              # Polished design system
├── schema.sql               # Database schema
└── wrangler.toml            # Cloudflare config
```

## Troubleshooting

### "Database not initialized"
- Make sure you've run `wrangler d1 execute mini-chat --local --file=schema.sql`
- Check `wrangler.toml` has correct `database_id`

### Port already in use
- Change port in `package.json`: `"dev": "vite dev --port 3000"`

### TypeScript errors
- Run `npm run check` to see detailed errors
- The app is set up for strict TypeScript

## Next: Try it out!

The UI is basic but functional. Open http://localhost:5173 and you should see the chat interface with your ported CSS design.

Ready to add WebSockets, auth, or MCP? Let's keep building!
