const { createMessagesTable } = require("../lib/db");
const { setWebhook } = require("../lib/telegram");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const results = {};

  try {
    await createMessagesTable();
    results.database = "tg_messages table created (or already exists)";
  } catch (e) {
    results.database = `Error: ${e.message || e}`;
  }

  try {
    const host = req.headers.host;
    const protocol = host.includes("localhost") ? "http" : "https";
    const webhookUrl = `${protocol}://${host}/api/webhook`;
    const secret = process.env.WEBHOOK_SECRET || "";

    const response = await setWebhook(webhookUrl, secret);
    results.webhook = { url: webhookUrl, response };
  } catch (e) {
    results.webhook = `Error: ${e.message || e}`;
  }

  return res.status(200).json({ message: "Setup complete", results });
};
