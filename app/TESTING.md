# Testing Guide

## Automated Tests

We have unit tests for critical auth utilities:

```bash
npm install
npm test
```

This tests:
- Phone number hashing
- Verification code generation
- JWT token creation/verification
- Expiration timestamp calculations

## Manual Testing

Full integration testing requires a Cloudflare environment because the app uses:
- **D1 Database** (Cloudflare's distributed SQLite)
- **Durable Objects** (for WebSocket coordination)

### Option 1: Local Testing with Wrangler

1. **Install dependencies:**
   ```bash
   cd app
   npm install
   ```

2. **Initialize local D1:**
   ```bash
   npx wrangler d1 execute mini-chat --local --file=schema.sql
   ```

3. **Create .dev.vars:**
   ```bash
   cp .dev.vars.example .dev.vars
   # Edit with your values (or use defaults for local)
   ```

4. **Build the app:**
   ```bash
   npm run build
   ```

5. **Run with Wrangler:**
   ```bash
   npx wrangler pages dev .svelte-kit/cloudflare
   ```

   This starts a local server with Cloudflare bindings emulated.

6. **Test the flow:**
   - Open http://localhost:8788
   - Sign in with phone (in dev mode, SMS code is logged to console)
   - Set display name
   - Optionally set up passkey (requires HTTPS - use ngrok or similar)
   - Join a room
   - Open another browser/tab, sign in as different user
   - Chat in real-time!

### Option 2: Deploy to Cloudflare (Recommended)

The easiest way to test all features is to deploy:

1. **Create Cloudflare account** (free tier works!)

2. **Create production D1 database:**
   ```bash
   npx wrangler d1 create mini-chat --remote
   # Update wrangler.toml with the database_id
   ```

3. **Initialize remote database:**
   ```bash
   npx wrangler d1 execute mini-chat --remote --file=schema.sql
   ```

4. **Set production secrets:**
   ```bash
   npx wrangler secret put JWT_SECRET
   # Enter a secure random string

   # Optional: For SMS
   npx wrangler secret put TWILIO_ACCOUNT_SID
   npx wrangler secret put TWILIO_AUTH_TOKEN
   npx wrangler secret put TWILIO_PHONE_NUMBER
   ```

5. **Deploy:**
   ```bash
   npm run build
   npx wrangler pages deploy .svelte-kit/cloudflare --project-name mini-chat
   ```

6. **Test on your deployed URL!**

## What to Test

### Auth Flow
- [ ] Phone number entry (any format)
- [ ] SMS code reception (check console in dev mode)
- [ ] Code verification (try wrong code, expired code)
- [ ] Display name setup
- [ ] Passkey registration (on HTTPS only)
- [ ] Passkey authentication (on HTTPS only)
- [ ] Session persistence (refresh page, still logged in)

### Chat Features
- [ ] Room creation via URL `/r/test-room`
- [ ] Real-time message sending/receiving
- [ ] Multiple users in same room
- [ ] Message history loaded on join
- [ ] User join/leave events
- [ ] Auto-reconnection (close network, wait, reconnect)
- [ ] Different rooms isolated from each other

### Edge Cases
- [ ] Long messages
- [ ] Special characters in messages
- [ ] Rapid message sending
- [ ] Network interruption
- [ ] Multiple tabs/windows for same user
- [ ] Room names with special characters

## Known Limitations (Local Testing)

- **Passkeys require HTTPS** - Use ngrok or deploy to test WebAuthn
- **SMS requires Twilio** - Use mock provider (logs to console) for local dev
- **Durable Objects** - Wrangler emulation may differ from production

## CI/CD Integration

To add automated testing in CI:

```yaml
# .github/workflows/test.yml
name: Test

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
      - run: cd app && npm install
      - run: cd app && npm test
      - run: cd app && npm run check # Type checking
```

## Debugging

**Check logs:**
```bash
npx wrangler tail # For deployed version
```

**Check local D1:**
```bash
npx wrangler d1 execute mini-chat --local --command "SELECT * FROM users"
```

**Browser DevTools:**
- Network tab → See WebSocket connection
- Console → See any errors
- Application tab → Check cookies/session storage
