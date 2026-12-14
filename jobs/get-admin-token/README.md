# Obtener un token de VegyFresh Admin

Este comando usa Node.js 24 y el inicio de sesión de Auth0. Ejecuta los comandos
desde la raíz del repositorio.

```sh
cp jobs/get-admin-token/.env.example jobs/get-admin-token/.env
```

Completa el archivo con los datos del tenant de desarrollo de Auth0.

| Variable | Valor en Auth0 |
| --- | --- |
| `OIDC_ISSUER` | URL HTTPS del tenant |
| `OIDC_ADMIN_CLIENT_ID` | **Client ID** de la aplicación Admin |
| `OIDC_API_AUDIENCE` | **Identifier** de la API de VegyFresh |
| `OIDC_ADMIN_CLIENT_SECRET` | **Client Secret** de la aplicación Admin |

Agrega `http://127.0.0.1:8765/callback` a **Allowed Callback URLs** de la
aplicación Admin y conserva el callback del frontend en la lista. Copia la URL
exacta, incluyendo `http`, el host, el puerto y la ruta. Las variables que
exportes en la terminal tienen prioridad sobre el archivo de esta unidad.

```sh
SEED_API_BEARER_TOKEN="$(make token)" && export SEED_API_BEARER_TOKEN
```

Abre la URL que muestra la terminal e inicia sesión con un usuario autorizado
para acceder a la API. La terminal también muestra el callback que debes
registrar en Auth0. El token queda en la terminal actual. Puedes usarlo
para ejecutar el [seed de datos](../seed-api/README.md).

```sh
make -C jobs/get-admin-token check
```
