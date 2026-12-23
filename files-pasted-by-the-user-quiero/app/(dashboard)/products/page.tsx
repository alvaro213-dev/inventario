import Link from "next/link";
import Image from "next/image";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ProductActions } from "@/components/product-actions";
import { ProductCatalogControls } from "@/components/product-catalog-controls";
import { getSession } from "@/lib/auth";
import { ProductImport } from "@/components/product-import";

type Search = Promise<{q?:string;category?:string;stock?:string;status?:string;page?:string;pageSize?:string;sort?:string;direction?:string;view?:string}>;
const stockClass=(stock:number,min:number)=>stock===0?"bg-red-100 text-red-700":stock<=min?"bg-amber-100 text-amber-700":"bg-emerald-100 text-emerald-700";
const thumbnail=(url:string,size:number)=>url.replace("/upload/",`/upload/c_limit,w_${size},h_${size},q_auto,f_auto/`);
const money=(amount:number)=>`$${amount.toLocaleString("es-CL")}`;

export default async function ProductsPage({searchParams}:{searchParams:Search}) {
  const [session,sp]=await Promise.all([getSession(),searchParams]);
  const canManage=["ADMINISTRADOR","OPERADOR"].includes(String(session.role));
  const canDelete=String(session.role)==="ADMINISTRADOR";
  const page=Math.max(1,Number(sp.page)||1);
  const pageSize=[25,50,100].includes(Number(sp.pageSize))?Number(sp.pageSize):25;
  const q=(sp.q||"").trim().slice(0,160);
  const sort=sp.sort==="sku"?"sku":sp.sort==="purchasePrice"?"purchasePrice":sp.sort==="salePrice"?"salePrice":sp.sort==="stock"?"currentStock":"name";
  const where:Prisma.ProductWhereInput={
    ...(q?{OR:[{name:{contains:q,mode:"insensitive"}},{sku:{contains:q,mode:"insensitive"}},{id:{contains:q,mode:"insensitive"}}]}:{}),
    ...(sp.category?{categoryId:sp.category}:{}),
    ...(sp.status==="ACTIVO"||sp.status==="INACTIVO"?{status:sp.status}:{}),
    ...(sp.stock==="agotado"?{currentStock:0}:sp.stock==="bajo"?{currentStock:{gt:0,lte:prisma.product.fields.minimumStock}}:sp.stock==="disponible"?{currentStock:{gt:prisma.product.fields.minimumStock}}:{}),
  };
  const [categories,total,products]=await prisma.$transaction([
    prisma.category.findMany({select:{id:true,name:true},orderBy:{name:"asc"}}),
    prisma.product.count({where}),
    prisma.product.findMany({where,include:{category:{select:{id:true,name:true}},supplier:{select:{id:true,name:true}}},orderBy:{[sort]:sp.direction==="desc"?"desc":"asc"},skip:(page-1)*pageSize,take:pageSize}),
  ]);
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const cards=sp.view!=="table";
  return <section>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="muted">Catálogo y existencias</p><h1 className="text-2xl font-bold">Productos</h1></div>{canManage&&<div className="flex flex-wrap items-center gap-2"><ProductImport/><Link href="/products/new" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Nuevo producto</Link></div>}</div>
    <ProductCatalogControls categories={categories}/>
    <p className="mb-3 text-sm text-slate-500">{total.toLocaleString("es-CL")} productos · página {page} de {pages}</p>
    {cards?<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{products.map(p=><article key={p.id} className="card overflow-hidden">
      <Link href={`/products/${p.id}`} className="relative block aspect-square overflow-hidden bg-white" aria-label={`Ver ${p.name}`}>
        {p.imageUrl?<Image src={thumbnail(p.imageUrl,640)} alt={p.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-contain p-3" unoptimized/>:<Image src="/product-placeholder.svg" alt="Sin fotografía" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-cover" unoptimized/>}
        <span className={`absolute left-3 top-3 badge shadow-sm ${stockClass(p.currentStock,p.minimumStock)}`}>{p.currentStock===0?"Agotado":p.currentStock<=p.minimumStock?"Stock bajo":"Disponible"}</span>
      </Link>
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">{p.supplier?.name||p.category.name}</p><Link href={`/products/${p.id}`} className="mt-1 line-clamp-2 block min-h-10 font-semibold text-slate-900 hover:text-blue-700">{p.name}</Link></div><span className="shrink-0 text-xs text-slate-500">SKU {p.sku}</span></div>
        <div className="flex items-baseline gap-2 border-t border-slate-100 pt-3"><strong className="text-xl text-slate-900">{money(Number(p.salePrice))}</strong><span className="text-xs text-slate-500">precio venta</span></div>
        <div className="grid grid-cols-2 gap-y-1 text-xs text-slate-600"><p>Compra <b className="text-slate-800">{money(Number(p.purchasePrice))}</b></p><p>Stock <b className="text-slate-800">{p.currentStock} {p.unit}</b></p><p>Categoría <b className="text-slate-800">{p.category.name}</b></p><p>Mínimo <b className="text-slate-800">{p.minimumStock}</b></p><p className="col-span-2">Estado <span className="badge bg-slate-100 text-slate-600">{p.status}</span></p></div>
        {canManage&&<div className="border-t border-slate-100 pt-3"><ProductActions id={p.id} name={p.name} status={p.status} canDelete={canDelete}/></div>}
      </div>
    </article>)}</div>:<div className="card overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Producto</th><th>SKU</th><th>Categoría</th><th>Proveedor</th><th>Compra</th><th>Venta</th><th>Stock / mínimo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{products.map(p=><tr key={p.id} className="border-b last:border-0"><td className="p-3"><div className="flex items-center gap-3"><div className="relative h-11 w-11 shrink-0 overflow-hidden rounded bg-white">{p.imageUrl?<Image src={thumbnail(p.imageUrl,96)} alt="" fill sizes="44px" className="object-cover" unoptimized/>:<Image src="/product-placeholder.svg" alt="" fill sizes="44px" className="object-cover" unoptimized/>}</div><Link href={`/products/${p.id}`} className="font-medium text-blue-700 hover:underline">{p.name}</Link></div></td><td>{p.sku}</td><td>{p.category.name}</td><td>{p.supplier?.name||"—"}</td><td>{money(Number(p.purchasePrice))}</td><td>{money(Number(p.salePrice))}</td><td><span className={`badge ${stockClass(p.currentStock,p.minimumStock)}`}>{p.currentStock} / {p.minimumStock} {p.unit}</span></td><td><span className="badge bg-slate-100 text-slate-600">{p.status}</span></td><td>{canManage?<ProductActions id={p.id} name={p.name} status={p.status} canDelete={canDelete}/>:<span className="text-xs text-slate-400">Solo lectura</span>}</td></tr>)}</tbody></table>{!products.length&&<p className="p-8 text-center text-slate-500">No se encontraron productos.</p>}</div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><form><input type="hidden" name="q" value={sp.q||""}/>{sp.category&&<input type="hidden" name="category" value={sp.category}/ >}{sp.stock&&<input type="hidden" name="stock" value={sp.stock}/ >}{sp.status&&<input type="hidden" name="status" value={sp.status}/ >}<input type="hidden" name="sort" value={sort}/><input type="hidden" name="view" value={sp.view||"cards"}/><label className="text-sm">Por página <select name="pageSize" defaultValue={String(pageSize)} className="ml-2 rounded border p-2"><option>25</option><option>50</option><option>100</option></select></label><button type="submit" className="ml-2 rounded border px-3 py-2 text-sm">Aplicar</button></form><div className="flex gap-2"><Link aria-disabled={page<=1} className="rounded border px-3 py-2 text-sm aria-disabled:pointer-events-none aria-disabled:opacity-40" href={`?${new URLSearchParams({...Object.fromEntries(Object.entries(sp).filter(([,v])=>v)),page:String(Math.max(1,page-1))})}`}>Anterior</Link><Link aria-disabled={page>=pages} className="rounded border px-3 py-2 text-sm aria-disabled:pointer-events-none aria-disabled:opacity-40" href={`?${new URLSearchParams({...Object.fromEntries(Object.entries(sp).filter(([,v])=>v)),page:String(Math.min(pages,page+1))})}`}>Siguiente</Link></div></div>
  </section>;
}
