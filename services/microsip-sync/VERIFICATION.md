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

## Guion del piloto autorizado con ejecutables x86 en Windows

Usar una empresa desechable y un pedido de VegyFresh creado para esta prueba. No
apuntar la configuración a una empresa de cliente. Conservar la configuración,
el historial SQLite y la evidencia operativa en una ubicación privada; no subir
credenciales, correspondencias ni datos de la empresa al repositorio.

1. **Carga y licencia.** En la máquina Windows autorizada con las dependencias
   x86 de Microsip, ejecutar
   `Microsip.Diagnostic.exe inspect RUTA_DLL` y después `connect RUTA_DLL` según
   [diagnostic/README.md](diagnostic/README.md). Registrar versión, hash,
   arquitectura, exports, códigos de conexión y liberación de licencia. Un
   `connect` exitoso acredita solo esa sesión y esa empresa.
2. **Correspondencias.** Verificar en Microsip empresa, sucursal, almacén,
   cliente, artículos y unidad de venta. Registrar las claves y los IDs en
   `native.local.json` privado; confirmar el folio exacto del artículo y la
   serie del consecutivo de pedidos. Marcar `catalogMappingsVerified=true`
   únicamente después de comprobarlos. La validación local del puente no
   sustituye estas consultas manuales.
3. **Pedido controlado.** Configurar `since` y `statuses: ["APPROVED"]` para
   acotar el piloto.
   Antes de ejecutar, consultar todas las páginas de `GET /orders` y comprobar
   manualmente qué pedidos de WhatsApp aprobados serían elegibles, incluyendo
   los ya presentes en `history`. El CLI no tiene modo de simulación previa:
   `since` y `statuses` por sí solos no aseguran que haya un único pedido.
   Ejecutar `once` con el adaptador Microsip cuando el único pedido elegible sea
   el de prueba. Revisar `history` antes de otro ciclo. Comprobar en Ventas que
   existe un solo documento con referencia `vegyfresh:<organization UUID>:<order UUID>`,
   cliente, almacén, folios, cantidades y unidades esperados. Comparar precio,
   descuento e impuestos calculados por Microsip con la lista del cliente; el
   sincronizador envía `-1` para precio y descuento y no envía importes de
   VegyFresh.
4. **Folio y recuperación.** Anotar el folio que muestra Ventas y comprobar el
   estado `review` del historial: el puente solo conoce el ID interno. Tras
   verificar el documento, detener el servicio y ejecutar `resolve` con ese
   folio; un segundo `once` debe omitir el pedido. Para probar interrupciones,
   usar otro pedido de prueba y cortar el proceso durante la aplicación. Antes
   de cualquier reintento, buscar manualmente la referencia y confirmar que
   no hay documento ni trabajo pendiente capaz de aparecer después. Si existe,
   usar `resolve`; si se acredita ausencia duradera y el historial ya salió de
   `submitting`, usar `retry --confirmed-absent` y vigilar el siguiente ciclo.
   Nunca repetir una escritura incierta solo porque el proceso terminó o
   `lookup` devolvió `unknown`.

Registrar por cada caso el pedido de prueba, hora, resultado de `history`, folio
visto en Ventas y comparación de renglones. Una aplicación sin folio comprobado,
una diferencia de precio o unidad, o una referencia no localizable deja el piloto
pendiente de revisión; no habilitar ciclos continuos con pedidos reales.
