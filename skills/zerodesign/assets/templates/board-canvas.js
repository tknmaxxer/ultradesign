const viewport = document.querySelector("#viewport");
const world = document.querySelector("#world");
const output = document.querySelector("#zoom");
const jump = document.querySelector("#jump");
const dialog = document.querySelector("#picture");
const editor = document.querySelector("#note-editor");
const form = editor.querySelector("form");
const status = document.querySelector(".storage-status");
const revisionStatus = document.querySelector(".revision-status");
const editorStatus = editor.querySelector(".editor-status");
const submitButton = form.querySelector("button[type=submit]");
const copy = JSON.parse(document.body.dataset.i18n);
const rated = document.body.dataset.rated === "true";
const served = location.protocol === "http:" || location.protocol === "https:";
// A served board's path is a one-time capability; its stable local origin already scopes storage to the board server.
const storageKey = `zerodesign:canvas:v1:${document.body.dataset.board}:${served ? "served" : location.pathname}`;
const viewKey = `zerodesign:view:v1:${document.body.dataset.board}`;
const notes = new Map();
let storedPositions = {};
let editing = null;
let commenting = null;
let revision = null;
const camera = { x: 0, y: 0, k: 1 };
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const cards = () => [...world.querySelectorAll(".node")];
function place(node, x, y) {
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
}
function geometry(node) {
  return {x:parseFloat(node.style.left), y:parseFloat(node.style.top), width:node.offsetWidth, height:node.offsetHeight};
}
function bounds(nodes = cards()) {
  const rects = nodes.map(geometry);
  const x = Math.min(...rects.map(r => r.x));
  const y = Math.min(...rects.map(r => r.y));
  return {x,y,width:Math.max(...rects.map(r => r.x+r.width))-x,height:Math.max(...rects.map(r => r.y+r.height))-y};
}
function activate(node) {
  world.querySelector(".active")?.classList.remove("active");
  node?.classList.add("active");
}
function save() {
  const positions = Object.fromEntries(cards().map(node => {
    const {x,y} = geometry(node);
    return [node.id, [x,y]];
  }));
  try {
    localStorage.setItem(storageKey, JSON.stringify({positions, notes:[...notes.values()]}));
    status.hidden = true;
  } catch {
    status.textContent = copy.save_error;
    status.hidden = false;
  }
}

function updateNote(node, note) {
  const handle = node.querySelector(".move-handle");
  handle.textContent = note.title;
  handle.setAttribute("aria-label", `${note.title} ${copy.move}`);
  node.querySelector(".frame p").textContent = note.body;
  jump.querySelector(`option[value="${node.id}"]`).textContent = note.title;
}
function createNote(note) {
  const node = document.createElement("section");
  node.className = "node note-card";
  node.id = note.id;
  node.dir = "auto";
  node.style.width = "350px";
  node.innerHTML = '<div class="node-label"><button class="move-handle" type="button"></button><button class="note-edit" type="button"></button></div><div class="frame"><p></p></div>';
  node.querySelector(".move-handle").title = copy.drag;
  node.querySelector(".note-edit").textContent = copy.edit;
  node.querySelector(".move-handle").id = `${node.id}-title`;
  node.setAttribute("aria-labelledby", `${node.id}-title`);
  node.querySelector(".note-edit").addEventListener("click", () => openEditor(note.id));
  jump.add(new Option(note.title, note.id));
  notes.set(note.id, note);
  world.append(node);
  updateNote(node, note);
  return node;
}
function showEditor(heading, feedback) {
  editor.querySelector("h2").textContent = heading;
  editor.querySelector(".editor-hint").hidden = !feedback;
  editor.querySelector(".title-field").hidden = feedback;
  form.elements.title.required = !feedback;
  submitButton.textContent = feedback ? copy.send : copy.save;
  submitButton.disabled = false;
  editorStatus.textContent = "";
  editor.showModal();
}
function openEditor(id = null) {
  editing = id;
  commenting = null;
  const note = notes.get(id);
  form.elements.title.value = note?.title ?? "";
  form.elements.body.value = note?.body ?? "";
  showEditor(note ? copy.edit_card : copy.add_card, false);
}
function openFeedback(card) {
  editing = null;
  commenting = card;
  form.elements.title.value = "";
  form.elements.body.value = "";
  showEditor(`${copy.feedback_title} · ${document.getElementById(card).querySelector(".move-handle").textContent}`, true);
}

// Feedback is the owner's comment on one card, sent to the local board server. The agent answers it there.
function feedbackCard(item) {
  let node = document.getElementById(item.id);
  if (!node) {
    node = document.createElement("section");
    node.className = "node feedback-card";
    node.id = item.id;
    node.dir = "auto";
    node.style.width = "350px";
    node.innerHTML = '<div class="node-label"><button class="move-handle" type="button"></button><button class="feedback-target" type="button"></button></div><div class="frame"><p class="feedback-body"></p><p class="feedback-state"></p><div class="feedback-reply" hidden><strong></strong><p></p></div></div>';
    const handle = node.querySelector(".move-handle");
    handle.id = `${item.id}-title`;
    handle.title = copy.drag;
    handle.textContent = `${copy.feedback} · ${item.cardLabel}`;
    handle.setAttribute("aria-label", `${handle.textContent} ${copy.move}`);
    node.setAttribute("aria-labelledby", handle.id);
    const target = node.querySelector(".feedback-target");
    target.textContent = copy.go_to_card;
    target.addEventListener("click", () => document.getElementById(item.card) && focusNode(item.card));
    node.querySelector(".feedback-body").textContent = item.body;
    node.querySelector(".feedback-reply strong").textContent = copy.replied;
    jump.add(new Option(handle.textContent, item.id));
    world.append(node);
    const pos = storedPositions[item.id];
    if (Array.isArray(pos) && pos.length === 2 && pos.every(Number.isFinite)) place(node, ...pos);
    else {
      // Start beside the card it is about, below any earlier comments on that card.
      const anchor = document.getElementById(item.card) ?? cards().find(card => card !== node);
      const {x, y, width} = geometry(anchor);
      const left = x + width + 30;
      const below = cards().filter(card => card !== node && card.classList.contains("feedback-card"))
        .map(geometry).filter(r => Math.abs(r.x - left) < 1).reduce((bottom, r) => Math.max(bottom, r.y + r.height + 24), y);
      place(node, left, below);
    }
  }
  node.querySelector(".feedback-state").textContent = item.reply ? "" : copy.waiting;
  node.querySelector(".feedback-state").hidden = Boolean(item.reply);
  node.querySelector(".feedback-reply").hidden = !item.reply;
  node.querySelector(".feedback-reply p").textContent = item.reply?.body ?? "";
  node.classList.toggle("answered", Boolean(item.reply));
  return node;
}
async function loadFeedback() {
  const response = await fetch("feedback", {cache: "no-store"});
  if (!response.ok) throw Object.assign(new Error("Feedback unavailable"), {status: response.status});
  const data = await response.json();
  revision ??= data.revision;
  revisionStatus.hidden = data.revision === revision;
  for (const item of data.items) feedbackCard(item);
}
function enableFeedback() {
  for (const [id] of JSON.parse(document.querySelector("#zd-board").textContent).cards) {
    const node = document.getElementById(id);
    if (!node) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "card-comment";
    button.textContent = copy.feedback;
    button.setAttribute("aria-label", `${node.querySelector(".move-handle").textContent} ${copy.feedback_title}`);
    button.addEventListener("click", () => openFeedback(id));
    node.querySelector(".node-label").append(button);
  }
  const events = new EventSource("events");
  events.addEventListener("open", () => {
    if (status.textContent === copy.disconnected) status.hidden = true;
  });
  const disconnected = () => {
    status.textContent = copy.disconnected;
    status.hidden = false;
  };
  events.addEventListener("change", () => loadFeedback().catch(disconnected));
  events.addEventListener("error", disconnected);
}
document.querySelector("#reload-board").addEventListener("click", () => {
  // Keep the review context: positions and notes are stored; the camera survives this one reload.
  try {
    sessionStorage.setItem(viewKey, JSON.stringify({...camera, jump: jump.value}));
  } finally {
    location.reload();
  }
});

document.querySelector("#add-card").addEventListener("click", () => openEditor());
document.querySelector("#cancel-note").addEventListener("click", () => editor.close());
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (commenting) {
    const body = form.elements.body.value.trim();
    if (!body) {
      form.elements.body.value = "";
      form.elements.body.reportValidity();
      return;
    }
    submitButton.disabled = true;
    editorStatus.textContent = copy.sending;
    try {
      const response = await fetch("feedback", {
        method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({card: commenting, body}),
      });
      if (!response.ok) throw new Error(`Feedback ${response.status}`);
      const node = feedbackCard(await response.json());
      editor.close();
      activate(node);
      focusNode(node.id);
      save();
    } catch {
      editorStatus.textContent = copy.send_error;
    } finally {
      submitButton.disabled = false;
    }
    return;
  }
  const title = form.elements.title.value.trim();
  const body = form.elements.body.value.trim();
  if (!title || !body) {
    const empty = !title ? form.elements.title : form.elements.body;
    empty.value = "";
    empty.reportValidity();
    return;
  }
  const id = editing ?? `note-${Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("")}`;
  const note = {id, title, body};
  let node = document.getElementById(note.id);
  if (node) {
    notes.set(node.id, note);
    updateNote(node, note);
  } else {
    const existing = cards().map(geometry);
    node = createNote(note);
    let x = (viewport.clientWidth / 2 - camera.x) / camera.k - node.offsetWidth / 2;
    const y = (viewport.clientHeight / 2 - camera.y) / camera.k - node.offsetHeight / 2;
    // Keep the new card readable: move it to the right of anything it would cover.
    for (const r of existing.sort((a,b) => a.x-b.x)) {
      if (y < r.y+r.height+24 && y+node.offsetHeight+24 > r.y &&
          x < r.x+r.width+24 && x+node.offsetWidth+24 > r.x) x = r.x+r.width+30;
    }
    place(node,x,y);
  }
  editor.close();
  activate(node);
  focusNode(node.id);
  save();
});

function render() {
  const {x, y, k} = camera;
  world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  const grid = 24 * Math.pow(2, Math.floor(Math.log2(1 / k))) * k;
  viewport.style.backgroundSize = `${grid}px ${grid}px`;
  viewport.style.backgroundPosition = `${x}px ${y}px`;
  output.value = `${Math.round(k * 100)}%`;
}

function center() {
  return { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
}

function zoomAt(factor, point) {
  const k = clamp(camera.k * factor, Math.min(camera.k, 0.08), 4);
  camera.x = point.x - (point.x - camera.x) * k / camera.k;
  camera.y = point.y - (point.y - camera.y) * k / camera.k;
  camera.k = k;
  render();
}

function frame(nodes, whole = false) {
  const {x,y,width,height} = bounds(nodes);
  const usableWidth = viewport.clientWidth - 30;
  const usableHeight = Math.max(100, viewport.clientHeight - (rated ? 217 : 154));
  const k = Math.min(usableWidth / width, usableHeight / height, whole ? 1.15 : 1.3);
  camera.k = k;
  camera.x = (viewport.clientWidth - width * k) / 2 - x * k;
  const top = !whole && viewport.clientWidth <= 1100 ? 82 : 76 + (usableHeight - height * k) / 2;
  camera.y = top - y * k;
  render();
}

function fit() {
  jump.value = "";
  frame(cards(), true);
}

function focusNode(id) {
  jump.value = id;
  const node = document.getElementById(id);
  if (node) frame([node]);
}

const pointers = new Map();
let previous = null;
let start = null;
let moved = false;
let dragCard = null;
let cardChanged = false;
function gesture() {
  const points = [...pointers.values()];
  if (points.length === 1) return { x: points[0].x, y: points[0].y, distance: 0 };
  const [a,b] = points;
  return { x: (a.x+b.x)/2, y: (a.y+b.y)/2, distance: Math.hypot(b.x-a.x,b.y-a.y) };
}

viewport.addEventListener("pointerdown", event => {
  if (!pointers.size) moved = false;
  if ((event.pointerType === "mouse" && event.button !== 0 && event.button !== 1) ||
      event.target.closest("a,select,summary,input,label,textarea,video,.table-scroll,pre,.note-edit,.card-comment,.feedback-target")) return;
  if (!pointers.size) {
    cardChanged = false;
    dragCard = event.button === 0 ? event.target.closest(".node") : null;
    activate(dragCard);
  } else if (dragCard) {
    dragCard.classList.remove("moving");
    if (cardChanged) save();
    dragCard = null;
  }
  pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
  const target = event.target.closest("button") || viewport;
  target.setPointerCapture(event.pointerId);
  start = previous = gesture();
  if (pointers.size > 1) moved = true;
});
viewport.addEventListener("pointermove", event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, {x:event.clientX,y:event.clientY});
  const next = gesture();
  if (!moved && Math.hypot(next.x - start.x, next.y - start.y) < 5) return;
  moved = true;
  if (dragCard && pointers.size === 1) {
    dragCard.classList.add("moving");
    const x = parseFloat(dragCard.style.left);
    const y = parseFloat(dragCard.style.top);
    place(dragCard, x+(next.x-previous.x)/camera.k, y+(next.y-previous.y)/camera.k);
    cardChanged = true;
  } else {
    viewport.classList.add("dragging");
    if (previous.distance && next.distance) zoomAt(next.distance / previous.distance, previous);
    camera.x += next.x - previous.x;
    camera.y += next.y - previous.y;
  }
  previous = next;
  jump.value = "";
  render();
});
function stop(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (!pointers.size) {
    dragCard?.classList.remove("moving");
    if (cardChanged) save();
    dragCard = null;
    cardChanged = false;
  }
  previous = pointers.size ? gesture() : null;
  viewport.classList.toggle("dragging", pointers.size > 0);
}
viewport.addEventListener("pointerup", stop);
viewport.addEventListener("pointercancel", stop);
viewport.addEventListener("lostpointercapture", stop);
viewport.addEventListener("click", event => {
  if (moved && event.detail > 0) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);
viewport.addEventListener("wheel", event => {
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
  jump.value = "";
  zoomAt(Math.exp(-event.deltaY * unit * 0.0018), {x:event.clientX,y:event.clientY});
}, {passive:false});

for (const button of document.querySelectorAll("[data-fit]")) button.addEventListener("click", fit);
for (const button of document.querySelectorAll("[data-zoom]")) {
  button.addEventListener("click", () => {
    jump.value = "";
    zoomAt(button.dataset.zoom === "in" ? 1.3 : 1/1.3, center());
  });
}
jump.addEventListener("change", () => jump.value ? focusNode(jump.value) : fit());
viewport.addEventListener("keydown", event => {
  const handle = event.target.closest(".move-handle");
  const steps = {ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  if (handle && event.key in steps && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const node = handle.closest(".node");
    const [dx,dy] = steps[event.key];
    const multiplier = event.shiftKey ? 5 : 1;
    const {x,y} = geometry(node);
    activate(node);
    place(node,x+dx*multiplier,y+dy*multiplier);
    save();
    event.preventDefault();
    return;
  }
  if (event.target.closest("button,a,select,input,textarea,video,summary,.table-scroll,pre") || event.ctrlKey || event.metaKey || event.altKey) return;
  const moves = {ArrowLeft:[80,0], ArrowRight:[-80,0], ArrowUp:[0,80], ArrowDown:[0,-80]};
  if (event.key === "0") fit();
  else if (event.key === "+" || event.key === "=") zoomAt(1.3, center());
  else if (event.key === "-") zoomAt(1/1.3, center());
  else if (event.key in moves) {
    camera.x += moves[event.key][0];
    camera.y += moves[event.key][1];
    render();
  } else return;
  event.preventDefault();
});
viewport.addEventListener("focusin", event => {
  if (!event.target.matches(":focus-visible")) return;
  const node = event.target.closest(".node");
  if (!node) return;
  const rect = event.target.getBoundingClientRect();
  if (rect.left < 0 || rect.right > viewport.clientWidth || rect.top < 65 || rect.bottom > viewport.clientHeight - (rated ? 130 : 65)) {
    focusNode(node.id);
  }
});
for (const button of world.querySelectorAll(".image-view")) button.addEventListener("click", () => {
  const img = button.querySelector("img");
  dialog.querySelector("img").src = img.src;
  dialog.querySelector("img").alt = img.alt;
  dialog.querySelector("strong").textContent = button.dataset.caption || img.alt;
  dialog.showModal();
});
dialog.querySelector("button").addEventListener("click", () => dialog.close());
function initialView() {
  const nodes = cards();
  if (viewport.clientWidth <= 760) focusNode(nodes[0].id);
  else if (world.dataset.layout === "brief") {
    const media = nodes.find(node => node.classList.contains("media-card"));
    if (viewport.clientWidth <= 1100 && media) focusNode(media.id);
    else fit();
  } else {
    const first = nodes.filter(node => !node.matches(".note-card, .feedback-card"));
    const count = ["palette","taste"].includes(world.dataset.layout) ? 3 : 2;
    jump.value = "";
    frame(first.slice(0,count), true);
  }
}
function focusFragment() {
  const node = cards().find(card => `#${encodeURIComponent(card.id)}` === location.hash || `#${card.id}` === location.hash);
  if (node) focusNode(node.id);
  return Boolean(node);
}
window.addEventListener("hashchange", focusFragment);
window.addEventListener("resize", () => {
  if (world.classList.contains("ready")) {
    if (jump.value) focusNode(jump.value);
    else initialView();
  }
});
(async () => {
  await document.fonts.ready;
  await Promise.all([...world.querySelectorAll("img")].map(img => img.decode().catch(() => {})));
  // Measure the existing designed grid once; the canvas then owns independent coordinates.
  const origin = world.getBoundingClientRect();
  const initial = cards().map(node => {
    const rect = node.getBoundingClientRect();
    return {node,x:rect.left-origin.left,y:rect.top-origin.top,width:rect.width};
  });
  for (const {node,x,y,width} of initial) {
    node.style.width = `${width}px`;
    place(node,x,y);
    world.append(node);
  }
  for (const column of world.querySelectorAll(".column")) column.remove();
  world.classList.add("ready");
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (stored) {
      storedPositions = stored.positions;
      for (const note of stored.notes) {
        if (!/^note-[a-f0-9]{32}$/.test(note.id) || typeof note.title !== "string" || typeof note.body !== "string" || document.getElementById(note.id)) continue;
        const node = createNote(note);
        const pos = stored.positions[note.id];
        if (!Array.isArray(pos) || pos.length !== 2 || !pos.every(Number.isFinite)) {
          const rect = bounds(cards().filter(card => card !== node));
          place(node, rect.x + rect.width + 30, rect.y);
        } else place(node,...pos);
      }
      for (const node of cards()) {
        const pos = stored.positions[node.id];
        if (Array.isArray(pos) && pos.length === 2 && pos.every(Number.isFinite)) place(node,...pos);
      }
    }
  } catch {
    status.textContent = copy.read_error;
    status.hidden = false;
  }
  if (served) {
    // Only the local board server answers; a plain static copy (404) keeps local notes only.
    const available = await loadFeedback().then(() => true, error => {
      if (error.status !== 404) {
        status.textContent = copy.disconnected;
        status.hidden = false;
      }
      return false;
    });
    if (available) enableFeedback();
  }
  const view = JSON.parse(sessionStorage.getItem(viewKey) ?? "null");
  sessionStorage.removeItem(viewKey);
  if (view && [view.x, view.y, view.k].every(Number.isFinite)) {
    Object.assign(camera, {x: view.x, y: view.y, k: view.k});
    jump.value = view.jump;
    render();
  } else if (!focusFragment()) initialView();
})();
