import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const address = process.env.SPARESTEP_URL || "http://127.0.0.1:4186/";
const browser = await chromium.launch({ channel: process.env.SPARESTEP_BROWSER || "msedge" });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ["clipboard-read", "clipboard-write"],
});
const errors = [];
context.on("page", p => p.on("pageerror", e => errors.push(e.message)));

const page = await context.newPage();

const btn = (p, name) => p.getByRole("button", { name, exact: true });
const group = (p, name) => p.locator("[data-category]").filter({ has: btn(p, "重命名" + name) });
const bodies = (p, name) => group(p, name).locator(".sp-card-body").allTextContents();

async function addItem(p, catName, value) {
  await btn(p, "在" + catName + "新增事项").click();
  const editor = p.getByRole("textbox", { name: "事项正文" });
  await editor.waitFor();
  await editor.fill(value);
  await editor.press("Control+Enter");
  await editor.waitFor({ state: "hidden" });
}

async function renameCat(p, from, to) {
  await btn(p, "重命名" + from).click();
  const input = p.getByRole("textbox", { name: "分类名称" });
  await input.fill(to);
  await input.press("Enter");
  await input.waitFor({ state: "hidden" });
}

async function dragByHandle(p, handle, target, offset = 4) {
  const a = await handle.boundingBox();
  const b = await target.boundingBox();
  assert(a && b, "missing drag bounding box");
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + offset, { steps: 12 });
  await p.locator(".sp-slot").first().waitFor({ timeout: 3000 });
  await p.mouse.up();
  await p.locator(".sp-drag-preview").waitFor({ state: "hidden" });
  await p.locator(".sp-toast", { hasText: "顺序已调整" }).waitFor();
}

try {
  await page.goto(address);
  await page.getByRole("heading", { name: /SpareStep/ }).waitFor();
  assert.equal(await page.locator(".sp-brand h1").textContent(), "SpareStep");
  assert.equal(await page.locator(".sp-ver").count(), 0);

  // D2-01: 编辑、划选不误进编辑、Esc 放弃、Ctrl+Enter 不误建类、无修饰 Enter 建类
  await renameCat(page, "短期", "课程");
  await renameCat(page, "长期", "生活");

  const complexText = "复习第一章\n\n- 子项保留\n# 小标题保留";
  await addItem(page, "课程", complexText);
  await addItem(page, "课程", "查课表");
  await addItem(page, "生活", "买菜");

  // 鼠标划选文字保持浏览态
  const firstCardBody = group(page, "课程").locator(".sp-card-body").first();
  const box = await firstCardBody.boundingBox();
  await page.mouse.move(box.x + 8, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 85, box.y + 10, { steps: 6 });
  await page.mouse.up();
  assert.equal(await page.getByRole("textbox", { name: "事项正文" }).count(), 0);
  const selected = await page.evaluate(() => window.getSelection()?.toString() || "");
  assert(selected.length > 0, "selection should be preserved");

  // 普通单击进入编辑：光标自动落在内容末尾，并测试 Esc 放弃还原
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await firstCardBody.click({ position: { x: 12, y: 12 } });
  const ed = page.getByRole("textbox", { name: "事项正文" });
  const caret = await ed.evaluate(el => ({ start: el.selectionStart, end: el.selectionEnd, len: el.value.length }));
  assert.deepEqual(caret, { start: complexText.length, end: complexText.length, len: complexText.length });
  await ed.fill("临时改动将被放弃");
  await ed.press("Escape");
  await ed.waitFor({ state: "hidden" });
  assert.equal((await bodies(page, "课程"))[0], complexText);

  // 新空块输入 # 考试 + 无修饰 Enter 创建分类
  await btn(page, "在课程新增事项").click();
  await ed.fill("# 考试");
  await ed.press("Enter");
  await btn(page, "在考试新增事项").waitFor();
  console.log("PASS D2-01 selection, inline edit, Esc discard, # category creation");

  // D2-02 & D2-07: 双标签页并发 + 精准撤销保留他页新增
  const pageB = await context.newPage();
  await pageB.goto(address);
  await pageB.getByRole("heading", { name: /SpareStep/ }).waitFor();

  // A 勾选归档「查课表」
  await btn(page, "完成并归档：查课表").click();
  await page.locator(".sp-toast", { hasText: "已完成「查课表」" }).waitFor();
  assert.equal((await bodies(page, "课程")).includes("查课表"), false);

  // B 同时在「生活」新增「去操场」
  await addItem(pageB, "生活", "去操场");

  // A 点撤销（仅还原「查课表」，保留 B 新增的「去操场」）
  await page.locator(".sp-toast-undo").click();
  await page.locator(".sp-toast", { hasText: "已撤销上一步操作" }).waitFor();
  assert.deepEqual(await bodies(page, "课程"), [complexText, "查课表"]);
  assert.deepEqual(await bodies(page, "生活"), ["买菜", "去操场"]);
  await pageB.close();
  console.log("PASS D2-02 & D2-07 cross-tab concurrent edit + targeted undo");

  // D2-03: 桌面拖拽与搜索隔离
  await dragByHandle(page, btn(page, "事项操作或拖动：查课表"), group(page, "课程").locator(".sp-card-body").first(), 4);
  assert.deepEqual(await bodies(page, "课程"), ["查课表", complexText]);

  // 搜索态（Ctrl+K）禁用拖拽柄，Esc 恢复
  await page.keyboard.press("Control+k");
  const searchBox = page.getByRole("textbox", { name: "搜索事项" });
  await searchBox.fill("小标题");
  assert.equal(await page.locator(".sp-grip").count(), 0);
  assert.equal(await page.locator(".sp-card").count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await searchBox.inputValue(), "");
  assert((await page.locator(".sp-grip").count()) > 0);
  console.log("PASS D2-03 & D2-06 desktop drag, Ctrl+K search isolation and Esc restore");

  // D2-04 & D2-05: 无损复制本类（从九点菜单触发）+ 跨端粘贴同名合并追加 + 弹窗粘贴
  await btn(page, "分类操作或拖动：课程").click();
  await page.getByRole("menuitem", { name: "复制本类为文本" }).click();
  await page.locator(".sp-toast", { hasText: "已复制「课程」" }).waitFor();
  const copiedMd = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  assert(copiedMd.startsWith("# 课程\n- 查课表\n"), "unexpected copied markdown: " + JSON.stringify(copiedMd));

  // 通过弹窗粘贴导入：同名「课程」合并追加 + 新建「阅读」
  await btn(page, "粘贴导入 Ctrl V").click();
  const pasteArea = page.getByRole("textbox", { name: "粘贴导入内容" });
  await pasteArea.fill("# 课程\n- 预习第四章\n  重点看例题\n\n# 阅读\n- 看设计心理学");
  await page.getByRole("button", { name: /确认导入/ }).click();
  await page.waitForTimeout(200);
  assert.deepEqual(await bodies(page, "课程"), ["查课表", complexText, "预习第四章\n重点看例题"]);
  assert.deepEqual(await bodies(page, "阅读"), ["看设计心理学"]);

  // 撤销批量导入后完整还原
  await page.locator(".sp-toast-undo").click();
  await page.waitForTimeout(200);
  assert.deepEqual(await bodies(page, "课程"), ["查课表", complexText]);
  assert.equal(await btn(page, "重命名阅读").count(), 0);

  // 空闲浏览态全局 paste 事件导入（单条无损往返）
  await page.evaluate(md => {
    const dt = new DataTransfer();
    dt.setData("text/plain", md);
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, cancelable: true }));
  }, "# 课程\n-   首行两空格\n  \n  - 内嵌列表\n  # 内嵌标题");
  await page.waitForTimeout(200);
  assert.equal((await bodies(page, "课程")).at(-1), "  首行两空格\n\n- 内嵌列表\n# 内嵌标题");
  console.log("PASS D2-04 & D2-05 lossless Markdown copy/paste, same-name merge and undo");

  // 归档与回收站恢复 + 刷新持久化（通过九点菜单移入回收站）
  await btn(page, "事项操作或拖动：查课表").click();
  await page.getByRole("menuitem", { name: "移入回收站" }).click();
  await page.locator(".sp-toast", { hasText: "已移入回收站" }).waitFor();
  await page.getByRole("button", { name: /回收站/ }).click();
  await btn(page, "恢复到原分类").click();
  await page.getByRole("button", { name: /返回全部待办/ }).click();
  assert((await bodies(page, "课程")).includes("查课表"));
  await page.reload();
  assert((await bodies(page, "课程")).includes("查课表"));

  // 设置界面：调节页面字体大小并刷新保留
  await page.locator(".sp-sidebar").getByRole("button", { name: "设置" }).click();
  await page.getByRole("button", { name: "大", exact: true }).click();
  assert.equal(await page.locator(".sp-app").evaluate(el => getComputedStyle(el).getPropertyValue("--font-scale").trim()), "1.3");
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await page.reload();
  assert.equal(await page.locator(".sp-app").evaluate(el => getComputedStyle(el).getPropertyValue("--font-scale").trim()), "1.3");

  // 分类九点菜单删除分类（非空分类二次确认，连同下属事项块）及撤销恢复
  await addItem(page, "考试", "准备准考证");
  await btn(page, "分类操作或拖动：考试").click();
  await page.getByRole("menuitem", { name: "删除分类" }).click();
  await page.getByRole("menuitem", { name: "确认删除（含 1 条）" }).click();
  await page.locator(".sp-toast", { hasText: "已删除分类「考试」及 1 条事项" }).waitFor();
  assert.equal(await btn(page, "重命名考试").count(), 0);
  await page.locator(".sp-toast-undo").click();
  await page.locator(".sp-toast", { hasText: "已撤销上一步操作" }).waitFor();
  assert.deepEqual(await bodies(page, "考试"), ["准备准考证"]);

  // 录入流畅度三件套：新建分类全选默认名 + 空分类点击新建 + Alt+Enter 存并新建 + 底部添加
  await btn(page, "+ 新建分类").click();
  const catInput = page.getByRole("textbox", { name: "分类名称" });
  const catSel = await catInput.evaluate(el => ({ start: el.selectionStart, end: el.selectionEnd, len: el.value.length }));
  assert.deepEqual(catSel, { start: 0, end: 3, len: 3 });
  await catInput.pressSequentially("速记");
  await catInput.press("Enter");
  await catInput.waitFor({ state: "hidden" });

  await group(page, "速记").getByRole("button", { name: /暂无事项/ }).click();
  await ed.waitFor();
  await ed.fill("第一条速记");
  await ed.press("Alt+Enter");
  await page.waitForTimeout(100);
  assert.equal(await ed.inputValue(), "");
  await ed.fill("第二条速记");
  await ed.press("Control+Enter");
  await ed.waitFor({ state: "hidden" });
  assert.deepEqual(await bodies(page, "速记"), ["第一条速记", "第二条速记"]);
  await group(page, "速记").getByRole("button", { name: "添加事项" }).click();
  await ed.waitFor();
  await ed.fill("第三条速记");
  await ed.press("Control+Enter");
  await ed.waitFor({ state: "hidden" });
  assert.deepEqual(await bodies(page, "速记"), ["第一条速记", "第二条速记", "第三条速记"]);

  // 退出编辑后保留卡片焦点 + 浏览态 ↑ / ↓ 选块 + Enter 开编（光标落末尾）
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "第三条速记");
  await page.keyboard.press("ArrowUp");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "第二条速记");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "第三条速记");
  await page.keyboard.press("Enter");
  await ed.waitFor();
  const navCaret = await ed.evaluate(el => ({ start: el.selectionStart, end: el.selectionEnd, len: el.value.length }));
  assert.deepEqual(navCaret, { start: 5, end: 5, len: 5 });
  await ed.press("Escape");
  await ed.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "第三条速记");

  // 聚焦卡片上按 Ctrl+↑ / Ctrl+↓ 调整排序，且保持焦点跟随
  await page.keyboard.press("Control+ArrowUp");
  await page.waitForTimeout(100);
  assert.deepEqual(await bodies(page, "速记"), ["第一条速记", "第三条速记", "第二条速记"]);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "第三条速记");
  await page.keyboard.press("Control+ArrowDown");
  await page.waitForTimeout(100);
  assert.deepEqual(await bodies(page, "速记"), ["第一条速记", "第二条速记", "第三条速记"]);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "第三条速记");

  // 长列表连续排序：能滚动时居中，两端只滚到自然边界。
  const longList = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  await longList.goto(address);
  for (let i = 0; i < 22; i++) await addItem(longList, "短期", `排序 ${i}`);
  const cards = group(longList, "短期").locator(".sp-card-body");
  const moving = cards.filter({ hasText: /^排序 11$/ });
  await moving.focus();
  let index = (await cards.allTextContents()).indexOf("排序 11");
  for (const dir of [-1, 1]) {
    while (index + dir >= 0 && index + dir < 22) {
      index += dir;
      await longList.keyboard.press(dir < 0 ? "Control+ArrowUp" : "Control+ArrowDown");
      await cards.nth(index).filter({ hasText: /^排序 11$/ }).waitFor();
      const distance = await moving.evaluate(el => {
        if (document.activeElement !== el) return Infinity;
        const pane = el.closest(".sp-main");
        const rect = el.getBoundingClientRect();
        const offset = rect.top + rect.height / 2 - pane.getBoundingClientRect().top - pane.clientHeight / 2;
        return Math.min(pane.scrollHeight - pane.clientHeight, Math.max(0, pane.scrollTop + offset)) - pane.scrollTop;
      });
      assert(Math.abs(distance) <= 2, `第 ${index + 1} 项未居中或失焦：${distance}`);
    }
  }
  await longList.close();

  // 回收站单条彻底删除与清空回收站（二次确认）
  await btn(page, "事项操作或拖动：第一条速记").click();
  await page.getByRole("menuitem", { name: "移入回收站" }).click();
  await btn(page, "事项操作或拖动：第二条速记").click();
  await page.getByRole("menuitem", { name: "移入回收站" }).click();
  await page.getByRole("button", { name: /回收站/ }).click();
  await page.getByRole("button", { name: "彻底删除" }).first().click();
  await page.locator(".sp-toast", { hasText: "已彻底删除该事项" }).waitFor();
  await btn(page, "清空回收站").click();
  await btn(page, "确认清空（1 条）").click();
  await page.locator(".sp-toast", { hasText: "已清空回收站（1 条）" }).waitFor();
  assert.equal(await page.locator(".sp-rec-card").count(), 0);
  await btn(page, "← 返回全部待办").click();

  // D2-08: 窄屏抽屉可打开弹窗粘贴
  await page.setViewportSize({ width: 420, height: 820 });
  await btn(page, "打开导航菜单").click();
  await page.locator(".sp-sidebar.open").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS D2-07 & D2-08 records restore, persistence, narrow drawer, zero pageerrors");
} finally {
  await browser.close();
}
