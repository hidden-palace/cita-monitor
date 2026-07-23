import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

export const paths = {
  rootDir,
  publicDir: path.join(rootDir, "public"),
  configFile: path.join(rootDir, "config", "applicants.json"),
  sampleConfigFile: path.join(rootDir, "config", "applicants.sample.json"),
  dataDir: path.join(rootDir, "data")
};

export async function loadEnvFile() {
  const envPath = path.join(rootDir, ".env");

  try {
    const raw = await fs.readFile(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const separator = trimmed.indexOf("=");
      if (separator === -1) continue;

      const key = trimmed.slice(0, separator).trim();
      const value = trimmed.slice(separator + 1).trim();
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export async function loadRuntimeConfig() {
  await loadEnvFile();

  let raw;
  let usingSample = false;

  try {
    raw = await fs.readFile(paths.configFile, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    raw = await fs.readFile(paths.sampleConfigFile, "utf8");
    usingSample = true;
  }

  const config = JSON.parse(raw);
  config.usingSampleConfig = usingSample;

  config.defaultIntervalMs = Number(config.defaultIntervalMs || 900000);
  config.minimumIntervalMs = Number(config.minimumIntervalMs || 300000);
  config.checker = config.checker || {};
  config.checker.mode = process.env.CHECKER_MODE || config.checker.mode || "mock";
  config.notifications = config.notifications || {};
  config.notifications.telegram = {
    ...(config.notifications.telegram || {}),
    enabled: parseBoolean(process.env.TELEGRAM_ENABLED, config.notifications.telegram?.enabled),
    botToken: process.env.TELEGRAM_BOT_TOKEN || config.notifications.telegram?.botToken || "",
    chatId: process.env.TELEGRAM_CHAT_ID || config.notifications.telegram?.chatId || ""
  };

  config.applicants = (config.applicants || []).map((applicant, index) => ({
    id: applicant.id || `applicant-${index + 1}`,
    name: applicant.name || `Applicant ${index + 1}`,
    documentNumber: applicant.documentNumber || "",
    nationality: applicant.nationality || "",
    documentPath: applicant.documentPath || "",
    enabled: applicant.enabled !== false,
    intervalMs: Number(applicant.intervalMs || config.defaultIntervalMs),
    ...applicant
  }));

  return config;
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === "") return Boolean(fallback);
  return String(value).toLowerCase() === "true";
}
