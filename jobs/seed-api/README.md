# Seed API

Genera datos deterministas mediante `@vegyfresh/api-client`. El proceso es
idempotente: una segunda ejecución actualiza catálogos desalineados y no duplica
compras ni pedidos.

## Ejecución local

```bash
cp jobs/seed-api/.env.example jobs/seed-api/.env
# Configura SEED_API_BASE_URL y SEED_API_BEARER_TOKEN en jobs/seed-api/.env.
make -C jobs/seed-api run
```

`SEED_API_BEARER_TOKEN` es obligatorio. Proporciona un access token de desarrollo
emitido para la API por Auth0, perteneciente a un usuario vinculado a la
organización de destino y autorizado para administrar usuarios, catálogo,
inventario y pedidos. El proceso no renueva el token: si expira durante la
ejecución, obtén uno nuevo y vuelve a ejecutar el seed. La operación es
idempotente.

Puedes generar un token con el [comando de autenticación de Admin](../get-admin-token/README.md).

El archivo `.env` está ignorado por Git. `SEED_API_BASE_URL` del ejemplo usa una
dirección accesible desde el contenedor de herramientas. Para ejecutar
`pnpm run seed` directamente en el host, cambia `host.docker.internal` por
`localhost`.

Variables opcionales:

- `SEED_CONCURRENCY`: concurrencia para precios de productos. Por defecto, `10`.
- `SEED_TRANSACTIONAL_CONCURRENCY`: concurrencia para compras y pedidos; por defecto `3`.

## Comandos

```bash
make -C jobs/seed-api check
```

La implementación separa configuración, dominio, generadores puros, acceso al
API, servicios por agregado y utilerías. Las pruebas usan un API en memoria para
validar relaciones y ejecutar el flujo dos veces.

El seed espera a que se guarde cada usuario, proveedor, producto y cliente
antes de enviar el siguiente. La API calcula esos folios a partir de los
registros guardados.

El seed crea perfiles de negocio, no cuentas de Auth0. Para iniciar sesión en el
portal con un perfil generado, crea o usa una cuenta Auth0 de desarrollo y
vincula su identidad a ese perfil dentro de la organización correspondiente.
El correo coincidente por sí solo no establece el vínculo.

## Cargar 100 frutas y verduras en una lista existente

El catálogo contiene 40 frutas y 60 verduras con precios de ejemplo en MXN por
kilogramo o por pieza. Los productos nuevos se crean con stock cero, usando el
proveedor indicado. La carga conserva los precios y el inventario existentes.

```bash
COMPOSE_DISABLE_ENV_FILE=1 BASIC_PRODUCE_CATALOG=1 make -C jobs/seed-api basic-produce
```

Exporta `SEED_API_BEARER_TOKEN` en la terminal con un access token de la
organización autorizada para administrar el catálogo. Usa los UUID de una lista
de precios y un proveedor existentes en esa organización. Para una API local en
el puerto 3000 ejecuta primero la vista previa.

```bash
export SEED_API_BASE_URL=http://host.docker.internal:3000/api/v1
export BASIC_PRODUCE_PRICE_LIST_ID=UUID_DE_LA_LISTA
export BASIC_PRODUCE_SUPPLIER_ID=UUID_DEL_PROVEEDOR

COMPOSE_DISABLE_ENV_FILE=1 make -C jobs/seed-api basic-produce
COMPOSE_DISABLE_ENV_FILE=1 BASIC_PRODUCE_APPLY=1 make -C jobs/seed-api basic-produce
```

Ejecuta una sola carga a la vez. Si se interrumpe, repite el comando de
aplicación para completar los productos o precios pendientes.
