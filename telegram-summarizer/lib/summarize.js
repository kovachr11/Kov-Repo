async function summarizeMessages(messages, hours) {
  const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

  if (messages.length === 0) {
    return `No messages found in the last ${hours} hour(s).`;
  }

  const formatted = messages.map((m) => {
    const time = new Date(m.sent_at).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    });
    return `[${time}] ${m.user_name}: ${m.message_text}`;
  });

  const conversationText = formatted.join("\n");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: `Summarize the following Telegram chat messages from the last ${hours} hour(s).

Give a concise but comprehensive summary that captures:
- Key topics discussed
- Important decisions or conclusions
- Notable links or resources shared
- Any action items or follow-ups mentioned

Keep it digestible — use short paragraphs, not a wall of text.
If the chat is casual/social, keep the summary brief and light.

--- MESSAGES ---
${conversationText}
--- END ---`,
        },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Claude API error: ${err}`);
  }

  const data = await res.json();
  return data.content[0].text;
}

module.exports = { summarizeMessages };
