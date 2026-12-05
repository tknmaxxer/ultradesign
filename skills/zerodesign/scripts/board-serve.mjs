import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { linkSync, lstatSync, readFileSync, realpathSync, renameSync, unlinkSync, watch, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const host = "127.0.0.1";
const maxBody = 8192;
const maxFeedback = 200;
const maxText = 4000;
const ratingClient = new URL("./taste-board-ratings.js", import.meta.url);
const canvas = new URL("../assets/templates/board-canvas.js", import.meta.url);
const media = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".avif": "image/avif", ".mp4": "video/mp4", ".webm": "video/webm",
};
const plainFile = path => {
  if (!lstatSync(path).isFile()) throw new Error(`Expected a board file: ${path}`);
  return readFileSync(path);
};
const optionalFile = path => {
  try {
    return plainFile(path);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};
const text = (value, limit = maxText) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= limit;

function writeJson(path, value) {
  const temp = `${path}.${randomUUID()}`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  renameSync(temp, path);
}

function manifest(file) {
  const html = plainFile(file).toString();
  const found = /<script type="application\/json" id="zd-board">([^<]*)<\/script>/.exec(html);
  if (!found) throw new Error("Not a ZeroDesign canvas board; regenerate it with the current board tools.");
  const data = JSON.parse(found[1]);
  if (!text(data.board, 64) || !Array.isArray(data.cards) || !data.cards.length
    || data.cards.some(card => !Array.isArray(card) || card.length !== 2 || !text(card[0], 200) || typeof card[1] !== "string")) {
    throw new Error("The board's card manifest is invalid.");
  }
  return { id: data.board, cards: new Map(data.cards), revision: createHash("sha256").update(html).digest("base64url").slice(0, 16) };
}

/**
 * @typedef {object} LocalBoard
 * @property {string} id Board identity from the rendered manifest; kept across re-renders at the same path.
 * @property {string} file Absolute path of the board HTML.
 * @property {string} directory
 * @property {Map<string, string>} cards Card ID → label, as currently rendered.
 * @property {string} feedbackPath Owner comments; written only by the board server.
 * @property {string} repliesPath Agent replies; written only by board-feedback.mjs.
 * @property {{ids: string[], receiptPath: string} | null} rating Present on a taste board generated with --ratings.
 */

/**
 * Load one generated canvas board: an HTML file, or a directory holding index.html.
 * Feedback and replies live beside it, so they follow the board when it is re-rendered at the same path.
 * @param {string} path
 * @returns {LocalBoard}
 */
export function loadBoard(path) {
  const file = resolve(lstatSync(path).isDirectory() ? join(path, "index.html") : path);
  const { id, cards } = manifest(file);
  const directory = dirname(file);
  const stem = basename(file, extname(file));
  const board = {
    id, file, directory, cards,
    feedbackPath: join(directory, `${stem}.feedback.json`),
    repliesPath: join(directory, `${stem}.replies.json`),
    rating: null,
  };
  const keyFile = optionalFile(join(directory, "key.json"));
  const key = keyFile && JSON.parse(keyFile.toString());
  if (key?.ratingId !== undefined) {
    if (key.ratingId !== id || !Array.isArray(key.items)) throw new Error("key.json does not match this rating board.");
    const ids = key.items.map(item => item.label);
    if (ids.length < 2 || ids.length > 20 || ids.some(item => typeof item !== "string" || !/^[1-9]\d*$/.test(item))
      || new Set(ids).size !== ids.length) throw new Error("A rating board needs 2–20 distinct numbered cards.");
    board.rating = { ids, receiptPath: join(directory, "ratings.json") };
  }
  return board;
}

/** The current revision of the board file; changes whenever the board is re-rendered with different content. */
export function boardRevision(board) {
  return manifest(board.file).revision;
}

function parseRatings(raw, board) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  if (!entries.length || entries.some(([id, value]) => !board.rating.ids.includes(id)
    || !Number.isInteger(value) || value < 1 || value > 5)) return null;
  return Object.fromEntries(entries.sort(([a], [b]) => Number(a) - Number(b)));
}

/** @returns {{version: 1, boardId: string, checkpoint: string | null, submittedAt: string, ratings: Record<string, number>} | null} */
export function readRatingReceipt(board) {
  if (!board.rating) throw new Error("This board does not collect ratings.");
  const bytes = optionalFile(board.rating.receiptPath);
  if (!bytes) return null;
  const receipt = JSON.parse(bytes.toString());
  const ratings = parseRatings(receipt.ratings, board);
  if (receipt.version !== 1 || receipt.boardId !== board.id || !ratings || !Number.isFinite(Date.parse(receipt.submittedAt))
    || !(receipt.checkpoint === null || typeof receipt.checkpoint === "string")) {
    throw new Error("ratings.json does not match this board.");
  }
  return { version: 1, boardId: receipt.boardId, checkpoint: receipt.checkpoint, submittedAt: receipt.submittedAt, ratings };
}

function saveReceipt(board, receipt) {
  const path = board.rating.receiptPath;
  const temp = `${path}.${randomUUID()}`;
  writeFileSync(temp, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  try {
    linkSync(temp, path);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  } finally {
    unlinkSync(temp);
  }
  return readRatingReceipt(board);
}

function readStore(path, board, field) {
  const bytes = optionalFile(path);
  if (!bytes) return null;
  const store = JSON.parse(bytes.toString());
  if (store.version !== 1 || store.boardId !== board.id || !store[field] || typeof store[field] !== "object") {
    throw new Error(`${basename(path)} does not match this board.`);
  }
  return store[field];
}

function feedbackItems(board) {
  const items = readStore(board.feedbackPath, board, "items") ?? [];
  if (!Array.isArray(items) || items.some(item => !/^fb-[0-9a-f]{32}$/.test(item?.id) || !text(item.card, 200)
    || typeof item.cardLabel !== "string" || !text(item.body) || !Number.isFinite(Date.parse(item.submittedAt)))) {
    throw new Error(`${basename(board.feedbackPath)} is invalid.`);
  }
  return items;
}

/**
 * Owner feedback with the agent's reply, if any. Each comment names the card it was written on.
 * @returns {Array<{id: string, card: string, cardLabel: string, body: string, submittedAt: string, reply: {body: string, repliedAt: string} | null}>}
 */
export function readFeedback(board) {
  const replies = readStore(board.repliesPath, board, "replies") ?? {};
  return feedbackItems(board).map(item => ({ ...item, reply: replies[item.id] ?? null }));
}

/** Only the board server writes feedback; only the agent writes replies. Each file has one writer. */
function addFeedback(board, card, body) {
  const items = feedbackItems(board);
  if (items.length >= maxFeedback) return null;
  const item = {
    id: `fb-${randomBytes(16).toString("hex")}`, card, cardLabel: board.cards.get(card),
    body: body.trim(), submittedAt: new Date().toISOString(),
  };
  writeJson(board.feedbackPath, { version: 1, boardId: board.id, items: [...items, item] });
  return { ...item, reply: null };
}

/** Record the agent's answer to one owner comment; a later reply replaces the earlier one. */
export function replyFeedback(board, id, body) {
  if (!text(body)) throw new Error(`A reply needs 1–${maxText} characters.`);
  if (!feedbackItems(board).some(item => item.id === id)) throw new Error(`No feedback ${id} on this board.`);
  const replies = readStore(board.repliesPath, board, "replies") ?? {};
  const reply = { body: body.trim(), repliedAt: new Date().toISOString() };
  writeJson(board.repliesPath, { version: 1, boardId: board.id, replies: { ...replies, [id]: reply } });
  return reply;
}

function asset(board, path) {
  let name;
  try {
    name = decodeURIComponent(path);
  } catch {
    return null;
  }
  const type = media[extname(name).toLowerCase()];
  const full = resolve(board.directory, name);
  const parts = relative(board.directory, full).split(sep);
  if (!type || name.includes("\0") || !full.startsWith(board.directory + sep) || parts.some(part => part.startsWith("."))) return null;
  // Directory symlinks must not lead outside the board folder.
  if (!realpathSync(full).startsWith(realpathSync(board.directory) + sep)) return null;
  return [full, type];
}

async function readJsonBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBody) return { tooLarge: true };
    chunks.push(chunk);
  }
  try {
    return { value: JSON.parse(Buffer.concat(chunks).toString()) };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { value: undefined };
  }
}

/**
 * @typedef {object} BoardShare
 * @property {string} origin Public origin the owner's devices open, e.g. https://host.tailnet.ts.net:8421.
 * @property {(path: string, target: string) => void} publish Route `path` on the share to the loopback `target`.
 * @property {(path: string) => void} unpublish Remove that route.
 */

/**
 * This machine's tailnet HTTPS share (`tailscale serve`, tailnet only, never Funnel), one route per served board.
 * @param {number} port
 * @returns {BoardShare}
 */
export function tailnetShare(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("ZERODESIGN_TAILNET_PORT must be the HTTPS port of the tailnet share, e.g. 8421.");
  }
  const status = JSON.parse(execFileSync("tailscale", ["status", "--json"], { encoding: "utf8" }));
  const name = status.Self?.DNSName?.replace(/\.$/, "");
  if (status.BackendState !== "Running" || !name) throw new Error("Tailscale is not running and logged in; the board cannot be shared.");
  const serve = (...args) => execFileSync("tailscale", ["serve", `--https=${port}`, ...args], { stdio: ["ignore", "ignore", "pipe"] });
  return {
    origin: port === 443 ? `https://${name}` : `https://${name}:${port}`,
    publish: (path, target) => serve("--bg", `--set-path=${path}`, target),
    unpublish: path => serve(`--set-path=${path}`, "off"),
  };
}

/** Sharing is opt-in per machine: set ZERODESIGN_TAILNET_PORT to the tailnet share's HTTPS port. */
export function shareFromEnvironment(env = process.env) {
  return env.ZERODESIGN_TAILNET_PORT ? tailnetShare(Number(env.ZERODESIGN_TAILNET_PORT)) : null;
}

/** A stable port per board keeps the same browser origin, and so its local notes and positions, across restarts. */
function preferredPort(id) {
  return 20000 + createHash("sha256").update(id).digest().readUInt32BE(0) % 20000;
}

function listen(server, port) {
  return new Promise((ready, reject) => {
    const failed = error => reject(error);
    server.once("error", failed);
    server.listen(port, host, () => {
      server.off("error", failed);
      ready();
    });
  });
}

/**
 * Serve one board on loopback under an unguessable path, and on `share` when given. Ratings are accepted only on
 * a rating board; feedback is accepted on any card of any board and is never a pick, rating or approval.
 * @param {LocalBoard} board
 * @param {{checkpoint?: string | null, accepts?: () => boolean, onRating?: (receipt: object) => void,
 *   onFeedback?: (item: object) => void, share?: BoardShare | null}} [options]
 */
export async function serveBoard(board, {
  checkpoint = null, accepts = () => true, onRating = () => {}, onFeedback = () => {}, share = null,
} = {}) {
  const canvasHash = createHash("sha256").update(plainFile(canvas)).digest("base64");
  const prefix = `/${randomUUID()}/`;
  const shareHost = share && new URL(share.origin).host;
  const listeners = new Set();
  let origin;
  let closed = false;
  const headers = type => ({
    "Content-Type": type, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": `default-src 'none'; script-src 'self' 'sha256-${canvasHash}'; style-src 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  });
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (req, res) => {
    const send = (code, body, type = "application/json; charset=utf-8") => {
      res.writeHead(code, headers(type));
      res.end(body);
    };
    // A request arrives directly on loopback or through the share proxy, which keeps the public Host.
    const entry = req.headers.host === origin.slice(7) ? origin : share && req.headers.host === shareHost ? share.origin : null;
    if (closed || !entry || !req.url?.startsWith(prefix)) return send(404);
    const path = req.url.slice(prefix.length);
    try {
      if (req.method === "GET") {
        if (path === "") return send(200, plainFile(board.file), "text/html; charset=utf-8");
        if (path === "feedback") return send(200, JSON.stringify({ revision: boardRevision(board), items: readFeedback(board) }));
        if (path === "events") {
          res.writeHead(200, headers("text/event-stream; charset=utf-8"));
          res.write("retry: 2000\n\n");
          listeners.add(res);
          req.on("close", () => listeners.delete(res));
          return;
        }
        if (board.rating && path === "ratings.js") return send(200, plainFile(ratingClient), "text/javascript; charset=utf-8");
        if (board.rating && path === "ratings") {
          const receipt = readRatingReceipt(board);
          if (receipt && (receipt.checkpoint !== checkpoint || !accepts())) return send(409);
          if (receipt) onRating(receipt);
          return send(200, JSON.stringify(receipt));
        }
        const file = asset(board, path);
        return file ? send(200, plainFile(file[0]), file[1]) : send(404);
      }
      if (req.method !== "POST" || !(path === "feedback" || (board.rating && path === "ratings"))) return send(404);
      if (req.headers.origin !== entry || req.headers["content-type"] !== "application/json") return send(403);
      const body = await readJsonBody(req);
      if (body.tooLarge) return send(413);
      if (path === "feedback") {
        const { card, body: comment } = body.value ?? {};
        // Re-read the manifest: a revision may have added or removed cards.
        const current = manifest(board.file);
        if (current.id !== board.id) return send(409);
        board.cards = current.cards;
        if (!board.cards.has(card) || !text(comment)) return send(400);
        if (closed) return send(409);
        const item = addFeedback(board, card, comment);
        if (!item) return send(409);
        onFeedback(item);
        return send(200, JSON.stringify(item));
      }
      const ratings = parseRatings(body.value, board);
      if (!ratings) return send(400);
      if (closed || !accepts()) return send(409);
      const receipt = readRatingReceipt(board) ?? saveReceipt(board, {
        version: 1, boardId: board.id, checkpoint, submittedAt: new Date().toISOString(), ratings,
      });
      if (receipt.checkpoint !== checkpoint || JSON.stringify(receipt.ratings) !== JSON.stringify(ratings)) return send(409);
      onRating(receipt);
      return send(200, JSON.stringify(receipt));
    } catch (error) {
      if (error.code === "ENOENT" && req.method === "GET") return send(404);
      return send(500, JSON.stringify({ error: "Could not save or read the board on this computer." }));
    }
  });
  // Tell open pages when the board is re-rendered or a reply arrives.
  const watched = new Set([basename(board.file), basename(board.feedbackPath), basename(board.repliesPath)]);
  let timer;
  const watcher = watch(board.directory, (_type, name) => {
    if (!watched.has(name)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      let revision;
      try {
        revision = boardRevision(board);
      } catch {
        return;
      }
      for (const listener of listeners) listener.write(`event: change\ndata: ${JSON.stringify({ revision })}\n\n`);
    }, 60);
  });
  try {
    await listen(server, preferredPort(board.id));
  } catch (error) {
    if (error.code !== "EADDRINUSE") {
      watcher.close();
      throw error;
    }
    await listen(server, 0);
  }
  origin = `http://${host}:${server.address().port}`;
  const shutdown = () => {
    closed = true;
    clearTimeout(timer);
    watcher.close();
    server.close();
    server.closeAllConnections();
  };
  // The share route reuses the unguessable path, so a shared URL is as private as the loopback one.
  const route = prefix.slice(0, -1);
  if (share) {
    try {
      share.publish(route, `${origin}${route}`);
    } catch (error) {
      shutdown();
      throw error;
    }
  }
  return {
    /** The URL to give the owner: the share when sharing, otherwise loopback. */
    url: `${share ? share.origin : origin}${prefix}`,
    localUrl: `${origin}${prefix}`,
    close() {
      if (closed) return;
      shutdown();
      if (!share) return;
      try {
        share.unpublish(route);
      } catch (error) {
        console.error(`board-serve: could not remove the share route ${route}: ${error.message}`);
      }
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const path = process.argv[2];
  if (!path || process.argv.length !== 3) {
    console.error("Usage: [ZERODESIGN_TAILNET_PORT=<https-port>] node board-serve.mjs <board.html | board-directory>");
    process.exitCode = 2;
  } else {
    const board = loadBoard(resolve(path));
    const served = await serveBoard(board, {
      share: shareFromEnvironment(),
      // One JSON line per comment lets a host that watches this process's output react to it.
      onFeedback: item => console.log(JSON.stringify({ event: "feedback", board: board.file, ...item })),
    });
    // Remove the share route when the service is stopped.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
      process.once(signal, () => {
        served.close();
        process.exit(0);
      });
    }
    console.log(served.url);
  }
}
