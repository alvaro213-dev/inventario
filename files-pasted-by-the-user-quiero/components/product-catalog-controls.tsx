"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
export function ProductCatalogControls({ categories }: { categories: {id:string;name:string}[] }) {
  const router=useRouter(), pathname=usePathname(), params=useSearchParams();
  const currentQ=params.get("q")||""; const [q,setQ]=useState(currentQ); const view=params.get("view")||"cards";
  function update(key:string,value:string) { const next=new URLSearchParams(params.toString()); value?next.set(key,value):next.delete(key); next.delete("page"); router.replace(`${pathname}?${next.toString()}`,{scroll:false}); }
  useEffect(()=>{ const timer=setTimeout(()=>{ if(q!==currentQ){const next=new URLSearchParams(params.toString());q?next.set("q",q):next.delete("q");next.delete("page");router.replace(`${pathname}?${next.toString()}`,{scroll:false});} },300); return ()=>clearTimeout(timer); },[q,currentQ,params,pathname,router]);
  return <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
    <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Buscar producto<input value={q} onChange={e=>setQ(e.target.value)} placeholder="Nombre, SKU o código" className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label>
    <label className="text-xs font-semibold text-slate-600">Categoría<select value={params.get("category")||""} onChange={e=>update("category",e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm"><option value="">Todas</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="text-xs font-semibold text-slate-600">Stock<select value={params.get("stock")||""} onChange={e=>update("stock",e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm"><option value="">Todos</option><option value="disponible">Disponible</option><option value="bajo">Stock bajo</option><option value="agotado">Quiebre de stock</option></select></label>
    <label className="text-xs font-semibold text-slate-600">Estado<select value={params.get("status")||""} onChange={e=>update("status",e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm"><option value="">Todos</option><option value="ACTIVO">Activo</option><option value="INACTIVO">Inactivo</option></select></label>
    <div className="flex items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">Ordenar<select value={params.get("sort")||"name"} onChange={e=>update("sort",e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm"><option value="name">Nombre</option><option value="sku">SKU</option><option value="purchasePrice">Precio compra</option><option value="salePrice">Precio venta</option><option value="stock">Stock</option></select></label><button onClick={()=>update("view",view==="table"?"cards":"table")} className="rounded-lg border px-3 py-2.5 text-xs font-semibold">{view==="table"?"Tarjetas":"Tabla"}</button></div>
  </div>;
}
