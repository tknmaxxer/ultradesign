import { createHash, randomUUID } from "node:crypto";
import { linkSync, lstatSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const host = "127.0.0.1";
const maxBody = 4096;
const client = new URL("./taste-board-ratings.js", import.meta.url);
const canvas = new URL("../assets/templates/board-canvas.js", import.meta.url);
const plainFile = path => {
  if (!lstatSync(path).isFile()) throw new Error(`Expected a board file: ${path}`);
  return readFileSync(path);
};

export function loadRatingBoard(directory) {
  const key = JSON.parse(plainFile(join(directory, "key.json")).toString());
  if (typeof key.ratingId !== "string" || !/^[0-9a-f-]{36}$/.test(key.ratingId) || !Array.isArray(key.items)) {
    throw new Error("Generate this board with taste-board --ratings.");
  }
  const ids = key.items.map(item => item.label);
  if (ids.length < 2 || ids.length > 20 || ids.some(id => typeof id !== "string" || !/^[1-9]\d*$/.test(id))
    || new Set(ids).size !== ids.length) throw new Error("A rating board needs 2–20 distinct numbered cards.");
  const assets = new Map([["", [join(directory, "index.html"), "text/html; charset=utf-8"]],
    ["ratings.js", [client, "text/javascript; charset=utf-8"]]]);
  for (const item of key.items) {
    for (const name of Object.values(item.shots)) {
      if (name && typeof name === "string" && basename(name) === name && name.endsWith(".png")) {
        assets.set(`shots/${encodeURIComponent(name)}`, [join(directory, "shots", name), "image/png"]);
      }
    }
  }
  return { id: key.ratingId, ids, assets, receiptPath: join(directory, "ratings.json") };
}

function parseRatings(raw, board) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  if (!entries.length || entries.some(([id, value]) => !board.ids.includes(id)
    || !Number.isInteger(value) || value < 1 || value > 5)) return null;
  return Object.fromEntries(entries.sort(([a], [b]) => Number(a) - Number(b)));
}

/** @returns {{version: 1, boardId: string, checkpoint: string | null, submittedAt: string, ratings: Record<string, number>} | null} */
export function readRatingReceipt(board) {
  let bytes;
  try {
    bytes = plainFile(board.receiptPath);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  const receipt = JSON.parse(bytes.toString());
  const ratings = parseRatings(receipt.ratings, board);
  if (receipt.version !== 1 || receipt.boardId !== board.id || !ratings || !Number.isFinite(Date.parse(receipt.submittedAt))
    || !(receipt.checkpoint === null || typeof receipt.checkpoint === "string")) {
    throw new Error("ratings.json does not match this board.");
  }
  return { version: 1, boardId: receipt.boardId, checkpoint: receipt.checkpoint, submittedAt: receipt.submittedAt, ratings };
}

function saveReceipt(board, receipt) {
  const temp = `${board.receiptPath}.${randomUUID()}`;
  writeFileSync(temp, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  try {
    linkSync(temp, board.receiptPath);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  } finally {
    unlinkSync(temp);
  }
  return readRatingReceipt(board);
}

export async function serveRatings(board, { checkpoint = null, accepts = () => true, onSubmit = () => {} } = {}) {
  const canvasHash = createHash("sha256").update(plainFile(canvas)).digest("base64");
  const prefix = `/${randomUUID()}/`;
  let origin;
  let closed = false;
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (req, res) => {
    const send = (code, body, type = "application/json; charset=utf-8") => {
      res.writeHead(code, {
        "Content-Type": type, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": `default-src 'none'; script-src 'self' 'sha256-${canvasHash}'; style-src 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
      });
      res.end(body);
    };
    if (closed || req.headers.host !== origin.slice(7) || !req.url?.startsWith(prefix)) return send(404);
    const path = req.url.slice(prefix.length);
    try {
      if (req.method === "GET") {
        if (path === "ratings") {
          const receipt = readRatingReceipt(board);
          if (receipt && (receipt.checkpoint !== checkpoint || !accepts())) return send(409);
          if (receipt) onSubmit(receipt);
          return send(200, JSON.stringify(receipt));
        }
        const asset = board.assets.get(path);
        return asset ? send(200, plainFile(asset[0]), asset[1]) : send(404);
      }
      if (req.method !== "POST" || path !== "ratings") return send(404);
      if (req.headers.origin !== origin || req.headers["content-type"] !== "application/json") return send(403);
      let size = 0;
      const chunks = [];
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > maxBody) return send(413);
        chunks.push(chunk);
      }
      let ratings;
      try {
        ratings = parseRatings(JSON.parse(Buffer.concat(chunks).toString()), board);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
      if (!ratings) return send(400);
      if (closed || !accepts()) return send(409);
      const receipt = readRatingReceipt(board) ?? saveReceipt(board, {
        version: 1, boardId: board.id, checkpoint, submittedAt: new Date().toISOString(), ratings,
      });
      if (receipt.checkpoint !== checkpoint || JSON.stringify(receipt.ratings) !== JSON.stringify(ratings)) return send(409);
      onSubmit(receipt);
      return send(200, JSON.stringify(receipt));
    } catch (error) {
      if (error.code === "ENOENT" && req.method === "GET") return send(404);
      return send(500, JSON.stringify({ error: "Could not save or read the board on this computer." }));
    }
  });
  await new Promise((ready, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => {
      origin = `http://${host}:${server.address().port}`;
      ready();
    });
  });
  return {
    url: `${origin}${prefix}`,
    close() {
      closed = true;
      server.close();
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const directory = process.argv[2];
  if (!directory || process.argv.length !== 3) {
    console.error("Usage: node taste-board-serve.mjs <board-directory>");
    process.exitCode = 2;
  } else {
    const board = loadRatingBoard(resolve(directory));
    console.log((await serveRatings(board)).url);
  }
}
