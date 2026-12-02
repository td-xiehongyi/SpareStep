import { Fragment, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as PE } from "react";
import { createPortal } from "react-dom";
import { DotsNine, Plus, GearSix, Check, Trash, CaretDown, CaretRight, ArrowLeft, ArrowUUpLeft, Archive, X, FolderSimple } from "@phosphor-icons/react";
import { MobileScroll, KeyboardTextarea, KeyboardInput, BottomSheet, useKeyboard, useKeyboardInsets, useMobileDevice, useScreenPortal } from "./mobile";

type Category = { id: string; name: string; tone: string };
type Item = { id: string; category: string; text: string; status: "active" | "archived" | "trash"; fresh?: boolean };
type Anchor = { id: string; top: number; left: number; width: number; height: number; menuTop: number; above: boolean };
type DragBox = { left: number; top: number; width: number; height: number };
type Drag = { id: string; kind: "item" | "category"; target: string; category: string; preview: DragBox | null };
const initialCategories: Category[] = [{ id:"short",tone:"sage",name:"短期" },{ id:"long",tone:"mist",name:"长期" },{ id:"notes",tone:"sand",name:"随手记" }];
const initialItems: Item[] = [
  {id:"t1",category:"short",status:"active",text:"补充实验截图，完成报告\n把运行结果截图补齐，再检查报告格式。"},
  {id:"t2",category:"short",status:"active",text:"准备软件交互项目考核\n先想三个方向，再整理需要的资料。\n下一步：写清楚每个方向要解决的问题。"},
  {id:"t3",category:"long",status:"active",text:"复习概率论与算法\n每天有空时推进一点。"},
  {id:"t4",category:"notes",status:"active",text:"关于多 Agent 协作流程的想法\n先确认需求，再画原型，最后验证实际体验。"}
];
function previewTransform(box: DragBox) { return "translate3d("+box.left+"px,"+box.top+"px,0)"; }
const holdDurationMs = 1100;
const uid = () => crypto.randomUUID();
function TextBody({text}:{text:string}) { const [first,...rest]=text.split("\n"); return <><strong>{first || "写下想做的事…"}</strong>{rest.length>0 && <span>{"\n"+rest.join("\n")}</span>}</>; }
function grow(el: HTMLTextAreaElement) { el.style.height="0px";el.style.height=Math.max(54,el.scrollHeight)+"px"; }

export default function Prototype() {
 const [categories,setCategories]=useState(initialCategories);
 const [items,setItems]=useState(initialItems);
 const [collapsed,setCollapsed]=useState<Record<string,boolean>>({});
 const [editing,setEditing]=useState<string|null>(null);
 const [rename,setRename]=useState<string|null>(null);
 const [page,setPage]=useState<"home"|"records">("home");
 const [tab,setTab]=useState<"archived"|"trash">("archived");
 const [settings,setSettings]=useState(false);
 const [moving,setMoving]=useState<string|null>(null);
 const [menu,setMenu]=useState<Anchor|null>(null);
 const [swiped,setSwiped]=useState<string|null>(null);
 const [holding,setHolding]=useState<string|null>(null);
 const [drag,setDrag]=useState<Drag|null>(null);
 const [toast,setToast]=useState("");
 const {screenRef}=useScreenPortal();
 useEffect(()=>{const screen=screenRef.current;if(!screen)return;const keepFrame=()=>{if(screen.scrollTop)screen.scrollTop=0;if(screen.scrollLeft)screen.scrollLeft=0;};screen.addEventListener("scroll",keepFrame);keepFrame();return()=>screen.removeEventListener("scroll",keepFrame);},[screenRef]);
 const root=useRef<HTMLDivElement>(null);
 const keyboard=useKeyboard();
 const {bottomInset}=useKeyboardInsets();
 const {device}=useMobileDevice();
 const gesture=useRef<{id:string;x:number;y:number;timer:number;focusTimer:number;started:number;mode:"pending"|"swipe"|"scroll"|"done"}|null>(null);
 const dragStart=useRef<{id:string;kind:"item"|"category";x:number;y:number;active:boolean;box:DOMRect | undefined;pointerId:number}|null>(null);
 const dragValue=useRef<Drag|null>(null);
 const frameRequest = useRef(0);
 const pointer = useRef({x:0,y:0});
 const lastFrame = useRef(0);
 useEffect(() => () => cancelAnimationFrame(frameRequest.current), []);
 const previewRef = useRef<HTMLElement>(null);
 // Capture the visible pose before the insertion slot changes, including any unfinished slide.
 const beforeLayout = useRef<{kind: Drag["kind"]; positions: Map<string, DOMRect>} | null>(null);
 function rememberPositions(kind: Drag["kind"]) {
  const positions = new Map<string, DOMRect>();
  root.current?.querySelectorAll<HTMLElement>(kind === "item" ? "[data-item]" : "[data-category]").forEach(card => {
   if (card.offsetWidth) positions.set(card.dataset[kind]!, card.getBoundingClientRect());
  });
  beforeLayout.current = {kind, positions};
  return positions;
 }
 useLayoutEffect(() => {
  const snapshot = beforeLayout.current;
  if (!snapshot || !root.current) return;
  const {kind, positions} = snapshot;
  beforeLayout.current = null;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scale = root.current.clientWidth / root.current.getBoundingClientRect().width;
  root.current.querySelectorAll<HTMLElement>(kind === "item" ? "[data-item]" : "[data-category]").forEach(card => {
   card.getAnimations().forEach(animation => animation.cancel());
   const previous = positions.get(card.dataset[kind]!);
   if (reducedMotion || !previous || !card.offsetWidth || card.classList.contains("drag-source")) return;
   const current = card.getBoundingClientRect();
   const dx = (previous.left - current.left) * scale;
   const dy = (previous.top - current.top) * scale;
   if (Math.abs(dx) + Math.abs(dy) < 1) return;
   card.animate([{transform: 'translate('+dx+'px,'+dy+'px)'}, {transform: 'none'}],
    {duration: Math.min(290, 170 + Math.hypot(dx, dy) * .35), easing: "cubic-bezier(.22,.75,.2,1)"});
  });
 }, [drag]);
 const suppress=useRef(false);
 useEffect(()=>{if(!toast)return;const t=window.setTimeout(()=>setToast(""),2200);return()=>clearTimeout(t);},[toast]);
 useEffect(() => {
  const interrupt = () => {
   if (!gesture.current) return;
   clearTimeout(gesture.current.timer);
   clearTimeout(gesture.current.focusTimer);
   gesture.current = null;
   setHolding(null);
  };
  const onVisibility = () => { if (document.hidden) interrupt(); };
  window.addEventListener("blur", interrupt);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
   window.removeEventListener("blur", interrupt);
   document.removeEventListener("visibilitychange", onVisibility);
   interrupt();
  };
 }, []);
 useEffect(()=>{if(!menu)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setMenu(null);};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[menu]);
 const finishEdit=()=>{keyboard.hide();setEditing(null);setRename(null);};
 const changeStatus=(id:string,status:Item["status"])=>{finishEdit();setMenu(null);setSwiped(null);setItems(v=>v.map(i=>i.id===id?{...i,status,fresh:false}:i));setToast(status==="archived"?"已完成，移入归档":status==="trash"?"已移入回收站":"已恢复到原分类");};
 const toggleCategory=(category:string)=>{finishEdit();cancelHold();setMenu(null);setSwiped(null);setCollapsed(v=>({...v,[category]:!v[category]}));};
 const add=(category:string)=>{setCollapsed(v=>({...v,[category]:false}));const id=uid();setItems(v=>[...v,{id,category,text:"",status:"active",fresh:true}]);setEditing(id);setSwiped(null);};
 const cancelHold=()=>{
  if (gesture.current) {
   clearTimeout(gesture.current.timer);
   clearTimeout(gesture.current.focusTimer);
  }
  setHolding(null);
 };
 function bodyDown(e:PE<HTMLDivElement>,id:string) {
  if(e.button!==0 || !e.isPrimary || editing || menu)return;
  cancelHold();
  suppress.current=false;
  const g={id,x:e.clientX,y:e.clientY,timer:0,focusTimer:0,started:performance.now(),mode:"pending" as "pending"|"swipe"|"scroll"|"done"};
  g.focusTimer=window.setTimeout(()=>{setHolding(id);suppress.current=true;},160);
  g.timer=window.setTimeout(()=>{g.mode="done";suppress.current=true;setHolding(null);changeStatus(id,"archived");},holdDurationMs);
  gesture.current=g;
 }
 function bodyMove(e:PE<HTMLDivElement>) {
  const g=gesture.current;if(!g)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(g.mode==="pending" && Math.hypot(dx,dy)>8) {cancelHold();g.mode=Math.abs(dx)>Math.abs(dy)*1.25?"swipe":"scroll";suppress.current=true;}
  if(g.mode==="swipe"){e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);if(dx<-30)setSwiped(g.id);else if(dx>30)setSwiped(null);}
 }
 function bodyUp(){if(gesture.current && performance.now()-gesture.current.started>200)suppress.current=true;cancelHold();gesture.current=null;}
 function openMenu(id:string) {
  finishEdit();setSwiped(null);
  requestAnimationFrame(()=>{
   const card=root.current?.querySelector<HTMLElement>('[data-item="'+id+'"]');
   if(!card||!root.current)return;
   const r=card.getBoundingClientRect(),base=root.current.getBoundingClientRect(),scale=device.geometry.screen.width/base.width;
   const top=(r.top-base.top)*scale,left=(r.left-base.left)*scale,height=r.height*scale,width=r.width*scale;
   const available=device.geometry.screen.height-42,above=top+height+178>available;
   setMenu({id,top,left,height,width,above,menuTop:above?Math.max(64,top-174):top+height+10});
  });
 }
 function startDrag(e:PE<HTMLButtonElement>,id:string,kind:"item"|"category") {
  if(e.button!==0 || dragStart.current)return;
  e.stopPropagation();finishEdit();cancelHold();setMenu(null);
  const box = e.currentTarget.closest(kind === "item" ? "[data-item]" : "[data-category]")?.getBoundingClientRect();
  dragStart.current={id,kind,x:e.clientX,y:e.clientY,active:false,box,pointerId:e.pointerId};suppress.current=false;e.currentTarget.setPointerCapture(e.pointerId);
 }
 function moveDrag(e:PE<HTMLButtonElement>) {
  const s=dragStart.current;if(!s || s.pointerId!==e.pointerId || !root.current)return;
  if(!s.active&&Math.hypot(e.clientX-s.x,e.clientY-s.y)<8)return;
  s.active=true;suppress.current=true;e.preventDefault();e.stopPropagation();
  pointer.current = {x:e.clientX, y:e.clientY};
  if (!frameRequest.current) frameRequest.current = requestAnimationFrame(updateDragFrame);
 }
 function updateDragFrame(time: number) {
  frameRequest.current = 0;
  const s = dragStart.current;
  if (!s?.box || !root.current) return;
  const {x,y} = pointer.current;
  const target = document.elementFromPoint(x,y);
  const category=target?.closest<HTMLElement>("[data-category]");

  const frame = root.current.getBoundingClientRect();
  const scale = root.current.clientWidth / frame.width;
  const preview = {
   left: (s.box.left + x - s.x - frame.left) * scale,
   top: (s.box.top + y - s.y - frame.top) * scale,
   width: s.box.width * scale, height: s.box.height * scale,
  };
  const isGroup = s.kind === "category";
  const list = isGroup ? target?.closest<HTMLElement>(".document") : category?.querySelector<HTMLElement>(".category-items");
  const categoryId = isGroup ? (list ? s.id : "") : (category?.dataset.category || "");
  let targetId = "";
  if (list && (isGroup || !collapsed[categoryId])) {
   const localY = (y - list.getBoundingClientRect().top) * scale;
   const rows = list.querySelectorAll<HTMLElement>(isGroup ? "[data-category]" : "[data-item]");
   const before = Array.from(rows).find(row =>
    row.dataset[s.kind] !== s.id && localY < row.offsetTop + row.offsetHeight / 2);
   targetId = before?.dataset[s.kind] || "";
  }
  const previous = dragValue.current;
  const next = {id:s.id, kind:s.kind, target:targetId, category:categoryId, preview};
  dragValue.current = next;
  // Moving within one slot only updates the composited preview, not the React list.
  if (previewRef.current) previewRef.current.style.transform = previewTransform(preview);
  if (!previous || previous.category !== categoryId || previous.target !== targetId) {
   rememberPositions(s.kind);
   setDrag(next);
  }
  const scroller = root.current.querySelector<HTMLElement>(".mobile-scroll");
  const dt = Math.min(32, time - lastFrame.current || 16);
  lastFrame.current = time;
  if (scroller && x >= frame.left && x <= frame.right) {
   const bounds = scroller.getBoundingClientRect();
   const edge = Math.min(58, bounds.height / 5);
   const speed = Math.max(0, Math.min(1,(y-bounds.bottom+edge)/edge))
    - Math.max(0, Math.min(1,(bounds.top+edge-y)/edge));
   const previousTop = scroller.scrollTop;
   scroller.scrollTop += speed * dt * .65 * scale;
   if (previousTop !== scroller.scrollTop) frameRequest.current = requestAnimationFrame(updateDragFrame);
  }
 }
 function endDrag(e:PE<HTMLButtonElement>,cancel=false) {
  const s=dragStart.current;
  if (!s || s.pointerId !== e.pointerId) return;
  if (frameRequest.current) {
   cancelAnimationFrame(frameRequest.current);
   frameRequest.current = 0;
   if (!cancel) updateDragFrame(performance.now());
   cancelAnimationFrame(frameRequest.current);
   frameRequest.current = 0;
  }
  lastFrame.current = 0;
  const d = dragValue.current;
  if (s.active && root.current && previewRef.current) {
   rememberPositions(s.kind).set(s.id, previewRef.current.getBoundingClientRect());
   if (s.kind === "item" && !cancel && d?.category && collapsed[d.category]) {
    setCollapsed(v => ({...v, [d.category]: false}));
   }
  }
  if(s.active&&!cancel&&d?.category){
   if(s.kind==="category") setCategories(current => {
    const moved = current.find(c => c.id === s.id)!;
    const reordered = current.filter(c => c.id !== s.id);
    const index = reordered.findIndex(c => c.id === d.target);
    reordered.splice(index < 0 ? reordered.length : index, 0, moved);
    return reordered;
   });
   else {setItems(v=>{const moved=v.find(i=>i.id===s.id);if(!moved||d.target===s.id)return v;const a=v.filter(i=>i.id!==s.id);const to=a.findIndex(i=>i.id===d.target);a.splice(to<0?a.length:to,0,{...moved,category:d.category});return a;});}
   setToast("顺序已调整");
  }
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  dragStart.current=null;dragValue.current=null;setDrag(null);
 }
 const grip=(id:string,kind:"item"|"category",label:string)=><button className="icon grip" data-scroll-drag="ignore" aria-label={label} onPointerDown={e=>startDrag(e,id,kind)} onPointerMove={moveDrag} onPointerUp={e=>endDrag(e)} onPointerCancel={e=>endDrag(e,true)} onClick={()=>{if(suppress.current){suppress.current=false;return;}if(kind==="item")openMenu(id);}}><DotsNine size={23}/></button>;
 const toneOf = (id: string) => categories.find(c => c.id === id)?.tone;
 const draggedItem = drag?.kind === "item" ? items.find(i => i.id === drag.id) : undefined;
 const hasSlot = drag?.kind === "item" && !!drag.category && !!drag.preview;
 const slot = hasSlot && <div aria-hidden="true" className="insertion-slot" style={{height: drag.preview!.height}}/>;
 const draggedCategory = drag?.kind === "category" ? categories.find(c => c.id === drag.id) : undefined;
 const groupSlot = draggedCategory && drag?.category && drag.preview && (
  <div aria-hidden="true" className="insertion-slot category-slot" data-tone={draggedCategory.tone} style={{height:drag.preview.height}}/>
 );
 const moveSource = items.find(i => i.id === moving);
 const selected=items.find(i=>i.id===menu?.id);
 const moveItem=(category:string)=>{if(moveSource?.category===category){setMoving(null);return;}setItems(v=>{const i=v.find(i=>i.id===moving);return i?[...v.filter(x=>x.id!==moving),{...i,category}]:v;});setMoving(null);setToast("已移到「"+categories.find(c=>c.id===category)?.name+"」");};
 return <div ref={root} className={"ftm-root"+(holding ? " hold-focus" : "")} style={{"--hold-duration": holdDurationMs+"ms", "--ftm-safe-top":device.geometry.safeArea.top+"px"} as React.CSSProperties}>
  <header className="ftm-header">
   {page==="home"?<><div className="heading-row"><h1>SpareStep</h1><button className="icon" aria-label="设置" onClick={()=>{finishEdit();setSettings(true);}}><GearSix size={25}/></button></div><p>想起来就记下，有空时再看看。</p></>:<><div className="heading-row"><button className="icon" aria-label="返回首页" onClick={()=>{finishEdit();setPage("home");}}><ArrowLeft size={24}/></button><h1 className="records-heading">归档与回收站</h1><span className="header-space"/></div><div className="record-tabs" role="tablist">{(["archived","trash"] as const).map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t==="archived"?"归档":"回收站"} <span>{items.filter(i=>i.status===t).length}</span></button>)}</div></>}
  </header>
  <div className={"ftm-scroll-area "+(page==="records"?"records-area":"")}>
   <MobileScroll><main className="document">
    {page==="home"?categories.map(cat=><Fragment key={cat.id}>
     {drag?.target === cat.id && groupSlot}
     <section data-tone={cat.tone} data-category={cat.id} className={"category "+(draggedCategory?.id === cat.id ? (groupSlot ? "drag-source" : "drag-origin") : "")}>
     <div className="category-heading">
      <button className="icon category-toggle" aria-label={(collapsed[cat.id]?"展开":"收起")+cat.name+"分类"} aria-expanded={!collapsed[cat.id]} aria-controls={"category-items-"+cat.id} onClick={()=>toggleCategory(cat.id)}>{collapsed[cat.id]?<CaretRight size={15} weight="bold"/>:<CaretDown size={15} weight="bold"/>}</button>
      {rename===cat.id?<KeyboardInput autoFocus aria-label="分类名称" value={cat.name} onChange={e=>setCategories(v=>v.map(c=>c.id===cat.id?{...c,name:e.target.value}:c))} onBlur={()=>{setCategories(v=>v.map(c=>c.id===cat.id&&!c.name.trim()?{...c,name:"未命名分类"}:c));setRename(null);keyboard.hide();}} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}/>:<button className="category-title" aria-label={"重命名"+cat.name} onClick={()=>setRename(cat.id)}>{cat.name}</button>}
      <button className="icon add" aria-label={"在"+cat.name+"新增事项"} onClick={()=>add(cat.id)}><Plus size={21}/></button>
      {grip(cat.id,"category","拖动"+cat.name+"分类")}
     </div>
     <div id={"category-items-"+cat.id} className="category-items" hidden={!!collapsed[cat.id] && !(hasSlot && drag.category === cat.id)}>
      {items.filter(i=>i.category===cat.id&&i.status==="active" && (!collapsed[cat.id] || !hasSlot || drag.category !== cat.id)).map(item=><Fragment key={item.id}>
       {hasSlot && drag.category === cat.id && drag.target === item.id && slot}
       <div data-item={item.id} onPointerLeave={()=>{if(gesture.current?.id===item.id)cancelHold();}} className={"item-shell "+(hasSlot && drag.id === item.id ? "drag-source" : drag?.id === item.id ? "drag-origin" : "")}>
       {swiped===item.id&&<button className="swipe-delete" aria-label="确认删除事项" onClick={()=>changeStatus(item.id,"trash")}><Trash size={21}/><span>删除</span></button>}
       <article className={"task-card "+(editing===item.id?"editing ":"")+(holding===item.id?"holding":"")} style={{transform:swiped===item.id?"translateX(-86px)":undefined}}>
        {holding===item.id&&<div className="hold-fill"/>}
        {editing===item.id?<KeyboardTextarea autoFocus aria-label="事项正文" value={item.text} placeholder="写下想做的事，或输入 # 分类名" data-scroll-drag="ignore"
         onFocus={e=>{grow(e.currentTarget);const el=e.currentTarget;requestAnimationFrame(()=>{const sc=el.closest<HTMLElement>(".mobile-scroll");if(sc){const er=el.getBoundingClientRect(),sr=sc.getBoundingClientRect();if(er.bottom>sr.bottom-50)sc.scrollTop+=(er.bottom-sr.bottom+50);}});}}
         onChange={e=>{setItems(v=>v.map(i=>i.id===item.id?{...i,text:e.target.value}:i));grow(e.currentTarget);}}
         onBlur={()=>{setItems(v=>v.map(i=>i.id===item.id&&i.text.trim()?{...i,fresh:false}:i));setEditing(null);keyboard.hide();}}
         onKeyDown={e=>{if(e.key==="Escape")finishEdit();if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&item.fresh&&/^#\s+[^\n]+$/.test(item.text)){e.preventDefault();const id=uid();const name=item.text.replace(/^#\s+/,"").trim();if(!name)return;setCategories(v=>{const a=[...v];a.splice(a.findIndex(c=>c.id===cat.id)+1,0,{id,name,tone:["sage","mist","sand","mauve"][v.length % 4]});return a;});setItems(v=>v.filter(i=>i.id!==item.id));finishEdit();setToast("已创建分类「"+name+"」");}}}
        />:<div className="task-text" role="button" tabIndex={0} aria-label={"编辑事项："+item.text.split("\n")[0]}
         onPointerDown={e=>bodyDown(e,item.id)} onPointerMove={bodyMove} onPointerUp={bodyUp} onPointerCancel={bodyUp}
         onContextMenu={e=>e.preventDefault()} onClick={()=>{if(suppress.current){suppress.current=false;return;}if(swiped){setSwiped(null);return;}setEditing(item.id);}}
         onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setEditing(item.id);}}}><TextBody text={item.text}/></div>}
        {grip(item.id,"item","事项菜单："+(item.text.split("\n")[0]||"空白事项"))}
       </article>
      </div></Fragment>)}
      {hasSlot && drag.category === cat.id && !drag.target && slot}
     </div>
    </section></Fragment>):<div className="record-list">
     {items.some(i=>i.status===tab) && <p className="record-caption">{tab==="archived"?"完成过的事，都在这里。":"删除的事项可以恢复到原分类。"}</p>}
     {items.filter(i=>i.status===tab).map(i=><article key={i.id} className="record-card" data-tone={toneOf(i.category)} data-status={i.status}><div className="record-category">{categories.find(c=>c.id===i.category)?.name}</div><div className="record-text"><TextBody text={i.text}/></div><button className="restore-button" onClick={()=>changeStatus(i.id,"active")}><ArrowUUpLeft size={18}/>{tab === "trash" ? "恢复到原分类" : "恢复为待办"}</button></article>)}
     {!items.some(i=>i.status===tab)&&<div className="empty-records">{tab==="archived"?<Archive size={38}/>:<Trash size={38}/>}<h2>{tab==="archived"?"还没有归档事项":"回收站是空的"}</h2><p>{tab==="archived"?"完成一件事后，它会出现在这里。":"删除的事项会保留在这里。"}</p></div>}
    </div>}
    {drag && !drag.target && groupSlot}
   </main></MobileScroll>
  </div>
  {keyboard.visible&&<div className="edit-bar" style={{bottom:bottomInset}}><span>回车换行 · # 分类名创建分类</span><button onPointerDown={e=>e.preventDefault()} onClick={finishEdit}>完成编辑</button></div>}
  {holding&&<div className="hold-hint" style={{bottom:bottomInset+12}}>继续按住以完成 · 松手取消</div>}
  {toast&&!menu&&!holding&&<div className="toast" role="status" style={{bottom:bottomInset+12}}><Check size={17}/>{toast}</div>}
  {drag?.preview && draggedItem && (
   <article ref={previewRef} className="task-card drag-preview" data-tone={toneOf(draggedItem.category)}
    aria-hidden="true" style={{width: drag.preview.width, height: drag.preview.height,
     transform: previewTransform(drag.preview)}}>
    <div className="task-text"><TextBody text={draggedItem.text}/></div>
    <span className="icon grip"><DotsNine size={23}/></span>
   </article>
  )}
  {drag?.preview && draggedCategory && (
   <section ref={previewRef} className="category drag-preview category-preview" data-tone={draggedCategory.tone}
    aria-hidden="true" style={{width: drag.preview.width, height: drag.preview.height, transform:previewTransform(drag.preview)}}>
    <div className="category-heading">
     <span className="icon category-toggle">{collapsed[drag.id] ? <CaretRight size={15}/> : <CaretDown size={15}/>}</span>
     <span className="category-title">{draggedCategory.name}</span>
     <span className="icon add"><Plus size={21}/></span><span className="icon grip"><DotsNine size={23}/></span>
    </div>
    {!collapsed[drag.id] && <div className="category-items">{items.filter(i=>i.category===drag.id && i.status==="active").map(i=>
     <article key={i.id} className="task-card"><div className="task-text"><TextBody text={i.text}/></div>
      <span className="icon grip"><DotsNine size={23}/></span></article>
    )}</div>}
   </section>
  )}
  {drag&&<div className="drag-hint">拖到目标位置后松开</div>}
  {menu&&selected&&<div className="menu-layer">
   <button className="menu-backdrop" aria-label="关闭事项菜单" onClick={()=>setMenu(null)}/>
   <article data-tone={toneOf(selected.category)} className="task-card selected-copy" style={{top:menu.top,left:menu.left,width:menu.width,minHeight:menu.height}}><div className="task-text"><TextBody text={selected.text}/></div><button className="icon grip" aria-label="收起事项菜单" onClick={()=>setMenu(null)}><DotsNine size={23}/></button></article>
   <div className={"block-menu "+(menu.above?"above":"below")} role="menu" aria-label="当前事项操作" style={{top:menu.menuTop,right:20}}>
    <button role="menuitem" onClick={()=>changeStatus(selected.id,"archived")}><Check size={20}/>完成并归档</button>
    <button role="menuitem" onClick={()=>{finishEdit();setMoving(selected.id);setMenu(null);}}><FolderSimple size={20}/>移动到分类</button>
    <button role="menuitem" onClick={()=>changeStatus(selected.id,"trash")}><Trash size={20}/>删除</button>
   </div>
  </div>}
  <BottomSheet open={settings} onOpenChange={setSettings} title="设置" description="整理完成和暂时移开的事项" snap={0.4}>
   <button className="sheet-row" onClick={()=>{finishEdit();setSettings(false);setPage("records");}}><Archive size={23}/><span>归档与回收站<small>归档 {items.filter(i=>i.status==="archived").length} · 回收站 {items.filter(i=>i.status==="trash").length}</small></span><CaretRight size={20}/></button>
   <button className="sheet-close" onClick={()=>setSettings(false)}>关闭</button>
  </BottomSheet>
  <BottomSheet open={!!moving} onOpenChange={v=>{if(!v)setMoving(null);}} title="移动到分类" description={moveSource ? "「"+(moveSource.text.split("\n")[0] || "空白事项")+"」移到：" : "选择分类"} snap={0.6}>
   <div className="move-categories">{categories.map(c=><button key={c.id} className="sheet-row" data-tone={c.tone} aria-pressed={moveSource?.category === c.id} onClick={()=>moveItem(c.id)}><i className="category-dot" aria-hidden="true"/><span>{c.name}</span>{moveSource?.category===c.id&&<Check size={20}/>}</button>)}</div>
   <button className="sheet-close" onClick={()=>setMoving(null)}>取消</button>
  </BottomSheet>
  {createPortal(<aside className="prototype-notes"><span className="eyebrow">SpareStep · 交互原型</span><h2>留给下一段<br/>空闲时间。</h2><p>分类清单<br/>{device.geometry.screen.width} × {device.geometry.screen.height}</p><ol><li>点分类旁的 ＋，直接开始写</li><li>点正文编辑，回车换行</li><li>点九点菜单，拖九点调整顺序</li><li>按住正文 {holdDurationMs / 1000} 秒完成，左滑删除</li></ol><p className="demo-note">演示数据仅保留在当前页面，刷新重置。<br/>电脑使用实体键盘输入；手机手感待真机验证。</p></aside>,document.body)}
 </div>;
}
