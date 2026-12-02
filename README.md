# Wets

Tienda de suplementos y skincare originales importados de USA, para Colombia. Sitio estático, liviano, con el mismo motor de compra de las landings de Importaciones JOG: carrito lateral, descuento por cantidad y formulario "Pide y paga al recibir" (contraentrega).

## Cómo se edita

Todo el contenido sale de dos archivos. Después de tocarlos se regenera el sitio:

```bash
node build.mjs
```

| Archivo | Qué contiene |
| --- | --- |
| `datos/config.mjs` | WhatsApp, dominio, datos legales, escalas de descuento, días de envío y devolución, puente de pedidos |
| `datos/productos.mjs` | Productos, objetivos ("¿Qué quieres cuidar?"), rutinas armadas, cartas del hero y destacados |
| `herramientas/fotos.mjs` | Convierte una imagen en las fotos del catálogo (WebP 900 y 440 px) |
| `herramientas/compartir.html` · `compartir.mjs` | La imagen que sale al compartir el enlace (WhatsApp, redes). Se edita el HTML y se corre `node herramientas/compartir.mjs`; luego se sube el `?v=` de `compartir.jpg` en `build.mjs` |
| `assets/wets.css` · `assets/wets.js` | Estilos y motor de compra (se editan a mano) |
| `build.mjs` | Genera `index.html`, `p/<producto>/`, `legal/`, `sitemap.xml`, `robots.txt`, `llms.txt`, `catalogo.json` |

No hay dependencias que instalar. Para ver el sitio en el computador:

```bash
node servir.mjs
```

Los HTML, `sitemap.xml`, `llms.txt`, `catalogo.json`, `assets/catalogo.js` y `assets/p/` son generados: no se editan a mano, se regeneran.

## Catálogo y fotos

El catálogo tiene los 26 productos reales del inventario, con descripciones tomadas de la página de cada marca (el enlace queda en cada ficha). Los precios son de referencia: confírmalos en `datos/productos.mjs`. Mientras `modoDemo` esté en `true`, el sitio muestra el aviso "Precios de referencia" y sale con `noindex`.

Cada producto tiene 3 o 4 fotos en `assets/fotos/<id>-N.webp`: estudio, ambiente y detalle, generadas con Higgsfield a partir del empaque oficial, y la foto oficial de la marca cuando sirve. Para cambiar una foto:

```bash
node herramientas/fotos.mjs <id-del-producto> <número> <archivo-o-url>
```

### Cositas bajo encargo

Son los productos disponibles de Las Cositas de María E (lascositasdemariae.com), con permiso de la tienda. Viven en `datos/encargo.json` y se muestran en `encargo/` (con buscador y grupos), en una sección de la portada y en su propia ficha. El precio es el de la tienda más `encargo.margen` de `datos/config.mjs` (por ahora 0: mismo precio de la tienda; con margen se redondea a ...900). La entrega sale de `encargo.diasMin` y `encargo.diasMax`.

Para actualizarlos, baja su catálogo (`https://www.lascositasdemariae.com/products.json?limit=250&page=1`, `page=2`, … unidos en un solo arreglo de productos) y corre:

```bash
node herramientas/encargo.mjs <productos.json>
```

Los productos bajo encargo no tienen descuento por cantidad ni cuentan para alcanzarlo. Los kits armados están en `datos/kits-encargo.mjs` (ids de `datos/encargo.json`); su precio es la suma de sus productos y el build quita del kit lo que se haya agotado.

La herramienta deja solo los disponibles, los agrupa, toma hasta 3 fotos por producto y las pasa a fondo rosa. Las fotos que ya existen no se repiten. Shopify limita las descargas seguidas: si responde 429, espera unos minutos.

## Antes de vender

1. Confirmar precios en `datos/productos.mjs` (y presentaciones marcadas como pendientes en el reporte de entrega).
2. Completar `whatsapp`, `empresa` (razón social, NIT, ciudad) y `geo` en `datos/config.mjs`.
3. Revisar que las promesas del sitio sean las que se van a cumplir: envío gratis, días de entrega, 30 días de cambios, garantía de originalidad.
4. Cambiar `modoDemo` a `false` y correr `node build.mjs`.

Los suplementos dietarios importados requieren registro sanitario INVIMA y los cosméticos, notificación sanitaria obligatoria. Los textos del sitio describen el producto sin prometer efectos de salud; conviene mantenerlos así.

## Cómo entra un pedido

El cliente llega al formulario por dos caminos: "Pedir y pagar al recibir" en la página de un producto (elige 1, 2 o 3 unidades) o "Pagar al recibir" desde el carrito. El descuento por cantidad se calcula sobre el total de unidades del pedido (`escalas` en la configuración: 5% con 2, 10% con 3 o más).

Según `pedidos.endpoint` en `datos/config.mjs`:

- **Vacío (hoy):** el pedido se arma como mensaje y se abre WhatsApp hacia el número configurado.
- **Con URL:** el formulario hace `POST` del pedido en JSON a ese puente.

### Conectar Dropi

Dropi no se llama desde el navegador (expondría el token de la tienda). Se usa un puente, igual que el de Tiendanube y Effi en JOG: un Cloudflare Worker que recibe el pedido, lo valida y crea la orden con recaudo en Dropi.

El puente recibe:

```json
{
  "productos": [{ "id": "creatina-...", "dropi": 12345, "nombre": "...", "cantidad": 2, "precio_unitario": 123405 }],
  "total": 246810, "descuento": 12990, "pago": "contraentrega",
  "nombre": "...", "telefono": "3001234567", "correo": "",
  "departamento": "Antioquia", "ciudad": "Medellín",
  "direccion": "...", "barrio": "...", "detalles": "",
  "origen": "https://.../p/creatina-.../"
}
```

y responde `{ "ok": true, "numero": "1234", "total": 246810 }` o `{ "ok": false, "problemas": ["mensaje para el cliente"] }`.

Para dejarlo listo: poner en cada producto el campo `dropi` con su id en Dropi, recalcular el total en el puente con los precios del servidor (no confiar en el que manda el navegador) y permitir CORS solo desde el dominio de la tienda. Los nombres de departamento y ciudad vienen de `assets/ciudades.json`.

## SEO y buscadores de IA (GEO)

- Todo el contenido está en el HTML: una página por producto con precio, ficha, uso y preguntas, sin depender de JavaScript.
- Datos estructurados: `OnlineStore`, `WebSite`, `ItemList`, `Product` con `Offer` (contraentrega, envío gratis, devolución), `BreadcrumbList` y `FAQPage`.
- `llms.txt` resume la tienda y el catálogo para asistentes; `catalogo.json` es el mismo catálogo en formato de máquina.
- `robots.txt` permite de forma explícita a Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, GPTBot, PerplexityBot, ClaudeBot, Claude-SearchBot, Google-Extended, Applebot y otros.
- `sitemap.xml` con todas las páginas y sus imágenes; metadatos `geo.*`, `hreflang es-CO`, canónicas y Open Graph.
- Clave IndexNow en la raíz. Al publicar cambios se avisa a Bing y compañía con:

```bash
curl "https://api.indexnow.org/indexnow?url=https://TU-DOMINIO/&key=b7d1f0a94c2e4e6f8a3d5c1e9f2b6a70"
```

Al salir de demo: registrar el dominio en Google Search Console y Bing Webmaster Tools y enviar el sitemap.

## Panel de publicaciones

En `https://wetssuplementos.web.app/panel/` se cambia, producto por producto, el precio, el precio tachado y el estado (visible, agotado u oculto). También sube o baja un porcentaje a todos los productos filtrados. La clave la crea quien abre el panel por primera vez.

- Los cambios se guardan en Supabase, proyecto `la-wets-pedidos`, esquema propio `tienda` (aparte de los pedidos de comida). El esquema está en `supabase/tienda.sql` y la conexión en `panel` de `datos/config.mjs`.
- La tienda los aplica en vivo (`assets/wets.js` lee `tienda_ajustes`): precios, % OFF, rutinas, carrito y opciones de 1-3 unidades. Un producto agotado u oculto no se puede comprar y sale del carrito.
- Al publicar, `build.mjs` también lee esos cambios y los deja en el HTML, para que buscadores y vistas previas vean el precio correcto.
- "Restablecer" borra el cambio y el producto vuelve al precio de `datos/productos.mjs` o `datos/encargo.json`.
- El panel (`panel/index.html`) se edita a mano; el build no lo genera.

## Publicación

La tienda vive en **https://wetssuplementos.web.app** (Firebase Hosting, proyecto `wetssuplementos`). Para regenerar y publicar: doble clic en `publicar.cmd`, o

```bash
node build.mjs && npx -y firebase-tools@latest deploy --only hosting --project wetssuplementos
```

(En PowerShell usar `npx.cmd`.) `firebase.json` deja fuera `al-barril/`, `datos/`, `herramientas/`, `supabase/` y los logos de trabajo. GitHub Pages sigue sirviendo la rama `main`, pero sus páginas apuntan (canónica) a la dirección nueva. Con dominio propio: conectarlo en Firebase Hosting, cambiar `url` en `datos/config.mjs` y regenerar.

## De dónde salen las tácticas de venta

| Táctica en Wets | Referente |
| --- | --- |
| Formulario contraentrega con escalas 1, 2 y 3 unidades | Importaciones JOG (formulario propio, estilo Releasit) |
| Carrito lateral con barra "agrega 1 más y ahorra" y productos sugeridos | Tiendanube de JOG, guías de bundles para suplementos |
| "¿Qué quieres cuidar?" (compra por objetivo) | The Ordinary (Common Concerns), JOG |
| Rutinas armadas con ahorro | Ritual (Starter Sets), The Ordinary (Sets) |
| Recomendador de 3 preguntas | Quizzes de rutina en skincare |
| Vencimiento visible y garantía de originalidad | iHerb (fecha de vencimiento en cada producto) |
| Franja de sellos de confianza bajo el hero | Ritual |
| Preguntas frecuentes que responden objeciones | Buenas prácticas de CRO |

No se incluyeron reseñas ni contadores de urgencia porque todavía no hay datos reales; el campo `resenas` de cada producto los activa cuando existan.
