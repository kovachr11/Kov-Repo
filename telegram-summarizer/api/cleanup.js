const { pruneOldMessages } = require("../lib/db");

module.exports = async (req, res) => {
  try {
    const deleted = await pruneOldMessages(7);
    console.log(`Cleanup: pruned ${deleted} messages older than 7 days`);
    return res.status(200).json({ pruned: deleted });
  } catch (e) {
    console.error("Cleanup failed:", e);
    return res.status(500).json({ error: String(e) });
  }
};
