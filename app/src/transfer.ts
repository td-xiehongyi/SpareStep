import { describeEdit, type Category, type Item, type Notebook } from "./notebookOps";

const normalize = (text: string) => text.replace(/\r\n?/g, "\n");
export function serializeItem(item: Pick<Item, "text"> | string): string {
  return normalize(typeof item === "string" ? item : item.text).split("\n")
    .map((line, index) => (index ? "  " : "- ") + line).join("\n");
}
export function serializeCategory(category: Category, items: readonly Item[]): string {
  return ["# " + category.name, ...items.filter(i => i.category === category.id && i.status === "active").map(serializeItem)].join("\n");
}
export function serializeNotebook(notebook: Notebook): string {
  return notebook.categories.map(c => serializeCategory(c, notebook.items)).join("\n\n");
}

export type TransferBlock = { name: string | null; items: string[] };
const heading = /^#{1,3} ([\s\S]+)$/;
const bullet = /^(?:[-*•]|\d+[.)]) ([\s\S]*)$/;
export function parseTransferText(text: string): TransferBlock[] {
  if (!text.trim()) return [];
  const lines = normalize(text).split("\n");
  // Without a structural marker the source is literal paragraph text;
  // indentation there is content, not an exported continuation prefix.
  const structured = lines.some(line => heading.exec(line)?.[1].trim() || bullet.test(line));
  const blocks: TransferBlock[] = [];
  let block: TransferBlock = { name: null, items: [] }, body: string[] = [];
  function endItem() {
    if (!body.length) return;
    if (blocks.at(-1) !== block) blocks.push(block);
    block.items.push(body.join("\n"));
    body = [];
  }
  for (const line of lines) {
    if (structured && body.length && (line.startsWith("  ") || line.startsWith("\t"))) {
      body.push(line.slice(line[0] === "\t" ? 1 : 2));
      continue;
    }
    const name = heading.exec(line)?.[1].trim();
    const entry = bullet.exec(line);
    if (name) {
      endItem();
      block = { name, items: [] };
      blocks.push(block);
    } else if (entry) {
      endItem();
      body.push(entry[1]);
    } else if (line === "") endItem();
    else body.push(line);
  }
  endItem();
  return blocks;
}

type Target = { kind: "existing"; id: string } | { kind: "new" } | { kind: "ambiguous"; ids: string[] };
export type ImportGroup = { name: string | null; targetName: string; target: Target; count: number };
export type ImportPlan = { groups: ImportGroup[]; blocks: { group: number; items: string[] }[]; message?: string };
export type ImportChoices = ReadonlyMap<number, Exclude<Target, { kind: "ambiguous" }>>;

export function planImport(n: Notebook, blocks: readonly TransferBlock[], focusedCategoryId?: string | null): ImportPlan {
  const names = new Map<string, Category[]>();
  for (const c of n.categories) {
    const name = c.name.trim(), matches = names.get(name) ?? [];
    matches.push(c);
    names.set(name, matches);
  }
  const notes = names.get("随手记");
  const fallback = n.categories.find(c => c.id === focusedCategoryId) ?? (notes?.length === 1 ? notes[0] : n.categories[0]);
  const plan: ImportPlan = { groups: [], blocks: [] };
  if (!blocks.length) return { ...plan, message: "剪贴板中没有可导入的内容" };
  const byName = new Map<string | null, number>();
  for (const block of blocks) {
    const name = block.name?.trim() ?? null;
    let group = byName.get(name);
    if (group === undefined) {
      const matches = name === null ? [fallback] : names.get(name) ?? [];
      const target: Target = matches.length === 0 ? { kind: "new" } : matches.length === 1
        ? { kind: "existing", id: matches[0].id } : { kind: "ambiguous", ids: matches.map(c => c.id) };
      group = plan.groups.length;
      plan.groups.push({ name, targetName: matches[0]?.name ?? name!, target, count: 0 });
      byName.set(name, group);
    }
    plan.groups[group].count += block.items.length;
    plan.blocks.push({ group, items: [...block.items] });
  }
  return plan;
}

const tones = ["sage", "mist", "sand", "mauve"];
function randomId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
}
// Call inside commit: confirmation is checked against the latest notebook.
// Choices are keyed by preview group index, including an explicit "new".
export function applyImportPlan(n: Notebook, plan: ImportPlan, choices: ImportChoices = new Map(), id = randomId) {
  const categories = [...n.categories], items = [...n.items], collapsed = { ...n.collapsed };
  const merged = new Set<string>(), created = new Set<string>();
  const targets = plan.groups.map((group, index) => {
    const choice = choices.get(index);
    const target = choice ?? group.target;
    if (target.kind === "ambiguous") throw Error("同名分类需要选择导入目标：" + group.targetName);
    const matches = n.categories.filter(c => c.name.trim() === group.name);
    if (!choice && group.name !== null) {
      const stillMatches = target.kind === "new" ? !matches.length : matches.length === 1 && matches[0].id === target.id;
      if (!stillMatches) throw Error("分类已变化，请重新预览：" + group.targetName);
    }
    if (target.kind === "existing") {
      if (!n.categories.some(c => c.id === target.id)) throw Error("所选目标分类已移除：" + target.id);
      merged.add(target.id);
      if (Object.hasOwn(collapsed, target.id) && collapsed[target.id]) collapsed[target.id] = false;
      return target.id;
    }
    const category = { id: id(), name: group.name ?? group.targetName, tone: tones[categories.length % tones.length] };
    categories.push(category);
    created.add(category.id);
    return category.id;
  });
  for (const block of plan.blocks) {
    for (const text of block.items) items.push({ id: id(), text, status: "active", category: targets[block.group] });
  }
  return { ...describeEdit(n, { ...n, categories, items, collapsed }), targets,
    summary: { created: created.size, merged: merged.size, items: items.length - n.items.length } };
}

