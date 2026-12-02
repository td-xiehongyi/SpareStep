import { useEffect, useMemo, useRef, useState } from "react";
import { X, Check, UploadSimple, DownloadSimple, FileText } from "@phosphor-icons/react";
import { exportNotebookJson, parseNotebookJson, type Category, type Notebook } from "./notebookOps";
import { parseTransferText, planImport, serializeNotebook, type ImportChoices } from "./transfer";

type TargetChoice = { kind: "existing"; id: string } | { kind: "new" };

export function PasteImportModal({
  open,
  initialText,
  notebook,
  focusedCategoryId,
  onClose,
  onConfirm,
}: {
  open: boolean;
  initialText: string;
  notebook: Notebook;
  focusedCategoryId: string | null;
  onClose: () => void;
  onConfirm: (text: string, choices: ImportChoices) => Promise<void>;
}) {
  const [text, setText] = useState(initialText);
  const [choices, setChoices] = useState<Map<number, TargetChoice>>(new Map());
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setText(initialText);
    setChoices(new Map());
    setErr("");
    requestAnimationFrame(() => areaRef.current?.focus());
  }, [open, initialText]);

  const plan = useMemo(() => {
    const blocks = parseTransferText(text);
    return planImport(notebook, blocks, focusedCategoryId);
  }, [text, notebook, focusedCategoryId]);

  const totalItems = useMemo(() => plan.groups.reduce((s, g) => s + g.count, 0), [plan]);
  const unresolvedCount = useMemo(
    () => plan.groups.filter((g, idx) => g.target.kind === "ambiguous" && !choices.has(idx)).length,
    [plan, choices],
  );

  if (!open) return null;

  const setChoice = (idx: number, val: string) => {
    setChoices(prev => {
      const next = new Map(prev);
      if (!val) next.delete(idx);
      else if (val === "__NEW__") next.set(idx, { kind: "new" });
      else next.set(idx, { kind: "existing", id: val });
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!plan.groups.length || unresolvedCount > 0) return;
    setSubmitting(true);
    setErr("");
    try {
      await onConfirm(text, choices);
    } catch (e) {
      setErr(String(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sp-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sp-modal" role="dialog" aria-modal="true" aria-label="跨端粘贴导入">
        <div className="sp-modal-head">
          <h3>跨端粘贴导入</h3>
          <button className="sp-icon-btn" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="sp-modal-desc">
          将手机或其他设备复制的分类与事项粘贴到下方；若存在唯一同名分类，将自动合并追加到该分类末尾。
        </p>
        <textarea
          ref={areaRef}
          aria-label="粘贴导入内容"
          placeholder={"# 课程\n- 复习第一章\n  把三个例题写在笔记里\n- 查课表"}
          value={text}
          onChange={e => { setText(e.currentTarget.value); setChoices(new Map()); setErr(""); }}
        />

        <div className="sp-preview-box" aria-live="polite">
          {!plan.groups.length ? (
            <span className="sp-preview-title">{plan.message || "等待输入或粘贴内容"}</span>
          ) : (
            <>
              <span className="sp-preview-title">
                PREVIEW · 共解析 {plan.groups.length} 个分组、{totalItems} 条事项
              </span>
              {plan.groups.map((g, idx) => {
                const chosen = choices.get(idx);
                const resolved = chosen ?? g.target;
                if (g.target.kind === "ambiguous") {
                  const selectedValue = !chosen ? "" : chosen.kind === "new" ? "__NEW__" : chosen.id;
                  return (
                    <div key={idx} className="sp-preview-row">
                      <span>同名分类「{g.targetName}」（{g.count} 条）存在多个匹配：</span>
                      <select
                        className="sp-select"
                        aria-label={`选择「${g.targetName}」的导入目标`}
                        value={selectedValue}
                        onChange={e => setChoice(idx, e.currentTarget.value)}
                      >
                        <option value="">请选择目标分类…</option>
                        {g.target.ids.map((cid, i) => {
                          const cat = notebook.categories.find(c => c.id === cid);
                          return (
                            <option key={cid} value={cid}>
                              合并到第 {i + 1} 个「{cat?.name ?? cid}」({cid.slice(0, 4)})
                            </option>
                          );
                        })}
                        <option value="__NEW__">新建独立分类「{g.targetName}」</option>
                      </select>
                    </div>
                  );
                }
                return (
                  <div key={idx} className="sp-preview-row">
                    <span>
                      {resolved.kind === "existing"
                        ? `• 合并到已有分类「${g.targetName}」末尾：+${g.count} 条`
                        : `• 新建分类「${g.targetName}」：+${g.count} 条`}
                    </span>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {err && <div className="sp-error-inline" role="alert">{err}</div>}

        <div className="sp-modal-foot">
          <button className="sp-btn" onClick={onClose}>取消</button>
          <button
            className="sp-btn red"
            disabled={submitting || !plan.groups.length || unresolvedCount > 0}
            onClick={handleConfirm}
          >
            {unresolvedCount > 0 ? `请先指定 ${unresolvedCount} 处同名目标` : `确认导入 (${totalItems} 条)`}
          </button>
        </div>
      </div>
    </div>
  );
}

export function MoveCategoryModal({
  open,
  itemTitle,
  currentCategoryId,
  categories,
  onClose,
  onSelect,
}: {
  open: boolean;
  itemTitle: string;
  currentCategoryId: string;
  categories: Category[];
  onClose: () => void;
  onSelect: (categoryId: string) => void;
}) {
  if (!open) return null;
  return (
    <div className="sp-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sp-modal" role="dialog" aria-modal="true" aria-label="移动到分类">
        <div className="sp-modal-head">
          <h3>移动到分类</h3>
          <button className="sp-icon-btn" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="sp-modal-desc">将「{itemTitle || "空白事项"}」移动到：</p>
        <div className="sp-modal-list">
          {categories.map((c, idx) => (
            <button
              key={c.id}
              className="sp-choice-row"
              aria-pressed={c.id === currentCategoryId}
              onClick={() => onSelect(c.id)}
            >
              <span>{String(idx + 1).padStart(2, "0")} · {c.name}</span>
              {c.id === currentCategoryId && <Check size={16} />}
            </button>
          ))}
        </div>
        <div className="sp-modal-foot">
          <button className="sp-btn" onClick={onClose}>取消</button>
        </div>
      </div>
    </div>
  );
}

export function BackupModal({
  open,
  notebook,
  onClose,
  onRestoreJson,
  onImportMarkdown,
}: {
  open: boolean;
  notebook: Notebook;
  onClose: () => void;
  onRestoreJson: (data: Notebook) => Promise<void>;
  onImportMarkdown: (text: string) => void;
}) {
  const [pendingJson, setPendingJson] = useState<Notebook | null>(null);
  const [err, setErr] = useState("");
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const mdInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPendingJson(null);
      setErr("");
    }
  }, [open]);

  if (!open) return null;

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stamp = new Date().toISOString().slice(0, 10);

  const handleJsonFile = async (file: File | undefined) => {
    if (!file) return;
    setErr("");
    try {
      const parsed = parseNotebookJson(await file.text());
      setPendingJson(parsed);
    } catch (e) {
      setPendingJson(null);
      setErr("JSON 备份校验失败：" + String(e));
    }
  };

  const handleMdFile = async (file: File | undefined) => {
    if (!file) return;
    setErr("");
    try {
      const content = await file.text();
      onImportMarkdown(content);
    } catch (e) {
      setErr("读取 Markdown 文件失败：" + String(e));
    }
  };

  return (
    <div className="sp-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sp-modal" role="dialog" aria-modal="true" aria-label="本地备份与文件导入导出">
        <div className="sp-modal-head">
          <h3>本地备份与导入导出</h3>
          <button className="sp-icon-btn" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="sp-modal-desc">
          JSON 备份包含全部待办、归档、回收站与折叠态（导入时覆盖恢复）；Markdown 文件仅含待办事项（导入时走同名合并预览）。
        </p>

        <div className="sp-modal-list">
          <button
            className="sp-choice-row"
            onClick={() => downloadFile(exportNotebookJson(notebook), `sparestep-backup-${stamp}.json`, "application/json")}
          >
            <span>导出全量备份 (.json)</span>
            <DownloadSimple size={18} />
          </button>
          <button
            className="sp-choice-row"
            onClick={() => downloadFile(serializeNotebook(notebook), `sparestep-notes-${stamp}.md`, "text/markdown;charset=utf-8")}
          >
            <span>导出全部待办 (.md)</span>
            <FileText size={18} />
          </button>
          <button className="sp-choice-row" onClick={() => mdInputRef.current?.click()}>
            <span>导入 Markdown 文件 (.md · 增量合并)</span>
            <UploadSimple size={18} />
          </button>
          <button className="sp-choice-row" onClick={() => jsonInputRef.current?.click()}>
            <span>从 JSON 备份恢复 (.json · 覆盖当前数据)</span>
            <UploadSimple size={18} />
          </button>
        </div>

        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={e => { void handleJsonFile(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }}
        />
        <input
          ref={mdInputRef}
          type="file"
          accept=".md,.txt,text/markdown,text/plain"
          hidden
          onChange={e => { void handleMdFile(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }}
        />

        {pendingJson && (
          <div className="sp-preview-box">
            <span className="sp-preview-title">二次确认 · 即将覆盖当前全部数据</span>
            <span>
              备份包含 {pendingJson.categories.length} 个分类、{pendingJson.items.length} 条记录（含归档与回收站）。确认后将替换本机当前数据。
            </span>
            <div className="sp-modal-foot" style={{ marginTop: 6 }}>
              <button className="sp-btn" onClick={() => setPendingJson(null)}>取消覆盖</button>
              <button
                className="sp-btn red"
                onClick={async () => {
                  await onRestoreJson(pendingJson);
                  setPendingJson(null);
                  onClose();
                }}
              >
                确认覆盖恢复
              </button>
            </div>
          </div>
        )}

        {err && <div className="sp-error-inline" role="alert">{err}</div>}

        <div className="sp-modal-foot">
          <button className="sp-btn" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}

const FONT_PRESETS = [
  { label: "小", value: 0.9 },
  { label: "标准", value: 1 },
  { label: "偏大", value: 1.15 },
  { label: "大", value: 1.3 },
];

export function SettingsModal({
  open,
  fontScale,
  onChangeFontScale,
  onClose,
}: {
  open: boolean;
  fontScale: number;
  onChangeFontScale: (scale: number) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  const pct = Math.round(fontScale * 100);
  return (
    <div className="sp-modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sp-modal" role="dialog" aria-modal="true" aria-label="设置">
        <div className="sp-modal-head">
          <h3>设置</h3>
          <button className="sp-icon-btn" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="sp-modal-desc">调整页面显示偏好，设置会自动保存在本机浏览器中。</p>

        <div className="sp-setting-block">
          <div className="sp-setting-head">
            <span className="sp-setting-label">页面字体大小</span>
            <span className="sp-badge blue">{pct}%</span>
          </div>

          <div className="sp-preset-row">
            {FONT_PRESETS.map(p => (
              <button
                key={p.label}
                className="sp-preset-btn"
                aria-pressed={Math.abs(fontScale - p.value) < 0.01}
                onClick={() => onChangeFontScale(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="sp-range-row">
            <span>85%</span>
            <input
              type="range"
              className="sp-range"
              aria-label="字体大小滑块"
              min={85}
              max={140}
              step={5}
              value={pct}
              onChange={e => onChangeFontScale(Number(e.currentTarget.value) / 100)}
            />
            <span>140%</span>
          </div>

          <div className="sp-font-sample">
            <strong>复习第一章（字号预览）</strong>
            <span>把三个例题写在笔记里，对比课后习题第二题的推导步骤。</span>
          </div>
        </div>

        <div className="sp-modal-foot">
          <button className="sp-btn" disabled={pct === 100} onClick={() => onChangeFontScale(1)}>
            恢复默认
          </button>
          <button className="sp-btn solid" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
