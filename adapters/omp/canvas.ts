import { isAbsolute } from "node:path";
import {
  loadBoard, readRatingReceipt, serveBoard, type BoardShare, type LocalBoard,
} from "../../skills/zerodesign/scripts/board-serve.mjs";
import type { Board, CanvasFeedbackItem, RatingReceipt } from "./workflow";

export function canvasBoard(path: string | undefined): LocalBoard {
  if (!path || !isAbsolute(path)) throw new Error("Give the absolute path of a generated board HTML file or its directory.");
  return loadBoard(path);
}

export function ratingBoard(board: Board) {
  const path = board.ratingDirectory;
  if (!path || !isAbsolute(path)) throw new Error("The rating board needs its absolute output directory.");
  const local = loadBoard(path);
  if (!local.rating) throw new Error("Generate this board with taste-board --ratings.");
  const ids = new Set(board.options.map(option => option.id));
  if (ids.size !== local.rating.ids.length || local.rating.ids.some((id: string) => !ids.has(id)) ||
    (board.ratingId && board.ratingId !== local.id)) {
    throw new Error("The local rating board does not match this checkpoint.");
  }
  return Object.assign(local, { saved: readRatingReceipt(local) });
}

interface Handlers {
  checkpoint: string | null;
  accepts(): boolean;
  onRating(receipt: RatingReceipt): void;
  onFeedback(item: CanvasFeedbackItem): void;
}

/**
 * One server per board file for this session. `share` is resolved on the first board served,
 * so a misconfigured share fails that tool call instead of extension load.
 */
export function boardServers(share: () => BoardShare | null) {
  const open = new Map<string, { readonly checkpoint: string | null; readonly url: string; close(): void }>();
  let resolved: BoardShare | null | undefined;
  return {
    close() {
      for (const server of open.values()) server.close();
      open.clear();
    },
    /** Reuses the open server unless the board's rating checkpoint changed. */
    async show(local: LocalBoard, handlers: Handlers) {
      const current = open.get(local.file);
      if (current?.checkpoint === handlers.checkpoint) return current.url;
      current?.close();
      open.delete(local.file);
      resolved ??= share();
      const server = await serveBoard(local, { ...handlers, share: resolved });
      open.set(local.file, { checkpoint: handlers.checkpoint, ...server });
      return server.url;
    },
  };
}
