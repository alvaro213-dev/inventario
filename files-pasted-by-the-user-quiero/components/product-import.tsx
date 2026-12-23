"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const template = "SKU,Nombre,Categoría,Proveedor,Precio compra,Precio venta,Stock mínimo,Unidad,Descripción,Imagen URL,Estado\n";
export function ProductImport() {
  const input=useRef<HTMLInputElement>(null),router=useRouter();
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[details,setDetails]=useState<string[]>([]),[ok,setOk]=useState(false);
  function downloadTemplate(){const blob=new Blob(["\uFEFF",template],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="plantilla-productos.csv";a.click();URL.revokeObjectURL(url);}
  async function upload(file?:File){if(!file)return;setBusy(true);setMessage("");setDetails([]);setOk(false);try{const body=new FormData();body.set("file",file);const response=await fetch("/api/products/import",{method:"POST",body});const result=await response.json();if(!response.ok){setMessage(result.error||"No se pudo importar el archivo.");setDetails(result.details||[]);return;}setOk(true);setMessage(`Se registraron ${result.created} productos.`);router.refresh();}catch{setMessage("No se pudo procesar el archivo.");}finally{setBusy(false);if(input.current)input.current.value="";}}
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" onClick={downloadTemplate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Descargar plantilla</button>
    <button type="button" disabled={busy} onClick={()=>input.current?.click()} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60">{busy?"Importando…":"Importar Excel"}</button>
    <input ref={input} type="file" accept=".xlsx,.csv" className="hidden" onChange={e=>void upload(e.target.files?.[0])}/>
    {message&&<div role="status" className={`w-full rounded-lg p-3 text-sm ${ok?"bg-emerald-50 text-emerald-800":"bg-red-50 text-red-800"}`}><p>{message}</p>{details.length>0&&<ul className="mt-2 max-h-40 list-inside list-disc overflow-auto">{details.map((item,i)=><li key={i}>{item}</li>)}</ul>}</div>}
  </div>;
}
