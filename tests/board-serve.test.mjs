import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadBoard, serveBoard, tailnetShare } from "../skills/zerodesign/scripts/board-serve.mjs";

const shareOrigin = "https://phone-share.example.ts.net:8421";

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "zd-share-"));
  const id = randomUUID();
  const manifest = JSON.stringify({ board: id, cards: [["intro", "Brief"], ["section-1", "Visitors"]] });
  writeFileSync(join(directory, "brief.html"),
    `<!doctype html><body data-board="${id}"><script type="application/json" id="zd-board">${manifest}</script></body>`);
  return loadBoard(join(directory, "brief.html"));
}

/** Sends to the loopback server with the Host a proxy would forward; fetch cannot set Host. */
function send(url, { method = "GET", host, origin, body } = {}) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const req = request({
      host: target.hostname, port: target.port, path: target.pathname, method,
      headers: { host: host ?? target.host, ...(origin && { origin }), ...(body && { "content-type": "application/json" }) },
    }, res => {
      res.resume();
      res.on("end", () => resolve(res.statusCode));
    });
    req.on("error", reject);
    req.end(body && JSON.stringify(body));
  });
}

describe("board sharing", () => {
  test("a shared board routes its unguessable path and accepts each entry point only with its own Origin", async () => {
    const routes = [];
    const share = {
      origin: shareOrigin,
      publish: (path, target) => routes.push(["publish", path, target]),
      unpublish: path => routes.push(["unpublish", path]),
    };
    const served = await serveBoard(fixture(), { share });
    const prefix = new URL(served.localUrl).pathname;
    expect(served.url).toBe(`${shareOrigin}${prefix}`);
    expect(routes).toEqual([["publish", prefix.slice(0, -1), served.localUrl.slice(0, -1)]]);
    const local = served.localUrl;
    const sharedHost = new URL(shareOrigin).host;
    const comment = { card: "section-1", body: "Shorter." };
    expect(await send(local, { host: sharedHost })).toBe(200);
    expect(await send(local)).toBe(200);
    expect(await send(local, { host: "attacker.example" })).toBe(404);
    expect(await send(`${local}feedback`, { method: "POST", host: sharedHost, origin: shareOrigin, body: comment })).toBe(200);
    expect(await send(`${local}feedback`, { method: "POST", host: sharedHost, origin: new URL(local).origin, body: comment })).toBe(403);
    expect(await send(`${local}feedback`, { method: "POST", origin: shareOrigin, body: comment })).toBe(403);
    expect(await send(`${local}feedback`, { method: "POST", origin: new URL(local).origin, body: comment })).toBe(200);
    served.close();
    served.close();
    expect(routes.at(-1)).toEqual(["unpublish", prefix.slice(0, -1)]);
    expect(routes.length).toBe(2);
    await expect(send(local)).rejects.toThrow();
  });

  test("without a share the board stays loopback-only", async () => {
    const served = await serveBoard(fixture());
    expect(served.url).toBe(served.localUrl);
    expect(await send(served.url, { host: new URL(shareOrigin).host })).toBe(404);
    served.close();
  });

  test("a failed publish stops the server instead of leaving an unreachable board", async () => {
    const share = { origin: shareOrigin, publish() { throw new Error("serve denied"); }, unpublish() {} };
    await expect(serveBoard(fixture(), { share })).rejects.toThrow("serve denied");
  });

  test("the share port must be a port number", () => {
    expect(() => tailnetShare(Number("abc"))).toThrow("ZERODESIGN_TAILNET_PORT");
    expect(() => tailnetShare(70000)).toThrow("ZERODESIGN_TAILNET_PORT");
  });
});
