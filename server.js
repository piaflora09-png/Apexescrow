import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "servers.json");
const PUBLIC_DIR = path.join(__dirname, "public");

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.static(PUBLIC_DIR));

// Ensure data directory and initial sample entry exist
function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initialServers = [
      {
        id: crypto.randomUUID(),
        name: "Vortex Trusted Middleman Hub",
        serverId: "129485729104829104",
        inviteLink: "https://discord.gg/example",
        profileImage: "https://placehold.co/160x160/1e293b/38bdf8?text=MM",
        bannerImage: "https://placehold.co/900x260/0f172a/38bdf8?text=Verified+Middleman+Network",
        description:
          "Official escrow and middleman service for high-tier cross-trades. All middlemen are background-checked with live trade logs and proof channels.",
        tags: ["MM2", "Adopt Me", "Blade Ball", "Cross-Trade"],
        vouches: 1420,
        badge: "Official Trusted",
        ownerTag: "@AdminMM",
        featured: true,
        createdAt: new Date().toISOString(),
      },
    ];
    fs.writeFileSync(DATA_FILE, JSON.stringify(initialServers, null, 2), "utf8");
  }
}

function readServers() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeServers(servers) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(servers, null, 2), "utf8");
}

function requireAdmin(req, res, next) {
  const provided = req.headers["x-admin-password"] || "";
  if (!provided || provided !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Unauthorized: Invalid admin password." });
  }
  next();
}

function isValidHttpUrl(str) {
  if (!str) return false;
  try {
    const u = new URL(str);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

// Health check for Render
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "middleman-directory" });
});

// Verify admin credentials
app.post("/api/admin/verify", (req, res) => {
  const { password } = req.body || {};
  if (password && password === ADMIN_PASSWORD) {
    return res.json({ valid: true });
  }
  return res.status(401).json({ valid: false, error: "Incorrect admin password." });
});

// Public: Get all verified servers
app.get("/api/servers", (_req, res) => {
  const servers = readServers().sort((a, b) => Number(b.featured) - Number(a.featured));
  res.json({ servers });
});

// Admin: Add a new middleman server
app.post("/api/servers", requireAdmin, (req, res) => {
  const {
    name,
    serverId,
    inviteLink,
    profileImage,
    bannerImage,
    description,
    tags,
    vouches,
    badge,
    ownerTag,
    featured,
  } = req.body || {};

  if (!name || !serverId || !inviteLink || !description) {
    return res.status(400).json({
      error: "Server Name, Server ID, Invite Link, and Description are required.",
    });
  }

  if (!isValidHttpUrl(inviteLink)) {
    return res.status(400).json({ error: "Invite Link must start with http:// or https://." });
  }

  const parsedTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean)
    : String(tags || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

  const newServer = {
    id: crypto.randomUUID(),
    name: String(name).trim(),
    serverId: String(serverId).trim(),
    inviteLink: String(inviteLink).trim(),
    profileImage: isValidHttpUrl(profileImage)
      ? String(profileImage).trim()
      : "https://placehold.co/160x160/1e293b/38bdf8?text=MM",
    bannerImage: isValidHttpUrl(bannerImage)
      ? String(bannerImage).trim()
      : "https://placehold.co/900x260/0f172a/38bdf8?text=Trusted+Middleman",
    description: String(description).trim(),
    tags: parsedTags,
    vouches: Math.max(0, Number(vouches) || 0),
    badge: String(badge || "Verified MM").trim(),
    ownerTag: String(ownerTag || "").trim(),
    featured: Boolean(featured),
    createdAt: new Date().toISOString(),
  };

  const servers = readServers();
  servers.unshift(newServer);
  writeServers(servers);

  res.status(201).json({ server: newServer });
});

// Admin: Update an existing server
app.put("/api/servers/:id", requireAdmin, (req, res) => {
  const servers = readServers();
  const idx = servers.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: "Server not found." });
  }

  const existing = servers[idx];
  const body = req.body || {};

  if (body.inviteLink && !isValidHttpUrl(body.inviteLink)) {
    return res.status(400).json({ error: "Invite Link must start with http:// or https://." });
  }

  const parsedTags =
    body.tags !== undefined
      ? Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean)
        : String(body.tags)
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
      : existing.tags;

  servers[idx] = {
    ...existing,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    serverId: body.serverId !== undefined ? String(body.serverId).trim() : existing.serverId,
    inviteLink: body.inviteLink !== undefined ? String(body.inviteLink).trim() : existing.inviteLink,
    profileImage:
      body.profileImage !== undefined && isValidHttpUrl(body.profileImage)
        ? String(body.profileImage).trim()
        : existing.profileImage,
    bannerImage:
      body.bannerImage !== undefined && isValidHttpUrl(body.bannerImage)
        ? String(body.bannerImage).trim()
        : existing.bannerImage,
    description:
      body.description !== undefined ? String(body.description).trim() : existing.description,
    tags: parsedTags,
    vouches: body.vouches !== undefined ? Math.max(0, Number(body.vouches) || 0) : existing.vouches,
    badge: body.badge !== undefined ? String(body.badge).trim() : existing.badge,
    ownerTag: body.ownerTag !== undefined ? String(body.ownerTag).trim() : existing.ownerTag,
    featured: body.featured !== undefined ? Boolean(body.featured) : existing.featured,
  };

  writeServers(servers);
  res.json({ server: servers[idx] });
});

// Admin: Delete a server
app.delete("/api/servers/:id", requireAdmin, (req, res) => {
  const servers = readServers();
  const next = servers.filter((s) => s.id !== req.params.id);
  if (next.length === servers.length) {
    return res.status(404).json({ error: "Server not found." });
  }
  writeServers(next);
  res.json({ deleted: true });
});

// Admin page shortcut
app.get("/admin", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "admin.html"));
});

ensureDataFile();
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Middleman Directory running on http://0.0.0.0:${PORT}`);
});
