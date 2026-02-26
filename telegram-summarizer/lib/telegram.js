const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function sendMessage(chatId, text, parseMode) {
  const body = { chat_id: chatId, text };
  if (parseMode) body.parse_mode = parseMode;

  const res = await fetch(`${API_BASE}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("Telegram sendMessage failed:", err);
  }
}

async function setWebhook(url, secret) {
  const res = await fetch(`${API_BASE}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      secret_token: secret,
      allowed_updates: ["message"],
    }),
  });
  return res.json();
}

function extractCommand(update) {
  const msg = update.message;
  if (!msg || !msg.text || !msg.entities) return null;

  const cmdEntity = msg.entities.find((e) => e.type === "bot_command");
  if (!cmdEntity) return null;

  const fullCmd = msg.text.substring(
    cmdEntity.offset,
    cmdEntity.offset + cmdEntity.length
  );
  return fullCmd.split("@")[0];
}

module.exports = { sendMessage, setWebhook, extractCommand };
