const { neon } = require("@neondatabase/serverless");

function getSQL() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("No DATABASE_URL or POSTGRES_URL env var found");
  return neon(url);
}

async function createMessagesTable() {
  const sql = getSQL();
  await sql`
    CREATE TABLE IF NOT EXISTS tg_messages (
      id SERIAL PRIMARY KEY,
      chat_id BIGINT NOT NULL,
      user_name TEXT,
      message_text TEXT,
      sent_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_tg_messages_chat_time
    ON tg_messages (chat_id, sent_at)
  `;
}

async function insertMessage(chatId, userName, messageText, sentAt) {
  const sql = getSQL();
  await sql`
    INSERT INTO tg_messages (chat_id, user_name, message_text, sent_at)
    VALUES (${chatId}, ${userName}, ${messageText}, ${sentAt.toISOString()})
  `;
}

async function getRecentMessages(chatId, hours) {
  const sql = getSQL();
  return await sql`
    SELECT user_name, message_text, sent_at
    FROM tg_messages
    WHERE chat_id = ${chatId}
      AND sent_at > NOW() - INTERVAL '1 hour' * ${hours}
    ORDER BY sent_at ASC
  `;
}

async function getMessageCount(chatId) {
  const sql = getSQL();
  const rows = await sql`
    SELECT COUNT(*) as count, MIN(sent_at) as oldest
    FROM tg_messages
    WHERE chat_id = ${chatId}
  `;
  return {
    count: parseInt(rows[0].count, 10),
    oldest: rows[0].oldest,
  };
}

async function pruneOldMessages(retentionDays = 7) {
  const sql = getSQL();
  const rows = await sql`
    DELETE FROM tg_messages
    WHERE sent_at < NOW() - INTERVAL '1 day' * ${retentionDays}
  `;
  return rows.length || 0;
}

module.exports = {
  createMessagesTable,
  insertMessage,
  getRecentMessages,
  getMessageCount,
  pruneOldMessages,
};
