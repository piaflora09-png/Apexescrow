import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const BOT_API_KEY = process.env.BOT_API_KEY || "";

const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "servers.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "uploads");

const PARTNER_ICON_URL =
  "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR0hYuyxdAgrKOlEeGtlGDAqvmeYqyzLYr57DWV6uoljg&s=10";

const VERIFIED_CHECK_URL =
  "https://media.discordapp.net/attachments/1400483862273851553/1579484764895969434/938550-discordverified.png?ex=6b180151&is=6b16afd1&hm=60a4d177924dfffce8a2539554ac7ccd021e325c03707a089d78ae72b92ee408&format=webp&quality=lossless";

const KSF_PROFILE_ICON =
  "https://images-ext-1.discordapp.net/external/pdO2SsVES112bAW6OTVBNNYdpXPCnu8ISmZP6kexvJA/https/cdn.discordapp.com/icons/829600493398786078/fbfb2475ba1d2a922216bae64f99ddcc.webp?format=webp";

const KSF_BANNER_IMAGE =
  "https://images-ext-1.discordapp.net/external/IK4VZt_UGFHb3KgA1igig6KBUpI-Vuv_HNqmVUixuD8/%3Fsize%3D1024/https/cdn.discordapp.com/banners/829600493398786078/3f61616f1b26651a4c07925b3ee88f86.webp?format=webp&width=768&height=434";

function ensureStorage() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  if (!fs.existsSync(DATA_FILE)) {
    const starterServers = [
      {
        id: crypto.randomUUID(),
        name: "KSF ・ Scammer Files",
        serverId: "829600493398786078",
        inviteLink: "https://discord.gg/ksf",
        profileImage: KSF_PROFILE_ICON,
        bannerImage: KSF_BANNER_IMAGE,
        description:
          "KSF is a server to report scammers + suspicious activity to spread awareness. We are a trading-related report server with over 23k+ total reports.",
        rules:
          "SERVER INFO & SAFETY GUIDELINES:\n" +
          "• Purpose: Report scammers and suspicious trading activity to spread community awareness.\n" +
          "• Track Record: Over 23,000+ documented scammer and suspicious activity reports.\n" +
          "• Verification: Always check a trader's Discord ID in KSF Scammer Files before trading.\n" +
          "• Official Server ID: 829600493398786078 (discord.gg/ksf).",
        staffList: [
          "KSF Report & Investigation Team (Official Database)",
          "Verified Partner Discord Official (ID: 829600493398786078)",
        ],
        proofLink: "https://discord.gg/ksf",
        tags: [
          "Partner Discord Official",
          "Scammer Files",
          "23k+ Reports",
          "Anti-Scam",
          "Trading Safety",
        ],
        vouches: 23000,
        trustScore: 100,
        badge: "Partner Discord Official",
        ownerTag: "@KSF",
        featured: true,
        createdAt: new Date().toISOString(),
      },
    ];
    fs.writeFileSync(DATA_FILE, JSON.stringify(starterServers, null, 2), "utf8");
  }
}

function readServers() {
  ensureStorage();
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeServers(servers) {
  ensureStorage();
  fs.writeFileSync(DATA_FILE, JSON.stringify(servers, null, 2), "utf8");
}

function isValidImageOrUrl(value) {
  if (!value) return false;
  const str = String(value).trim();
  if (str.startsWith("/uploads/")) return true;
  try {
    const parsed = new URL(str);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeInvite(link) {
  return String(link || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/+$/, "");
}

function parseListInput(input) {
  if (Array.isArray(input)) {
    return input.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(input || "")
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

ensureStorage();

const app = express();
app.use(express.json({ limit: "5mb" }));
app.use(express.static(PUBLIC_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureStorage();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || ".png").toLowerCase();
    const safeExt = [".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext) ? ext : ".png";
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (PNG, JPG, WEBP, GIF) are allowed."));
    }
  },
});

function requireAdmin(req, res, next) {
  const password = req.headers["x-admin-password"] || "";
  if (!password || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Unauthorized: Invalid admin password." });
  }
  next();
}

function requireBotOrAdmin(req, res, next) {
  const adminPass = req.headers["x-admin-password"] || "";
  const botKey = req.headers["x-bot-key"] || "";
  if (adminPass && adminPass === ADMIN_PASSWORD) return next();
  if (BOT_API_KEY && botKey === BOT_API_KEY) return next();
  if (!BOT_API_KEY && botKey) return next();
  return res.status(401).json({ error: "Unauthorized bot or admin credentials." });
}

function buildServerRecord(input, existing = null) {
  const name = input.name !== undefined ? String(input.name).trim() : existing?.name || "";
  const serverId =
    input.serverId !== undefined ? String(input.serverId).trim() : existing?.serverId || "";
  const inviteLink =
    input.inviteLink !== undefined ? String(input.inviteLink).trim() : existing?.inviteLink || "";
  const description =
    input.description !== undefined
      ? String(input.description).trim()
      : existing?.description || "";

  const tags = input.tags !== undefined ? parseListInput(input.tags) : existing?.tags || [];
  const staffList =
    input.staffList !== undefined ? parseListInput(input.staffList) : existing?.staffList || [];

  const profileImage =
    input.profileImage !== undefined && isValidImageOrUrl(input.profileImage)
      ? String(input.profileImage).trim()
      : existing?.profileImage || PARTNER_ICON_URL;

  const bannerImage =
    input.bannerImage !== undefined && isValidImageOrUrl(input.bannerImage)
      ? String(input.bannerImage).trim()
      : existing?.bannerImage ||
        "https://placehold.co/1100x300/0b132b/38bdf8?text=Trusted+Middleman+Server";

  const proofLink =
    input.proofLink !== undefined && isValidHttpUrl(input.proofLink)
      ? String(input.proofLink).trim()
      : existing?.proofLink || inviteLink;

  const rawScore =
    input.trustScore !== undefined ? Number(input.trustScore) : existing?.trustScore ?? 100;
  const trustScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 100;

  return {
    id: existing?.id || crypto.randomUUID(),
    name,
    serverId,
    inviteLink,
    profileImage,
    bannerImage,
    description,
    rules:
      input.rules !== undefined
        ? String(input.rules).trim()
        : existing?.rules ||
          "Always verify the middleman ID inside an official ticket before sending any items.",
    staffList,
    proofLink,
    tags,
    vouches:
      input.vouches !== undefined ? Math.max(0, Number(input.vouches) || 0) : existing?.vouches || 0,
    trustScore,
    badge:
      input.badge !== undefined
        ? String(input.badge).trim()
        : existing?.badge || "Partner Discord Official",
    ownerTag:
      input.ownerTag !== undefined ? String(input.ownerTag).trim() : existing?.ownerTag || "",
    featured: input.featured !== undefined ? Boolean(input.featured) : Boolean(existing?.featured),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "middleman-server-directory" });
});

// Public config for frontend icons/badges
app.get("/api/config", (_req, res) => {
  res.json({
    partnerIconUrl: PARTNER_ICON_URL,
    verifiedCheckUrl: VERIFIED_CHECK_URL,
  });
});

// Admin password check
app.post("/api/admin/verify", (req, res) => {
  const { password } = req.body || {};
  if (password && password === ADMIN_PASSWORD) {
    return res.json({ valid: true });
  }
  return res.status(401).json({ valid: false, error: "Incorrect admin password." });
});

// Upload image file
app.post("/api/upload", requireAdmin, (req, res) => {
  upload.single("image")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || "Image upload failed." });
    }
    if (!req.file) {
      return res.status(400).json({ error: "No image file selected." });
    }
    return res.json({ url: `/uploads/${req.file.filename}` });
  });
});

// Public: List servers
app.get("/api/servers", (_req, res) => {
  const servers = readServers().sort((a, b) => Number(b.featured) - Number(a.featured));
  res.json({
    servers,
    partnerIconUrl: PARTNER_ICON_URL,
    verifiedCheckUrl: VERIFIED_CHECK_URL,
  });
});

// Public: Verify Server ID or Invite Link
app.get("/api/verify", (req, res) => {
  const query = String(req.query.q || "").trim();
  if (!query) {
    return res.status(400).json({ verified: false, error: "Enter a Server ID or Invite Link." });
  }

  const normalizedQueryInvite = normalizeInvite(query);
  const servers = readServers();

  const match = servers.find(
    (s) =>
      s.serverId.toLowerCase() === query.toLowerCase() ||
      normalizeInvite(s.inviteLink) === normalizedQueryInvite
  );

  if (!match) {
    return res.json({
      verified: false,
      message: "WARNING: Not found in our trusted partner/middleman directory.",
    });
  }

  return res.json({
    verified: true,
    verifiedCheckUrl: VERIFIED_CHECK_URL,
    server: match,
  });
});

// Admin: Create server
app.post("/api/servers", requireAdmin, (req, res) => {
  const record = buildServerRecord(req.body || {});
  if (!record.name || !record.serverId || !record.inviteLink || !record.description) {
    return res.status(400).json({
      error: "Server Name, Server ID, Invite Link, and Description are required.",
    });
  }
  if (!isValidHttpUrl(record.inviteLink)) {
    return res.status(400).json({ error: "Invite Link must start with http:// or https://." });
  }

  const servers = readServers();
  servers.unshift(record);
  writeServers(servers);
  res.status(201).json({ server: record });
});

// Admin: Update server
app.put("/api/servers/:id", requireAdmin, (req, res) => {
  const servers = readServers();
  const idx = servers.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: "Server not found." });
  }

  const updated = buildServerRecord(req.body || {}, servers[idx]);
  if (!isValidHttpUrl(updated.inviteLink)) {
    return res.status(400).json({ error: "Invite Link must start with http:// or https://." });
  }

  servers[idx] = updated;
  writeServers(servers);
  res.json({ server: updated });
});

// Admin: Delete server
app.delete("/api/servers/:id", requireAdmin, (req, res) => {
  const servers = readServers();
  const next = servers.filter((s) => s.id !== req.params.id);
  if (next.length === servers.length) {
    return res.status(404).json({ error: "Server not found." });
  }
  writeServers(next);
  res.json({ deleted: true });
});

// Discord Bot Sync: /post-mm endpoint
app.post("/api/bot/post-mm", requireBotOrAdmin, (req, res) => {
  const record = buildServerRecord(req.body || {});
  if (!record.name || !record.serverId || !record.inviteLink) {
    return res.status(400).json({
      error: "Bot payload requires name, serverId, and inviteLink.",
    });
  }
  if (!record.description) {
    record.description = "Verified middleman entry synced directly from Discord bot.";
  }

  const servers = readServers();
  const existingIdx = servers.findIndex(
    (s) =>
      s.serverId.toLowerCase() === record.serverId.toLowerCase() ||
      normalizeInvite(s.inviteLink) === normalizeInvite(record.inviteLink)
  );

  if (existingIdx !== -1) {
    servers[existingIdx] = buildServerRecord(
      { ...servers[existingIdx], ...req.body, description: record.description },
      servers[existingIdx]
    );
    writeServers(servers);
    return res.json({ synced: true, action: "updated", server: servers[existingIdx] });
  }

  servers.unshift(record);
  writeServers(servers);
  return res.status(201).json({ synced: true, action: "created", server: record });
});

// Discord Bot Sync: /verify-server endpoint
app.get("/api/bot/verify-server", (req, res) => {
  const query = String(req.query.q || "").trim();
  const normalizedQueryInvite = normalizeInvite(query);
  const servers = readServers();
  const match = servers.find(
    (s) =>
      s.serverId.toLowerCase() === query.toLowerCase() ||
      normalizeInvite(s.inviteLink) === normalizedQueryInvite
  );
  if (!match) {
    return res.json({ verified: false, query });
  }
  return res.json({ verified: true, server: match });
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "admin.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Trusted Middleman Directory listening on 0.0.0.0:${PORT}`);
});
