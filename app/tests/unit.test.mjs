import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Node strips TS natively. Resolve the single extensionless local import
// the same way as the application's existing TypeScript/Vite configuration.
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "./notebookOps" && context.parentURL?.startsWith(new URL("../src/", import.meta.url).href))
    return next("./notebookOps.ts", context);
  return next(specifier, context);
} });
const { serializeItem, serializeCategory, serializeNotebook, parseTransferText, planImport, applyImportPlan } =
  await import("../src/transfer.ts");
const { applyOperation, undoNotebook, validateNotebook, parseNotebookJson, exportNotebookJson, describeEdit, replayEdit } =
  await import("../src/notebookOps.ts");
const { createNotebookStore, notebookKey } = await import("../src/storage.ts");
const cat = (id, name = id) => ({ id, name, tone: "sand" });
const item = (id, category = "a", text = id, status = "active") => ({ id, category, text, status });
const book = () => ({ version: 1, categories: [cat("a"), cat("n", "随手记"), cat("z")],
  items: [item("1"), item("2"), item("3", "n"), item("4", "z")], collapsed: { n: true } });
const plan = (n, text, focus) => planImport(n, parseTransferText(text), focus);
const ids = rows => rows.map(row => row.id);
const apply = (n, op) => applyOperation(n, op).notebook;
function inverse(n, record) {
  const result = undoNotebook(n, record);
  assert.ok(result.ok, result.conflict);
  return result.notebook;
}
function conflict(n, record) {
  const result = undoNotebook(n, record);
  assert.equal(result.ok, false);
  assert.ok(result.conflict);
  assert.equal(result.notebook, n);
}

test("single-item Markdown preserves every line and character except normalized CR/CRLF", () => {
  const lines = ["", " ", "  ", "     padded  ", "\t", "\t \t", "- bullet", "# heading", "## A", "1. row",
    "* ", "• ", "<script>alert(1)</script>", "👩‍💻", "\u2028\u2029", "\0"];
  for (const a of lines) for (const b of lines) for (const newline of ["\r\n", "\r", "\n"]) {
    const text = [a, b, "", "", a, ""].join(newline);
    const wire = serializeItem(text);
    assert.equal(wire, "- " + a + "\n  " + b + "\n  \n  \n  " + a + "\n  ");
    assert.deepEqual(parseTransferText(wire), [{ name: null, items: [[a, b, "", "", a, ""].join("\n")] }]);
  }
  assert.deepEqual(parseTransferText(serializeItem(""))[0].items, [""]);
});
test("notebook wire format preserves empty categories, order and active empty items", () => {
  const n = book();
  n.items = [item("0", "z", "tail"), item("1", "a", ""), item("2", "a", "  hi\n\n# A\n- B\n"),
    item("3", "n", "hidden", "archived"), item("4", "z", "gone", "trash")];
  const wire = "# a\n- \n-   hi\n  \n  # A\n  - B\n  \n\n# 随手记\n\n# z\n- tail";
  assert.equal(serializeNotebook(n), wire);
  assert.equal(serializeCategory(n.categories[1], n.items), "# 随手记");
  const dest = book(); dest.items = [];
  assert.equal(serializeNotebook(applyImportPlan(dest, plan(dest, wire)).notebook), wire);
});
test("mixed text recognizes only zero-indent markers and strips exactly one prefix", () => {
  const text = "preamble\r\nordinary\r\r###  A  \r*   first \r\t\t# inner\r  - inner\r  \r   \rplain\r\rseparate\r• \r12)  x\r13. y\r # ordinary\r#### invalid\r#    ";
  assert.deepEqual(parseTransferText(text), [
    { name: null, items: ["preamble\nordinary"] },
    { name: "A", items: ["  first \n\t# inner\n- inner\n\n \nplain", "separate", "", " x", "y\n # ordinary\n#### invalid\n#    "] },
  ]);
});
test("plain paragraphs retain indentation, tabs, whitespace-only interior lines and literal HTML", () => {
  assert.deepEqual(parseTransferText("\r\n  one\r\n  two\r\n \r\n\tthree\r\n\r\n\r\n<script>x</script>\r\n"),
    [{ name: null, items: ["  one\n  two\n \n\tthree", "<script>x</script>"] }]);
  for (const blank of ["", " \r\t\n"]) assert.deepEqual(parseTransferText(blank), []);
});
test("named groups reuse trimmed names, append in source order, expand and undo", () => {
  const n = book(); n.categories[1].name = " 随手记 ";
  const imported = applyImportPlan(n, plan(n, "unheaded\n# New\n- x\n# 随手记\n- y\n# New \n- z\n# Empty"));
  assert.deepEqual(imported.summary, { created: 2, merged: 1, items: 4 });
  assert.deepEqual(imported.notebook.categories.map(c => c.name), ["a", " 随手记 ", "z", "New", "Empty"]);
  assert.deepEqual(imported.notebook.items.filter(i => i.category === "n").map(i => i.text), ["3", "unheaded", "y"]);
  assert.deepEqual(imported.notebook.items.slice(-4).map(i => i.text), ["unheaded", "x", "y", "z"]);
  assert.equal(imported.notebook.collapsed.n, false);
  assert.deepEqual(inverse(imported.notebook, imported.undo), n);
  assert.equal(applyImportPlan(n, plan(n, " \n")).undo, null);
  assert.equal(plan(n, "").message, "剪贴板中没有可导入的内容");
});
test("default destination uses valid focus, unique notes, then first category", () => {
  const n = book();
  const target = focus => plan(n, "- text", focus).groups[0].target.id;
  assert.equal(target("z"), "z");
  assert.equal(target("gone"), "n");
  n.categories.push(cat("n2", " 随手记 "));
  assert.equal(target(), "a");
  n.categories = [cat("q")]; assert.equal(target(), "q");
});
test("ambiguous group requires a decision including explicit creation and checks the live target", () => {
  const n = book(); n.categories.push(cat("b", " a "));
  const p = plan(n, "# a\n- x\n# a\n- y");
  assert.deepEqual(p.groups[0].target, { kind: "ambiguous", ids: ["a", "b"] });
  assert.equal(p.groups.length, 1);
  assert.throws(() => applyImportPlan(n, p));
  const choice = new Map([[0, { kind: "existing", id: "b" }]]);
  assert.deepEqual(applyImportPlan(n, p, choice).notebook.items.slice(-2).map(i => i.category), ["b", "b"]);
  const added = applyImportPlan(n, p, new Map([[0, { kind: "new" }]]));
  assert.equal(added.notebook.categories.length, 5);
  assert.equal(added.notebook.items.at(-1).category, added.notebook.categories.at(-1).id);
  assert.throws(() => applyImportPlan(book(), p, choice));
  assert.throws(() => applyImportPlan(n, plan(book(), "# a")));
  assert.throws(() => applyImportPlan(n, plan(book(), "# b"), undefined, () => "a"));
});
test("stale creation and stale unheaded preview cannot silently retarget", () => {
  const n = book();
  assert.throws(() => applyImportPlan(apply(n, { type: "addCategory", category: cat("b") }), plan(n, "# b")));
  const p = plan(n, "- body", "n");
  const latest = { ...n, categories: [cat("a")], items: [], collapsed: {} };
  assert.throws(() => applyImportPlan(latest, p));
});
test("version 1 JSON round-trips every status, order and optional fresh", () => {
  const n = book();
  n.items[0].status = "trash"; n.items[2].status = "archived"; n.items[3].fresh = true;
  assert.deepEqual(parseNotebookJson(exportNotebookJson(n)), n);
  assert.throws(() => parseNotebookJson("{"));
  for (const bad of [null, [], {}, { ...n, version: 2 }, { ...n, categories: [] }, { ...n, items: {} },
    { ...n, collapsed: [] }, { ...n, collapsed: { ghost: false } }, { ...n, collapsed: { a: 0 } },
    { ...n, items: [...n.items, n.items[0]] }, { ...n, categories: [...n.categories, cat("a")] },
    ...[{ category: "lost" }, { id: " " }, { status: "pending" }, { text: null }, { fresh: 1 }]
      .map(patch => ({ ...n, items: [{ ...n.items[0], ...patch }] })),
    { ...n, categories: [null] }, { ...n, categories: [{ id: "a", name: "A" }] }]) {
    assert.equal(validateNotebook(bad), false);
    assert.throws(() => parseNotebookJson(JSON.stringify(bad)));
  }
});
test("category and item operations invert individually including physical removals", () => {
  const n = book();
  for (const op of [{ type: "addCategory", category: cat("b"), beforeId: "n" },
    { type: "renameCategory", id: "a", name: "work" }, { type: "setCollapsed", id: "a", collapsed: true },
    { type: "moveCategory", id: "n", beforeId: "a" }, { type: "addItem", item: item("5"), beforeId: "2" },
    { type: "editItem", id: "1", text: "edit" }, { type: "removeItem", id: "2" },
    { type: "moveItem", id: "2", category: "a", beforeId: "1" }]) {
    const edit = applyOperation(n, op);
    assert.deepEqual(inverse(edit.notebook, edit.undo), n);
  }
  const empty = { ...n, items: n.items.filter(i => i.category !== "n") };
  const removed = applyOperation(empty, { type: "removeCategory", id: "n" });
  assert.deepEqual(inverse(removed.notebook, removed.undo), empty);
  assert.throws(() => applyOperation(n, { type: "removeCategory", id: "a" }));
  const cascaded = applyOperation(n, { type: "removeCategory", id: "a", cascade: true });
  assert.deepEqual(ids(cascaded.notebook.categories), ["n", "z"]);
  assert.deepEqual(ids(cascaded.notebook.items), ["3", "4"]);
  assert.deepEqual(inverse(cascaded.notebook, cascaded.undo), n);
  assert.throws(() => applyOperation({ version: 1, categories: [cat("only")], items: [], collapsed: {} }, { type: "removeCategory", id: "only", cascade: true }));
  assert.throws(() => applyOperation(n, { type: "moveItem", id: "1", category: "a", beforeId: "3" }));
});
test("status undo keeps remote additions, edits, order and unrelated fields of the same item", () => {
  for (const status of ["archived", "trash", "active"]) {
    const n = book(); if (status === "active") n.items[0].status = "trash";
    const edit = applyOperation(n, { type: "setStatus", id: "1", status });
    let remote = apply(edit.notebook, { type: "addItem", item: item("5"), beforeId: "1" });
    remote = apply(remote, { type: "editItem", id: "2", text: "other tab" });
    remote = apply(remote, { type: "editItem", id: "1", text: "keep this too" });
    const restored = inverse(remote, edit.undo);
    assert.deepEqual(ids(restored.items), ["5", "1", "2", "3", "4"]);
    assert.equal(restored.items[1].status, n.items[0].status);
    assert.equal(restored.items[1].text, "keep this too");
    assert.equal(restored.items[2].text, "other tab");
    conflict(apply(edit.notebook, { type: "removeItem", id: "1" }), edit.undo);
  }
});
test("move undo restores anchors and destination fold while preserving new rows and fields", () => {
  const n = book(), moved = applyOperation(n, { type: "moveItem", id: "1", category: "n", beforeId: "3" });
  assert.deepEqual(ids(moved.notebook.items), ["2", "1", "3", "4"]);
  assert.equal(moved.notebook.collapsed.n, false);
  let remote = apply(moved.notebook, { type: "addItem", item: item("new"), beforeId: "2" });
  remote = apply(remote, { type: "editItem", id: "1", text: "new text" });
  const restored = inverse(remote, moved.undo);
  assert.deepEqual(ids(restored.items), ["new", "1", "2", "3", "4"]);
  assert.equal(restored.items[1].category, "a"); assert.equal(restored.items[1].text, "new text");
  assert.equal(restored.collapsed.n, true);
  conflict(apply(moved.notebook, { type: "setCollapsed", id: "n", collapsed: true }), moved.undo);
  conflict(apply(moved.notebook, { type: "moveItem", id: "1", category: "n" }), moved.undo);
});
test("import undo is atomic if new category gains a foreign item or imported item is edited", () => {
  const n = book(), imported = applyImportPlan(n, plan(n, "# a\n- one\n# New\n- two\n# Empty"));
  const next = imported.notebook;
  conflict(apply(next, { type: "addItem", item: item("b", next.categories.at(-1).id) }), imported.undo);
  conflict(apply(next, { type: "editItem", id: next.items.at(-1).id, text: "remote" }), imported.undo);
  const remote = apply(next, { type: "addItem", item: item("b") });
  assert.deepEqual(inverse(remote, imported.undo), { ...n, items: [...n.items, item("b")] });
});
test("field diffs and adjacent inserted, removed or moved runs can replay in either direction", () => {
  const n = book();
  const orders = [[3, 2, 1, 0], [1, 3, 0, 2], [0], [], [1, 0, 3, 2]];
  for (const order of orders) {
    const after = { ...n, items: [item("x"), ...order.map(i => n.items[i]), item("y"), item("w")] };
    const record = describeEdit(n, after).undo;
    assert.deepEqual(replayEdit(n, record), after);
    assert.deepEqual(inverse(after, record), n);
  }
});
function sharedDisk(n = book()) {
  let raw = n === null ? null : JSON.stringify(n), writes = 0;
  return { getItem(key) { assert.equal(key, notebookKey); return raw; },
    setItem(key, value) { assert.equal(key, notebookKey); raw = value; writes++; },
    external(value) { raw = value; }, data: () => JSON.parse(raw), writes: () => writes };
}
function serialLocks() {
  let queue = Promise.resolve(), calls = 0;
  return { request(key, callback) {
    assert.equal(key, notebookKey); calls++;
    const result = queue.then(callback);
    queue = result.catch(() => {});
    return result;
  }, calls: () => calls };
}
test("unchanged text and status preserve absent fresh, disk writes and the previous undo", async () => {
  const disk = sharedDisk(), store = createNotebookStore(disk);
  const added = await store.commit(n => applyImportPlan(n, plan(n, "- imported", "a")));
  assert.ok(added.ok);
  const imported = added.notebook.items.at(-1);
  for (const row of [item("1"), imported]) {
    for (const op of [{ type: "editItem", id: row.id, text: row.text },
      { type: "setStatus", id: row.id, status: "active" }]) {
      const before = store.getSnapshot().notebook;
      assert.equal(applyOperation(before, op).undo, null);
      assert.ok((await store.commit(op)).ok);
      assert.equal(disk.writes(), 1);
      assert.equal(Object.hasOwn(disk.data().items.find(i => i.id === row.id), "fresh"), false);
      const fresh = { ...before, items: [{ ...row, fresh: true }] };
      assert.equal(applyOperation(fresh, op).notebook.items[0].fresh, false);
    }
  }
  assert.ok((await store.undo()).ok);
  assert.deepEqual(disk.data(), book());
});
test("folds preserve undo and a stale toast cannot consume a newer queued step", async () => {
  const disk = sharedDisk(), store = createNotebookStore(disk, serialLocks());
  const first = await store.commit({ type: "setStatus", id: "1", status: "archived" });
  assert.ok(Number.isSafeInteger(first.undoId));
  await store.commit({ type: "setCollapsed", id: "a", collapsed: true });
  store.setSlice("collapsed", current => ({ ...current, z: true }));
  await store.commit({ type: "renameCategory", id: "a", name: "renamed" }, { recordUndo: false });
  assert.equal(store.getSnapshot().undoId, first.undoId);
  assert.ok((await store.undo(first.undoId)).ok);
  assert.equal(disk.data().items[0].status, "active");
  assert.deepEqual(disk.data().collapsed, { n: true, a: true, z: true });
  assert.equal(disk.data().categories[0].name, "renamed");
  const second = await store.commit({ type: "setStatus", id: "2", status: "trash" });
  const change = store.commit({ type: "setCollapsed", id: "a", collapsed: false }, { recordUndo: true });
  const stale = store.undo(second.undoId);
  const third = await change;
  assert.ok(first.undoId < second.undoId && second.undoId < third.undoId);
  const writes = disk.writes();
  assert.equal((await stale).ok, false);
  assert.equal(disk.writes(), writes);
  assert.equal(store.getSnapshot().undoId, third.undoId);
  assert.ok((await store.undo(third.undoId)).ok);
  assert.equal(disk.data().collapsed.a, true);
  assert.equal(disk.data().items[1].status, "trash");
  assert.equal(store.getSnapshot().undoId, second.undoId);
  assert.equal((await store.undo(third.undoId)).ok, false);
  assert.ok((await store.undo(second.undoId)).ok);
  assert.equal(disk.data().items[1].status, "active");
  assert.equal(store.getSnapshot().undoId, null);
});
test("emptyTrash removes only trash items and supports undo", () => {
  const n = book();
  n.items[0].status = "trash";
  n.items[1].status = "archived";
  n.items[2].status = "trash";
  const emptied = applyOperation(n, { type: "emptyTrash" });
  assert.deepEqual(ids(emptied.notebook.items), ["2", "4"]);
  assert.deepEqual(inverse(emptied.notebook, emptied.undo), n);
});
test("status undo survives unrelated active rows crossing the original array anchors", async () => {
  for (const status of ["archived", "trash"]) {
    const disk = sharedDisk(), a = createNotebookStore(disk), b = createNotebookStore(disk);
    assert.ok((await a.commit({ type: "setStatus", id: "2", status })).ok);
    assert.ok((await b.commit({ type: "moveItem", id: "1", category: "a" })).ok);
    assert.deepEqual(ids(disk.data().items), ["2", "3", "4", "1"]);
    const restored = await a.undo();
    assert.ok(restored.ok, restored.conflict);
    assert.deepEqual(ids(disk.data().items), ["2", "3", "4", "1"]);
    assert.equal(disk.data().items[0].status, "active");
    assert.equal(disk.data().items[0].category, "a");
    await a.commit({ type: "setStatus", id: "2", status });
    await b.commit({ type: "setStatus", id: "2", status: "active" });
    const writes = disk.writes();
    assert.equal((await a.undo()).ok, false);
    assert.equal(disk.writes(), writes);
  }
});
test("refresh preserves a cold read error and releases only remotely changed or removed fresh IDs", () => {
  const disk = sharedDisk();
  disk.external("{");
  const store = createNotebookStore(disk), initial = store.getSnapshot();
  assert.ok(initial.unreadable && initial.error);
  store.refresh();
  assert.equal(store.getSnapshot().error, initial.error);
  const n = book();
  n.items.forEach(i => { i.fresh = true; });
  disk.external(JSON.stringify(n)); store.refresh();
  assert.equal(store.getSnapshot().unreadable, false);
  assert.equal(store.getSnapshot().error, "");
  const coldStore = createNotebookStore(disk);
  const flags = () => Object.fromEntries(coldStore.getSnapshot().notebook.items.map(i => [i.id, i.fresh]));
  assert.deepEqual(flags(), { 1: false, 2: false, 3: false, 4: false });
  const latest = disk.data();
  latest.items = [latest.items[3], { ...latest.items[0], text: "remote draft" }, latest.items[1]];
  disk.external(JSON.stringify(latest)); coldStore.refresh();
  assert.deepEqual(flags(), { 1: true, 2: false, 4: false });
  latest.items.push(n.items[2]);
  disk.external(JSON.stringify(latest)); coldStore.refresh();
  assert.deepEqual(flags(), { 1: true, 2: false, 3: true, 4: false });
  assert.equal(disk.writes(), 0);
});
test("closing before lock grant drains queued deltas once; a delayed grant cannot repeat them", async () => {
  const disk = sharedDisk();
  const gate = Promise.withResolvers(), requested = Promise.withResolvers();
  const locks = { async request(key, callback) { requested.resolve(key); await gate.promise; return callback(); } };
  const store = createNotebookStore(disk, locks);
  const first = store.commit({ type: "setStatus", id: "1", status: "trash" });
  await requested.promise;
  store.setSlice("items", rows => rows.map(i => i.id === "2" ? { ...i, text: "last keystroke" } : i));
  disk.external(JSON.stringify(apply(book(), { type: "addItem", item: item("other-tab") })));
  store.flushOnPageHide();
  assert.equal(disk.writes(), 2);
  assert.equal(disk.data().items[0].status, "trash");
  assert.equal(disk.data().items[1].text, "last keystroke");
  assert.equal(disk.data().items.at(-1).id, "other-tab");
  gate.resolve(); assert.ok((await first).ok);
  await store.commit(n => describeEdit(n, n));
  store.flushOnPageHide(); assert.equal(disk.writes(), 2);
});
test("an imported batch can commit and undo across a live unrelated tab edit in one write each", async () => {
  const disk = sharedDisk(), locks = serialLocks();
  const a = createNotebookStore(disk, locks), b = createNotebookStore(disk, locks);
  const preview = plan(book(), "# 随手记\n- body\n# empty");
  assert.ok((await a.commit(n => applyImportPlan(n, preview))).ok);
  assert.ok((await b.commit({ type: "editItem", id: "1", text: "outside import" })).ok);
  assert.ok((await a.undo()).ok);
  const expected = apply(book(), { type: "editItem", id: "1", text: "outside import" });
  assert.deepEqual(disk.data(), expected);
  assert.equal(disk.writes(), 3);
});
for (const mode of ["Web Locks", "synchronous fallback"]) {
  test(mode + " serializes tabs, consumes undo once and reopens the same snapshot", async () => {
    const disk = sharedDisk(), locks = mode === "Web Locks" ? serialLocks() : undefined;
    const a = createNotebookStore(disk, locks), b = createNotebookStore(disk, locks);
    const results = await Promise.all([
      a.commit({ type: "setStatus", id: "1", status: "archived" }),
      b.commit({ type: "addItem", item: item("5") }),
      b.commit({ type: "editItem", id: "2", text: "remote" }),
    ]);
    assert.ok(results.every(r => r.ok)); assert.equal(disk.writes(), 3);
    const undos = await Promise.all([a.undo(), a.undo()]);
    assert.deepEqual(undos.map(r => r.ok), [true, false]);
    assert.equal(disk.writes(), 4); assert.equal(a.getSnapshot().canUndo, false);
    const expected = book(); expected.items.push(item("5")); expected.items[1].text = "remote";
    b.refresh(); assert.deepEqual(b.getSnapshot().notebook, expected);
    assert.deepEqual(createNotebookStore(disk).getSnapshot().notebook, expected);
    assert.equal(disk.writes(), 4); if (locks) assert.equal(locks.calls(), 5);
  });
}
test("fallback detects changed raw snapshot and rebases before one write", async () => {
  const disk = sharedDisk(), original = disk.getItem;
  const store = createNotebookStore(disk);
  let reads = 0;
  disk.getItem = key => {
    if (++reads === 2) disk.external(JSON.stringify(apply(book(), { type: "addItem", item: item("late") })));
    return original(key);
  };
  assert.ok((await store.commit({ type: "editItem", id: "1", text: "local" })).ok);
  assert.equal(disk.data().items.at(-1).id, "late"); assert.equal(disk.writes(), 1);
});
test("cold normalization never writes on open or refresh and preserves a live fresh remote item", async () => {
  const n = book(); n.items[0].fresh = true;
  const disk = sharedDisk(n), store = createNotebookStore(disk);
  assert.equal(store.getSnapshot().notebook.items[0].fresh, false);
  store.refresh(); assert.equal(disk.writes(), 0);
  await store.commit({ type: "editItem", id: "2", text: "changed" });
  assert.equal(disk.data().items[0].fresh, true);
  const latest = disk.data(); latest.items[0].text = "# still editing";
  disk.external(JSON.stringify(latest)); store.refresh();
  assert.equal(store.getSnapshot().notebook.items[0].fresh, true); assert.equal(disk.writes(), 1);
  assert.equal(createNotebookStore(disk).getSnapshot().notebook.items[0].fresh, false);
});
test("remote archive rejects an edit based on an old draft with no write", async () => {
  const disk = sharedDisk(), a = createNotebookStore(disk), b = createNotebookStore(disk);
  const expected = a.getSnapshot().notebook.items[0];
  await b.commit({ type: "setStatus", id: "1", status: "archived" });
  const result = await a.commit({ type: "editItem", id: "1", text: "local draft", expected });
  assert.equal(result.ok, false); assert.ok(result.conflict);
  assert.equal(result.draft.text, "local draft");
  assert.equal(a.getSnapshot().notebook.items[0].status, "archived"); assert.equal(disk.writes(), 1);
});
test("ordinary simultaneous edits to the same text surface the losing draft", async () => {
  const disk = sharedDisk(), locks = serialLocks();
  const a = createNotebookStore(disk, locks), b = createNotebookStore(disk, locks);
  const [first, second] = await Promise.all([
    a.commit({ type: "editItem", id: "1", text: "first" }),
    b.commit({ type: "editItem", id: "1", text: "second" }),
  ]);
  assert.ok(first.ok); assert.equal(second.ok, false);
  assert.equal(second.draft.text, "second"); assert.equal(disk.data().items[0].text, "first");
  assert.equal(disk.writes(), 1);
});
test("legacy setters are optimistic and persist a compound update once against the live IDs", async () => {
  const disk = sharedDisk(), a = createNotebookStore(disk), b = createNotebookStore(disk);
  const other = b.commit({ type: "editItem", id: "2", text: "retain" });
  a.setSlice("categories", list => [...list, cat("new")]);
  a.setSlice("items", list => [...list.filter(i => i.id !== "1"), item("5", "new")]);
  assert.equal(a.getSnapshot().notebook.items.at(-1).id, "5");
  a.flush();
  await other;
  await a.commit(n => describeEdit(n, n)); // queue barrier
  assert.equal(disk.writes(), 2); assert.equal(disk.data().items[0].text, "retain");
  assert.equal(disk.data().items.at(-1).category, "new");
  assert.ok((await a.undo()).ok); assert.deepEqual(ids(disk.data().items), ["1", "2", "3", "4"]);
  assert.equal(disk.data().items[1].text, "retain");
});
test("backup validation, corrupt/cleared remote data and quota failures preserve the recoverable snapshot", async () => {
  for (const raw of ["{", null]) {
    const disk = sharedDisk(), store = createNotebookStore(disk);
    disk.external(raw); store.refresh(true);
    assert.ok(store.getSnapshot().error); assert.deepEqual(store.getSnapshot().notebook, book());
    assert.equal((await store.commit({ type: "removeItem", id: "1" })).ok, false);
    assert.equal((await store.replaceNotebook({ ...book(), collapsed: { ghost: true } })).ok, false);
    assert.equal(disk.writes(), 0);
    const backup = book(); backup.items.reverse(); backup.items[0].status = "trash";
    assert.ok((await store.replaceNotebook(backup)).ok);
    assert.deepEqual(disk.data(), backup); assert.equal(store.getSnapshot().canUndo, false);
  }
  const disk = sharedDisk(), store = createNotebookStore(disk);
  disk.setItem = () => { throw Error("quota"); };
  const result = await store.commit({ type: "removeItem", id: "1" });
  assert.equal(result.ok, false); assert.match(result.conflict, /quota/);
  assert.deepEqual(store.getSnapshot().notebook, book());
});

