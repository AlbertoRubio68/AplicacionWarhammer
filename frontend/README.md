# Codex Artificis · Interfaz

Consulta la [guía LOCAL y CI/CD](../README.md) para instalar ambos paquetes. Dentro de `frontend`, `npm start` sirve la edición en caliente sin sesión ni service worker. Para probar la PWA: `npm run build` y después `npm run preview`. Visita primero http://127.0.0.1:4173/fixture/owner para obtener la cookie ficticia y después http://127.0.0.1:4173/ en Chromium. También puedes visitar `/fixture/expired` o `/fixture/foreign` y volver a la raíz para comprobar la denegación. Para instalar, usa el menú del navegador. Sin conexión solo se abre la pantalla de acceso. Cierra la vista previa antes de `npm run e2e`.

Los iconos PNG incluidos se regeneran con `npm run icons`. El manifiesto declara variantes de 192 y 512 píxeles y una adaptable. La caché de Angular solo contiene recursos estáticos. El filtro es temporal; las marcas, el estado, la portada y los álbumes se recuperan desde el Worker al recargar. La vista previa usa D1 y R2 efímeros por proceso.
