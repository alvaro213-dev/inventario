import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireRole, sessionFromRequest } from "@/lib/auth";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    requireRole(await sessionFromRequest(request), [Role.ADMINISTRADOR, Role.OPERADOR]);
    const cloud = process.env.CLOUDINARY_CLOUD_NAME, preset = process.env.CLOUDINARY_UPLOAD_PRESET;
    if (!cloud || !preset) return NextResponse.json({ error: "Configura CLOUDINARY_CLOUD_NAME y CLOUDINARY_UPLOAD_PRESET para habilitar imágenes." }, { status: 503 });
    const form = await request.formData(), file = form.get("file");
    if (!(file instanceof File) || !file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Selecciona una imagen de hasta 5 MB." }, { status: 400 });
    const upstream = new FormData(); upstream.set("file", file); upstream.set("upload_preset", preset); upstream.set("folder", "inventario-pro/products");
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, { method: "POST", body: upstream });
    const body = await response.json();
    if (!response.ok || typeof body.secure_url !== "string") return NextResponse.json({ error: "El proveedor no pudo guardar la fotografía." }, { status: 502 });
    return NextResponse.json({ url: body.secure_url as string });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo cargar la imagen." }, { status: error instanceof AuthError ? error.status : 400 }); }
}
