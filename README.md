# AplicacionWarhammer

Diario web de pintura de miniaturas. El objetivo es poder volver a una miniatura meses después y recuperar las pinturas, las mezclas y los pasos utilizados, junto con fotografías del proceso.

## Estado

Repositorio en preparación. Aún no hay una aplicación ejecutable ni despliegues.

## Arquitectura prevista

- **Interfaz:** Angular 22, Angular Material y CDK 22, TypeScript 6.0.x, SCSS, Signals y RxJS. Soporte PWA.
- **API y datos:** Cloudflare Workers con Hono, D1 con Drizzle ORM y R2 para fotografías.
- **Alojamiento y acceso:** Cloudflare Pages y Access.
- **Herramientas:** Node.js 26, npm, Wrangler, Vitest, Playwright y GitHub Actions.

## Ramas y entornos

El desarrollo local (LOCAL) se hará en ramas de trabajo. `develop` será la rama de integración para DEV y `main` la referencia para PROD. Los despliegues no están configurados.

## Privacidad

Este repositorio es público. Utiliza solo datos ficticios para pruebas. No incluyas credenciales, fotografías personales, inventarios, recetas privadas ni copias de bases de datos.
