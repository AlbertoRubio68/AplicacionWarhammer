# AplicacionWarhammer

Diario web de pintura de miniaturas. El objetivo es poder volver a una miniatura meses después y recuperar las pinturas, las mezclas y los pasos utilizados, junto con fotografías del proceso.

## Estado

Codex Artificis · LOCAL. PWA con sesión privada, fichas, recetas por zonas y álbumes. La interfaz lee D1 y R2 a través del Worker. Solo datos ficticios en pruebas; sin alta manual web ni publicación.

## Arquitectura prevista

- **Interfaz:** Angular 22, Angular Material y CDK 22, TypeScript 6.0.x, SCSS, Signals y RxJS. Soporte PWA.
- **API y datos:** Cloudflare Workers con Hono, D1 con Drizzle ORM y R2 para fotografías.
- **Alojamiento y acceso:** Cloudflare Pages y Access.
- **Herramientas:** Node.js 26, npm, Wrangler, Vitest, Playwright y GitHub Actions.

## Ramas y entornos

- **LOCAL**: rama de trabajo derivada de `develop`. Sin Docker, login ni credenciales. `workers/api/wrangler.jsonc` solo para emulación, con identificador ficticio. No usar `--remote` ni desplegar esa configuración.
- **DEV**: `develop` protegida; Pages y Worker de desarrollo tras Access, D1 y R2 independientes en la UE. Solo datos ficticios.
- **PROD**: `main` protegida; recursos propios, sin compartir bases, objetos ni secretos con DEV. No copiar datos a otros entornos. Una fusión no despliega.

## Reproducción LOCAL (CA-12)

Desde la raíz, en una shell POSIX con Node 26 y npm local (probado con 26.15.1 y 12.2.2). Se necesita acceso inicial al registro npm y a la descarga oficial de Chromium, y las bibliotecas de ejecución de Chromium. No instalar CLI globales. Conservar ambos `package-lock.json`.

```sh
mkdir -p .cache/tmp
export TMPDIR="$PWD/.cache/tmp" npm_config_cache="$PWD/.cache/npm"
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.cache/pw" XDG_CONFIG_HOME="$PWD/.cache/config"
export NG_CLI_ANALYTICS=false WRANGLER_SEND_METRICS=false
npm --prefix frontend ci --ignore-scripts --no-fund --no-audit
npm --prefix workers ci --ignore-scripts --no-fund --no-audit
frontend/node_modules/.bin/playwright install chromium --only-shell
node --test workers/health.test.mjs
npm --prefix workers run typecheck
npm --prefix workers run db:migrate:local
npm --prefix workers test
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run e2e
```

La migración idempotente prepara `.wrangler` local. Vitest usa otro estado desechable (`persist: false`): aplica la sentencia SQL, inserta y consulta una fila con Drizzle y comprueba contenido y metadatos de un objeto R2 ficticio. No se necesitan rutas públicas de lectura o escritura. La prueba Playwright sirve `frontend/dist/frontend/browser` en el puerto 4173, consulta los errores de instalación de Chromium y comprueba recarga y navegación sin red. [Instalación manual y vista previa](frontend/README.md).

Para desarrollo, `npm --prefix frontend start` (puerto 4200) y, en otra terminal con las mismas variables, `npm --prefix workers run dev -- --port 18787`. Verificar `curl -i http://127.0.0.1:18787/health`: 200, `no-store` y entorno `local`. Detener con Ctrl+C. El Worker original conserva la lista permitida `dev`/`prod`; la entrada Hono local solo acepta `local`.

## Acceso privado (CA-11, solo LOCAL)

El mismo comando `npm --prefix frontend run e2e` ejecuta la matriz de acceso y la PWA. El servidor de prueba escucha solo en loopback. Simula el borde de Access con cookie HttpOnly, claves efímeras y JWT firmados; llama al middleware real de `frontend/functions` y al Hono real en Node con D1/R2 efímeros de Wrangler. No simula la respuesta de los endpoints. Las rutas `/fixture/*` y la simulación de salida pertenecen exclusivamente a `scripts/local-access.mjs`, nunca al artefacto Angular ni a Functions. `ng serve` por sí solo no autentica; Wrangler sin configuración de sesión rechaza los datos.

Contrato de integración, sin cambios remotos: Access debe cubrir todo el origen Pages y sus alias. Pages reenvía solo `Cf-Access-Jwt-Assertion` mediante un binding privado `API` al Worker, sin ruta pública alternativa. El Worker requiere `ACCESS_ISSUER` (emisor exacto), `ACCESS_AUD` (aplicación de Pages), `ACCESS_OWNER` (sub autorizado) y `ACCESS_JWKS` (JSON con `keys` públicas de confianza del equipo). Mantenerlos fuera del repositorio y separados por entorno; renovar el conjunto de claves al rotar Access. No se descargan claves en LOCAL. Firma RS256, tipo de aplicación, vigencia e identidad se validan en cada petición. La salida usa `/cdn-cgi/access/logout`; el cierre real en el proveedor y la configuración del borde quedan sin verificar hasta una autorización independiente.

Web, `/api/session`, `/api/miniatures` y `/api/images/:id`: 200 con permiso, 401 sin sesión o caducada, 403 para otro sujeto. D1 filtra por propietario y no asigna automáticamente filas anteriores; una foto ajena devuelve 404 antes de consultar R2. Sin enlaces públicos a objetos. No guardar datos personales en los assets: el service worker solo conserva la carcasa estática. Sin red la recarga muestra el bloqueo, no el cuaderno. Salir requiere red para cerrar Access; se bloquean las pestañas abiertas y no se almacena el JWT en Angular.

## Fichas y fotografías privadas (05)

`db:migrate:local` utiliza el historial de migraciones de Wrangler. `0002_journal.sql` mantiene las fotos anteriores como referencias y crea un diario por relación de propiedad. `journals.guide` contiene el documento de la unidad (contrato TypeScript en `frontend/src/app/core/codex.model.ts`, ejemplo ficticio en `workers/test/guide.mjs`). Cada zona tiene pasos ordenados, con componentes en orden; sin `drops` para pintura sin mezclar. `detail` identifica una imagen de esa ficha. Las marcas son voluntarias, no acreditan pinturas usadas. El estado no altera el alta ni oculta la guía.

Escrituras relativas a `/api/miniatures/:id/`, solo con sesión titular, origen propio y `X-Codex: 1`:

- `PATCH status/{en_curso|terminado}`, `PATCH mark/{zona}-{paso}-{0|1}` (índices desde cero), `PATCH cover/{idFoto|auto}`. Portada automática: primera final, en su defecto último progreso o referencia.
- `POST progress` o `POST final`: un WebP por solicitud, sin nombre ni texto. JPEG, PNG y WebP decodificados por el navegador con orientación, lienzo opaco hasta 2560 px, calidad 0,88, solo bloque VP8. El Worker comprueba estructura, dimensiones y límite de 12 MiB, no decodifica el contenido. Identidad estable por ficha, álbum y bytes; una respuesta perdida permite repetir sin duplicar ni reordenar. D1 y R2 no comparten transacción: si falla D1 tras escribir en R2, el objeto queda privado sin ruta de lectura hasta reintentar.
- `DELETE photos/:idFoto` solo para progreso o resultado. La selección manual se libera al borrar la foto. La interfaz vuelve a consultar D1 tras los cambios.

Para verificar, ejecutar `npm --prefix frontend run build` y `npm --prefix frontend run e2e` con las variables anteriores. `journal.spec.ts` comprueba reconsulta sin Hermes y `photos.spec.ts` usa imágenes sintéticas con orientación EXIF. La vista previa se reinicia con datos ficticios al cerrar el proceso; las recargas del navegador conservan el estado en D1/R2 emulados.

## Alta privada desde Hermes · contrato LOCAL (06)

[Contrato de wh-pintor y aprobación](workers/hermes/README.md). Con las dependencias de ambos directorios y Chromium instalados como arriba, ejecutar `npm --prefix workers test -- intake` y, tras compilar Angular, `npm --prefix frontend run e2e -- intake`. Sin perfil conectado ni API de alta en la web.

## Propuesta CI/CD (no activada)

Mantener la CI de salud sin secretos. Con aprobación previa para modificar workflows, añadir en PR a `develop` y `main` la secuencia LOCAL anterior en un ejecutor compatible con Chromium, permisos de solo lectura y sin credenciales de despliegue. Exigir revisión de wh-qa y pruebas verdes. No ejecutar código de PR con secretos.

Solo tras autorización expresa de Alberto y validación de sesión y privacidad: promoción manual desde `develop` a DEV, configuración separada de la local, credenciales mínimas por entorno y comprobaciones de Access, salud y PWA. Para PROD exigir aprobación específica sobre `main`, artefacto identificado por revisión, copia de seguridad previa a migraciones y plan de reversión a la versión anterior compatible. No incluir datos ni secretos en artefactos, cachés o registros. Sin despliegues automáticos ni gastos.

## Privacidad

Este repositorio es público. Utiliza solo datos ficticios para pruebas. No incluyas credenciales, fotografías personales, inventarios, recetas privadas ni copias de bases de datos.
