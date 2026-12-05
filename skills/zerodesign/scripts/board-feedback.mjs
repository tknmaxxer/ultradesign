import { resolve } from "node:path";
import { boardRevision, loadBoard, readFeedback, replyFeedback } from "./board-serve.mjs";

const usage = `Usage:
  node board-feedback.mjs list <board.html | board-directory> [--open]
  node board-feedback.mjs reply <board.html | board-directory> <feedback-id> <reply text>`;

const [command, path, ...rest] = process.argv.slice(2);
try {
  if (command === "list" && path && (rest.length === 0 || (rest.length === 1 && rest[0] === "--open"))) {
    const board = loadBoard(resolve(path));
    const items = readFeedback(board).filter(item => !rest.length || !item.reply);
    console.log(JSON.stringify({ board: board.file, boardId: board.id, revision: boardRevision(board), items }, null, 2));
  } else if (command === "reply" && path && rest.length >= 2) {
    const [id, ...words] = rest;
    const board = loadBoard(resolve(path));
    console.log(JSON.stringify({ id, ...replyFeedback(board, id, words.join(" ")) }));
  } else {
    console.error(usage);
    process.exitCode = 2;
  }
} catch (error) {
  console.error(`board-feedback: ${error.message}`);
  process.exitCode = 1;
}
