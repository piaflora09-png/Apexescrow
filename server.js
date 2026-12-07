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

const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "servers.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "uploads");

function ensureStorage() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  if (!fs.existsSync(DATA_FILE)) {
    const starterServers = [
      {
        id: crypto.randomUUID(),
        name: "Vortex Trusted Middleman & Escrow",
        serverId: "129485729104829104",
        inviteLink: "https://discord.gg/example",
        profileImage: "https://placehold.co/180x180/1e293b/38bdf8?text=MM",
        bannerImage: "https://placehold.co/1000x300/0f172a/38bdf8?text=Verified+Trusted+Middleman",
        description:
          "Official escrow and middleman hub for high-tier cross-trades. Always verify the Server ID and ticket staff list before trading.",
        tags: ["MM2", "Adopt Me", "Blade Ball", "Steal a Brainrot", "Pet Sim 99"],
        vouches: 1450,
        badge: "Official Trusted",
        ownerTag: "@LeadMM",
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

// Health check for Render
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "middleman-server-directory" });
});

// Verify admin password
app.post("/api/admin/verify", (req, res) => {
  const { password } = req.body || {};
  if (password && password === ADMIN_PASSWORD) {
    return res.json({ valid: true });
  }
  return res.status(401).json({ valid: false, error: "Incorrect admin password." });
});

// Upload image file (profile icon or banner)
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

// Public: List all verified servers
app.get("/api/servers", (_req, res) => {
  const servers = readServers().sort((a, b) => Number(b.featured) - Number(a.featured));
  res.json({ servers });
});

// Public: Verify a Server ID or Invite Link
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
      message: "WARNING: Not found in our trusted middleman list. Proceed with extreme caution.",
    });
  }

  return res.json({
    verified: true,
    server: match,
  });
});

// Admin: Create new verified server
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
    profileImage: isValidImageOrUrl(profileImage)
      ? String(profileImage).trim()
      : "https://placehold.co/180x180/1e293b/38bdf8?text=MM",
    bannerImage: isValidImageOrUrl(bannerImage)
      ? String(bannerImage).trim()
      : "https://placehold.co/1000x300/0f172a/38bdf8?text=Trusted+Middleman",
    description: String(description).trim(),
    tags: parsedTags,
    vouches: Math.max(0, Number(vouches) || 0),
    badge: String(badge || "Official Trusted").trim(),
    ownerTag: String(ownerTag || "").trim(),
    featured: Boolean(featured),
    createdAt: new Date().toISOString(),
  };

  const servers = readServers();
  servers.unshift(newServer);
  writeServers(servers);

  res.status(201).json({ server: newServer });
});

// Admin: Update existing server
app.put("/api/servers/:id", requireAdmin, (req, res) => {
  const servers = readServers();
  const idx = servers.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: "Server not found." });
  }

  const existing = servers[idx];
  const body = req.body || {};

  if (body.inviteLink !== undefined && !isValidHttpUrl(body.inviteLink)) {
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
      body.profileImage !== undefined && isValidImageOrUrl(body.profileImage)
        ? String(body.profileImage).trim()
        : existing.profileImage,
    bannerImage:
      body.bannerImage !== undefined && isValidImageOrUrl(body.bannerImage)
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

// Admin page route
app.get("/admin", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "admin.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Trusted Middleman Directory listening on 0.0.0.0:${PORT}`);
});
