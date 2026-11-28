// "Servidor" de Firebase falso para máquinas, compartido entre varias pestañas (cada pestaña = un celular).
// Aplica las mismas reglas que REGLAS-FIREBASE.md (lectura y escritura).
const path = require("path");
const ADMIN = "admin@prueba.example.com";
// Mes de prueba con gente inventada (nunca datos reales en las pruebas)
const NOMBRES = ["ANA", "BRUNO", "CARLA", "DIEGO", "EMA", "FEDE", "GABI", "HUGO"];
const ROTA = ["T", "N", "MS", "F", "MD", "T", "NV", "F"];
function mesDePrueba(offset) {
  const now = new Date();
  const f = new Date(now.getFullYear(), now.getMonth() + (offset || 0), 1);
  const y = f.getFullYear(), m = f.getMonth() + 1;
  const dias = new Date(y, m, 0).getDate();
  const mes = y + "-" + String(m).padStart(2, "0");
  const people = NOMBRES.map((n, i) => ({ id: String(90001 + i), name: "PRUEBA" + n,
    codes: Array.from({ length: dias }, (_, d) => ROTA[(i * 3 + d) % ROTA.length]) }));
  return { mes, grupo1: 5, codigos: ["T", "MS", "MD", "N", "NV", "F"], people, version: 1 };
}
module.exports = function crearBackend() {
  const st = { maquinas: {}, padron_maquinas: {} };
  const m0 = mesDePrueba(0);
  st.maquinas[m0.mes] = m0;
  m0.people.forEach(p => { st.padron_maquinas[p.id] = { name: p.name }; });
  const g = c => st[c] || {};
  function registrado(uid) {
    const yo = g("yo_maquinas")[uid];
    if (!yo || !yo.id) return false;
    const leg = g("legajos_maquinas")[yo.id];
    return !!leg && leg.uid === uid;
  }
  function puedeLeer(coll, id, uid, email) {
    if (email === ADMIN) return true;
    if (coll === "maquinas") return registrado(uid);
    if (coll === "padron_maquinas" || coll === "legajos_maquinas" || coll === "cuentas_maquinas") return id != null;
    if (coll === "yo_maquinas") return id != null && id === uid;
    return false;
  }
  function permitido(w, next, prev) {
    const admin = w.email === ADMIN;
    if (w.coll === "maquinas" || w.coll === "padron_maquinas") return admin;
    if (w.coll === "legajos_maquinas") {
      if (w.op === "delete") return admin || (!!prev && prev.uid === w.uid);
      if (admin) return true;
      return !prev && !!next && next.uid === w.uid && !!g("padron_maquinas")[w.id];
    }
    if (w.coll === "yo_maquinas") {
      if (w.op === "delete") return admin || w.id === w.uid;
      return w.id === w.uid;
    }
    if (w.coll === "cuentas_maquinas") {
      if (admin) return true;
      if (w.op === "delete") return false;
      const l = g("legajos_maquinas")[w.id];
      return !!next && next.uid === w.uid && !!l && l.uid === w.uid;
    }
    return false;
  }
  const pages = new Set();
  const cuentas = {};
  function auth(json) {
    const a = JSON.parse(json);
    if (a.op === "link") {
      if (cuentas[a.mail]) return "auth/email-already-in-use";
      if (String(a.pw || "").length < 6) return "auth/weak-password";
      cuentas[a.mail] = { pw: a.pw, uid: a.uid };
      return "ok";
    }
    const c = cuentas[a.mail];
    if (!c || c.pw !== a.pw) return "auth/invalid-credential";
    return "ok:" + c.uid;
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  async function write(json) {
    const w = JSON.parse(json);
    st[w.coll] = st[w.coll] || {};
    let cur = st[w.coll][w.id] ? clone(st[w.coll][w.id]) : null;
    const prev = cur ? clone(cur) : null;
    if (w.op === "delete") cur = null;
    else if (w.op === "set") cur = (w.opts && w.opts.merge) ? Object.assign(cur || {}, w.data) : w.data;
    else if (w.op === "update") { if (!cur) return "not-found"; Object.assign(cur, w.data); }
    if (!permitido(w, cur, prev)) return "permission-denied";
    if (cur == null) delete st[w.coll][w.id]; else st[w.coll][w.id] = cur;
    for (const p of pages) { try { await p.evaluate(([c, i, d]) => window.__fbPush && window.__fbPush(c, i, d), [w.coll, w.id, cur]); } catch (e) {} }
    return "ok";
  }
  async function celular(browser, url, uid, email, errores) {
    const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
    await ctx.route(/gstatic\.com\/firebasejs|googleapis/, r => r.abort());
    const pg = await ctx.newPage();
    pages.add(pg);
    await pg.exposeBinding("__fbWrite", (_, j) => write(j));
    await pg.exposeBinding("__fbState", () => JSON.stringify(st));
    await pg.exposeBinding("__fbCanRead", (_, coll, id, u, e) => puedeLeer(coll, id, u || uid, u ? e : (email || null)));
    await pg.exposeBinding("__fbAuth", (_, j) => auth(j));
    await pg.addInitScript(([u, e]) => { window.__UID = u; window.__EMAIL = e; window.__CUENTAS = true; window.__FB_CONFIG_PRUEBA = { projectId: "prueba" }; }, [uid, email || null]);
    await pg.addInitScript({ path: path.join(__dirname, "firebase-falso.js") });
    pg.on("pageerror", e => errores.push(uid + ": " + e.message));
    pg.on("dialog", d => d.accept());
    await pg.goto(url);
    await pg.waitForTimeout(1500);
    return pg;
  }
  return { st, celular, mesDePrueba, cuentas, ADMIN };
};
