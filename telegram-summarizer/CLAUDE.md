# CLAUDE.md — Project Context

## What this is
A serverless Telegram bot deployed on Vercel that collects messages from a target group and summarizes them on demand using the Anthropic Claude API.

## Architecture
- Vercel serverless functions (Node.js/JS, not TypeScript)
- Neon Postgres via `@neondatabase/serverless` for message storage
- Telegram webhook (not polling) — Telegram POSTs updates to `/api/webhook`
- Claude Haiku 4.5 (`claude-haiku-4-5`) for summarization

## Key files
- `api/webhook.js` — Main handler. Routes messages to storage, commands to handlers.
- `api/setup.js` — One-time setup: creates DB table + registers Telegram webhook.
- `api/cleanup.js` — Daily cron: prunes messages older than 7 days.
- `lib/db.js` — All Postgres queries.
- `lib/telegram.js` — Telegram API helpers (sendMessage, setWebhook, extractCommand).
- `lib/summarize.js` — Formats messages and calls Claude API.

## Critical notes
- BotFather privacy mode must be DISABLED or the bot can't read group messages.
- The webhook has no secret token (Telegram was rejecting the format). If adding one later, it must be alphanumeric only (A-Z, a-z, 0-9, -, _).
- `vercel.json` sets webhook function timeout to 60s (needed for Claude API call).
- Daily cron runs at 6 AM UTC via Vercel Crons.

## Environment variables
- `TELEGRAM_BOT_TOKEN` — from @BotFather
- `ANTHROPIC_API_KEY` — Anthropic API key
- `ALLOWED_USER_IDS` — comma-separated Telegram user IDs
- `TARGET_CHAT_ID` — group chat ID (negative number)
- `DATABASE_URL` or `POSTGRES_URL` — auto-set by Neon/Vercel integration

## Database
Single table `tg_messages` with columns: id, chat_id, user_name, message_text, sent_at, created_at.
Index on (chat_id, sent_at).
