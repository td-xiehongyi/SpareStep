import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from "react";
import {
  Archive,
  ArrowUUpLeft,
  CaretDown,
  CaretRight,
  Check,
  ClipboardText,
  Copy,
  DotsNine,
  FolderSimple,
  GearSix,
  List,
  MagnifyingGlass,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import { BackupModal, MoveCategoryModal, PasteImportModal, SettingsModal } from "./Modals";
import { describeEdit, type Category, type Item, type Notebook } from "./notebookOps";
import { useNotebook } from "./storage";
import {
  applyImportPlan,
  parseTransferText,
  planImport,
  serializeCategory,
  serializeItem,
  serializeNotebook,
  type ImportChoices,
} from "./transfer";

const tones = ["sage", "mist", "sand", "mauve"];
const prefsKey = "sparestep.prefs.v1";
function readFontScale(): number {
  try {
    const raw = window.localStorage.getItem(prefsKey);
    if (!raw) return 1;
    const parsed = JSON.parse(raw) as { fontScale?: unknown };
    if (typeof parsed.fontScale === "number" && parsed.fontScale >= 0.85 && parsed.fontScale <= 1.4) {
      return Math.round(parsed.fontScale * 100) / 100;
    }
  } catch { /* ignore invalid prefs */ }
  return 1;
}
const uid = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");

type DragBox = { left: number; top: number; width: number; height: number };
type DragState = { id: string; kind: "item" | "category"; target: string; category: string; preview: DragBox | null };
type EditDraft = {
  id: string;
  initialText: string;
  initialCategory: string;
  initialStatus: Item["status"];
  draft: string;
  fresh: boolean;
};
type RenameDraft = { id: string; initialName: string; draft: string };
type ItemMenuState = { itemId: string; x: number; y: number };
type CategoryMenuState = { categoryId: string; x: number; y: number; confirmDelete?: boolean };
type ToastState = { message: string; undoId: number | null };

function previewTransform(box: DragBox) {
  return `translate3d(${box.left}px,${box.top}px,0)`;
}

function grow(el: HTMLTextAreaElement) {
  el.style.height = "0px";
  el.style.height = Math.max(60, el.scrollHeight) + "px";
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let idx = lower.indexOf(q, cursor);
  let k = 0;
  while (idx !== -1) {
    if (idx > cursor) parts.push(text.slice(cursor, idx));
    parts.push(<mark key={k++}>{text.slice(idx, idx + query.length)}</mark>);
    cursor = idx + query.length;
    idx = lower.indexOf(q, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

function TextBody({ text, query }: { text: string; query: string }) {
  const [first, ...rest] = text.split("\n");
  return (
    <>
      <strong>
        {first ? <HighlightText text={first} query={query} /> : "写下想做的事…"}
      </strong>
      {rest.length > 0 && (
        <span>
          {"\n"}
          <HighlightText text={rest.join("\n")} query={query} />
        </span>
      )}
    </>
  );
}

export default function SpareStep() {
  const {
    notebook,
    categories,
    items,
    collapsed,
    error,
    unreadable,
    undoId,
    commit,
    undo,
    replaceNotebook,
  } = useNotebook();

  const [page, setPage] = useState<"home" | "records">("home");
  const [recordTab, setRecordTab] = useState<"archived" | "trash">("archived");
  const [query, setQuery] = useState("");
  const [focusedCategoryId, setFocusedCategoryId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [renameDraft, setRenameDraft] = useState<RenameDraft | null>(null);
  const [conflictDraft, setConflictDraft] = useState<{ text: string; categoryId: string; reason: string } | null>(null);

  const [pasteModal, setPasteModal] = useState<{ open: boolean; initialText: string }>({ open: false, initialText: "" });
  const [moveItemId, setMoveItemId] = useState<string | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fontScale, setFontScale] = useState<number>(readFontScale);
  const [ctxMenu, setCtxMenu] = useState<ItemMenuState | null>(null);
  const [catMenu, setCatMenu] = useState<CategoryMenuState | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [drag, setDrag] = useState<DragState | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const bodyPointerRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const suppressGripClickRef = useRef(false);
  const submittingEditRef = useRef(false);
  const submittingRenameRef = useRef(false);
  const pendingFocusRef = useRef<{ id: string; block: "nearest" | "center" } | null>(null);

  const dragStartRef = useRef<{
    id: string;
    kind: "item" | "category";
    x: number;
    y: number;
    active: boolean;
    box: DOMRect | undefined;
    pointerId: number;
  } | null>(null);
  const dragValueRef = useRef<DragState | null>(null);
  const frameRequestRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const lastFrameRef = useRef(0);
  const beforeLayoutRef = useRef<{ kind: DragState["kind"]; positions: Map<string, DOMRect> } | null>(null);

  const trimmedQuery = query.trim();
  const isSearching = page === "home" && trimmedQuery.length > 0;

  const showToast = useCallback((message: string, stepUndoId: number | null = null) => {
    setToast({ message, undoId: stepUndoId });
  }, []);

  const updateFontScale = useCallback((scale: number) => {
    const clamped = Math.round(Math.min(1.4, Math.max(0.85, scale)) * 100) / 100;
    setFontScale(clamped);
    try {
      window.localStorage.setItem(prefsKey, JSON.stringify({ fontScale: clamped }));
    } catch { /* ignore quota */ }
  }, []);

  useEffect(() => {
    const syncPrefs = (e: StorageEvent) => {
      if (e.storageArea === window.localStorage && (e.key === prefsKey || e.key === null)) {
        setFontScale(readFontScale());
      }
    };
    window.addEventListener("storage", syncPrefs);
    return () => window.removeEventListener("storage", syncPrefs);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.undoId ? 6500 : 2800;
    const t = window.setTimeout(() => setToast(null), ms);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!confirmEmptyTrash) return;
    if (page !== "records" || recordTab !== "trash") {
      setConfirmEmptyTrash(false);
      return;
    }
    const t = window.setTimeout(() => setConfirmEmptyTrash(false), 4000);
    return () => clearTimeout(t);
  }, [confirmEmptyTrash, page, recordTab]);

  // 编辑期间如果另一标签页移除了正在编辑的条目，保留草稿并提示，不静默丢字
  useEffect(() => {
    if (!editDraft) return;
    const live = items.find(i => i.id === editDraft.id);
    if (!live || live.status !== "active") {
      setConflictDraft({
        text: editDraft.draft,
        categoryId: editDraft.initialCategory,
        reason: !live ? "正在编辑的事项已在其他标签页被移除" : "正在编辑的事项已在其他标签页被归档或移入回收站",
      });
      setEditDraft(null);
    }
  }, [items, editDraft]);

  // 拖动期间如果源或目标因他页同步被移除，立即取消拖动
  useEffect(() => {
    if (!drag) return;
    const sourceExists =
      drag.kind === "item"
        ? items.some(i => i.id === drag.id && i.status === "active")
        : categories.some(c => c.id === drag.id);
    const targetCatExists = !drag.category || categories.some(c => c.id === drag.category);
    const targetRowExists =
      !drag.target ||
      (drag.kind === "item"
        ? items.some(i => i.id === drag.target && i.status === "active")
        : categories.some(c => c.id === drag.target));
    if (!sourceExists || !targetCatExists || !targetRowExists) {
      cancelAnimationFrame(frameRequestRef.current);
      frameRequestRef.current = 0;
      dragStartRef.current = null;
      dragValueRef.current = null;
      setDrag(null);
    }
  }, [drag, items, categories]);

  // FLIP 拖拽让位动画
  const rememberPositions = (kind: DragState["kind"]) => {
    const positions = new Map<string, DOMRect>();
    rootRef.current?.querySelectorAll<HTMLElement>(kind === "item" ? "[data-item]" : "[data-category]").forEach(el => {
      if (el.offsetWidth) positions.set(el.dataset[kind]!, el.getBoundingClientRect());
    });
    beforeLayoutRef.current = { kind, positions };
    return positions;
  };

  useLayoutEffect(() => {
    const snapshot = beforeLayoutRef.current;
    if (!snapshot || !rootRef.current) return;
    const { kind, positions } = snapshot;
    beforeLayoutRef.current = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rootRef.current.querySelectorAll<HTMLElement>(kind === "item" ? "[data-item]" : "[data-category]").forEach(el => {
      el.getAnimations().forEach(a => a.cancel());
      const prev = positions.get(el.dataset[kind]!);
      if (reduced || !prev || !el.offsetWidth || el.classList.contains("drag-source")) return;
      const curr = el.getBoundingClientRect();
      const dx = prev.left - curr.left;
      const dy = prev.top - curr.top;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], {
        duration: Math.min(260, 150 + Math.hypot(dx, dy) * 0.3),
        easing: "cubic-bezier(.22,.75,.2,1)",
      });
    });
  }, [drag]);

  useEffect(() => () => cancelAnimationFrame(frameRequestRef.current), []);

  // 排序后居中跟随；退出编辑只需让卡片可见。
  useLayoutEffect(() => {
    if (editDraft || !pendingFocusRef.current) return;
    const { id, block } = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const el = rootRef.current?.querySelector<HTMLElement>(`.sp-sheet [data-item="${id}"] .sp-card-body`);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block, inline: "nearest" });
    }
  }, [editDraft, items]);

  // 提交正文编辑草稿
  const commitEditDraft = useCallback(
    async (draftObj: EditDraft, options: { restoreFocus?: boolean } = {}) => {
      if (submittingEditRef.current) return;
      submittingEditRef.current = true;
      try {
        // 全新空块且未输入任何文字时，直接清理
        if (draftObj.fresh && !draftObj.draft.trim()) {
          await commit({ type: "removeItem", id: draftObj.id }, { recordUndo: false });
          setEditDraft(null);
          return;
        }
        if (options.restoreFocus) pendingFocusRef.current = { id: draftObj.id, block: "nearest" };
        if (draftObj.draft === draftObj.initialText && !draftObj.fresh) {
          setEditDraft(null);
          return;
        }
        const res = await commit({
          type: "editItem",
          id: draftObj.id,
          text: draftObj.draft,
          expected: {
            text: draftObj.initialText,
            category: draftObj.initialCategory,
            status: draftObj.initialStatus,
          },
        });
        setEditDraft(null);
        if (!res.ok) {
          pendingFocusRef.current = null;
          setConflictDraft({
            text: draftObj.draft,
            categoryId: draftObj.initialCategory,
            reason: "保存时检测到其他标签页已修改该事项，已为你保留当前草稿。",
          });
        }
      } finally {
        submittingEditRef.current = false;
      }
    },
    [commit],
  );

  // 保存当前事项并紧接着新建下一条（Alt+Enter）
  const commitAndAddNext = useCallback(
    async (draftObj: EditDraft, categoryId: string) => {
      if (submittingEditRef.current) return;
      if (draftObj.fresh && !draftObj.draft.trim()) return;
      submittingEditRef.current = true;
      try {
        if (draftObj.draft !== draftObj.initialText || draftObj.fresh) {
          const saveRes = await commit({
            type: "editItem",
            id: draftObj.id,
            text: draftObj.draft,
            expected: {
              text: draftObj.initialText,
              category: draftObj.initialCategory,
              status: draftObj.initialStatus,
            },
          });
          if (!saveRes.ok) {
            setEditDraft(null);
            setConflictDraft({
              text: draftObj.draft,
              categoryId: draftObj.initialCategory,
              reason: "保存时检测到其他标签页已修改该事项，已为你保留当前草稿。",
            });
            return;
          }
        }
        const newId = uid();
        const addRes = await commit(
          current => {
            const idx = current.items.findIndex(i => i.id === draftObj.id);
            const nextItem: Item = { id: newId, category: categoryId, text: "", status: "active", fresh: true };
            const nextItems = [...current.items];
            nextItems.splice(idx >= 0 ? idx + 1 : nextItems.length, 0, nextItem);
            const nextCollapsed = current.collapsed[categoryId]
              ? { ...current.collapsed, [categoryId]: false }
              : current.collapsed;
            return describeEdit(current, { ...current, items: nextItems, collapsed: nextCollapsed });
          },
          { recordUndo: false },
        );
        if (addRes.ok) {
          setFocusedCategoryId(categoryId);
          setEditDraft({
            id: newId,
            initialText: "",
            initialCategory: categoryId,
            initialStatus: "active",
            draft: "",
            fresh: true,
          });
        } else {
          setEditDraft(null);
        }
      } finally {
        submittingEditRef.current = false;
      }
    },
    [commit],
  );

  // 放弃正文编辑（Esc）
  const cancelEditDraft = useCallback(
    async (draftObj: EditDraft, options: { restoreFocus?: boolean } = {}) => {
      const willRemove = draftObj.fresh && !draftObj.initialText.trim();
      if (options.restoreFocus && !willRemove) {
        pendingFocusRef.current = { id: draftObj.id, block: "nearest" };
      }
      setEditDraft(null);
      if (willRemove) {
        await commit({ type: "removeItem", id: draftObj.id }, { recordUndo: false });
      }
    },
    [commit],
  );

  // 提交分类重命名草稿
  const commitRenameDraft = useCallback(
    async (draftObj: RenameDraft) => {
      if (submittingRenameRef.current) return;
      submittingRenameRef.current = true;
      try {
        const nextName = draftObj.draft.trim() || "未命名分类";
        if (nextName === draftObj.initialName) {
          setRenameDraft(null);
          return;
        }
        const res = await commit({
          type: "renameCategory",
          id: draftObj.id,
          name: nextName,
          expectedName: draftObj.initialName,
        });
        setRenameDraft(null);
        if (!res.ok) showToast(res.conflict);
      } finally {
        submittingRenameRef.current = false;
      }
    },
    [commit, showToast],
  );

  // 新增事项
  const handleAddItem = useCallback(
    async (categoryId: string) => {
      setFocusedCategoryId(categoryId);
      setPage("home");
      setQuery("");
      const newId = uid();
      const res = await commit(
        current => {
          const nextCollapsed = current.collapsed[categoryId]
            ? { ...current.collapsed, [categoryId]: false }
            : current.collapsed;
          const nextItems = [...current.items, { id: newId, category: categoryId, text: "", status: "active" as const, fresh: true }];
          return describeEdit(current, { ...current, items: nextItems, collapsed: nextCollapsed });
        },
        { recordUndo: false },
      );
      if (res.ok) {
        setEditDraft({
          id: newId,
          initialText: "",
          initialCategory: categoryId,
          initialStatus: "active",
          draft: "",
          fresh: true,
        });
      }
    },
    [commit],
  );

  // 新增分类
  const handleAddCategory = useCallback(async () => {
    setPage("home");
    setQuery("");
    const newId = uid();
    const res = await commit(current => {
      const cat: Category = { id: newId, name: "新分类", tone: tones[current.categories.length % tones.length] };
      return describeEdit(current, { ...current, categories: [...current.categories, cat] });
    });
    if (res.ok) {
      setFocusedCategoryId(newId);
      setRenameDraft({ id: newId, initialName: "新分类", draft: "新分类" });
    }
  }, [commit]);

  // 快捷 # 分类名 建分类
  const handleHashCreateCategory = useCallback(
    async (draftObj: EditDraft, currentCatId: string) => {
      const name = draftObj.draft.replace(/^#\s+/, "").trim();
      if (!name) return;
      submittingEditRef.current = true;
      try {
        const newCatId = uid();
        const res = await commit(current => {
          const idx = current.categories.findIndex(c => c.id === currentCatId);
          const nextCategories = [...current.categories];
          const newCat: Category = { id: newCatId, name, tone: tones[nextCategories.length % tones.length] };
          nextCategories.splice(idx < 0 ? nextCategories.length : idx + 1, 0, newCat);
          const nextItems = current.items.filter(i => i.id !== draftObj.id);
          return describeEdit(current, { ...current, categories: nextCategories, items: nextItems });
        });
        setEditDraft(null);
        if (res.ok) {
          setFocusedCategoryId(newCatId);
          showToast(`已创建分类「${name}」`, res.undoId);
        }
      } finally {
        submittingEditRef.current = false;
      }
    },
    [commit, showToast],
  );

  // 删除分类及其下的事项块
  const handleDeleteCategory = useCallback(
    async (cat: Category) => {
      setCatMenu(null);
      if (categories.length <= 1) {
        showToast("至少保留一个分类");
        return;
      }
      const removedCount = items.filter(i => i.category === cat.id).length;
      if (editDraft?.initialCategory === cat.id) setEditDraft(null);
      if (renameDraft?.id === cat.id) setRenameDraft(null);
      if (focusedCategoryId === cat.id) setFocusedCategoryId(null);
      const res = await commit({ type: "removeCategory", id: cat.id, cascade: true });
      if (!res.ok) {
        showToast(res.conflict);
        return;
      }
      showToast(
        removedCount > 0 ? `已删除分类「${cat.name}」及 ${removedCount} 条事项` : `已删除分类「${cat.name}」`,
        res.undoId,
      );
    },
    [categories.length, commit, editDraft, focusedCategoryId, items, renameDraft, showToast],
  );

  // 回收站彻底删除单条
  const handleRemoveTrashItem = useCallback(
    async (itemId: string) => {
      const res = await commit({ type: "removeItem", id: itemId });
      if (!res.ok) {
        showToast(res.conflict);
        return;
      }
      showToast("已彻底删除该事项", res.undoId);
    },
    [commit, showToast],
  );

  // 清空回收站
  const handleEmptyTrash = useCallback(async () => {
    setConfirmEmptyTrash(false);
    const count = items.filter(i => i.status === "trash").length;
    if (count === 0) return;
    const res = await commit({ type: "emptyTrash" });
    if (!res.ok) {
      showToast(res.conflict);
      return;
    }
    showToast(`已清空回收站（${count} 条）`, res.undoId);
  }, [commit, items, showToast]);

  // 浏览态键盘排序（Ctrl+↑ / Ctrl+↓）
  const handleKeyboardMoveItem = useCallback(
    async (item: Item, dir: -1 | 1) => {
      if (isSearching) return;
      const catIdx = categories.findIndex(c => c.id === item.category);
      if (catIdx < 0) return;
      const catItems = items.filter(i => i.category === item.category && i.status === "active");
      const itemIdx = catItems.findIndex(i => i.id === item.id);
      if (itemIdx < 0) return;

      let targetCategory = item.category;
      let beforeId: string | undefined;

      if (dir === -1) {
        if (itemIdx > 0) {
          beforeId = catItems[itemIdx - 1].id;
        } else if (catIdx > 0) {
          targetCategory = categories[catIdx - 1].id;
          beforeId = undefined;
        } else {
          return;
        }
      } else {
        if (itemIdx < catItems.length - 1) {
          beforeId = catItems[itemIdx + 2]?.id;
        } else if (catIdx < categories.length - 1) {
          targetCategory = categories[catIdx + 1].id;
          const nextCatItems = items.filter(i => i.category === targetCategory && i.status === "active");
          beforeId = nextCatItems[0]?.id;
        } else {
          return;
        }
      }

      pendingFocusRef.current = { id: item.id, block: "center" };
      setFocusedCategoryId(targetCategory);
      const res = await commit({ type: "moveItem", id: item.id, category: targetCategory, beforeId });
      if (res.ok && res.undoId) showToast("顺序已调整", res.undoId);
      else if (!res.ok) {
        pendingFocusRef.current = null;
        showToast(res.conflict);
      }
    },
    [categories, commit, isSearching, items, showToast],
  );

  // 状态变更（归档 / 回收站 / 恢复）
  const handleChangeStatus = useCallback(
    async (itemId: string, status: Item["status"]) => {
      setCtxMenu(null);
      const item = items.find(i => i.id === itemId);
      const res = await commit({ type: "setStatus", id: itemId, status });
      if (!res.ok) {
        showToast(res.conflict);
        return;
      }
      const title = item?.text.split("\n")[0] || "空白事项";
      const label =
        status === "archived"
          ? `已完成「${title}」，移入归档`
          : status === "trash"
            ? `已移入回收站`
            : `已恢复到原分类`;
      showToast(label, res.undoId);
    },
    [commit, items, showToast],
  );

  // 撤销（带 expectedUndoId 防止重复消费或误消费他步）
  const handleUndo = useCallback(
    async (expectedUndoId?: number) => {
      const res = await undo(expectedUndoId);
      if (res.ok) {
        setToast({ message: "已撤销上一步操作", undoId: null });
      } else {
        setToast({ message: res.conflict, undoId: null });
      }
    },
    [undo],
  );

  // 确认执行 Markdown 导入（弹窗或全局直接粘贴共用）
  const executeImport = useCallback(
    async (rawText: string, choices: ImportChoices = new Map()) => {
      const blocks = parseTransferText(rawText);
      const initialPlan = planImport(notebook, blocks, focusedCategoryId);
      if (!initialPlan.groups.length) {
        showToast(initialPlan.message || "剪贴板中没有可导入的内容");
        return;
      }
      let summary = { created: 0, merged: 0, items: 0 };
      const res = await commit(current => {
        const applied = applyImportPlan(current, initialPlan, choices, uid);
        summary = applied.summary;
        return applied;
      });
      if (!res.ok) {
        throw new Error(res.conflict);
      }
      setPasteModal({ open: false, initialText: "" });
      const parts: string[] = [];
      if (summary.merged > 0) parts.push(`合并 ${summary.merged} 个已有分类`);
      if (summary.created > 0) parts.push(`新建 ${summary.created} 个分类`);
      const detail = parts.length ? `（${parts.join("，")}）` : "";
      showToast(`已导入 ${summary.items} 条事项${detail}`, res.undoId);
    },
    [commit, focusedCategoryId, notebook, showToast],
  );

  // 全局快捷键：Ctrl+K / Ctrl+Z / Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPage("home");
        setDrawerOpen(false);
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (isEditableTarget(e.target) || editDraft || renameDraft || pasteModal.open || backupOpen || settingsOpen) return;
        if (undoId !== null) {
          e.preventDefault();
          void handleUndo(undoId);
        }
        return;
      }
      if (e.key === "Escape") {
        // 每次仅关闭最上层状态
        if (pasteModal.open) { setPasteModal({ open: false, initialText: "" }); return; }
        if (moveItemId) { setMoveItemId(null); return; }
        if (backupOpen) { setBackupOpen(false); return; }
        if (settingsOpen) { setSettingsOpen(false); return; }
        if (ctxMenu) { setCtxMenu(null); return; }
        if (catMenu) { setCatMenu(null); return; }
        if (conflictDraft) { setConflictDraft(null); return; }
        if (drawerOpen) { setDrawerOpen(false); return; }
        if (editDraft) { void cancelEditDraft(editDraft, { restoreFocus: true }); return; }
        if (renameDraft) { setRenameDraft(null); return; }
        if (query) { setQuery(""); return; }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    backupOpen,
    cancelEditDraft,
    conflictDraft,
    catMenu,
    ctxMenu,
    drawerOpen,
    editDraft,
    handleUndo,
    moveItemId,
    pasteModal.open,
    query,
    renameDraft,
    settingsOpen,
    undoId,
  ]);

  // 全局 paste 监听器（严格遵守规范 5.2 节事件归属优先级）
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      if (pasteModal.open || moveItemId || backupOpen || settingsOpen || ctxMenu || catMenu || editDraft || renameDraft) return;
      if (page !== "home") return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().length > 0) return;

      const rawText = e.clipboardData?.getData("text/plain") ?? "";
      e.preventDefault();
      if (!rawText.trim()) {
        showToast("剪贴板中没有可导入的内容");
        return;
      }
      const blocks = parseTransferText(rawText);
      const plan = planImport(notebook, blocks, focusedCategoryId);
      if (!plan.groups.length) {
        showToast(plan.message || "剪贴板中没有可导入的内容");
        return;
      }
      // 存在目标端多同名分类时强制弹窗选择，禁止静默取第一项
      if (plan.groups.some(g => g.target.kind === "ambiguous")) {
        setPasteModal({ open: true, initialText: rawText });
        return;
      }
      void executeImport(rawText).catch(err => showToast(String(err)));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [
    backupOpen,
    catMenu,
    ctxMenu,
    editDraft,
    executeImport,
    focusedCategoryId,
    moveItemId,
    notebook,
    page,
    pasteModal.open,
    renameDraft,
    settingsOpen,
    showToast,
  ]);

  // 拖拽排序（有效搜索期间禁用）
  function startDrag(e: PE<HTMLButtonElement>, id: string, kind: "item" | "category") {
    if (e.button !== 0 || dragStartRef.current || isSearching) return;
    e.stopPropagation();
    setCtxMenu(null);
    setCatMenu(null);
    suppressGripClickRef.current = false;
    if (editDraft) void commitEditDraft(editDraft);
    if (renameDraft) void commitRenameDraft(renameDraft);
    const box = e.currentTarget.closest(kind === "item" ? "[data-item]" : "[data-category]")?.getBoundingClientRect();
    dragStartRef.current = { id, kind, x: e.clientX, y: e.clientY, active: false, box, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function updateDragFrame(time: number) {
    frameRequestRef.current = 0;
    const s = dragStartRef.current;
    if (!s?.box || !rootRef.current) return;
    const { x, y } = pointerRef.current;
    const target = document.elementFromPoint(x, y);
    const categoryEl = target?.closest<HTMLElement>("[data-category]");
    const preview: DragBox = {
      left: s.box.left + (x - s.x),
      top: s.box.top + (y - s.y),
      width: s.box.width,
      height: s.box.height,
    };
    const isGroup = s.kind === "category";
    const list = isGroup
      ? target?.closest<HTMLElement>(".sp-cats")
      : categoryEl?.querySelector<HTMLElement>(".sp-items");
    const categoryId = isGroup ? (list ? s.id : "") : categoryEl?.dataset.category || "";
    let targetId = "";
    if (list && (isGroup || !collapsed[categoryId])) {
      const localY = y - list.getBoundingClientRect().top;
      const rows = list.querySelectorAll<HTMLElement>(isGroup ? "[data-category]" : "[data-item]");
      const before = Array.from(rows).find(
        row => row.dataset[s.kind] !== s.id && localY < row.offsetTop + row.offsetHeight / 2,
      );
      targetId = before?.dataset[s.kind] || "";
    }
    const prev = dragValueRef.current;
    const next: DragState = { id: s.id, kind: s.kind, target: targetId, category: categoryId, preview };
    dragValueRef.current = next;
    if (previewRef.current) previewRef.current.style.transform = previewTransform(preview);
    if (!prev || prev.category !== categoryId || prev.target !== targetId) {
      rememberPositions(s.kind);
      setDrag(next);
    }
    const scroller = mainRef.current;
    const dt = Math.min(32, time - lastFrameRef.current || 16);
    lastFrameRef.current = time;
    if (scroller) {
      const bounds = scroller.getBoundingClientRect();
      const edge = Math.min(64, bounds.height / 5);
      const speed =
        Math.max(0, Math.min(1, (y - bounds.bottom + edge) / edge)) -
        Math.max(0, Math.min(1, (bounds.top + edge - y) / edge));
      const prevTop = scroller.scrollTop;
      scroller.scrollTop += speed * dt * 0.7;
      if (prevTop !== scroller.scrollTop) frameRequestRef.current = requestAnimationFrame(updateDragFrame);
    }
  }

  function moveDrag(e: PE<HTMLButtonElement>) {
    const s = dragStartRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    if (!s.active && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
    s.active = true;
    suppressGripClickRef.current = true;
    e.preventDefault();
    e.stopPropagation();
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (!frameRequestRef.current) frameRequestRef.current = requestAnimationFrame(updateDragFrame);
  }

  async function endDrag(e: PE<HTMLButtonElement>, cancel = false) {
    const s = dragStartRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    if (frameRequestRef.current) {
      cancelAnimationFrame(frameRequestRef.current);
      frameRequestRef.current = 0;
      if (!cancel) updateDragFrame(performance.now());
      cancelAnimationFrame(frameRequestRef.current);
      frameRequestRef.current = 0;
    }
    lastFrameRef.current = 0;
    const d = dragValueRef.current;
    if (s.active && previewRef.current) {
      rememberPositions(s.kind).set(s.id, previewRef.current.getBoundingClientRect());
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
    dragValueRef.current = null;
    setDrag(null);

    if (s.active && !cancel && d?.category) {
      const res =
        s.kind === "category"
          ? await commit({ type: "moveCategory", id: s.id, beforeId: d.target || undefined })
          : await commit({ type: "moveItem", id: s.id, category: d.category, beforeId: d.target || undefined });
      if (res.ok && res.undoId) showToast("顺序已调整", res.undoId);
      else if (!res.ok) showToast(res.conflict);
    }
  }

  // 计算搜索过滤后的可见分类与事项
  const visibleSections = useMemo(() => {
    const activeItems = items.filter(i => i.status === "active");
    if (!isSearching) {
      return categories.map((cat, index) => ({
        cat,
        index,
        items: activeItems.filter(i => i.category === cat.id),
        forceExpand: false,
      }));
    }
    const q = trimmedQuery.toLowerCase();
    return categories
      .map((cat, index) => {
        const catItems = activeItems.filter(i => i.category === cat.id);
        const nameMatch = cat.name.toLowerCase().includes(q);
        const matchedItems = nameMatch ? catItems : catItems.filter(i => i.text.toLowerCase().includes(q));
        return { cat, index, items: matchedItems, forceExpand: true, visible: nameMatch || matchedItems.length > 0 };
      })
      .filter(s => s.visible);
  }, [categories, items, isSearching, trimmedQuery]);

  const activeCount = useMemo(() => items.filter(i => i.status === "active").length, [items]);
  const archivedCount = useMemo(() => items.filter(i => i.status === "archived").length, [items]);
  const trashCount = useMemo(() => items.filter(i => i.status === "trash").length, [items]);

  const draggedItem = drag?.kind === "item" ? items.find(i => i.id === drag.id) : undefined;
  const hasItemSlot = drag?.kind === "item" && !!drag.category && !!drag.preview;
  const itemSlot = hasItemSlot ? <div aria-hidden="true" className="sp-slot" style={{ height: drag.preview!.height }} /> : null;
  const draggedCategory = drag?.kind === "category" ? categories.find(c => c.id === drag.id) : undefined;
  const groupSlot =
    draggedCategory && drag?.category && drag.preview ? (
      <div aria-hidden="true" className="sp-slot" style={{ height: drag.preview.height }} />
    ) : null;

  const movingItem = moveItemId ? items.find(i => i.id === moveItemId) : undefined;
  const ctxItem = ctxMenu ? items.find(i => i.id === ctxMenu.itemId) : undefined;
  const activeCatMenu = catMenu ? categories.find(c => c.id === catMenu.categoryId) : undefined;

  if (unreadable) {
    return (
      <main className="sp-main" role="alert">
        <div className="sp-banner">{error}</div>
      </main>
    );
  }

  return (
    <div ref={rootRef} className="sp-app" style={{ "--font-scale": fontScale } as React.CSSProperties}>
      {/* 窄屏顶部栏 */}
      <header className="sp-mobile-bar">
        <button className="sp-icon-btn" aria-label="打开导航菜单" onClick={() => setDrawerOpen(true)}>
          <List size={22} />
        </button>
        <h1>SpareStep</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button className="sp-icon-btn" aria-label="设置" title="设置" onClick={() => setSettingsOpen(true)}>
            <GearSix size={20} />
          </button>
          <button className="sp-btn solid" style={{ height: 30, fontSize: 12 }} onClick={() => setPasteModal({ open: true, initialText: "" })}>
            粘贴导入
          </button>
        </div>
      </header>

      <div className={`sp-drawer-backdrop ${drawerOpen ? "open" : ""}`} onClick={() => setDrawerOpen(false)} />

      {/* 左侧大纲栏（方案 A） */}
      <aside className={`sp-sidebar ${drawerOpen ? "open" : ""}`} aria-label="侧边导航">
        <div className="sp-brand">
          <h1>SpareStep</h1>
          <button
            className="sp-icon-btn"
            aria-label="设置"
            title="设置"
            onClick={() => {
              setDrawerOpen(false);
              setSettingsOpen(true);
            }}
          >
            <GearSix size={19} />
          </button>
        </div>

        <div className="sp-search">
          <MagnifyingGlass size={15} />
          <input
            ref={searchInputRef}
            aria-label="搜索事项"
            placeholder="搜索事项…"
            value={query}
            onChange={e => {
              setPage("home");
              setQuery(e.currentTarget.value);
            }}
            onKeyDown={e => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setQuery("");
                e.currentTarget.blur();
              }
            }}
          />
          {query ? (
            <button className="sp-icon-btn" style={{ width: 22, height: 22 }} aria-label="清空搜索" onClick={() => setQuery("")}>
              <X size={13} />
            </button>
          ) : (
            <span className="sp-kbd">Ctrl K</span>
          )}
        </div>

        <div>
          <div className="sp-sec-label">
            <span>分类大纲</span>
            <span>{String(categories.length).padStart(2, "0")}</span>
          </div>
          <nav className="sp-nav">
            {categories.map(cat => {
              const count = items.filter(i => i.category === cat.id && i.status === "active").length;
              const isActive = page === "home" && focusedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  className={isActive ? "active" : ""}
                  onClick={() => {
                    setPage("home");
                    setQuery("");
                    setFocusedCategoryId(cat.id);
                    setDrawerOpen(false);
                    requestAnimationFrame(() => {
                      rootRef.current?.querySelector(`[data-category="${cat.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    });
                  }}
                >
                  <i className="sp-nav-mark" />
                  <span className="sp-nav-name">{cat.name}</span>
                  <span className="sp-nav-cnt">{count}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="sp-sec-label">
            <span>记录管理</span>
          </div>
          <nav className="sp-nav">
            <button
              className={page === "records" && recordTab === "archived" ? "active" : ""}
              onClick={() => {
                setPage("records");
                setRecordTab("archived");
                setDrawerOpen(false);
              }}
            >
              <Archive size={16} />
              <span className="sp-nav-name">归档</span>
              <span className="sp-nav-cnt">{archivedCount}</span>
            </button>
            <button
              className={page === "records" && recordTab === "trash" ? "active" : ""}
              onClick={() => {
                setPage("records");
                setRecordTab("trash");
                setDrawerOpen(false);
              }}
            >
              <Trash size={16} />
              <span className="sp-nav-name">回收站</span>
              <span className="sp-nav-cnt">{trashCount}</span>
            </button>
          </nav>
        </div>

        <div className="sp-spacer" />

        <div className="sp-transfer">
          <button
            className="sp-btn solid"
            onClick={() => {
              setDrawerOpen(false);
              setPasteModal({ open: true, initialText: "" });
            }}
          >
            <ClipboardText size={16} />
            粘贴导入 <span className="sp-kbd">Ctrl V</span>
          </button>
          <button
            className="sp-btn"
            onClick={async () => {
              const ok = await writeClipboard(serializeNotebook(notebook));
              showToast(ok ? "已复制全部待办为 Markdown 文本" : "复制失败，请检查剪贴板权限");
            }}
          >
            <Copy size={16} />
            复制全部待办
          </button>
          <div className="sp-btn-row">
            <button
              className="sp-btn-mini"
              onClick={() => {
                setDrawerOpen(false);
                setBackupOpen(true);
              }}
            >
              导出备份
            </button>
            <button
              className="sp-btn-mini"
              onClick={() => {
                setDrawerOpen(false);
                setBackupOpen(true);
              }}
            >
              导入备份
            </button>
          </div>
        </div>
      </aside>

      {/* 右侧居中主工作区 */}
      <main ref={mainRef} className="sp-main">
        {error && (
          <div className="sp-banner" role="alert">
            <span>{error}</span>
            <div className="sp-banner-actions">
              <button className="sp-btn-mini" onClick={() => setBackupOpen(true)}>
                导出内存备份
              </button>
            </div>
          </div>
        )}

        {conflictDraft && (
          <div className="sp-banner" role="alert">
            <span>{conflictDraft.reason}</span>
            <div className="sp-banner-actions">
              <button
                className="sp-btn-mini"
                onClick={async () => {
                  const ok = await writeClipboard(conflictDraft.text);
                  showToast(ok ? "已复制冲突草稿到剪贴板" : "复制失败");
                }}
              >
                复制草稿
              </button>
              <button
                className="sp-btn-mini"
                onClick={async () => {
                  const targetCat = categories.some(c => c.id === conflictDraft.categoryId)
                    ? conflictDraft.categoryId
                    : categories[0].id;
                  const res = await commit({
                    type: "addItem",
                    item: { id: uid(), category: targetCat, text: conflictDraft.text, status: "active" },
                  });
                  if (res.ok) {
                    setConflictDraft(null);
                    showToast("已将草稿另存为新事项", res.undoId);
                  }
                }}
              >
                另存为新事项
              </button>
              <button className="sp-icon-btn" aria-label="忽略草稿提示" onClick={() => setConflictDraft(null)}>
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {page === "home" ? (
          <div className="sp-sheet">
            <div className="sp-sheet-head">
              <h2>
                {isSearching ? (
                  <>
                    搜索：“{trimmedQuery}”{" "}
                    <span className="sp-badge blue">
                      命中 {visibleSections.reduce((s, sec) => s + sec.items.length, 0)} 条
                    </span>
                  </>
                ) : (
                  <>
                    全部待办 <span className="sp-badge">{String(activeCount).padStart(2, "0")}</span>
                  </>
                )}
              </h2>
              <div className="sp-sheet-right">
                {isSearching ? (
                  <button className="sp-btn" onClick={() => setQuery("")}>
                    清除搜索 (Esc)
                  </button>
                ) : (
                  <button className="sp-btn" onClick={() => void handleAddCategory()}>
                    + 新建分类
                  </button>
                )}
              </div>
            </div>

            {isSearching && visibleSections.length === 0 ? (
              <div className="sp-empty">
                <MagnifyingGlass size={34} />
                <h3>没有找到匹配的事项</h3>
                <p>试试其他关键词，或按 Esc 清除搜索查看全部待办。</p>
              </div>
            ) : (
              <div className="sp-cats">
                {visibleSections.map(({ cat, index, items: catItems, forceExpand }) => {
                  const isCollapsed = !forceExpand && !!collapsed[cat.id];
                  const showItems = !isCollapsed || (hasItemSlot && drag.category === cat.id);
                  return (
                    <Fragment key={cat.id}>
                      {drag?.kind === "category" && drag.target === cat.id && groupSlot}
                      <section
                        data-category={cat.id}
                        className={`sp-cat ${
                          draggedCategory?.id === cat.id ? (groupSlot ? "drag-source" : "drag-origin") : ""
                        }`}
                        onClick={() => setFocusedCategoryId(cat.id)}
                      >
                        <div className="sp-cat-header">
                          <button
                            className="sp-icon-btn"
                            aria-label={`${isCollapsed ? "展开" : "收起"}${cat.name}分类`}
                            aria-expanded={!isCollapsed}
                            onClick={e => {
                              e.stopPropagation();
                              void commit({ type: "setCollapsed", id: cat.id, collapsed: !collapsed[cat.id] }, { recordUndo: false });
                            }}
                          >
                            {isCollapsed ? <CaretRight size={15} weight="bold" /> : <CaretDown size={15} weight="bold" />}
                          </button>
                          <span className="sp-cat-code">{String(index + 1).padStart(2, "0")}</span>

                          {renameDraft?.id === cat.id ? (
                            <input
                              autoFocus
                              className="sp-cat-input"
                              aria-label="分类名称"
                              value={renameDraft.draft}
                              onFocus={e => e.currentTarget.select()}
                              onChange={e => setRenameDraft({ ...renameDraft, draft: e.currentTarget.value })}
                              onBlur={() => void commitRenameDraft(renameDraft)}
                              onKeyDown={e => {
                                if (e.key === "Escape") {
                                  e.stopPropagation();
                                  setRenameDraft(null);
                                } else if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                                  e.preventDefault();
                                  void commitRenameDraft(renameDraft);
                                }
                              }}
                            />
                          ) : (
                            <button
                              className="sp-cat-title"
                              aria-label={`重命名${cat.name}`}
                              onClick={() => setRenameDraft({ id: cat.id, initialName: cat.name, draft: cat.name })}
                            >
                              <HighlightText text={cat.name} query={isSearching ? trimmedQuery : ""} />
                            </button>
                          )}

                          <span className="sp-cat-count">{catItems.length}</span>

                          <div className="sp-cat-ops">
                            <button
                              className="sp-cat-add"
                              aria-label={`在${cat.name}新增事项`}
                              onClick={e => {
                                e.stopPropagation();
                                void handleAddItem(cat.id);
                              }}
                            >
                              <Plus size={15} weight="bold" />
                            </button>
                            <button
                              className={`sp-icon-btn ${isSearching ? "" : "sp-grip"}`}
                              aria-label={`分类操作或拖动：${cat.name}`}
                              title={isSearching ? "分类操作" : "点击打开菜单 · 拖动调整分类顺序"}
                              onPointerDown={e => startDrag(e, cat.id, "category")}
                              onPointerMove={moveDrag}
                              onPointerUp={e => void endDrag(e)}
                              onPointerCancel={e => void endDrag(e, true)}
                              onClick={e => {
                                e.stopPropagation();
                                if (suppressGripClickRef.current) {
                                  suppressGripClickRef.current = false;
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuW = 210;
                                const x = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 12));
                                const y = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 170));
                                setCtxMenu(null);
                                setCatMenu(prev => (prev?.categoryId === cat.id ? null : { categoryId: cat.id, x, y }));
                              }}
                            >
                              <DotsNine size={17} />
                            </button>
                          </div>
                        </div>

                        <div className="sp-items" hidden={!showItems}>
                          {(!isCollapsed ? catItems : []).map(item => {
                            const isEditing = editDraft?.id === item.id;
                            return (
                              <Fragment key={item.id}>
                                {hasItemSlot && drag.category === cat.id && drag.target === item.id && itemSlot}
                                <div
                                  data-item={item.id}
                                  className={`sp-item-shell ${
                                    hasItemSlot && drag.id === item.id
                                      ? "drag-source"
                                      : drag?.id === item.id
                                        ? "drag-origin"
                                        : ""
                                  }`}
                                >
                                  <article className={`sp-card ${isEditing ? "editing" : ""}`}>
                                    <button
                                      className="sp-check"
                                      aria-label={`完成并归档：${item.text.split("\n")[0] || "空白事项"}`}
                                      onClick={() => void handleChangeStatus(item.id, "archived")}
                                    >
                                      <Check size={11} weight="bold" />
                                    </button>

                                    {isEditing ? (
                                      <div className="sp-editor-wrap">
                                        <textarea
                                          autoFocus
                                          className="sp-editor"
                                          aria-label="事项正文"
                                          placeholder="写下想做的事，或输入 # 分类名 回车新建分类"
                                          value={editDraft.draft}
                                          onFocus={e => {
                                            const el = e.currentTarget;
                                            grow(el);
                                            const end = el.value.length;
                                            el.setSelectionRange(end, end);
                                          }}
                                          onChange={e => {
                                            setEditDraft({ ...editDraft, draft: e.currentTarget.value });
                                            grow(e.currentTarget);
                                          }}
                                          onBlur={() => void commitEditDraft(editDraft)}
                                          onKeyDown={e => {
                                            if (e.key === "Escape") {
                                              e.preventDefault();
                                              e.stopPropagation();
                                              void cancelEditDraft(editDraft, { restoreFocus: true });
                                              return;
                                            }
                                            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                                              e.preventDefault();
                                              void commitEditDraft(editDraft, { restoreFocus: true });
                                              return;
                                            }
                                            if (
                                              e.altKey &&
                                              !e.ctrlKey &&
                                              !e.metaKey &&
                                              !e.shiftKey &&
                                              e.key === "Enter" &&
                                              !e.nativeEvent.isComposing &&
                                              e.keyCode !== 229
                                            ) {
                                              e.preventDefault();
                                              void commitAndAddNext(editDraft, cat.id);
                                              return;
                                            }
                                            if (
                                              e.key === "Enter" &&
                                              !e.shiftKey &&
                                              !e.ctrlKey &&
                                              !e.metaKey &&
                                              !e.altKey &&
                                              !e.nativeEvent.isComposing &&
                                              e.keyCode !== 229 &&
                                              editDraft.fresh &&
                                              /^# [^\n]+$/.test(editDraft.draft)
                                            ) {
                                              e.preventDefault();
                                              void handleHashCreateCategory(editDraft, cat.id);
                                            }
                                          }}
                                        />
                                        <div className="sp-edit-foot">
                                          <span>Enter 换行 · Ctrl+Enter 保存 · Alt+Enter 存并新建 · Esc 放弃</span>
                                          <div className="sp-edit-btns">
                                            <button
                                              className="sp-btn-mini"
                                              style={{ height: 24 }}
                                              onMouseDown={e => e.preventDefault()}
                                              onClick={() => void cancelEditDraft(editDraft, { restoreFocus: true })}
                                            >
                                              取消
                                            </button>
                                            <button
                                              className="sp-btn-mini"
                                              style={{ height: 24, borderColor: "var(--red)", color: "var(--red)" }}
                                              onMouseDown={e => e.preventDefault()}
                                              onClick={() => void commitEditDraft(editDraft, { restoreFocus: true })}
                                            >
                                              完成
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    ) : (
                                      <div
                                        className="sp-card-body"
                                        tabIndex={0}
                                        aria-label={`编辑事项：${item.text.split("\n")[0] || "空白事项"}`}
                                        onPointerDown={e => {
                                          if (e.button === 0) {
                                            bodyPointerRef.current = { id: item.id, x: e.clientX, y: e.clientY };
                                          }
                                        }}
                                        onClick={e => {
                                          const start = bodyPointerRef.current;
                                          bodyPointerRef.current = null;
                                          if (start && start.id === item.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) {
                                            return;
                                          }
                                          const sel = window.getSelection();
                                          if (sel && !sel.isCollapsed && sel.toString().length > 0) {
                                            return;
                                          }
                                          setFocusedCategoryId(cat.id);
                                          setEditDraft({
                                            id: item.id,
                                            initialText: item.text,
                                            initialCategory: item.category,
                                            initialStatus: item.status,
                                            draft: item.text,
                                            fresh: !!item.fresh,
                                          });
                                        }}
                                        onKeyDown={e => {
                                          if (
                                            (e.key === "ArrowDown" || e.key === "ArrowUp") &&
                                            (e.ctrlKey || e.metaKey) &&
                                            !e.altKey &&
                                            !e.shiftKey
                                          ) {
                                            e.preventDefault();
                                            void handleKeyboardMoveItem(item, e.key === "ArrowUp" ? -1 : 1);
                                            return;
                                          }
                                          if (
                                            (e.key === "ArrowDown" || e.key === "ArrowUp") &&
                                            !e.ctrlKey &&
                                            !e.metaKey &&
                                            !e.altKey &&
                                            !e.shiftKey
                                          ) {
                                            e.preventDefault();
                                            const bodies = Array.from(
                                              rootRef.current?.querySelectorAll<HTMLElement>(".sp-sheet [data-item] .sp-card-body") ?? [],
                                            );
                                            const idx = bodies.indexOf(e.currentTarget);
                                            if (idx < 0) return;
                                            const nextEl = bodies[e.key === "ArrowDown" ? idx + 1 : idx - 1];
                                            if (nextEl) {
                                              nextEl.focus();
                                              nextEl.scrollIntoView({ block: "nearest" });
                                              const nextCatId = nextEl.closest<HTMLElement>("[data-category]")?.dataset.category;
                                              if (nextCatId) setFocusedCategoryId(nextCatId);
                                            }
                                            return;
                                          }
                                          if (e.key === "Enter") {
                                            e.preventDefault();
                                            setFocusedCategoryId(cat.id);
                                            setEditDraft({
                                              id: item.id,
                                              initialText: item.text,
                                              initialCategory: item.category,
                                              initialStatus: item.status,
                                              draft: item.text,
                                              fresh: !!item.fresh,
                                            });
                                          }
                                        }}
                                      >
                                        <TextBody text={item.text} query={isSearching ? trimmedQuery : ""} />
                                      </div>
                                    )}

                                    {!isEditing && (
                                      <div className="sp-card-actions">
                                        <button
                                          className={`sp-icon-btn ${isSearching ? "" : "sp-grip"}`}
                                          aria-label={`事项操作或拖动：${item.text.split("\n")[0] || "空白事项"}`}
                                          title={isSearching ? "事项操作" : "点击打开菜单 · 拖动调整顺序"}
                                          onPointerDown={e => startDrag(e, item.id, "item")}
                                          onPointerMove={moveDrag}
                                          onPointerUp={e => void endDrag(e)}
                                          onPointerCancel={e => void endDrag(e, true)}
                                          onClick={e => {
                                            e.stopPropagation();
                                            if (suppressGripClickRef.current) {
                                              suppressGripClickRef.current = false;
                                              return;
                                            }
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const menuW = 210;
                                            const menuH = 200;
                                            const x = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 12));
                                            const y = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - menuH - 12));
                                            setCatMenu(null);
                                            setCtxMenu(prev => (prev?.itemId === item.id ? null : { itemId: item.id, x, y }));
                                          }}
                                        >
                                          <DotsNine size={17} />
                                        </button>
                                      </div>
                                    )}
                                  </article>
                                </div>
                              </Fragment>
                            );
                          })}
                          {hasItemSlot && drag.category === cat.id && !drag.target && itemSlot}
                          {!isCollapsed && !isSearching && (
                            catItems.length === 0 ? (
                              <button
                                type="button"
                                className="sp-cat-empty-add"
                                onClick={e => {
                                  e.stopPropagation();
                                  void handleAddItem(cat.id);
                                }}
                              >
                                <Plus size={14} weight="bold" />
                                暂无事项，点击写下第一条…
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="sp-cat-tail-add"
                                onClick={e => {
                                  e.stopPropagation();
                                  void handleAddItem(cat.id);
                                }}
                              >
                                <Plus size={13} weight="bold" />
                                添加事项
                              </button>
                            )
                          )}
                        </div>
                      </section>
                    </Fragment>
                  );
                })}
                {drag?.kind === "category" && !drag.target && groupSlot}
              </div>
            )}
          </div>
        ) : (
          /* 归档与回收站主区视图 */
          <div className="sp-sheet">
            <div className="sp-sheet-head">
              <h2>
                记录管理 <span className="sp-badge blue">{archivedCount + trashCount}</span>
              </h2>
              <div className="sp-sheet-right">
                <button className="sp-btn" onClick={() => setPage("home")}>
                  ← 返回全部待办
                </button>
              </div>
            </div>

            <div className="sp-record-bar">
              <div className="sp-record-tabs" role="tablist">
                <button role="tab" aria-selected={recordTab === "archived"} onClick={() => setRecordTab("archived")}>
                  归档 · {archivedCount}
                </button>
                <button role="tab" aria-selected={recordTab === "trash"} onClick={() => setRecordTab("trash")}>
                  回收站 · {trashCount}
                </button>
              </div>
              {recordTab === "trash" && trashCount > 0 && (
                <button
                  className={`sp-btn ${confirmEmptyTrash ? "red" : ""}`}
                  onClick={() => {
                    if (!confirmEmptyTrash) {
                      setConfirmEmptyTrash(true);
                      return;
                    }
                    void handleEmptyTrash();
                  }}
                >
                  <Trash size={15} />
                  {confirmEmptyTrash ? `确认清空（${trashCount} 条）` : "清空回收站"}
                </button>
              )}
            </div>

            <div className="sp-items">
              {items.filter(i => i.status === recordTab).map(item => (
                <article key={item.id} className="sp-rec-card">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span className="sp-rec-tag">{categories.find(c => c.id === item.category)?.name ?? "未分类"}</span>
                    <div className="sp-card-body">
                      <TextBody text={item.text} query="" />
                    </div>
                  </div>
                  <div className="sp-rec-actions">
                    <button className="sp-btn" onClick={() => void handleChangeStatus(item.id, "active")}>
                      <ArrowUUpLeft size={15} />
                      {recordTab === "trash" ? "恢复到原分类" : "恢复为待办"}
                    </button>
                    {recordTab === "trash" && (
                      <button
                        className="sp-btn-mini danger"
                        onClick={() => void handleRemoveTrashItem(item.id)}
                      >
                        <Trash size={14} />
                        彻底删除
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {!items.some(i => i.status === recordTab) && (
                <div className="sp-empty">
                  {recordTab === "archived" ? <Archive size={36} /> : <Trash size={36} />}
                  <h3>{recordTab === "archived" ? "还没有归档事项" : "回收站是空的"}</h3>
                  <p>{recordTab === "archived" ? "勾选完成一件事后，它会出现在这里。" : "删除的事项会保留在这里，随时可以恢复。"}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* 拖拽跟随预览 */}
      {drag?.preview && draggedItem && (
        <article
          ref={previewRef}
          className="sp-card sp-drag-preview"
          aria-hidden="true"
          style={{
            width: drag.preview.width,
            height: drag.preview.height,
            transform: previewTransform(drag.preview),
          }}
        >
          <span className="sp-check" />
          <div className="sp-card-body">
            <TextBody text={draggedItem.text} query="" />
          </div>
        </article>
      )}

      {drag?.preview && draggedCategory && (() => {
        const previewItems = collapsed[drag.id]
          ? []
          : items.filter(i => i.category === drag.id && i.status === "active");
        const catIdx = categories.findIndex(c => c.id === drag.id);
        return (
          <section
            ref={previewRef}
            className={`sp-cat sp-drag-preview sp-cat-preview ${previewItems.length === 0 ? "empty" : ""}`}
            aria-hidden="true"
            style={{
              width: drag.preview.width,
              height: drag.preview.height,
              transform: previewTransform(drag.preview),
            }}
          >
            <div className="sp-cat-header">
              <span className="sp-icon-btn">
                {collapsed[drag.id] ? <CaretRight size={15} weight="bold" /> : <CaretDown size={15} weight="bold" />}
              </span>
              <span className="sp-cat-code">{String(catIdx + 1).padStart(2, "0")}</span>
              <span className="sp-cat-title">{draggedCategory.name}</span>
              <span className="sp-cat-count">{previewItems.length}</span>
              <span className="sp-icon-btn"><DotsNine size={17} /></span>
            </div>
            {previewItems.length > 0 && (
              <div className="sp-items">
                {previewItems.map(i => (
                  <article key={i.id} className="sp-card">
                    <span className="sp-check" />
                    <div className="sp-card-body">
                      <TextBody text={i.text} query="" />
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* 分类九点菜单 */}
      {catMenu && activeCatMenu && (
        <>
          <div className="sp-ctx-backdrop" onClick={() => setCatMenu(null)} onContextMenu={e => { e.preventDefault(); setCatMenu(null); }} />
          <div className="sp-ctx-menu" role="menu" aria-label={`分类操作菜单：${activeCatMenu.name}`} style={{ left: catMenu.x, top: catMenu.y }}>
            <button
              role="menuitem"
              onClick={async () => {
                const ok = await writeClipboard(serializeCategory(activeCatMenu, items));
                setCatMenu(null);
                showToast(ok ? `已复制「${activeCatMenu.name}」为 Markdown` : "复制失败");
              }}
            >
              <Copy size={15} />
              复制本类为文本
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setCatMenu(null);
                setRenameDraft({ id: activeCatMenu.id, initialName: activeCatMenu.name, draft: activeCatMenu.name });
              }}
            >
              <FolderSimple size={15} />
              重命名分类
            </button>
            <hr />
            {(() => {
              const catItemCount = items.filter(i => i.category === activeCatMenu.id).length;
              return (
                <button
                  role="menuitem"
                  className={`danger ${catMenu.confirmDelete ? "confirming" : ""}`}
                  disabled={categories.length <= 1}
                  title={categories.length <= 1 ? "至少保留一个分类" : undefined}
                  onClick={() => {
                    if (catItemCount > 0 && !catMenu.confirmDelete) {
                      setCatMenu({ ...catMenu, confirmDelete: true });
                      return;
                    }
                    void handleDeleteCategory(activeCatMenu);
                  }}
                >
                  <Trash size={15} />
                  {catMenu.confirmDelete ? `确认删除（含 ${catItemCount} 条）` : "删除分类"}
                </button>
              );
            })()}
          </div>
        </>
      )}

      {/* 事项九点菜单 */}
      {ctxMenu && ctxItem && (
        <>
          <div className="sp-ctx-backdrop" onClick={() => setCtxMenu(null)} onContextMenu={e => { e.preventDefault(); setCtxMenu(null); }} />
          <div className="sp-ctx-menu" role="menu" aria-label="事项操作菜单" style={{ left: ctxMenu.x, top: ctxMenu.y }}>
            <button role="menuitem" onClick={() => void handleChangeStatus(ctxItem.id, "archived")}>
              <Check size={15} />
              完成并归档
            </button>
            <button
              role="menuitem"
              onClick={async () => {
                const ok = await writeClipboard(serializeItem(ctxItem));
                setCtxMenu(null);
                showToast(ok ? "已复制整条为 Markdown" : "复制失败");
              }}
            >
              <Copy size={15} />
              复制整条为文本
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setMoveItemId(ctxItem.id);
                setCtxMenu(null);
              }}
            >
              <FolderSimple size={15} />
              移动到分类…
            </button>
            <hr />
            <button role="menuitem" className="danger" onClick={() => void handleChangeStatus(ctxItem.id, "trash")}>
              <Trash size={15} />
              移入回收站
            </button>
          </div>
        </>
      )}

      {/* 弹窗组 */}
      <PasteImportModal
        open={pasteModal.open}
        initialText={pasteModal.initialText}
        notebook={notebook}
        focusedCategoryId={focusedCategoryId}
        onClose={() => setPasteModal({ open: false, initialText: "" })}
        onConfirm={executeImport}
      />

      <MoveCategoryModal
        open={!!movingItem}
        itemTitle={movingItem?.text.split("\n")[0] ?? ""}
        currentCategoryId={movingItem?.category ?? ""}
        categories={categories}
        onClose={() => setMoveItemId(null)}
        onSelect={async catId => {
          if (!movingItem) return;
          setMoveItemId(null);
          if (movingItem.category === catId) return;
          const res = await commit({ type: "moveItem", id: movingItem.id, category: catId });
          if (res.ok) {
            const catName = categories.find(c => c.id === catId)?.name ?? "";
            showToast(`已移到「${catName}」`, res.undoId);
          } else {
            showToast(res.conflict);
          }
        }}
      />

      <BackupModal
        open={backupOpen}
        notebook={notebook}
        onClose={() => setBackupOpen(false)}
        onRestoreJson={async (data: Notebook) => {
          const res = await replaceNotebook(data);
          showToast(res.ok ? "已从 JSON 备份恢复全部记录" : res.conflict);
        }}
        onImportMarkdown={mdText => {
          setBackupOpen(false);
          setPasteModal({ open: true, initialText: mdText });
        }}
      />

      <SettingsModal
        open={settingsOpen}
        fontScale={fontScale}
        onChangeFontScale={updateFontScale}
        onClose={() => setSettingsOpen(false)}
      />

      {/* 底部撤销 Toast */}
      {toast && (
        <div className="sp-toast" role="status">
          <span>{toast.message}</span>
          {toast.undoId !== null && (
            <button className="sp-toast-undo" onClick={() => void handleUndo(toast.undoId!)}>
              撤销 (Ctrl+Z)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
