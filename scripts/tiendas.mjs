// Lectura de tiendas: precio, precio de lista, cuotas, stock y talles de una página de producto.
// La usan el robot diario (actualizar-precios.mjs) y el buscador de ofertas (buscar-ofertas.mjs).
//
// Plataformas: VTEX (Sporting, Asics, Topper, Dash...), Salesforce (Dexter, Moov, New Balance), Magento (Gostore),
// Tiendanube (TodoTrail...), Shopify y WooCommerce. Si no reconoce la plataforma, usa los datos estándar de
// producto (JSON-LD) o las etiquetas de precio de la página.

/* UA_ROBOT (variable de entorno) lo reemplaza: los workflows de fichas, fotos y colores se identifican como TrotecitoBot */
export const UA = process.env.UA_ROBOT || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const dormir = ms => new Promise(r => setTimeout(r, ms));

/* ruta "normalizada" para comparar: sin barra final, en minúsculas y sin el prefijo de idioma */
const ruta = u => decodeURIComponent(new URL(u).pathname).toLowerCase().replace(/\/+$/, "").replace(/^\/(es|es-ar|ar)(?=\/)/, "");
/* producto: si la tienda redirige a otra página (la portada, una búsqueda, la categoría), el producto ya no existe */
export async function traer(url, json = false, producto = false) {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "es-AR,es;q=0.9", Accept: json ? "application/json" : "text/html" },
    redirect: "follow", signal: AbortSignal.timeout(25000) });
  /* redirige al mismo producto con otra dirección (cambia la categoría, el color, el idioma): sigue siendo él si conserva el código o el nombre */
  const mismo = () => { const a = ruta(url), b = ruta(r.url); if (a === b) return true;
    const clave = a.split("/").filter(Boolean).pop()?.replace(/\.html?$/, "") || ""; const cod = (clave.match(/[a-z0-9]*\d[a-z0-9]{4,}/gi) || []).pop();
    return (clave.length > 6 && b.includes(clave)) || (!!cod && b.includes(cod.toLowerCase())); };
  if (producto && r.redirected && !mismo()) throw new Error(`HTTP 404 · la tienda redirige a ${new URL(r.url).pathname} (el producto ya no está)`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return json ? r.json() : r.text();
}

/* La página del producto tal como la abre una persona. Sirve para las tiendas que el robot lee por otro lado (la API de
   VTEX, el archivo del marcador): ahí el precio puede estar bien y el link, roto. Devuelve { ok } o { ok: false, motivo }.
   "dudoso" no alcanza para borrar: la tienda no respondió o bloquea, y eso no dice nada del producto. */
const NO_EXISTE = /(producto|p[aá]gina|art[ií]culo)\s+(que\s+busc[aá]s\s+)?(no\s+existe|no\s+(fue\s+|est[aá]\s+)?(encontrad[oa]|disponible)|inexistente)|no\s+(pudimos\s+encontrar|encontramos)\s+(el|este|la|lo)\s+(producto|p[aá]gina|que)|error\s+404|404\s*[-–|]\s*(p[aá]gina|not found)|page not found|p[aá]gina no encontrada|oops|ups[,!]/i;
const limpio = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&[a-z#0-9]+;/g, " ").replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2").replace(/[^a-z0-9]+/g, " ").trim();
/* Páginas de error que responden "200 OK" y abajo recomiendan otros productos (Tiendanube): el botón de compra y el precio
   que se ven son de los recomendados. Estas frases mandan aunque haya botón de compra. */
const ERROR_404 = /error\s*[-–:]?\s*404|404\s*[-–:]\s*(error|p[aá]gina|not found)|la\s+p[aá]gina\s+que\s+(est[aá]s\s+buscando|busc[aá]s)\s+no\s+existe|p[aá]gina\s+no\s+encontrada|page\s+not\s+found/i;
export const esPagina404 = h => ERROR_404.test(String(h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
export async function verPagina(url, m) {
  let r, h;
  try {
    r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "es-AR,es;q=0.9", Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(25000) });
    h = await r.text();
  } catch (e) { return { ok: false, dudoso: true, motivo: `no respondió (${e.name === "TimeoutError" ? "tardó demasiado" : e.message})` }; }
  if (r.status === 404 || r.status === 410) return { ok: false, motivo: `HTTP ${r.status}: la página no existe` };
  if (!r.ok) return { ok: false, dudoso: true, motivo: `HTTP ${r.status}` };
  const a = ruta(url), b = ruta(r.url);
  if (r.redirected && a !== b) {
    const clave = a.split("/").filter(Boolean).pop()?.replace(/\.html?$/, "") || "", cod = (clave.match(/[a-z0-9]*\d[a-z0-9]{4,}/gi) || []).pop();
    if (!((clave.length > 6 && b.includes(clave)) || (cod && b.includes(cod.toLowerCase())))) return { ok: false, motivo: `la tienda manda a otra página (${new URL(r.url).pathname + new URL(r.url).search})` };
  }
  const titulo = ((h.match(/<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i) || h.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || "").trim();
  const arriba = h.slice(0, 120000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  const carrito = /agregar al carrito|añadir al carrito|comprar ahora|add to cart|agregar a la bolsa|"@type"\s*:\s*"Product"/i.test(h);
  if (esPagina404(h) || NO_EXISTE.test(titulo) || (!carrito && NO_EXISTE.test(arriba))) return { ok: false, motivo: "la página dice que el producto no existe", titulo };
  /* ¿es el producto que decimos? El título tiene que nombrar el modelo (las palabras y el número de versión) */
  if (m && titulo) {
    const t = ` ${limpio(titulo + " " + decodeURIComponent(new URL(r.url).pathname))} `, pal = limpio(`${m.mod} ${m.ver || ""}`).replace(/\(.*?\)/g, " ").split(" ").filter(w => w && !["gtx", "v", "de", "la"].includes(w));
    const faltan = pal.filter(w => !t.includes(` ${w} `));
    if (pal.length && faltan.length === pal.length) return { ok: false, motivo: `la página muestra otra cosa: "${titulo.slice(0, 70)}"`, titulo };
  }
  return { ok: true, titulo };
}

/* Talles: se guardan solo los que tienen stock. "38-38.5" (Dexter) vale por los dos. AR = numeración argentina;
   US = numeración de EE. UU. (New Balance), que no se convierte porque la equivalencia cambia según la marca. */
export const talleAR = v => String(v).trim().replace(",", ".").replace(/\s*(ar|arg)$/i, "").split(/\s*-\s*/).filter(x => /^\d{2}(\.5)?$/.test(x) && +x >= 30 && +x <= 50);
export const ordenar = arr => [...new Set(arr)].sort((a, b) => parseFloat(a) - parseFloat(b));
export const num = v => (v == null || v === "" ? null : Math.round(parseFloat(String(v).replace(/[^\d.]/g, ""))));
const desescapar = s => s.replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'");
const cuotasDe = texto => +((texto.match(/Cuotas habituales\s*(\d+)\s*Cuotas sin inter/i) || texto.match(/(\d+)\s*cuotas sin inter[eé]s/i) || [])[1] || 0);
/* primero numeración argentina; si la tienda usa la de EE. UU. ("US 9 - 27cm"), se guarda como US */
/* "US 9 - 27cm" o, en las unisex, "US M10 / US W11" (se toma la de hombre) */
const talleUS = v => { const m = String(v).match(/\bUS\s*M?\s*(\d{1,2}(?:[.,]5)?)(?![\d.,])/i); return m ? [m[1].replace(",", ".")] : []; };
const conTalles = (lista) => {
  const t = ordenar(lista.flatMap(talleAR)); if (t.length) return { talles: t, sistema: "AR" };
  const u = ordenar(lista.flatMap(talleUS)); return u.length ? { talles: u, sistema: "US" } : {};
};

/* ---------- VTEX ---------- */
async function vtex(url) {
  const u = new URL(url);
  const prods = await traer(`${u.origin}/api/catalog_system/pub/products/search${u.pathname}`, true);
  const p = prods[0];
  if (!p) throw new Error("HTTP 404 · producto no encontrado");
  const ofertas = p.items.flatMap(i => i.sellers.map(s => s.commertialOffer)).filter(o => o.AvailableQuantity > 0 && o.Price > 0);
  if (!ofertas.length) return { sinStock: true };
  const o = ofertas.sort((a, b) => a.Price - b.Price)[0];
  const cuotas = Math.max(0, ...(o.Installments || []).filter(x => x.InterestRate === 0).map(x => x.NumberOfInstallments));
  const talles = p.items.filter(i => i.sellers.some(s => s.commertialOffer.AvailableQuantity > 0)).map(i => {
    const k = (i.variations || []).find(v => /talle|size|tama/i.test(v)); return k ? (i[k] || [])[0] || "" : ""; });
  return { precio: num(o.Price), antes: o.ListPrice > o.Price * 1.01 ? num(o.ListPrice) : null, cuotas, ...conTalles(talles) };
}

/* ---------- Salesforce: el stock por talle llega por Product-Variation ---------- */
async function tallesSfcc(url, h) {
  const ruta = (h.match(/\/on\/demandware\.store\/(Sites-[^/"']+\/[^/"']+)\/Product-Variation/) || [])[1];
  const pid = (h.match(/data-pid="([^"]+)"/) || [])[1] || (new URL(url).pathname.match(/([A-Z0-9][A-Z0-9_-]+)\.html$/) || [])[1];
  if (!ruta || !pid) return {};
  try {
    const j = await traer(`${new URL(url).origin}/on/demandware.store/${ruta}/Product-Variation?pid=${encodeURIComponent(pid)}&quantity=1`, true);
    const a = (j.product?.variationAttributes || []).find(x => x.id === "size");
    if (!a) return {};
    const disp = a.values.filter(v => v.selectable).map(v => String(v.value ?? v.displayValue));
    const ar = ordenar(disp.flatMap(talleAR));
    if (ar.length && ar.length >= disp.length * 0.8) return { talles: ar, sistema: "AR" };
    const us = ordenar(disp.filter(x => /^\d{1,2}(\.5)?$/.test(x)));
    return us.length ? { talles: us, sistema: "US" } : { talles: [], sistema: "AR" };
  } catch { return {}; }
}

/* ---------- Magento: talles en el jsonConfig del producto configurable ---------- */
function magento(h, texto) {
  const precio = num((h.match(/data-price-type="finalPrice"[^>]*data-price-amount="([\d.]+)"/) || h.match(/product:price:amount"\s+content="([\d.]+)"/) || [])[1]);
  if (!precio) return null;
  const lista = num((h.match(/data-price-type="oldPrice"[^>]*data-price-amount="([\d.]+)"/) || [])[1]);
  let tall = {};
  const i = h.indexOf('"jsonConfig"');
  if (i > 0) {
    const s = h.slice(h.indexOf("{", i)); let d = 0, j = 0;
    for (; j < s.length; j++) { if (s[j] === "{") d++; else if (s[j] === "}" && --d === 0) break; }
    try {
      const cfg = JSON.parse(s.slice(0, j + 1));
      const a = Object.values(cfg.attributes || {}).find(x => /size|talle/i.test(x.code + " " + x.label));
      if (a) { const disp = a.options.filter(o => o.products?.length).map(o => o.label); tall = conTalles(disp); if (!disp.length) tall = { talles: [], sistema: "AR" }; }
    } catch {}
  }
  const r = { precio, antes: lista > precio * 1.01 ? lista : null, cuotas: cuotasDe(texto), ...tall };
  if (r.talles && !r.talles.length) r.sinStock = true;
  return r;
}

/* ---------- Tiendanube: variantes en data-variants ---------- */
function tiendanube(h, texto) {
  /* la página trae también "compra rápida" de otros productos (recomendados, carrito): vale el bloque del producto principal */
  const todos = [...h.matchAll(/data-variants=(?:"([^"]+)"|'([^']+)')/g)].map(x => {
    const antes = h.slice(Math.max(0, x.index - 400), x.index), tag = antes.slice(antes.lastIndexOf("<"));
    return { v: x[1] ?? x[2], principal: /single-product|js-product-detail/.test(tag), rapida: /quickshop/.test(tag) };
  });
  const elegido = todos.find(x => x.principal) || todos.find(x => !x.rapida) || todos[0];
  if (!elegido) return null;
  const m = [null, elegido.v];
  let vs; try { vs = JSON.parse(desescapar(m[1])); } catch { return null; }
  const disp = vs.filter(v => v.available !== false && (v.stock == null || v.stock > 0));
  if (!disp.length) return { sinStock: true };
  const o = disp.sort((a, b) => a.price_number - b.price_number)[0];
  const talle = v => [v.option0, v.option1, v.option2].find(x => x != null && (talleAR(x).length || talleUS(x).length)) || "";
  const antes = num(o.compare_at_price_number);
  /* si la tienda no lleva stock por talle (todas las variantes sin número de stock) los "disponibles" son todos: no sirven */
  const tall = disp.every(v => v.stock == null) && vs.length > 1 ? {} : conTalles(disp.map(talle));
  /* si no reconocemos los talles, dejamos una muestra de cómo los nombra la tienda (solo la usa el buscador para revisar) */
  if (!tall.talles) tall._muestra = disp.slice(0, 4).map(v => [v.option0, v.option1, v.option2].filter(x => x != null).join(" / "));
  return { precio: num(o.price_number), antes: antes > o.price_number * 1.01 ? antes : null, cuotas: cuotasDe(texto), ...tall };
}

/* ---------- Shopify: el producto en JSON en <url>.js ---------- */
async function shopify(url) {
  const p = await traer(url.replace(/[?#].*$/, "").replace(/\/$/, "") + ".js", true);
  const disp = (p.variants || []).filter(v => v.available);
  if (!disp.length) return { sinStock: true };
  const o = disp.sort((a, b) => a.price - b.price)[0];
  const talle = v => [v.option1, v.option2, v.option3].find(x => x != null && talleAR(x).length) || "";
  const r = { precio: Math.round(o.price / 100), antes: o.compare_at_price > o.price * 1.01 ? Math.round(o.compare_at_price / 100) : null, cuotas: 0, ...conTalles(disp.map(talle)) };
  /* Decathlon vende con numeración europea, que no coincide con la argentina: se muestra como EU y no entra al filtro de talle */
  if (/decathlon\./.test(url) && r.sistema === "AR") r.sistema = "EU";
  return r;
}

/* ---------- WooCommerce: variaciones en data-product_variations ---------- */
function woo(h, texto) {
  const m = h.match(/data-product_variations="([^"]+)"/);
  if (!m) return null;
  let vs; try { vs = JSON.parse(desescapar(m[1])); } catch { return null; }
  if (!Array.isArray(vs)) return null;
  const disp = vs.filter(v => v.is_in_stock && v.is_purchasable !== false);
  if (!disp.length) return { sinStock: true };
  const o = disp.sort((a, b) => a.display_price - b.display_price)[0];
  const talle = v => Object.entries(v.attributes || {}).find(([k]) => /talle|size|numero/i.test(k))?.[1] || "";
  return { precio: num(o.display_price), antes: o.display_regular_price > o.display_price * 1.01 ? num(o.display_regular_price) : null, cuotas: cuotasDe(texto), ...conTalles(disp.map(talle)) };
}

/* ---------- respaldo: Salesforce sin talles, JSON-LD o etiquetas de precio ---------- */
function generico(h, texto) {
  if (/demandware/i.test(h)) {
    const precio = num((h.match(/class="sales"[\s\S]{0,300}?content="([\d.]+)"/) || [])[1]);
    if (precio) {
      const lista = num((h.match(/strike-through[\s\S]{0,300}?content="([\d.]+)"/) || [])[1]);
      const sinStock = /sin stock|producto agotado/i.test(texto) && !/agregar al carrito/i.test(texto);
      return { precio, antes: lista > precio * 1.01 ? lista : null, cuotas: cuotasDe(texto), sinStock };
    }
  }
  for (const m of h.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      let precio = null, stock = true;
      const walk = o => { if (!o || typeof o !== "object") return; if (Array.isArray(o)) return o.forEach(walk);
        if (o.offers) [].concat(o.offers).forEach(of => { const v = num(of.price ?? of.lowPrice); if (v && (!precio || v < precio)) precio = v; if (/OutOfStock/i.test(of.availability || "")) stock = false; });
        Object.values(o).forEach(walk); };
      walk(JSON.parse(m[1].trim()));
      if (precio) return { precio, antes: null, cuotas: cuotasDe(texto), sinStock: !stock };
    } catch {}
  }
  const meta = num((h.match(/(?:product:price:amount|og:price:amount)["'][^>]*content=["']([\d.,]+)/i) || [])[1]);
  if (meta) return { precio: meta, antes: null, cuotas: cuotasDe(texto) };
  throw new Error("no encontré el precio en la página");
}

/* Tiendas de Salesforce armadas como app (PWA Kit, ej. Puma): el producto viene entero dentro de la página, con el precio
   y si se puede pedir cada talle. Los talles son los argentinos que muestra la tienda. */
export function pwaKit(h) {
  const i = h.indexOf('"variants":[');
  if (i < 0) return null;
  let j = i + 11, n = 0, fin = -1, enTexto = false;
  for (; j < h.length; j++) { const c = h[j]; if (enTexto) { if (c === "\\") j++; else if (c === '"') enTexto = false; continue; }
    if (c === '"') enTexto = true; else if (c === "[") n++; else if (c === "]" && --n === 0) { fin = j; break; } }
  let vs; try { vs = JSON.parse(h.slice(i + 11, fin + 1)); } catch { return null; }
  const nombres = Object.fromEntries([...h.matchAll(/\{"name":"([^"]+)",(?:"orderable":(?:true|false),)?"value":"(\d{3,4})"\}/g)].map(m => [m[2], m[1]]));
  const disp = vs.filter(v => v.orderable && v.price > 0);
  if (!disp.length) return { sinStock: true };
  const o = disp.slice().sort((a, b) => a.price - b.price)[0];
  const lista = Math.max(0, ...(o.tieredPrices || []).map(t => t.price));
  return { precio: Math.round(o.price), antes: lista > o.price * 1.01 ? Math.round(lista) : null, cuotas: 0, ...conTalles(disp.map(v => nombres[v.variationValues?.size] || "")) };
}

/* Naka Outdoors (plataforma Nubix): el stock y el precio de cada talle y color vienen en una variable de la página,
   y el nombre de cada talle ("42.5 ARG") en los botones. */
export function nubix(h) {
  const m = h.match(/var stock = (\{[\s\S]*?\});/);
  if (!m) return null;
  let st; try { st = JSON.parse(m[1]); } catch { return null; }
  const nombres = Object.fromEntries([...h.matchAll(/id="ns-cart-curva-\d+-(\d+)"[^>]*title="([^"]+)"/g)].map(x => [x[1], x[2]]));
  const n = x => Number(String(x || "").replace(/\./g, "").replace(",", ".")) || 0;
  const disp = Object.entries(st).flatMap(([talle, cs]) => Object.values(cs).filter(c => c.stock > 0).map(c => ({ talle: nombres[talle] || "", precio: n(c.price_off) || n(c.price), lista: n(c.price) })));
  if (!disp.length) return { sinStock: true };
  const o = disp.slice().sort((a, b) => a.precio - b.precio)[0];
  const cuotas = Number((h.match(/(\d+)\s+cuotas\s+<strong>sin inter[eé]s/i) || [])[1]) || 0;
  return { precio: o.precio, antes: o.lista > o.precio * 1.01 ? o.lista : null, cuotas, ...conTalles(disp.map(d => d.talle)) };
}

export async function leer(url) {
  /* /p al final: VTEX. Si la API no existe (HTTP 404 a secas) no es VTEX y se lee la página; si dice que no está el producto, no está */
  if (/\/p\/?$/.test(new URL(url).pathname)) { try { return await vtex(url); } catch (e) { if (e.message !== "HTTP 404") throw e; } }
  const h = await traer(url, false, true);
  /* páginas que responden bien pero dicen que el producto no existe (se borra) o que no está disponible (sin stock) */
  const arriba = h.slice(0, 80000).replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ");
  const carrito = /agregar al carrito|añadir al carrito|comprar ahora|add to cart/i.test(h);
  if (esPagina404(h)) throw new Error("HTTP 404 · la página dice que no existe (y muestra otros productos)");
  if (!carrito && /(producto|p[aá]gina)\s+(que buscás\s+)?(no\s+existe|no\s+(fue\s+)?encontrad[oa]|inexistente)|no\s+pudimos\s+encontrar\s+(el|este|la)\s+(producto|p[aá]gina)|error\s+404|404\s*[-–|]\s*(p[aá]gina|not found)/i.test(arriba))
    throw new Error("HTTP 404 · la página dice que el producto no existe");
  if (!carrito && /producto\s+(no\s+disponible|agotado|sin\s+stock)/i.test(arriba)) return { sinStock: true };
  if (/cdn\.shopify\.com|\/cdn\/shop\/|Shopify\.(theme|shop)|shopify-digital-wallet/.test(h)) { try { return await shopify(url); } catch {} }
  if (/\/mobify\/bundle\//.test(h)) { const r = pwaKit(h); if (r) return r; }
  if (/nubixstore/i.test(h)) { const r = nubix(h); if (r) return r; }
  let r;
  try { r = leerHtml(h); }
  catch (e) {
    /* sin precio pero la página dice que no hay stock (Magento: "item_stock_status":"Out of stock" con precio 0; Nubix: "NO DISPONIBLE"
       sin curva de talles; schema.org OutOfStock): es "sin stock", no un error de lectura */
    if (/no encontré el precio/.test(e.message) && (/"item_stock_status"\s*:\s*"Out of stock"/i.test(h) || /schema\.org\/OutOfStock/i.test(h)
        || (/nubixstore/i.test(h) && !/var stock = \{/.test(h) && /NO DISPONIBLE/.test(h)))) return { sinStock: true };
    throw e;
  }
  if (/demandware/i.test(h) && !r.sinStock) { Object.assign(r, await tallesSfcc(url, h)); if (r.talles && !r.talles.length) r.sinStock = true; }
  return r;
}
/* lee precio, stock y talles de una página de producto ya bajada (la usa también el importador del marcador) */
export function leerHtml(h) {
  const texto = h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (/x-magento-init|Magento_/.test(h)) { const r = magento(h, texto); if (r) return r; }
  if (/data-variants=/.test(h)) { const r = tiendanube(h, texto); if (r) return r; }
  if (/data-product_variations=/.test(h)) { const r = woo(h, texto); if (r) return r; }
  return generico(h, texto);
}
