import { useLayoutEffect, useRef, type ReactNode } from "react";
export function BottomSheet({open,onOpenChange,title,description,children}:{open:boolean;onOpenChange:(open:boolean)=>void;title:string;description:string;children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (open) ref.current?.showModal(); else ref.current?.close();
  }, [open]);
  return <dialog ref={ref} className="bottom-sheet" aria-label={title} onCancel={()=>onOpenChange(false)}
    onClick={e=>{if(e.target===ref.current && e.clientY < ref.current.getBoundingClientRect().top) onOpenChange(false);}}>
    <h2>{title}</h2><p>{description}</p>{children}
  </dialog>;
}
