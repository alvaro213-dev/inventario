"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const template =
  "SKU,Nombre,Categoría,Proveedor,Precio compra,Precio venta,Stock mínimo,Unidad,Descripción,Imagen URL,Estado\n";

export function ProductImport() {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [details, setDetails] = useState<string[]>([]);
  const [ok, setOk] = useState(false);

  function downloadTemplate() {
    const blob = new Blob(["\uFEFF", template], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "plantilla-productos.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    setMessage("");
    setDetails([]);
    setOk(false);

    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/products/import", { method: "POST", body });
      const result = await response.json();

      if (!response.ok) {
        setMessage(result.error || "No se pudo importar el archivo.");
        setDetails(result.details || []);
        return;
      }

      setOk(true);
      setMessage(`Se registraron ${result.created} productos.`);
      router.refresh();
    } catch {
      setMessage("No se pudo procesar el archivo. Intenta nuevamente.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "Cargando productos…" : "Subir Excel y cargar productos"}
        </button>
        <button
          type="button"
          onClick={downloadTemplate}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Descargar plantilla
        </button>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="hidden"
          onChange={(event) => void upload(event.target.files?.[0])}
        />
      </div>
      <p className="mt-2 text-xs text-slate-600">
        Selecciona un archivo .xlsx o .csv y los productos se cargarán automáticamente. Máximo 10 MB.
      </p>
      {message && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-3 rounded-lg p-3 text-sm ${ok ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900"}`}
        >
          <p>{message}</p>
          {details.length > 0 && (
            <ul className="mt-2 max-h-40 list-inside list-disc overflow-auto">
              {details.map((item, index) => <li key={index}>{item}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
