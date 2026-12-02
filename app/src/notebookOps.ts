// Version 1 is also the backup format. Array order is significant.
export type Category = { id: string; name: string; tone: string };
export type Item = { id: string; category: string; text: string; status: "active" | "archived" | "trash"; fresh?: boolean };
export type Notebook = { version: 1; categories: Category[]; items: Item[]; collapsed: Record<string, boolean> };

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const validId = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
export function validateNotebook(value: unknown): value is Notebook {
  if (!object(value) || value.version !== 1 || !Array.isArray(value.categories) || !value.categories.length ||
      !Array.isArray(value.items) || !object(value.collapsed)) return false;
  const categories = new Set<string>(), items = new Set<string>();
  for (const c of value.categories) {
    if (!object(c) || !validId(c.id) || categories.has(c.id) || typeof c.name !== "string" || typeof c.tone !== "string") return false;
    categories.add(c.id);
  }
  for (const i of value.items) {
    if (!object(i) || !validId(i.id) || items.has(i.id) || typeof i.category !== "string" || !categories.has(i.category) ||
        typeof i.text !== "string" || typeof i.status !== "string" || !["active", "archived", "trash"].includes(i.status) ||
        ("fresh" in i && typeof i.fresh !== "boolean")) return false;
    items.add(i.id);
  }
  return Object.entries(value.collapsed).every(([id, flag]) => categories.has(id) && typeof flag === "boolean");
}
function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}
export function parseNotebookJson(raw: string): Notebook {
  const data: unknown = JSON.parse(raw);
  check(validateNotebook(data), "笔记本格式无效或含悬空引用");
  return data;
}
export function exportNotebookJson(data: Notebook): string {
  check(validateNotebook(data), "笔记本格式无效或含悬空引用");
  return JSON.stringify(data, null, 2);
}

// Anchors describe a gap between IDs. An unrelated insertion need not occupy
// the same numeric index as it did when the operation was recorded.
type Place = { previous?: string; next?: string };
type Row = { id: string };
type Side<T> = { fields: Partial<T>; place?: Place; bounds?: Place };
type Change<T> = { id: string; before?: Side<T>; after?: Side<T> };
export type UndoRecord = {
  categories: Change<Category>[];
  items: Change<Item>[];
  collapsed: { id: string; before?: boolean; after?: boolean }[];
};
export type Edit = { notebook: Notebook; undo: UndoRecord | null };
export type Mutation = (current: Notebook) => Edit;

export function restoreNotebook(value: unknown): Edit {
  check(validateNotebook(value), "备份格式无效或含悬空引用");
  return { notebook: parseNotebookJson(JSON.stringify(value)), undo: null };
}

function positions<T extends Row>(rows: T[]) {
  return new Map(rows.map((row, i) => [row.id, { previous: rows[i - 1]?.id, next: rows[i + 1]?.id }]));
}

// For legacy array setters, keep a longest ordered subsequence stationary.
// Explicit drag commands supply the moved ID, even for a two-row swap.
function movedIds<T extends Row>(before: T[], after: T[], preferred?: string) {
  const rank = new Map(before.map((row, i) => [row.id, i]));
  const common = after.filter(row => rank.has(row.id));
  const moved = new Set<string>();
  if (common.every((row, i) => !i || rank.get(common[i - 1].id)! < rank.get(row.id)!)) return moved;
  if (preferred !== undefined) return new Set([preferred]);
  const tails: number[] = [], parent: number[] = [];
  for (let i = 0; i < common.length; i++) {
    let low = 0, high = tails.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (rank.get(common[tails[mid]].id)! < rank.get(common[i].id)!) low = mid + 1;
      else high = mid;
    }
    parent[i] = tails[low - 1] ?? -1;
    tails[low] = i;
    moved.add(common[i].id);
  }
  for (let i = tails.at(-1)!; i >= 0; i = parent[i]) moved.delete(common[i].id);
  return moved;
}

function changes<T extends Row>(before: T[], after: T[], preferred?: string): Change<T>[] {
  if (before === after) return [];
  const old = new Map(before.map(row => [row.id, row]));
  const remaining = new Set(after.map(row => row.id));
  const oldPlaces = positions(before), newPlaces = positions(after);
  const moved = movedIds(before, after, preferred);
  const result: Change<T>[] = [];
  for (const row of before) {
    if (!remaining.has(row.id)) result.push({ id: row.id, before: { fields: row, place: oldPlaces.get(row.id) } });
  }
  for (const row of after) {
    const prior = old.get(row.id);
    if (!prior) {
      result.push({ id: row.id, after: { fields: row, place: newPlaces.get(row.id) } });
      continue;
    }
    if (row === prior && !moved.has(row.id)) continue;
    const from: Partial<T> = {}, to: Partial<T> = {};
    const keys = new Set([...Object.keys(prior), ...Object.keys(row)] as (keyof T)[]);
    for (const key of keys) {
      if (prior[key] === row[key]) continue;
      from[key] = prior[key];
      to[key] = row[key];
    }
    if (!Object.keys(from).length && !moved.has(row.id)) continue;
    const categoryChanged = Object.hasOwn(from, "category");
    // A draft or move belongs to this category and lifecycle state.
    for (const key of ["category", "status"] as (keyof T)[]) {
      if (Object.hasOwn(row, key)) { from[key] = prior[key]; to[key] = row[key]; }
    }
    result.push({ id: row.id,
      before: { fields: from, place: moved.has(row.id) ? oldPlaces.get(row.id) : undefined,
        bounds: categoryChanged ? oldPlaces.get(row.id) : undefined },
      after: { fields: to, place: moved.has(row.id) ? newPlaces.get(row.id) : undefined,
        bounds: categoryChanged ? newPlaces.get(row.id) : undefined } });
  }
  return result;
}

function flag(n: Notebook, id: string): boolean | undefined {
  return Object.hasOwn(n.collapsed, id) ? n.collapsed[id] : undefined;
}
export function describeEdit(before: Notebook, after: Notebook, moved?: { item?: string; category?: string }): Edit {
  check(validateNotebook(after), "笔记本格式无效或含悬空引用");
  const collapsed: UndoRecord["collapsed"] = [];
  if (before.collapsed !== after.collapsed) {
    for (const id of new Set([...Object.keys(before.collapsed), ...Object.keys(after.collapsed)])) {
      if (flag(before, id) !== flag(after, id)) collapsed.push({ id, before: flag(before, id), after: flag(after, id) });
    }
  }
  const record = { categories: changes(before.categories, after.categories, moved?.category),
    items: changes(before.items, after.items, moved?.item), collapsed };
  return record.categories.length || record.items.length || collapsed.length
    ? { notebook: after, undo: record } : { notebook: before, undo: null };
}

function replayRows<T extends Row>(rows: T[], edits: Change<T>[], reverse: boolean): T[] {
  if (!edits.length) return rows;
  const indices = new Map(rows.map((row, i) => [row.id, i]));
  const replacements = new Map<string, T>();
  const detached = new Set<string>();
  const placements = new Map<string, Place>();
  for (const edit of edits) {
    const { id } = edit, from = reverse ? edit.after : edit.before, to = reverse ? edit.before : edit.after;
    const index = indices.get(id), current = index === undefined ? undefined : rows[index];
    const conflict = "操作冲突，记录已改变：" + id;
    check(Boolean(current) === Boolean(from), conflict);
    if (from && current && index !== undefined) {
      for (const key of Object.keys(from.fields) as (keyof T)[]) check(current[key] === from.fields[key], conflict);
      if (!to) check(Object.keys(current).length === Object.keys(from.fields).length, conflict);
      const bounds = from.place ?? from.bounds;
      if (bounds) {
        const left = indices.get(bounds.previous ?? ""), right = indices.get(bounds.next ?? "");
        check((left === undefined || left < index) && (right === undefined || index < right), conflict);
      }
    }
    if (!to || to.place) detached.add(id);
    if (!to) continue;
    const updated = { ...current, ...to.fields } as T;
    for (const key of Object.keys(to.fields) as (keyof T)[]) if (updated[key] === undefined) delete updated[key];
    replacements.set(id, updated);
    if (to.place) placements.set(id, to.place);
  }
  const stationary = rows.filter(row => !detached.has(row.id)).map(row => replacements.get(row.id) ?? row);
  if (!placements.size) return stationary;
  const slots = new Map(stationary.map((row, i) => [row.id, i]));
  const insertions = new Map<number, T[]>();
  // Place adjacent moved/inserted rows as a run. Its internal anchors may
  // themselves be absent until this transaction completes.
  for (const [id, place] of placements) {
    if (place.previous && placements.has(place.previous)) continue;
    const run = [replacements.get(id)!];
    let next = place.next;
    while (next && placements.has(next)) {
      run.push(replacements.get(next)!);
      next = placements.get(next)!.next;
    }
    const left = slots.get(place.previous ?? "") ?? -1;
    const right = slots.get(next ?? "") ?? -1;
    check(left < 0 || right < 0 || left < right, "操作冲突，原位置已改变：" + id);
    check(left >= 0 || right >= 0 || (!place.previous && !next) || !stationary.length, "操作冲突，原位置已消失：" + id);
    const at = right >= 0 ? right : left >= 0 ? left + 1 : 0;
    const batch = insertions.get(at);
    if (batch) for (const row of run) batch.push(row);
    else insertions.set(at, run);
  }
  const result: T[] = [];
  for (let i = 0; i <= stationary.length; i++) {
    for (const row of insertions.get(i) ?? []) result.push(row);
    if (i < stationary.length) result.push(stationary[i]);
  }
  return result;
}

export function replayEdit(current: Notebook, record: UndoRecord, reverse = false): Notebook {
  const collapsed = { ...current.collapsed };
  for (const edit of record.collapsed) {
    const from = reverse ? edit.after : edit.before, to = reverse ? edit.before : edit.after;
    check(flag(current, edit.id) === from, "操作冲突，分类折叠状态已改变：" + edit.id);
    if (to === undefined) delete collapsed[edit.id];
    else Object.defineProperty(collapsed, edit.id, { value: to, enumerable: true, writable: true, configurable: true });
  }
  const notebook: Notebook = { version: 1, categories: replayRows(current.categories, record.categories, reverse),
    items: replayRows(current.items, record.items, reverse), collapsed };
  check(validateNotebook(notebook), "操作冲突，分类仍被引用或目标分类已移除");
  return notebook;
}
export function undoNotebook(current: Notebook, record: UndoRecord) {
  try { return { ok: true as const, notebook: replayEdit(current, record, true) }; }
  catch (e) { return { ok: false as const, notebook: current, conflict: String(e) }; }
}

export type Operation =
  | { type: "addItem"; item: Item; beforeId?: string }
  | { type: "editItem"; id: string; text: string; expected?: Partial<Item> }
  | { type: "setStatus"; id: string; status: Item["status"] }
  | { type: "removeItem"; id: string }
  | { type: "emptyTrash" }
  | { type: "moveItem"; id: string; category: string; beforeId?: string }
  | { type: "addCategory"; category: Category; beforeId?: string }
  | { type: "renameCategory"; id: string; name: string; expectedName?: string }
  | { type: "removeCategory"; id: string; cascade?: boolean }
  | { type: "moveCategory"; id: string; beforeId?: string }
  | { type: "setCollapsed"; id: string; collapsed: boolean };

function requireRow<T extends Row>(rows: T[], id: string) {
  const row = rows.find(r => r.id === id);
  check(row, "操作冲突，找不到记录：" + id);
  return row;
}
function insert<T extends Row>(rows: T[], row: T, beforeId?: string) {
  const at = beforeId === undefined ? rows.length : rows.findIndex(r => r.id === beforeId);
  check(at >= 0, "操作冲突，排序目标已移除：" + beforeId);
  return [...rows.slice(0, at), row, ...rows.slice(at)];
}

export function applyOperation(n: Notebook, op: Operation): Edit {
  const next = { ...n };
  switch (op.type) {
    case "addCategory": next.categories = insert(n.categories, op.category, op.beforeId); break;
    case "addItem": next.items = insert(n.items, op.item, op.beforeId); break;
    case "renameCategory": {
      const c = requireRow(n.categories, op.id);
      check(op.expectedName === undefined || c.name === op.expectedName, "操作冲突，分类已改名：" + c.id);
      next.categories = n.categories.map(row => row === c ? { ...row, name: op.name } : row);
      break;
    }
    case "removeCategory":
      requireRow(n.categories, op.id);
      check(n.categories.length > 1, "至少保留一个分类");
      if (op.cascade) {
        next.items = n.items.filter(i => i.category !== op.id);
      } else {
        check(!n.items.some(i => i.category === op.id), "请先移出该分类下的事项");
      }
      next.categories = n.categories.filter(c => c.id !== op.id);
      next.collapsed = { ...n.collapsed };
      delete next.collapsed[op.id];
      break;
    case "setCollapsed":
      requireRow(n.categories, op.id);
      next.collapsed = { ...n.collapsed, [op.id]: op.collapsed };
      break;
    case "moveCategory": {
      const c = requireRow(n.categories, op.id);
      if (op.beforeId !== c.id) next.categories = insert(n.categories.filter(row => row !== c), c, op.beforeId);
      break;
    }
    case "removeItem":
      requireRow(n.items, op.id);
      next.items = n.items.filter(i => i.id !== op.id);
      break;
    case "emptyTrash":
      next.items = n.items.filter(i => i.status !== "trash");
      break;
    case "editItem":
    case "setStatus": {
      const item = requireRow(n.items, op.id);
      if (op.type === "editItem" && op.expected) {
        for (const k of Object.keys(op.expected) as (keyof Item)[])
          check(item[k] === op.expected[k], "操作冲突，事项草稿的原记录已改变：" + item.id);
      }
      const updated = op.type === "editItem" ? { ...item, text: op.text } : { ...item, status: op.status };
      if (item.fresh === true) updated.fresh = false;
      next.items = n.items.map(i => i === item ? updated : i);
      break;
    }
    case "moveItem": {
      const i = requireRow(n.items, op.id);
      requireRow(n.categories, op.category);
      if (op.beforeId !== undefined) check(requireRow(n.items, op.beforeId).category === op.category, "排序目标不在所选分类");
      if (op.beforeId !== i.id) next.items = insert(n.items.filter(row => row !== i), { ...i, category: op.category }, op.beforeId);
      if (flag(n, op.category)) next.collapsed = { ...n.collapsed, [op.category]: false };
      break;
    }
  }
  return describeEdit(n, next, { item: op.type === "moveItem" ? op.id : undefined,
    category: op.type === "moveCategory" ? op.id : undefined });
}
