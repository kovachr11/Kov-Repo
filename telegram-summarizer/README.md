# SpamDigest — Telegram Summarizer Bot

A serverless Telegram bot that passively collects messages from a target group/channel and summarizes them on demand using Claude Haiku. Runs on Vercel with Neon Postgres — no server to maintain.

## How It Works

1. The bot sits in your target Telegram group, silently collecting every text message into Postgres
2. You DM the bot `/summary 6` (or any hour count)
3. It pulls recent messages from the database, sends them to Claude for summarization
4. You get a clean digest back

The bot runs 24/7 on Vercel's serverless functions. No machine, terminal, or laptop needs to stay on.

## Architecture

```
Telegram group message
  → Telegram pushes to Vercel webhook (POST /api/webhook)
    → Message stored in Neon Postgres

You send /summary 6
  → Webhook reads last 6h of messages from Postgres
    → Sends to Claude Haiku for summarization
      → Returns summary to your DM
```

**Stack:** Vercel serverless functions (Node.js), Neon Postgres, Anthropic Claude Haiku 4.5 API, Telegram Bot API.

## Project Structure

```
api/
  webhook.js    — Main handler: stores messages + handles /summary, /status, /start
  setup.js      — One-time endpoint: creates DB table + registers webhook with Telegram
  cleanup.js    — Cron job (daily): prunes messages older than 7 days
lib/
  db.js         — Postgres queries (insert, select, prune)
  telegram.js   — Telegram API helpers (sendMessage, setWebhook)
  summarize.js  — Claude Haiku summarization call
```

## Commands

| Command | Description |
|---------|-------------|
| `/start` | Show available commands |
| `/summary` | Summarize last 6 hours (default) |
| `/summary 3` | Summarize last 3 hours |
| `/summary 24` | Summarize last 24 hours |
| `/status` | Check message count and oldest stored message |

## Environment Variables (set in Vercel dashboard)

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | From @BotFather |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `ALLOWED_USER_IDS` | Comma-separated Telegram user IDs allowed to use commands |
| `TARGET_CHAT_ID` | Chat ID of the group to monitor (negative number) |
| `DATABASE_URL` / `POSTGRES_URL` | Auto-set when Neon Postgres is connected |

## Setup (from scratch)

1. Create a Telegram bot via @BotFather, disable privacy mode (`/setprivacy` → Disable)
2. Get your Telegram user ID (@getmyid_bot) and target group chat ID (@RawDataBot)
3. Deploy to Vercel: `npx vercel --prod`
4. Connect Neon Postgres in Vercel dashboard → Storage
5. Set environment variables in Vercel dashboard
6. Hit `/api/setup` once in browser to create the DB table and register the webhook
7. Add the bot to your target group

## Cost

- **Vercel**: Free tier (serverless functions + cron)
- **Neon Postgres**: Free tier (0.5 GB storage)
- **Claude Haiku**: ~$1/million input tokens. A busy 500-message/day group costs ~$0.01-0.02/day
- **Telegram API**: Free
