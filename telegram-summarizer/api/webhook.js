const { insertMessage, getRecentMessages, getMessageCount } = require("../lib/db");
const { sendMessage, extractCommand } = require("../lib/telegram");
const { summarizeMessages } = require("../lib/summarize");

const ALLOWED_USER_IDS = (process.env.ALLOWED_USER_IDS || "")
  .split(",")
  .filter(Boolean)
  .map(Number);

const TARGET_CHAT_ID = Number(process.env.TARGET_CHAT_ID || "0");
const MAX_HOURS = 168;

function isAuthorized(userId) {
  if (ALLOWED_USER_IDS.length === 0) return true;
  return ALLOWED_USER_IDS.includes(userId);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const update = req.body;
  const msg = update.message;

  if (!msg) {
    return res.status(200).json({ ok: true });
  }

  const chatId = msg.chat.id;
  const userId = msg.from ? msg.from.id : 0;
  const userName = msg.from ? msg.from.first_name : "Unknown";
  const text = msg.text || "";

  const command = extractCommand(update);

  try {
    if (command) {
      await handleCommand(command, text, chatId, userId);
    } else if (text) {
      await insertMessage(chatId, userName, text, new Date(msg.date * 1000));
    }
  } catch (e) {
    console.error("Webhook handler error:", e);
  }

  return res.status(200).json({ ok: true });
};

async function handleCommand(command, fullText, chatId, userId) {
  switch (command) {
    case "/start":
      await sendMessage(
        chatId,
        "Telegram Summarizer Bot\n\n" +
          "Commands:\n" +
          "/summary 3 — Last 3 hours\n" +
          "/summary 6 — Last 6 hours\n" +
          "/summary 12 — Last 12 hours\n" +
          "/summary 24 — Last 24 hours\n" +
          "/status — Check collected messages"
      );
      break;

    case "/summary":
      await handleSummary(fullText, chatId, userId);
      break;

    case "/status":
      await handleStatus(chatId, userId);
      break;
  }
}

async function handleSummary(fullText, chatId, userId) {
  if (!isAuthorized(userId)) {
    await sendMessage(chatId, "You're not authorized to use this bot.");
    return;
  }

  const parts = fullText.trim().split(/\s+/);
  let hours = 6;
  if (parts.length > 1) {
    const parsed = parseInt(parts[1], 10);
    if (isNaN(parsed) || parsed < 1 || parsed > MAX_HOURS) {
      await sendMessage(chatId, `Please choose between 1 and ${MAX_HOURS} hours.`);
      return;
    }
    hours = parsed;
  }

  const messages = await getRecentMessages(TARGET_CHAT_ID, hours);

  if (messages.length === 0) {
    await sendMessage(
      chatId,
      "No messages collected yet. Make sure the bot is added to the target " +
        "channel and people are chatting!"
    );
    return;
  }

  await sendMessage(
    chatId,
    `Summarizing ${messages.length} messages from the last ${hours}h...`
  );

  try {
    const summary = await summarizeMessages(messages, hours);
    const header = `Summary — Last ${hours} hour(s) (${messages.length} messages)\n\n`;
    await sendMessage(chatId, header + summary);
  } catch (e) {
    console.error("Summarization failed:", e);
    await sendMessage(chatId, `Summarization failed: ${e}`);
  }
}

async function handleStatus(chatId, userId) {
  if (!isAuthorized(userId)) return;

  const { count, oldest } = await getMessageCount(TARGET_CHAT_ID);

  if (count > 0 && oldest) {
    const oldestStr =
      new Date(oldest).toISOString().replace("T", " ").slice(0, 19) + " UTC";
    await sendMessage(
      chatId,
      `Tracking ${count} messages from target channel.\nOldest message: ${oldestStr}`
    );
  } else {
    await sendMessage(chatId, "No messages collected yet.");
  }
}
