# Programación Máquinas

App web (PWA, un solo `index.html`) de la programación mensual de turnos de máquinas (inspectores y asistentes).
Es gemela de la de Jefes (`Cuadraditos-VP/progjefes`): mismas vistas (A, I, CJ, D), mismos permisos,
Cambios, División, Celulares, avisos y mensajes. Los turnos están en Firebase (proyecto `maquinas-428c8`) y
solo los ven los registrados.

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La app completa |
| `sw.js`, `manifest.webmanifest`, `icons/` | Para abrirla sin internet e instalarla en el celular o en la PC |
| `REGLAS-FIREBASE.md` | Las reglas completas de Firestore para pegar en la consola |
| `pruebas/` | Pruebas automáticas: `node pruebas/correr.js` |
| `CLAUDE.md` | Notas para Claude (cómo funciona todo) |

Un mes nuevo lo sube el admin con ↑ JSON desde la app (va directo a Firebase, no al repositorio).
