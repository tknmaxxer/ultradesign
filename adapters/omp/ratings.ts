import { isAbsolute } from "node:path";
import { loadRatingBoard, readRatingReceipt, serveRatings } from "../../skills/zerodesign/scripts/taste-board-serve.mjs";
import type { Board, RatingReceipt } from "./workflow";

export function ratingBoard(board: Board) {
  const path = board.ratingDirectory;
  if (!path || !isAbsolute(path)) throw new Error("The rating board needs its absolute output directory.");
  const local = loadRatingBoard(path);
  const ids = new Set(board.options.map(option => option.id));
  if (ids.size !== local.ids.length || local.ids.some((id: string) => !ids.has(id)) ||
    (board.ratingId && board.ratingId !== local.id)) {
    throw new Error("The local rating board does not match this checkpoint.");
  }
  return { ...local, saved: readRatingReceipt(local) };
}

export function boardRatings() {
  let open: { readonly id: string; readonly url: string; close(): void } | undefined;

  const close = () => {
    open?.close();
    open = undefined;
  };

  return {
    close,
    async show(local: ReturnType<typeof ratingBoard>, checkpoint: string,
      accepts: () => boolean, onSubmit: (receipt: RatingReceipt) => void) {
      if (open?.id === checkpoint) return open.url;
      close();
      if (local.saved) {
        if (local.saved.checkpoint !== checkpoint) throw new Error("That receipt belongs to another checkpoint.");
        onSubmit(local.saved);
      }
      const server = await serveRatings(local, { checkpoint, accepts, onSubmit });
      open = { id: checkpoint, ...server };
      return open.url;
    },
  };
}
