# Verificación de la migración .NET

La verificación previa a la división en PRs se ejecutó el 17 de noviembre de
2026 desde una Mac ARM64, usando contenedores Linux con SDK .NET 10.

| Comprobación | Resultado y alcance |
| --- | --- |
| `make check` | Formato del motor, CLI, pruebas y puente; compilación con advertencias como errores; 49 pruebas aprobadas; build sin advertencias ni errores |
| `make reference-check` | Lint, tipos, pruebas y build de la referencia TypeScript aprobados dentro del tooling Docker |
| Compatibilidad SQLite | Las clases TypeScript originales generaron historial v1 con intención `submitting` y recibo simulado. .NET abrió ambos archivos y concilió a `synced` conservando `SIM-00000001`; TypeScript releyó la transición y recibo. Solo fixtures temporales |
| `make publish-windows` | Publicación autocontenida de CLI, NativeHost y diagnóstico; `file` identificó los tres `.exe` como PE32 Intel 80386 |
| Imagen Docker .NET | Construida desde fuentes sin copiar binarios locales; ejecución `once` sin token terminó con código 1 antes de enviar una petición a la API |
| Compose | `docker compose -f services/microsip-sync/compose.yml config --quiet` aprobado |
| Cambios | `git diff --check` aprobado durante esta verificación local |

Durante la división en PRs se repitieron las comprobaciones de la referencia
TypeScript y del motor portable. En el PR portable pasaron las 39 pruebas de
`make check` y las 40 pruebas con el fixture SQLite entre ambos runtimes. Se
repitieron la validación de Compose y la compilación de la imagen .NET. La
ejecución de `once` sin token salió con código 1. En el PR del puente Windows
se repitió `make check`: 49 pruebas aprobadas, formato y build sin errores.
`make publish-windows` produjo los tres ejecutables; `file` identificó cada
uno como PE32 Intel 80386. Compose y `git diff --check` también aprobaron.
No se ejecutó Windows ni una DLL real. La contención simultánea del bloqueo
entre procesos TypeScript y .NET y la parada ordenada por SIGTERM no se probaron.

Las pruebas portables cubren cantidades y relaciones, aislamiento, elegibilidad
y aprobaciones posteriores, paginación/envelopes/orden/repeticiones, tokens
rotativos, refresco previo, intención durable, eventos inmutables, reintentos,
folios simulados persistentes, bloqueo entre procesos y liberación al morir,
reinicio antes y después de commit simulado, pérdida de respuesta, recibos
inválidos, interrupción con confirmación tardía y CLI contra HTTP local.

La interfaz nativa falsa comprueba conexión, selección de base de Ventas,
encabezado con referencia completa y `PLHandle=-1`, renglones con precio y
descuento `-1`, aplicación, orden de llamadas, aborto y limpieza ante fallos.
También comprueba que validar no escriba y que correspondencias incompletas o
sin evidencia local se rechacen. Estas pruebas no cargan una DLL real.

Los fuentes usados para contrastar declaraciones fueron los Pascal y el manual
Ventas del paquete API 2026 disponible localmente. No se distribuyen la DLL ni
credenciales. Microsoft.Data.Sqlite 10.0.12 y SQLitePCLRaw.bundle_e_sqlite3 3.0.5
se restauraron sin advertencias de vulnerabilidad; no se deshabilitó la auditoría.

## Verificación en Windows del 1 de diciembre de 2026

- En Windows 11 ARM64 bajo Parallels, `Microsip.Diagnostic.exe` x86 cargó la DLL
  oficial de la API 2026. La inspección nativa confirmó las 15 funciones usadas
  por el diagnóstico y el puente. La instalación tenía Ventas 7.22.2.0 y
  Firebird 5.0.3.
- El sincronizador publicado para Windows leyó un pedido de una API HTTP local
  de prueba. El simulador registró el pedido y omitió el mismo pedido en el
  segundo ciclo. Con el puente real, Firebird rechazó la autenticación ficticia
  (`DBConnect` código 4) y el sincronizador guardó el motivo en el historial.
- Un proceso de prueba quedó bloqueado durante la aplicación simulada. El
  sincronizador lo terminó, dejó el pedido en revisión en 27,7 segundos desde
  el inicio del ciclo y omitió el pedido en el ciclo siguiente.
- `make check` pasó las 54 pruebas. `make publish-windows` generó los
  ejecutables x86. La verificación usó datos ficticios y ninguna empresa real.

## Pendiente en una empresa de prueba

- Comportamiento con la DLL real si se bloquea la entrada estándar o quedan
  abiertos los canales de salida.
- Conexión autorizada, compatibilidad con los metadatos de la empresa y licencia.
- Correspondencias de clientes, folios, IDs, unidad de venta, almacén y sucursal.
- Validaciones comerciales, stock, precios, descuentos e impuestos reales.
- Obtención fiable de folio y búsqueda por referencia después de interrupciones.

El puente conserva `lookup=unknown`. Incluso después de una aplicación exitosa,
solo se obtiene un ID interno; no se inventa un folio. El motor deja el pedido
en revisión hasta que un operador compruebe el documento y registre su folio.
La publicación x86 no constituye certificación ni autorización de producción.
