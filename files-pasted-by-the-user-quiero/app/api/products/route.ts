import { Role, Status, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { AuthError, sessionFromRequest, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { productSchema } from "@/validations";

const failure = (error: unknown) => NextResponse.json({ error: error instanceof Error ? error.message : "Error" }, { status: error instanceof AuthError ? error.status : 400 });
export async function GET(request: NextRequest) {
  try {
    await sessionFromRequest(request);
    const params = request.nextUrl.searchParams;
    const q = (params.get("q") || "").trim().slice(0, 160);
    const categoryId = params.get("category") || undefined;
    const status = params.get("status");
    const stock = params.get("stock");
    const page = Math.max(1, Number(params.get("page")) || 1);
    const pageSize = [25, 50, 100].includes(Number(params.get("pageSize"))) ? Number(params.get("pageSize")) : 25;
    const sort = params.get("sort");
    const direction: Prisma.SortOrder = params.get("direction") === "desc" ? "desc" : "asc";
    const orderBy: Prisma.ProductOrderByWithRelationInput = sort === "sku" ? { sku: direction } : sort === "purchasePrice" ? { purchasePrice: direction } : sort === "salePrice" ? { salePrice: direction } : sort === "stock" ? { currentStock: direction } : { name: direction };
    const where: Prisma.ProductWhereInput = {
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { id: { contains: q, mode: "insensitive" } }] } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(status === "ACTIVO" || status === "INACTIVO" ? { status: status as Status } : {}),
      ...(stock === "agotado" ? { currentStock: 0 } : stock === "bajo" ? { currentStock: { gt: 0, lte: prisma.product.fields.minimumStock } } : stock === "disponible" ? { currentStock: { gt: prisma.product.fields.minimumStock } } : {}),
    };
    const [total, products] = await prisma.$transaction([
      prisma.product.count({ where }),
      prisma.product.findMany({ where, include: { category: { select: { id: true, name: true } }, supplier: { select: { id: true, name: true } } }, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return NextResponse.json({ products, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest) {
  try { requireRole(await sessionFromRequest(request), [Role.ADMINISTRADOR, Role.OPERADOR]); const parsed = productSchema.parse(await request.json()); const data = { ...parsed, imageUrl: parsed.imageUrl || null, supplierId: parsed.supplierId || null, description: parsed.description || null }; const product = await prisma.product.create({ data }); return NextResponse.json(product, { status: 201 }); } catch (error) { return failure(error); }
}
