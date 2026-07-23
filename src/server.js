import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRuntimeConfig, paths } from "./config.js";
import { MonitorManager } from "./monitor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const publicDir = path.join(rootDir, "public");

const config = await loadRuntimeConfig();
await fs.mkdir(paths.dataDir, { recursive: true });

const monitor = new MonitorManager(config);
const port = Number(process.env.PORT || 3327);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname === "/api/state" && req.method === "GET") {
      return sendJson(res, 200, monitor.snapshot());
    }

    if (url.pathname === "/api/monitor/start" && req.method === "POST") {
      monitor.start();
      return sendJson(res, 200, monitor.snapshot());
    }

    if (url.pathname === "/api/monitor/stop" && req.method === "POST") {
      monitor.stop();
      return sendJson(res, 200, monitor.snapshot());
    }

    const toggleMatch = url.pathname.match(/^\/api\/applicants\/([^/]+)\/toggle$/);
    if (toggleMatch && req.method === "POST") {
      const body = await readJsonBody(req);
      monitor.setApplicantEnabled(decodeURIComponent(toggleMatch[1]), Boolean(body.enabled));
      return sendJson(res, 200, monitor.snapshot());
    }

    const checkMatch = url.pathname.match(/^\/api\/applicants\/([^/]+)\/check-now$/);
    if (checkMatch && req.method === "POST") {
      await monitor.checkNow(decodeURIComponent(checkMatch[1]));
      return sendJson(res, 200, monitor.snapshot());
    }

    return serveStatic(url.pathname, res);
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Cita monitor running at http://127.0.0.1:${port}`);
  console.log(`Mode: ${config.checker.mode}`);
  if (config.usingSampleConfig) {
    console.log("Using config/applicants.sample.json. Copy it to config/applicants.json for real settings.");
  }
});

async function serveStatic(requestPath, res) {
  const cleanPath = requestPath === "/" ? "/index.html" : requestPath;
  const filePath = path.normalize(path.join(publicDir, cleanPath));

  if (!filePath.startsWith(publicDir)) {
    return sendText(res, 403, "Forbidden");
  }

  try {
    const data = await fs.readFile(filePath);
    sendBuffer(res, 200, data, contentType(filePath));
  } catch (error) {
    if (error.code === "ENOENT") return sendText(res, 404, "Not found");
    throw error;
  }
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  if (!raw) return {};
  return JSON.parse(raw);
}

function sendJson(res, statusCode, payload) {
  sendBuffer(res, statusCode, Buffer.from(JSON.stringify(payload)), "application/json");
}

function sendText(res, statusCode, text) {
  sendBuffer(res, statusCode, Buffer.from(text), "text/plain; charset=utf-8");
}

function sendBuffer(res, statusCode, data, type) {
  res.writeHead(statusCode, {
    "Content-Type": type,
    "Cache-Control": "no-store"
  });
  res.end(data);
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "text/javascript; charset=utf-8";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}
