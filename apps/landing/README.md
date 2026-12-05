# Landing pública de VegyFresh

Landing de `vegyfresh.mx`, hecha con TanStack Start, React, TypeScript y
Tailwind CSS. Nitro genera el HTML de `/` durante la compilación. El navegador
puede leer la página y abrir el enlace de contacto sin ejecutar JavaScript.

Instala las dependencias con `corepack pnpm install --frozen-lockfile` usando
Node.js 24. Ejecuta `make dev` para desarrollo, `make check` para validar o
`make preview` para servir el resultado estático en `http://127.0.0.1:4175`.

## Docker

Ejecuta `make docker-build` y `make start` desde esta unidad. La imagen
compila con Node 24 y pnpm, y sirve el resultado con nginx sin privilegios.
El puerto local predeterminado es `4175`. El enlace de contacto se define
al construir la imagen.

## Netlify

Usa `apps/landing` como directorio base del sitio. La configuración de la unidad
ejecuta `pnpm run build` y publica `dist`. El sitio funciona como archivos
estáticos y no necesita Netlify Functions.

## Contacto

WhatsApp es la acción principal. El botón queda desactivado mientras falta un
enlace válido. Facebook está en el pie. Para activar WhatsApp, configura
`VEGYFRESH_WHATSAPP_URL` con el enlace oficial
del nombre de usuario de VegyFresh en WhatsApp Business y vuelve a compilar.
La compilación rechaza enlaces con números de teléfono, enlaces cortos opacos
y parámetros. Antes de activar el enlace, prueba desde una cuenta que no
tenga guardado el número que se abre el chat correcto y que el número sigue
oculto.
