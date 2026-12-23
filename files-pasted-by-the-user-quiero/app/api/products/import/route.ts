import { Prisma, Role, Status } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireRole, sessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readProductWorkbook } from "@/lib/product-import";
import { productSchema } from "@/validations";

export const runtime = "nodejs";
const normalize = (value: string) => value.trim().toLocaleLowerCase("es-CL").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function csvRows(text: string) {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delimiterCounts = new Map([[",", 0], [";", 0], ["\t", 0]]);
  let quotedHeader = false;
  for (let i = 0; i < firstLine.length; i++) {
    const c = firstLine[i];
    if (c === '"') {
      if (quotedHeader && firstLine[i + 1] === '"') i++;
      else quotedHeader = !quotedHeader;
    } else if (!quotedHeader && delimiterCounts.has(c)) {
      delimiterCounts.set(c, (delimiterCounts.get(c) || 0) + 1);
    }
  }
  const delimiter = [...delimiterCounts].sort((a, b) => b[1] - a[1])[0]?.[0] || ",";
  const rows: string[][] = []; let row: string[] = [], value = "", quoted = false;
  for (let i=0;i<text.length;i++) { const c=text[i]; if (quoted) { if(c==='"'&&text[i+1]==='"'){value+='"';i++;} else if(c==='"')quoted=false; else value+=c; } else if(c==='"')quoted=true; else if(c===delimiter){row.push(value);value="";} else if(c==="\n"){row.push(value);rows.push(row);row=[];value="";} else if(c!=="\r")value+=c; }
  row.push(value); if(row.some(x=>x.trim()))rows.push(row); return rows;
}
function parseRows(buffer: Buffer, name: string) {
  if(name.toLowerCase().endsWith(".csv")) return csvRows(buffer.toString("utf8").replace(/^\uFEFF/,""));
  if(name.toLowerCase().endsWith(".xlsx")) return readProductWorkbook(buffer);
  throw new Error("Formato no compatible. Sube un archivo .xlsx o .csv.");
}
export async function POST(request: NextRequest) {
  try {
    requireRole(await sessionFromRequest(request), [Role.ADMINISTRADOR, Role.OPERADOR]);
    const form = await request.formData(), file = form.get("file");
    if (!(file instanceof File)) throw new Error("Selecciona un archivo Excel o CSV.");
    if (file.size > 10 * 1024 * 1024) throw new Error("El archivo no puede superar 10 MB.");
    const rows = parseRows(Buffer.from(await file.arrayBuffer()), file.name);
    if (rows.length < 2) throw new Error("El archivo debe incluir encabezados y al menos un producto.");
    const headers = rows[0].map(x=>normalize(x||""));
    const required = ["sku","nombre","categoria","precio compra","precio venta","stock minimo","unidad"];
    const missing = required.filter(x=>!headers.includes(x));
    if(missing.length) throw new Error(`Faltan columnas requeridas: ${missing.join(", ")}.`);
    const col = (names:string[])=>headers.findIndex(x=>names.includes(x));
    const indexes={sku:col(["sku"]),name:col(["nombre","name"]),category:col(["categoria"]),supplier:col(["proveedor","supplier"]),purchase:col(["precio compra","purchaseprice"]),sale:col(["precio venta","saleprice"]),minimum:col(["stock minimo","minimumstock"]),unit:col(["unidad","unit"]),description:col(["descripcion","description"]),image:col(["imagen url","imageurl"]),status:col(["estado","status"])};
    const get=(r:string[],i:number)=>i<0?"":(r[i]||"").trim();
    const parsed: { row:number; data: ReturnType<typeof productSchema.parse> }[]=[]; const errors:string[]=[];
    const skuSeen=new Set<string>(),nameSeen=new Set<string>();
    for(let i=1;i<rows.length;i++) { const r=rows[i]; if(!r?.some(x=>x?.trim()))continue; const rowNo=i+1;
      const sku=get(r,indexes.sku), name=get(r,indexes.name), category=get(r,indexes.category), supplier=get(r,indexes.supplier);
      const skuKey=normalize(sku),nameKey=normalize(name);
      if(skuKey&&skuSeen.has(skuKey))errors.push(`Fila ${rowNo}: SKU repetido en el archivo (${sku}).`); else if(skuKey)skuSeen.add(skuKey);
      if(nameKey&&nameSeen.has(nameKey))errors.push(`Fila ${rowNo}: nombre repetido en el archivo (${name}).`); else if(nameKey)nameSeen.add(nameKey);
      const categoryValue=await prisma.category.findFirst({where:{name:{equals:category,mode:"insensitive"},status:Status.ACTIVO},select:{id:true}});
      const supplierValue=supplier?await prisma.supplier.findFirst({where:{name:{equals:supplier,mode:"insensitive"},status:Status.ACTIVO},select:{id:true}}):null;
      if(category&&!categoryValue)errors.push(`Fila ${rowNo}: la categoría «${category}» no existe o está inactiva.`);
      if(supplier&&!supplierValue)errors.push(`Fila ${rowNo}: el proveedor «${supplier}» no existe o está inactivo.`);
      const raw={sku,name,categoryId:categoryValue?.id||"",supplierId:supplierValue?.id||null,purchasePrice:get(r,indexes.purchase),salePrice:get(r,indexes.sale),minimumStock:get(r,indexes.minimum),unit:get(r,indexes.unit),description:get(r,indexes.description)||null,imageUrl:get(r,indexes.image)||null,status:get(r,indexes.status)||Status.ACTIVO};
      const result=productSchema.safeParse(raw); if(!result.success) errors.push(...result.error.issues.map(x=>`Fila ${rowNo}: ${x.path.join(".")}: ${x.message}`)); else parsed.push({row:rowNo,data:result.data});
    }
    if(!parsed.length && !errors.length) errors.push("El archivo no contiene productos para importar.");
    const skus=parsed.map(x=>x.data.sku), names=parsed.map(x=>x.data.name);
    const existing=await prisma.product.findMany({where:{OR:[{sku:{in:skus}},{name:{in:names,mode:"insensitive"}}]},select:{sku:true,name:true}});
    const existingSkus=new Set(existing.map(x=>normalize(x.sku))),existingNames=new Set(existing.map(x=>normalize(x.name)));
    for(const item of parsed) {if(existingSkus.has(normalize(item.data.sku)))errors.push(`Fila ${item.row}: el SKU «${item.data.sku}» ya está registrado.`);if(existingNames.has(normalize(item.data.name)))errors.push(`Fila ${item.row}: el nombre «${item.data.name}» ya está registrado.`);}
    if(errors.length)return NextResponse.json({error:"Importación cancelada. Corrige los errores indicados; no se registró ningún producto.",details:errors},{status:400});
    const data:Prisma.ProductCreateManyInput[]=parsed.map(({data:d})=>({sku:d.sku,name:d.name,description:d.description||null,imageUrl:d.imageUrl||null,categoryId:d.categoryId,supplierId:d.supplierId||null,purchasePrice:d.purchasePrice,salePrice:d.salePrice,minimumStock:d.minimumStock,unit:d.unit,status:d.status}));
    const result=await prisma.product.createMany({data});
    return NextResponse.json({created:result.count});
  } catch(error) { return NextResponse.json({error:error instanceof Error?error.message:"Error de importación."},{status:error instanceof AuthError?error.status:400}); }
}
