// Pruebas de máquinas con varios "celulares" y un Firebase falso compartido.
// Uso (desde la carpeta de la app):  node pruebas/correr.js
// Necesita Playwright con Chromium (en Claude Code en la web ya viene instalado).
const path = require("path");
const { chromium } = require("playwright");
const servir = require("./servir");
const crearBackend = require("./backend");

const ROOT = path.join(__dirname, "..");
const PORT = 8700 + Math.floor(Math.random() * 200);
const URL = "http://localhost:" + PORT + "/";
const wait = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, mal = 0;
function chequear(nombre, cond, detalle) {
  if (cond) { ok++; console.log("  ✓ " + nombre); }
  else { mal++; console.log("  ✗ " + nombre + (detalle !== undefined ? "  →  " + JSON.stringify(detalle) : "")); }
}

(async () => {
  console.log("Pruebas de máquinas\n");
  const srv = await servir(ROOT, PORT);
  const browser = await chromium.launch();
  const be = crearBackend();
  const M0 = be.mesDePrueba(0);
  const IDS = M0.people.map(p => p.id);
  const errores = [];
  const veDatos = pg => pg.evaluate(ids => people.some(p => ids.includes(String(p.id))), IDS);
  const abierto = (pg, id) => pg.evaluate(i => document.getElementById(i).classList.contains("open"), id);
  // Escribe el legajo como una persona y toca los botones
  async function registrar(pg, leg) {
    await pg.evaluate(() => abrirYo());
    await pg.fill("#yoLegajo", leg); await pg.click("#yoBuscar"); await wait(600);
  }
  try {
    console.log("Sin registrarse");
    const A = await be.celular(browser, URL, "uA", null, errores);
    chequear("al abrir pregunta \"¿Quién sos?\"", await abierto(A, "yoOverlay"));
    chequear("no ve la programación", !(await veDatos(A)));
    chequear("ve el cartel con el botón ¿Quién sos?", await A.evaluate(() => document.getElementById("sinDatos").classList.contains("show")));
    chequear("Firebase no le deja leer los turnos", (await A.evaluate(() => Object.keys(MES_DATA).length)) === 0);
    chequear("no ve los botones de admin", await A.evaluate(() => getComputedStyle(document.getElementById("btnPublish")).display === "none"));

    console.log("Registro con legajo");
    await registrar(A, "99999");
    chequear("legajo que no existe: avisa", /No encontramos/.test(await A.textContent("#yoMsg")));
    await registrar(A, "90002");
    chequear("muestra el nombre del legajo", (await A.textContent("#yoNombre")) === "PRUEBABRUNO");
    await A.click("#yoSi"); await wait(1500);
    chequear("queda registrado", be.st.legajos_maquinas && be.st.legajos_maquinas["90002"] && be.st.legajos_maquinas["90002"].uid === "uA");
    chequear("ahora ve la programación", await veDatos(A));
    chequear("le pide elegir la clave (obligatorio)", await abierto(A, "claveOverlay"));
    await A.fill("#clave1", "12"); await A.click("#claveOk"); await wait(200);
    chequear("clave corta: avisa", /4 números/.test(await A.textContent("#claveMsg")));
    await A.fill("#clave1", "1234"); await A.fill("#clave2", "4321"); await A.click("#claveOk"); await wait(200);
    chequear("claves distintas: avisa", /no son iguales/.test(await A.textContent("#claveMsg")));
    await A.fill("#clave1", "1234"); await A.fill("#clave2", "1234"); await A.click("#claveOk"); await wait(1200);
    chequear("guarda la clave", !(await abierto(A, "claveOverlay")) && !!be.cuentas["l90002@maquinas.example.com"]);
    chequear("anota que el legajo tiene clave", be.st.cuentas_maquinas && be.st.cuentas_maquinas["90002"] && be.st.cuentas_maquinas["90002"].uid === "uA");
    await A.reload(); await wait(2500);
    chequear("al volver a abrir sigue viendo todo sin preguntar", (await veDatos(A)) && !(await abierto(A, "yoOverlay")) && !(await abierto(A, "claveOverlay")));

    console.log("Otro aparato con legajo + clave");
    const B = await be.celular(browser, URL, "uB", null, errores);
    await registrar(B, "90002");
    chequear("como ya tiene clave, se la pide", await B.evaluate(() => getComputedStyle(document.getElementById("yoConClave")).display !== "none"));
    await B.fill("#yoClave", "9999"); await B.click("#yoSi"); await wait(1000);
    chequear("clave equivocada: no entra", /no es esa/.test(await B.textContent("#yoMsg2")) && !(await veDatos(B)));
    await B.fill("#yoClave", "1234"); await B.click("#yoSi"); await wait(2500);
    chequear("con la clave correcta entra y ve todo", await veDatos(B));
    chequear("y no le pide elegir otra clave", !(await abierto(B, "claveOverlay")));
    chequear("el primer celular sigue viendo todo", await veDatos(A));

    console.log("Legajo ocupado");
    const C = await be.celular(browser, URL, "uC", null, errores);
    await registrar(C, "90003");
    await C.click("#yoSi"); await wait(1500);
    chequear("otro legajo sin clave se registra", await veDatos(C));
    const D = await be.celular(browser, URL, "uD", null, errores);
    await registrar(D, "90003");
    await D.click("#yoSi"); await wait(1000);
    chequear("el mismo legajo (sin clave todavía) desde otro celular: no se puede", /ya está registrado/.test(await D.textContent("#yoMsg2")) && !(await veDatos(D)));

    console.log("Admin");
    const ADM = await be.celular(browser, URL, "uAdm", be.ADMIN, errores);
    await wait(1500);
    chequear("el admin ve la programación sin registrarse", await veDatos(ADM));
    chequear("ve ⬆ Publicar y 📱 Celulares", await ADM.evaluate(() => ["btnPublish", "btnCelulares"].every(id => getComputedStyle(document.getElementById(id)).display !== "none")));
    chequear("no le pregunta ¿Quién sos?", !(await abierto(ADM, "yoOverlay")));
    // Cambia un turno y publica
    await ADM.evaluate(() => { people[0].codes[0] = "NV"; });
    await ADM.click("#btnPublish"); await wait(1500);
    chequear("publica el mes en Firebase", be.st.maquinas[M0.mes].people[0].codes[0] === "NV");
    await wait(1000);
    chequear("los celulares registrados reciben el cambio solos", (await A.evaluate(() => people[0].codes[0])) === "NV");
    chequear("la \"inicial\" del mes no se pisa al publicar", Array.isArray(be.st.maquinas[M0.mes].inicial));
    await ADM.click("#btnCelulares"); await wait(1000);
    const filas = await ADM.$$eval(".cel-row", r => r.map(x => x.textContent));
    chequear("ve la lista de celulares registrados", filas.length === 2 && filas.some(t => /90002/.test(t) && /Con clave/.test(t)) && filas.some(t => /90003/.test(t) && /Sin clave/.test(t)), filas);
    // Libera el legajo 90002 (se olvidó la clave)
    await ADM.evaluate(() => { const r = [...document.querySelectorAll(".cel-row")].find(x => /90002/.test(x.textContent)); r.querySelector("button").click(); });
    await wait(3500);
    chequear("liberar borra la reserva", !be.st.legajos_maquinas["90002"]);
    chequear("los aparatos de ese legajo dejan de ver la programación", !(await veDatos(A)) && !(await veDatos(B)));

    console.log("Después de liberar: vuelve a registrarse con clave nueva");
    const E = await be.celular(browser, URL, "uE", null, errores);
    await registrar(E, "90002");
    chequear("ya no le pide la clave vieja", await E.evaluate(() => getComputedStyle(document.getElementById("yoConClave")).display === "none"));
    await E.click("#yoSi"); await wait(1500);
    chequear("se registra de nuevo", await veDatos(E));
    await E.fill("#clave1", "5555"); await E.fill("#clave2", "5555"); await E.click("#claveOk"); await wait(1200);
    chequear("elige una clave nueva (cuenta siguiente)", !!be.cuentas["l90002-1@maquinas.example.com"] && be.st.cuentas_maquinas["90002"].uid === "uE", be.st.cuentas_maquinas);
    const F = await be.celular(browser, URL, "uF", null, errores);
    await registrar(F, "90002");
    await F.fill("#yoClave", "1234"); await F.click("#yoSi"); await wait(1000);
    chequear("la clave vieja ya no sirve", !(await veDatos(F)));
    await F.fill("#yoClave", "5555"); await F.click("#yoSi"); await wait(2500);
    chequear("la clave nueva sí", await veDatos(F));

    chequear("sin errores de JavaScript", errores.length === 0, errores);
  } catch (e) {
    mal++; console.log("  ✗ La prueba se cortó: " + (e && e.stack || e));
  }
  await browser.close(); srv.close();
  console.log("\n" + ok + " bien, " + mal + " mal");
  process.exit(mal ? 1 : 0);
})();
