import https from "node:https";

export async function sendTelegramMessage(text, settings) {
  const botToken = settings.botToken;
  const chatId = settings.chatId;

  if (!botToken || !chatId) {
    throw new Error("Telegram notification is enabled, but bot token or chat id is missing.");
  }

  const body = JSON.stringify({
    chat_id: chatId,
    text
  });

  const options = {
    method: "POST",
    hostname: "api.telegram.org",
    path: `/bot${botToken}/sendMessage`,
    headers: {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body)
    }
  };

  await new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let responseBody = "";
      res.on("data", (chunk) => {
        responseBody += chunk;
      });
      res.on("end", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve();
        reject(new Error(`Telegram returned ${res.statusCode}: ${responseBody}`));
      });
    });

    req.on("error", reject);
    req.write(body);
    req.end();
  });
}
