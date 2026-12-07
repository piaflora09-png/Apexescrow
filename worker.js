import http from "node:http";

const INVITE_CODE_RE = /^[A-Z0-9]{6,12}$/i;
const PORT = Number(process.env.PORT) || 3000;
const APP_ENV = process.env.APP_ENV || "development";

const allowedCodes = new Set(
  (process.env.ALLOWED_CODES || "")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)
);

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/health") {
    return sendJson(res, 200, { status: "ok", env: APP_ENV });
  }

  if (url.pathname === "/invite") {
    const rawCode = (url.searchParams.get("code") || "").trim();

    if (!INVITE_CODE_RE.test(rawCode)) {
      return sendJson(res, 400, {
        valid: false,
        error: "Invalid invite code format. Use 6-12 alphanumeric characters.",
      });
    }

    const code = rawCode.toUpperCase();

    if (allowedCodes.size > 0 && !allowedCodes.has(code)) {
      return sendJson(res, 404, {
        valid: false,
        error: "Invite code not recognized.",
      });
    }

    return sendJson(res, 200, {
      valid: true,
      code,
    });
  }

  return sendJson(res, 404, { error: "Not Found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on 0.0.0.0:${PORT} (${APP_ENV})`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, closing HTTP server...`);
  server.close(() => {
    console.log("HTTP server closed cleanly.");
    process.exit(0);
  });

  setTimeout(() => {
    console.error("Forcing shutdown after timeout.");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
