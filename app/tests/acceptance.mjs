import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const address = process.env.SPARESTEP_URL || "http://127.0.0.1:4186/";
const browser = await chromium.launch({channel:process.env.SPARESTEP_BROWSER || "msedge"});
const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
const errors = [];
context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
let page;
async function reopen() {
  await page?.close();
  page = await context.newPage();
  await page.goto(address);
  await page.getByRole("heading",{name:"SpareStep"}).waitFor();
}
const button = name => page.getByRole("button",{name,exact:true});
const group = name => page.locator("[data-category]").filter({has:button("重命名"+name)});
const text = (s) => button("编辑事项："+s.split("\n")[0]);
const first = "复习第一章\n把三个例题写在笔记里。";
const second = "去操场";
const third = "查课表";
async function add(name,value) {
  await button("在"+name+"新增事项").click();
  const editor=page.getByRole("textbox",{name:"事项正文"});
  assert(await editor.evaluate(e=>e===document.activeElement));
  await editor.fill(value);
  await button("完成编辑").click();
}
async function rename(from,to) {
  await button("重命名"+from).click();
  const field=page.getByRole("textbox",{name:"分类名称"});
  await field.fill(to); await field.press("Enter");
}
async function drag(handle,target,offset=4) {
  await handle.click({trial:true});
  await target.click({trial:true});
  const a=await handle.boundingBox(), b=await target.boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await page.mouse.down();
  await page.mouse.move(b.x+b.width/2,b.y+offset,{steps:12});
  await page.locator(".insertion-slot").first().waitFor({timeout:3000}).catch(async error => {
    console.log("Drag diagnostics", a,b,await page.locator(".drag-preview").count(),await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.outerHTML.slice(0,300),[b.x+b.width/2,b.y+offset]),errors);
    throw error;
  });
  await page.mouse.up();
  await page.locator(".drag-preview").waitFor({state:"hidden"});
}
const bodies = name => group(name).locator(".task-text").allTextContents();
async function records() {
  await button("设置").click();
  await page.getByRole("button",{name:/归档与回收站/}).click();
}
async function hold(value,ms) {
  const b=await text(value).boundingBox();
  await page.mouse.move(b.x+18,b.y+18); await page.mouse.down();
  await page.waitForTimeout(ms); await page.mouse.up();
}
async function membership(home,life) {
  assert.deepEqual(await bodies("课程"),home);
  assert.deepEqual(await bodies("生活"),life);
}
try {
  await reopen();
  await rename("短期","课程"); await rename("长期","生活");
  await add("课程",first); await add("课程",second); await add("课程",third);
  await add("生活","买菜");
  await text(first).click();
  const editor=page.getByRole("textbox",{name:"事项正文"});
  const revised=first+"\n# 考试";
  await editor.fill(revised); await editor.press("Enter"); await editor.press("Backspace");
  await button("完成编辑").click();
  await button("收起课程分类").click(); assert(!(await text(first).isVisible()));
  await button("展开课程分类").click();
  await drag(button("事项菜单："+third),text(second));
  await membership([revised,third,second],["买菜"]);
  await drag(button("事项菜单："+first.split("\n")[0]),text("买菜"));
  await membership([third,second],[revised,"买菜"]);
  await drag(button("拖动生活分类"),group("课程").locator(".category-heading"));
  const order=()=>page.locator(".category-title").allTextContents();
  assert.deepEqual(await order(),["生活","课程","随手记"]);
  await page.reload(); await membership([third,second],[revised,"买菜"]);
  await reopen(); await membership([third,second],[revised,"买菜"]); assert.deepEqual(await order(),["生活","课程","随手记"]);
  console.log("PASS multiline editing, collapse, row/group drag, reload, same-address tab reopen");
  await hold(first,850); assert(await text(first).isVisible());
  await hold(first,1120); await text(first).waitFor({state:"hidden"});
  await button("事项菜单："+second).click(); await page.getByRole("menuitem",{name:"删除"}).click();
  await reopen(); await membership([third],["买菜"]);
  await records();
  assert.deepEqual(await page.locator(".record-text").allTextContents(),[revised]);
  await page.getByRole("tab",{name:/回收站/}).click();
  assert.deepEqual(await page.locator(".record-text").allTextContents(),[second]);
  await button("恢复到原分类").click(); assert.equal(await page.locator(".record-card").count(),0);
  await page.getByRole("tab",{name:/归档/}).click();
  await button("恢复为待办").click();
  await reopen(); await membership([third,second],[revised,"买菜"]);
  await records(); assert.equal(await page.locator(".record-card").count(),0);
  await page.getByRole("tab",{name:/回收站/}).click(); assert.equal(await page.locator(".record-card").count(),0);
  console.log("PASS 850ms cancel / 1100ms threshold, archive and trash retained, restored exactly once across reopen");
  await button("返回首页").click(); await button("收起随手记分类").click();
  await button("在随手记新增事项").click();
  await editorForPage().fill("# 考试"); await editorForPage().press("Enter");
  await button("在考试新增事项").waitFor();
  await add("考试","原位长文\n"+"学习计划。".repeat(180));
  const long=text("原位长文"); assert(await long.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  const cdp=await context.newCDPSession(page);
  const touch=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x===undefined?[]:[{x,y}]});
  const target=text("查课表");
  await target.scrollIntoViewIfNeeded();
  let rect=await target.boundingBox();
  const x=rect.x+100,y=rect.y+20;
  await touch("touchStart",x,y); await page.waitForTimeout(240);
  for(let dy=10;dy<=100;dy+=10) await touch("touchMove",x,y-dy);
  await page.waitForTimeout(950); await touch("touchEnd"); assert(await target.count()===1);
  await target.scrollIntoViewIfNeeded(); rect=await target.boundingBox();
  const sx=rect.x+100,sy=rect.y+20;
  await touch("touchStart",sx,sy);
  for(let dx=5;dx<=55;dx+=5) await touch("touchMove",sx-dx,sy);
  await touch("touchEnd"); assert(await target.isVisible()); await button("确认删除事项").click();
  await button("事项菜单：去操场").click(); await page.getByRole("menuitem",{name:"移动到分类"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"生活",exact:true}).click();
  assert((await bodies("生活")).includes(second));
  await button("事项菜单：去操场").click(); await page.getByRole("menuitem",{name:"完成并归档"}).click();
  await records(); await page.getByRole("tab",{name:/归档/}).click();
  assert.deepEqual(await page.locator(".record-text").allTextContents(),[second]);
  await page.getByRole("tab",{name:/回收站/}).click();
  assert.deepEqual(await page.locator(".record-text").allTextContents(),[third]);
  console.log("PASS touch scroll cancels hold, swipe requires confirmation, menu move and completion");
  assert.deepEqual(errors,[]); console.log("PASS new category syntax, add in collapsed group, expanded long text; browser",browser.version());
} finally { await browser.close(); }
function editorForPage() {return page.getByRole("textbox",{name:"事项正文"});}

