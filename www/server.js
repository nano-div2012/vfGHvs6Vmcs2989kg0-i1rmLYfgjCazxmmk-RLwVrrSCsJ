const json = (data, status = 200) => Response.json(data, { status });
const encoder = new TextEncoder();

export const schema = `
  CREATE TABLE IF NOT EXISTS app_accounts (
    user_id TEXT PRIMARY KEY,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    birthday TEXT NOT NULL,
    gender TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS app_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS app_sessions_user_id ON app_sessions (user_id);
  CREATE INDEX IF NOT EXISTS app_sessions_expiry ON app_sessions (expires_at);
  CREATE TABLE IF NOT EXISTS app_accounts_multi (
    account_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    birthday TEXT NOT NULL,
    gender TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS app_accounts_multi_user ON app_accounts_multi (user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS app_sessions_multi (
    token_hash TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS app_sessions_multi_user ON app_sessions_multi (user_id, expires_at);
  CREATE TABLE IF NOT EXISTS studio_games (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    scene_json TEXT NOT NULL DEFAULT '{}',
    file_url TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS studio_games_user ON studio_games (user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS studio_games_public ON studio_games (published, updated_at DESC);
  CREATE TABLE IF NOT EXISTS studio_game_icons (
    game_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    icon_url TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS studio_asset_files (
    asset_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_url TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS studio_asset_files_user ON studio_asset_files (user_id, created_at DESC);
`;

const toHex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const digest = async (value) => toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 100000 }, key, 256);
  return toHex(bits);
}

function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function signedInId(request) {
  const id = request.headers.get("x-websim-user-id");
  const isAnonymous = request.headers.get("x-websim-user-is-anonymous") === "true";
  return id && !isAnonymous ? id : null;
}

async function issueSession(env, userId, accountId) {
  const token = randomToken();
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 30;
  await env.DB.prepare("INSERT INTO app_sessions_multi (token_hash, account_id, user_id, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await digest(token), accountId, userId, expiresAt).run();
  return { token, expiresAt };
}

async function currentAccount(request, env) {
  const token = request.headers.get("x-app-session");
  if (!token) return null;
  const tokenHash = await digest(token);
  const now = Date.now();
  const renewedExpiry = now + 1000 * 60 * 60 * 24 * 30;
  const multiSession = await env.DB.prepare("SELECT account_id, user_id, expires_at FROM app_sessions_multi WHERE token_hash = ? AND expires_at > ?")
    .bind(tokenHash, now).first();
  if (multiSession) {
    if (multiSession.expires_at < now + 1000 * 60 * 60 * 24 * 15) {
      await env.DB.prepare("UPDATE app_sessions_multi SET expires_at = ? WHERE token_hash = ?").bind(renewedExpiry, tokenHash).run();
    }
    const account = await env.DB.prepare("SELECT username, birthday, gender FROM app_accounts_multi WHERE account_id = ? AND user_id = ?")
      .bind(multiSession.account_id, multiSession.user_id).first();
    return account ? { ...account, user_id: multiSession.user_id, account_id: multiSession.account_id } : null;
  }
  const session = await env.DB.prepare("SELECT user_id, expires_at FROM app_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(tokenHash, now).first();
  if (!session) return null;
  if (session.expires_at < now + 1000 * 60 * 60 * 24 * 15) {
    await env.DB.prepare("UPDATE app_sessions SET expires_at = ? WHERE token_hash = ?").bind(renewedExpiry, tokenHash).run();
  }
  const account = await env.DB.prepare("SELECT username, birthday, gender FROM app_accounts WHERE user_id = ?")
    .bind(session.user_id).first();
  return account ? { ...account, user_id: session.user_id } : null;
}

async function storeStudioIcon(env, gameId, userId, dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl) return "";
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/);
  if (!match) throw new Error("Game icons must be PNG images.");
  let binary;
  try { binary = atob(match[1]); } catch { throw new Error("Game icon data is invalid."); }
  if (!binary.length || binary.length > 600000) throw new Error("Game icons must be smaller than 600 KB.");
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const saved = await env.BLOB.put(`studio-game-${gameId}.png`, bytes, { contentType: "image/png" });
  await env.DB.prepare("INSERT INTO studio_game_icons (game_id, user_id, icon_url) VALUES (?, ?, ?) ON CONFLICT(game_id) DO UPDATE SET user_id=excluded.user_id, icon_url=excluded.icon_url")
    .bind(gameId, userId, saved.url).run();
  return saved.url;
}

async function storeStudioAsset(request, env, account, kind) {
  const contentType = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const allowed = kind === "sound"
    ? new Set(["audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg"])
    : kind === "clothing" ? new Set(["image/png"])
      : new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
  if (!allowed.has(contentType)) throw new Error("This file type is not supported.");
  const maxSize = kind === "sound" ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length || bytes.length > maxSize) throw new Error(`This file must be smaller than ${kind === "sound" ? "10" : "5"} MB.`);
  const assetId = crypto.randomUUID();
  const saved = await env.BLOB.put(`studio-${kind}-${assetId}`, bytes, { contentType });
  await env.DB.prepare("INSERT INTO studio_asset_files (asset_id, user_id, kind, content_type, file_url, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(assetId, account.user_id, kind, contentType, saved.url, Date.now()).run();
  return { assetId: `lrpblxassetid://${assetId}`, url: saved.url };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const studioUploadKind = url.pathname === "/api/decal-assets" ? "image"
      : url.pathname === "/api/sound-assets" ? "sound"
        : url.pathname === "/api/clothing-upload" ? "clothing" : "";
    if (studioUploadKind && request.method === "POST") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in to upload assets." }, 401);
      try {
        const saved = await storeStudioAsset(request, env, account, studioUploadKind);
        return json(studioUploadKind === "clothing" ? { url: saved.url } : saved, 201);
      } catch (error) { return json({ error: error.message || "Upload failed." }, 400); }
    }
    const studioAssetMatch = url.pathname.match(/^\/api\/(decal|sound)-assets\/([0-9a-f-]{36})$/i);
    if (studioAssetMatch && request.method === "GET") {
      const kind = studioAssetMatch[1].toLowerCase() === "decal" ? "image" : "sound";
      const assetId = studioAssetMatch[2];
      const asset = await env.DB.prepare("SELECT kind, content_type, file_url FROM studio_asset_files WHERE asset_id = ?").bind(assetId).first();
      if (!asset || asset.kind !== kind) return json({ error: "Asset not found." }, 404);
      if (url.searchParams.has("meta")) return json({ kind: asset.kind, contentType: asset.content_type });
      return Response.redirect(asset.file_url, 302);
    }
    if (url.pathname === "/api/avatar" && request.method === "GET") return json({ avatar: null });
    if (url.pathname === "/api/profile" && request.method === "GET") {
      const account = await currentAccount(request, env);
      return account ? json({ username: account.username, displayName: account.username }) : json({ error: "Not signed in." }, 401);
    }
    if (url.pathname === "/api/admin/summary" && request.method === "GET") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in with your ROBLOX account to open the admin panel." }, 401);
      if (String(account.username).toUpperCase() !== "ROBLOX") return json({ error: "The admin panel is only available to ROBLOX." }, 403);
      const { results } = await env.DB.prepare("SELECT id, username, name, description, updated_at FROM studio_games WHERE published = 1 ORDER BY updated_at DESC LIMIT 100").all();
      return json({ username: account.username, games: results });
    }
    if (url.pathname === "/api/studio/games" && request.method === "GET") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in to open Studio." }, 401);
      const userId = account.user_id;
      const { results } = await env.DB.prepare("SELECT id, name, description, scene_json, file_url, file_name, published, updated_at FROM studio_games WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50").bind(userId).all();
      return json({ games: results });
    }
    if (url.pathname === "/api/games/published" && request.method === "GET") {
      const { results } = await env.DB.prepare("SELECT id, user_id, username, name, description, file_url, file_name, updated_at FROM studio_games WHERE published = 1 ORDER BY updated_at DESC LIMIT 100").all();
      return json({ games: results });
    }
    if (url.pathname === "/api/published-games" && request.method === "POST") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in to publish games." }, 401);
      let input;
      try { input = await request.json(); } catch { return json({ error: "Invalid game data." }, 400); }
      const name = String(input.name || "Untitled Game").trim().slice(0, 60);
      const description = String(input.description || "").trim().slice(0, 500);
      const world = typeof input.world === "string" ? input.world : JSON.stringify(input.world || {});
      if (!name || world.length > 1500000) return json({ error: "Game data is too large or invalid." }, 400);
      const id = `studio-${randomToken(16)}`;
      await env.DB.prepare("INSERT INTO studio_games (id, user_id, username, name, description, scene_json, file_url, file_name, published, updated_at) VALUES (?, ?, ?, ?, ?, ?, '', '', 1, ?)")
        .bind(id, account.user_id, account.username, name, description, world, Date.now()).run();
      let icon = "";
      try { icon = await storeStudioIcon(env, id, account.user_id, input.icon); }
      catch (error) {
        await env.DB.prepare("DELETE FROM studio_games WHERE id = ? AND user_id = ?").bind(id, account.user_id).run();
        return json({ error: error.message || "Game icon could not be saved." }, 400);
      }
      return json({ game: { id, name, description, username: account.username, icon } }, 201);
    }
    const publishedGameMatch = url.pathname.match(/^\/api\/published-games\/(studio-[a-z0-9-]+)$/i);
    if (publishedGameMatch && request.method === "GET") {
      const id = publishedGameMatch[1];
      const row = await env.DB.prepare("SELECT id, user_id, username, name, description, scene_json, published FROM studio_games WHERE id = ?").bind(id).first();
      if (!row) return json({ error: "Game not found." }, 404);
      const edit = url.searchParams.get("edit") === "1";
      const account = edit ? await currentAccount(request, env) : null;
      const canEdit = !!account && account.user_id === row.user_id;
      if (!row.published && !canEdit) return json({ error: "Game not found." }, 404);
      if (edit && !canEdit) return json({ error: "Only the game owner can edit it." }, 403);
      const icon = await env.DB.prepare("SELECT icon_url FROM studio_game_icons WHERE game_id = ?").bind(id).first();
      let world = {};
      try { world = JSON.parse(row.scene_json || "{}"); } catch {}
      return json({ game: { id: row.id, username: row.username, name: row.name, description: row.description, world, icon: icon?.icon_url || "", canEdit } });
    }
    if (publishedGameMatch && request.method === "PUT") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in to save games." }, 401);
      const id = publishedGameMatch[1];
      let input;
      try { input = await request.json(); } catch { return json({ error: "Invalid game data." }, 400); }
      const name = String(input.name || "Untitled Game").trim().slice(0, 60);
      const description = String(input.description || "").trim().slice(0, 500);
      const world = typeof input.world === "string" ? input.world : JSON.stringify(input.world || {});
      if (!name || world.length > 1500000) return json({ error: "Game data is too large or invalid." }, 400);
      const result = await env.DB.prepare("UPDATE studio_games SET name = ?, description = ?, scene_json = ?, updated_at = ? WHERE id = ? AND user_id = ?")
        .bind(name, description, world, Date.now(), id, account.user_id).run();
      if (!result.meta.changes) return json({ error: "Only the game owner can edit it." }, 404);
      return json({ ok: true, game: { id, name, description } });
    }
    if (url.pathname === "/api/studio/games" && request.method === "POST") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in to save from Studio." }, 401);
      const userId = account.user_id;
      let input;
      try { input = await request.json(); } catch { return json({ error: "Invalid project data." }, 400); }
      const id = String(input.id || "").slice(0, 80);
      const name = String(input.name || "Untitled Game").trim().slice(0, 60);
      const description = String(input.description || "").trim().slice(0, 500);
      const scene = typeof input.scene_json === "string" ? input.scene_json : JSON.stringify(input.scene_json || {});
      const fileUrl = String(input.file_url || "").slice(0, 2048);
      const fileName = String(input.file_name || "").slice(0, 120);
      if (!/^studio-[a-z0-9-]{6,70}$/i.test(id) || scene.length > 100000 || !/^https:\/\//.test(fileUrl) && fileUrl) return json({ error: "Project data is too large or invalid." }, 400);
      const existing = await env.DB.prepare("SELECT user_id FROM studio_games WHERE id = ?").bind(id).first();
      if (existing && existing.user_id !== userId) return json({ error: "That game belongs to another creator." }, 403);
      await env.DB.prepare(`INSERT INTO studio_games (id, user_id, username, name, description, scene_json, file_url, file_name, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, scene_json=excluded.scene_json, file_url=excluded.file_url, file_name=excluded.file_name, updated_at=excluded.updated_at`)
        .bind(id, userId, account.username, name, description, scene, fileUrl, fileName, Date.now()).run();
      return json({ ok: true, id, name });
    }
    const publishMatch = url.pathname.match(/^\/api\/studio\/games\/(studio-[a-z0-9-]+)\/publish$/i);
    if (publishMatch && request.method === "POST") {
      const account = await currentAccount(request, env);
      if (!account) return json({ error: "Log in to publish games." }, 401);
      const userId = account.user_id;
      const result = await env.DB.prepare("UPDATE studio_games SET published = 1, updated_at = ? WHERE id = ? AND user_id = ?").bind(Date.now(), publishMatch[1], userId).run();
      if (!result.meta.changes) return json({ error: "Save this game before publishing it." }, 404);
      return json({ ok: true, id: publishMatch[1] });
    }
    if (url.pathname === "/api/account/me" && request.method === "GET") {
      const account = await currentAccount(request, env);
      return account ? json({ account: { username: account.username, birthday: account.birthday, gender: account.gender } }) : json({ error: "Please log in to continue." }, 401);
    }

    if (url.pathname === "/api/account/signup" && request.method === "POST") {
      const userId = randomToken(16);
      let input;
      try { input = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
      const username = String(input.username ?? "").trim();
      const password = String(input.password ?? "");
      const birthday = String(input.birthday ?? "");
      const gender = ["male", "female"].includes(input.gender) ? input.gender : "";
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return json({ error: "Use 3–20 letters, numbers, or underscores for your username." }, 400);
      if (password.length < 8 || password.length > 128) return json({ error: "Your password must be 8–128 characters." }, 400);
      if (username.toUpperCase() === "ROBLOX") {
        return json({ error: "That username isn't available." }, 403);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || Number.isNaN(Date.parse(birthday)) || birthday > new Date().toISOString().slice(0, 10)) {
        return json({ error: "Choose a valid birthday." }, 400);
      }
      const existingName = await env.DB.prepare("SELECT user_id FROM app_accounts_multi WHERE username = ? COLLATE NOCASE").bind(username).first()
        || await env.DB.prepare("SELECT user_id FROM app_accounts WHERE username = ? COLLATE NOCASE").bind(username).first();
      if (existingName) return json({ error: "That username is already taken." }, 409);
      const salt = randomToken(16);
      const hashed = await passwordHash(password, salt);
      const accountId = randomToken(16);
      await env.DB.prepare("INSERT INTO app_accounts_multi (account_id, user_id, username, password_salt, password_hash, birthday, gender, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(accountId, userId, username, salt, hashed, birthday, gender, Date.now()).run();
      const session = await issueSession(env, userId, accountId);
      return json({ account: { username, birthday, gender }, ...session }, 201);
    }

    if (url.pathname === "/api/account/login" && request.method === "POST") {
      let input;
      try { input = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
      const username = String(input.username ?? "").trim();
      const password = String(input.password ?? "");
      const account = await env.DB.prepare("SELECT account_id, user_id, username, password_salt, password_hash, birthday, gender FROM app_accounts_multi WHERE username = ? COLLATE NOCASE")
        .bind(username).first();
      if (!account || password.length > 128 || await passwordHash(password, account.password_salt) !== account.password_hash) {
        return json({ error: "Username or password is incorrect." }, 401);
      }
      const session = await issueSession(env, account.user_id, account.account_id);
      return json({ account: { username: account.username, birthday: account.birthday, gender: account.gender }, ...session });
    }

    if (url.pathname === "/api/account/logout" && request.method === "POST") {
      const token = request.headers.get("x-app-session");
      if (token) {
        const tokenHash = await digest(token);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM app_sessions_multi WHERE token_hash = ?").bind(tokenHash),
          env.DB.prepare("DELETE FROM app_sessions WHERE token_hash = ?").bind(tokenHash),
        ]);
      }
      return json({ ok: true });
    }

    return json({ error: "Not found." }, 404);
  },
};

const gamePlayers = new Map();
const gameConnections = new Map();
const topicFor = (gameId) => `game:${gameId}`;
const allowedGames = new Set(["baseplate", "189707", "192800", "205224386", "164051105", "155615604", "142823291", "69184822", "292439477", "277751860", "258258996", "9689581", "183364845", "default"]);

export const room = {
  tickMs: 1000,
  async onConnect(conn) {
    gameConnections.set(conn.id, conn);
  },
  async onMessage(conn, input, room, env) {
    if (typeof input === "string") {
      try { input = JSON.parse(input); } catch { return; }
    }
    if (!input || typeof input !== "object") return;
    let player = gamePlayers.get(conn.id);
    if (input.type === "join-place" || input.type === "join") {
      const requestedGameId = String(input.placeId || input.gameId || "baseplate");
      const createdGame = /^studio-[a-z0-9-]+$/i.test(requestedGameId)
        ? await env.DB.prepare("SELECT id FROM studio_games WHERE id = ? AND published = 1").bind(requestedGameId).first()
        : null;
      if (conn.identity !== "user" || (!allowedGames.has(requestedGameId) && !createdGame)) {
        conn.close(4001, "Sign in to Websim and create an account to play.");
        return;
      }
      const account = await env.DB.prepare("SELECT username FROM app_accounts_multi WHERE user_id = ? ORDER BY created_at DESC LIMIT 1").bind(conn.userId).first()
        || await env.DB.prepare("SELECT username FROM app_accounts WHERE user_id = ?").bind(conn.userId).first();
      if (!account) {
        conn.close(4001, "Create an account before joining a game.");
        return;
      }
      const gameId = requestedGameId;
      const topic = topicFor(gameId);
      conn.subscribe(topic);
      player = { id: conn.id, userId: conn.userId, username: account.username, displayName: account.username, x: 0, y: 3, z: 0, yaw: 0, action: "idle", gameId, topic, lastSeenAt: Date.now() };
      gamePlayers.set(conn.id, player);
      const others = [...gamePlayers.values()].filter((p) => p.gameId === gameId && p.id !== conn.id)
        .map(({ id, username, displayName, x, y, z, yaw, action, avatar }) => ({ id, username, displayName, x, y, z, yaw, action, avatar }));
      conn.send({ type: "welcome", id: conn.id, selfId: conn.id, serverId: 1, players: others });
      room.publish(topic, { type: "join", player: { id: player.id, username: player.username, displayName: player.displayName, x: player.x, y: player.y, z: player.z, yaw: player.yaw, action: player.action } }, { except: [conn.id] });
      return;
    }
    if (!player) return;
    player.lastSeenAt = Date.now();
    if (input.type === "state" || input.type === "move") {
      const x = Number(input.x);
      const z = Number(input.z);
      const y = Number(input.y ?? player.y);
      const yaw = Number(input.yaw ?? player.yaw);
      if (![x, y, z, yaw].every(Number.isFinite)) return;
      player.x = Math.max(-512, Math.min(512, x));
      player.y = Math.max(-256, Math.min(2048, y));
      player.z = Math.max(-512, Math.min(512, z));
      player.yaw = Math.max(-Math.PI * 4, Math.min(Math.PI * 4, yaw));
      if (typeof input.action === "string") player.action = input.action.slice(0, 32);
      if (typeof input.equippedToolId === "string") player.equippedToolId = input.equippedToolId.slice(0, 80);
      const snapshot = { id: player.id, username: player.username, displayName: player.displayName, x: player.x, y: player.y, z: player.z, yaw: player.yaw, action: player.action, equippedToolId: player.equippedToolId || null, avatar: player.avatar || null };
      room.publish(player.topic, { type: "player-state", player: snapshot }, { except: [conn.id] });
    } else if (input.type === "heartbeat") {
      return;
    } else if (input.type === "request-roster") {
      const players = [...gamePlayers.values()].filter((p) => p.gameId === player.gameId)
        .map(({ id, username, displayName, x, y, z, yaw, action, equippedToolId, avatar }) => ({ id, username, displayName, x, y, z, yaw, action, equippedToolId: equippedToolId || null, avatar: avatar || null }));
      conn.send({ type: "roster", players });
    } else if (input.type === "avatar") {
      try {
        if (JSON.stringify(input.avatar).length > 60000) return;
        player.avatar = input.avatar;
        room.publish(player.topic, { type: "player-update", player: { id: player.id, username: player.username, displayName: player.displayName, avatar: player.avatar } }, { except: [conn.id] });
      } catch { return; }
    } else if (input.type === "chat") {
      const text = room.censor(String(input.text ?? "")).trim().slice(0, 180);
      if (text) room.publish(player.topic, { type: "chat", id: player.id, from: player.displayName, text, clientMessageId: String(input.clientMessageId || "").slice(0, 80) });
    } else if (input.type === "respawn") {
      player.x = 0;
      player.y = 3;
      player.z = 0;
      room.publish(player.topic, { type: "player-correction", id: player.id, x: 0, y: 3, z: 0 });
    }
  },
  async onTick(room) {
    const now = Date.now();
    for (const player of gamePlayers.values()) {
      if (now - player.lastSeenAt > 120000) {
        gamePlayers.delete(player.id);
        room.publish(player.topic, { type: "left", id: player.id });
      }
    }
  },
  async onClose(conn, room) {
    const player = gamePlayers.get(conn.id);
    if (player) room.publish(player.topic, { type: "leave", id: player.id });
    gamePlayers.delete(conn.id);
    gameConnections.delete(conn.id);
  },
};
