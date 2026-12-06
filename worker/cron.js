// Worker del sitio: sirve los archivos de dist como siempre y, además, cuatro veces por día le pide a GitHub que corra
// "Actualizar precios". GitHub solo, con su horario propio, arranca las programadas con horas de atraso o se las saltea
// (el 05/12 corrió una sola entre las 12:34 y las 00:46 aunque estaba agendada cada hora); un pedido manual no se pierde.
//
// Necesita el secreto GH_TOKEN (Cloudflare → Workers & Pages → trotecito-web → Settings → Variables and Secrets):
// un token "fine-grained" de GitHub con acceso solo a este repo y el permiso Actions: Read and write. Sin él no hace nada.
export default {
  // solo llegan acá los pedidos que no coinciden con ningún archivo (las páginas que no existen): se devuelve la 404 de siempre
  fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
  async scheduled(controller, env) {
    if (!env.GH_TOKEN) { console.log("Falta el secreto GH_TOKEN: no se pidió la actualización de precios."); return; }
    const r = await fetch("https://api.github.com/repos/morancito/trotecito-web/actions/workflows/precios.yml/dispatches", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "trotecito-cron" },
      body: JSON.stringify({ ref: "main", inputs: { origen: "cloudflare" } }),
    });
    if (r.status !== 204) throw new Error(`GitHub respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
    console.log(`Actualización de precios pedida (${controller.cron}).`);
  },
};
