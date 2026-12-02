import { useLayoutEffect, useState, useSyncExternalStore, type SetStateAction } from "react";
import { applyOperation, describeEdit, parseNotebookJson, replayEdit, restoreNotebook, validateNotebook,
  type Edit, type Item, type Mutation, type Notebook, type Operation, type UndoRecord } from "./notebookOps";
export type { Category, Item, Notebook, UndoRecord } from "./notebookOps";

export const notebookKey = "sparestep.notebook.v1";
function emptyNotebook(): Notebook {
  return { version: 1, categories: [
    { id: "short", name: "短期", tone: "sage" }, { id: "long", name: "长期", tone: "mist" },
    { id: "notes", name: "随手记", tone: "sand" },
  ], items: [], collapsed: {} };
}
type Slice = "categories" | "items" | "collapsed";
type Draft = Extract<Operation, { type: "editItem" | "renameCategory" }>;
// A receipt identifies only the undo step created by this commit.
type Outcome = { ok: true; notebook: Notebook; undoId: number | null } | { ok: false; conflict: string; draft?: Draft };
type Transaction = { kind: "edit"; run: Mutation; recordUndo: boolean; draft?: Draft }
  | { kind: "undo"; expectedUndoId?: number } | { kind: "replace"; data: Notebook };
type StoreState = { notebook: Notebook; canUndo: boolean; undoId: number | null; unreadable: boolean; error: string; failedDraft: Notebook | null };
type Disk = Pick<Storage, "getItem" | "setItem">;

export const maxUndoSteps = 20;

export function createNotebookStore(disk: Disk, locks?: Pick<LockManager, "request">) {
  let base = emptyNotebook(), raw: string | null = null, unsafeMissing = false;
  let unreadable = false, error = "", failedDraft: Notebook | null = null;
  let undoStack: { id: number; record: UndoRecord }[] = [];
  let nextUndoId = 1;
  const topUndo = () => undoStack.at(-1) ?? null;
  const listeners = new Set<() => void>();
  const cold = new Map<string, Item>();
  try {
    raw = disk.getItem(notebookKey);
    if (raw !== null) {
      base = parseNotebookJson(raw);
      for (const item of base.items) if (item.fresh && item.text.trim()) cold.set(item.id, item);
    }
  } catch {
    unreadable = true;
    unsafeMissing = true;
    error = "无法读取本机记录。请检查浏览器的网站数据设置后重新打开。";
  }
  // Cold-start flags are a local view. Never persist the normalization of an
  // unrelated row that may still be an open editor in another tab.
  function project(n: Notebook): Notebook {
    if (!cold.size) return n;
    return { ...n, items: n.items.map(i => cold.has(i.id) && i.fresh ? { ...i, fresh: false } : i) };
  }
  let state: StoreState = { notebook: project(base), canUndo: false, undoId: null, unreadable, error, failedDraft };
  let staged: { before: Notebook; after: Notebook } | undefined;
  const pending: UndoRecord[] = [];
  const waiting = new Set<(locked: boolean) => Outcome>();
  let queue = Promise.resolve();
  function publish() {
    let notebook = project(base);
    for (const record of pending) {
      try { notebook = replayEdit(notebook, record); } catch { /* Report conflict at its turn in the queue. */ }
    }
    const top = topUndo();
    state = { notebook: staged?.after ?? notebook, canUndo: !!top, undoId: top?.id ?? null, unreadable, error, failedDraft };
    for (const listener of listeners) listener();
  }
  function readLatest(value: string | null) {
    if (value === null && (raw !== null || unsafeMissing)) throw Error("本机记录已被清空，内存中的记录可导出备份");
    if (value === raw && !unreadable) return;
    const latest = value === null ? emptyNotebook() : parseNotebookJson(value);
    if (cold.size) {
      const byId = new Map(latest.items.map(i => [i.id, i]));
      for (const [id, original] of cold) {
        const item = byId.get(id);
        if (!item || item.text !== original.text || item.category !== original.category ||
            item.status !== original.status || item.fresh !== original.fresh) cold.delete(id);
      }
    }
    base = latest;
    raw = value;
    unreadable = false;
    unsafeMissing = false;
  }
  function refresh(externalClear = false) {
    try {
      const value = disk.getItem(notebookKey);
      if (unreadable && value === raw) return;
      if (externalClear && value === null) unsafeMissing = true;
      readLatest(value);
      error = "";
    } catch (e) { error = "本机记录同步失败，已保留内存数据供备份。" + String(e); }
    publish();
  }
  function write(tx: Transaction, locked: boolean): Outcome {
    for (let attempt = 0; attempt < 5; attempt++) {
      const observed = disk.getItem(notebookKey);
      if (tx.kind !== "replace") readLatest(observed);
      const current = project(base);
      let edit: Edit;
      if (tx.kind === "undo") {
        const top = topUndo();
        if (!top) throw Error("没有可撤销的操作");
        if (tx.expectedUndoId !== undefined && tx.expectedUndoId !== top.id)
          throw Error("该撤销步骤已过期");
        edit = { notebook: replayEdit(current, top.record, true), undo: top.record };
      } else if (tx.kind === "replace") {
        edit = { notebook: tx.data, undo: null };
      } else edit = tx.run(current);

      if (!validateNotebook(edit.notebook)) throw Error("笔记本格式无效或含悬空引用");
      if (tx.kind === "edit" && !edit.undo) {
        if (!locked && observed !== disk.getItem(notebookKey)) continue;
        return { ok: true, notebook: current, undoId: null };
      }
      const touched = new Set(edit.undo?.items.map(change => change.id));
      let data = edit.notebook;
      if (tx.kind !== "replace" && cold.size) {
        data = { ...data, items: data.items.map(i => cold.has(i.id) && !touched.has(i.id) ? { ...i, fresh: true } : i) };
      }
      const encoded = JSON.stringify(data);
      if (observed !== disk.getItem(notebookKey)) continue;
      if (observed !== encoded) disk.setItem(notebookKey, encoded);
      base = data;
      raw = encoded;
      unreadable = unsafeMissing = false;
      if (tx.kind === "replace") cold.clear();
      else for (const id of touched) cold.delete(id);
      let undoId: number | null = null;
      if (tx.kind === "undo") {
        undoStack.pop();
      } else if (tx.kind === "replace") {
        undoStack = [];
      } else if (tx.recordUndo && edit.undo) {
        undoId = nextUndoId++;
        undoStack.push({ id: undoId, record: edit.undo });
        if (undoStack.length > maxUndoSteps) undoStack.shift();
      }
      return { ok: true, notebook: project(base), undoId };
    }
    throw Error("其他标签页持续写入，请重试");
  }

  function enqueue(tx: Transaction, optimistic?: UndoRecord, draft?: Notebook): Promise<Outcome> {
    let outcome: Outcome | undefined;
    function finish(locked: boolean): Outcome {
      if (outcome) return outcome;
      try {
        outcome = write(tx, locked);
        error = "";
      } catch (e) {
        error = String(e);
        if (draft) failedDraft = draft;
        outcome = { ok: false, conflict: error, draft: tx.kind === "edit" ? tx.draft : undefined };
      }
      waiting.delete(finish);
      if (optimistic) pending.splice(pending.indexOf(optimistic), 1);
      publish();
      return outcome;
    }
    waiting.add(finish);
    const task = queue.then(async () => {
      if (outcome) return outcome;
      if (!locks) return finish(false);
      try { return await locks.request(notebookKey, () => finish(true)); }
      catch { return finish(false); } // Lock service unavailable in this context.
    });
    queue = task.then(() => {});
    return task;
  }
  function flush() {
    if (!staged) return;
    const { before, after } = staged;
    staged = undefined;
    try {
      const record = describeEdit(before, after).undo;
      if (record) {
        pending.push(record);
        void enqueue({ kind: "edit", recordUndo: record.items.length > 0 || record.categories.length > 0, run: n => {
          const notebook = replayEdit(n, record);
          return { notebook, undo: record };
        } }, record, after);
      }
    } catch (e) { error = String(e); failedDraft = after; }
    publish();
  }
  function setSlice<K extends Slice>(key: K, update: SetStateAction<Notebook[K]>) {
    const before = state.notebook;
    const value = typeof update === "function" ? update(before[key]) : update;
    if (value === before[key]) return;
    if (!staged) {
      staged = { before, after: before };
      queueMicrotask(flush);
    }
    staged.after = { ...before, [key]: value };
    publish();
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refresh, flush, setSlice,
    flushOnPageHide() {
      flush();
      // A departing document cannot await a lock grant. Drain only its own
      // queued deltas in FIFO order using the checked synchronous fallback.
      // A later grant (e.g. BFCache) observes the memoized outcome.
      for (const finish of waiting) finish(false);
    },
    commit(op: Operation | Mutation, options: { recordUndo?: boolean } = {}) {
      flush();
      if (typeof op === "function") return enqueue({ kind: "edit", run: op, recordUndo: options.recordUndo ?? true });
      let checked = op;
      // The editor can supply its opening values if a storage event has
      // already refreshed the view. Also protect ordinary edits between
      // submission and lock grant, using the currently displayed record.
      if (op.type === "editItem" && op.expected === undefined) {
        const original = state.notebook.items.find(row => row.id === op.id);
        if (original) checked = { ...op, expected: { text: original.text, category: original.category, status: original.status } };
      } else if (op.type === "renameCategory" && op.expectedName === undefined) {
        const original = state.notebook.categories.find(row => row.id === op.id);
        if (original) checked = { ...op, expectedName: original.name };
      }
      return enqueue({ kind: "edit", run: n => applyOperation(n, checked), recordUndo: options.recordUndo ?? (op.type !== "setCollapsed"),
        draft: checked.type === "editItem" || checked.type === "renameCategory" ? checked : undefined });
    },
    undo(expectedUndoId?: number) { flush(); return enqueue({ kind: "undo", expectedUndoId }); },
    replaceNotebook(value: unknown): Promise<Outcome> {
      try {
        const { notebook } = restoreNotebook(value);
        flush();
        return enqueue({ kind: "replace", data: notebook });
      } catch (e) { return Promise.resolve({ ok: false, conflict: String(e) }); }
    },
  };
}

export function useNotebook() {
  const [store] = useState(() => createNotebookStore({
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  }, navigator.locks));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useLayoutEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && (event.key === notebookKey || event.key === null))
        store.refresh(event.newValue === null);
    };
    window.addEventListener("storage", sync);
    window.addEventListener("pagehide", store.flushOnPageHide);
    // Catch a write between render and listener installation.
    store.refresh();
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pagehide", store.flushOnPageHide);
    };
  }, [store]);
  return { ...state, ...state.notebook,
    setCategories: (v: SetStateAction<Notebook["categories"]>) => store.setSlice("categories", v),
    setItems: (v: SetStateAction<Notebook["items"]>) => store.setSlice("items", v),
    setCollapsed: (v: SetStateAction<Notebook["collapsed"]>) => store.setSlice("collapsed", v),
    commit: store.commit, undo: store.undo, replaceNotebook: store.replaceNotebook };
}
