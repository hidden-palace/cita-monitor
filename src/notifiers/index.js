import { sendTelegramMessage } from "./telegram.js";

export async function sendOpenNotification(applicant, result, config) {
  const lines = [
    "Appointment status changed to OPEN",
    `Applicant: ${applicant.name}`,
    `Document: ${applicant.documentNumber || "not set"}`,
    `Message: ${result.message}`,
    `URL: ${config.targetUrl}`
  ];
  const message = lines.join("\n");

  if (config.notifications?.telegram?.enabled) {
    await sendTelegramMessage(message, config.notifications.telegram);
  }
}
