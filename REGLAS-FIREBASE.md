# Reglas de Firebase de Máquinas (completas)

Proyecto **maquinas-428c8**. Máquinas ahora es gemela de Jefes: estas son **todas** las reglas
(reemplazan todo el texto de Firestore Database → Reglas). Son las mismas de Jefes cambiando
`_jefes` por `_maquinas`, `jefes` por `maquinas` y `cj` por `cj_maquinas`.

Además, en Authentication → Sign-in method tienen que estar activados: **Anónimo**, **Google** y
**Correo electrónico/contraseña** (este último para la clave personal).

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function esAdmin() {
      return request.auth != null
        && request.auth.token.email == "guillermo.nemaric@gmail.com"
        && request.auth.token.email_verified == true;
    }
    // Registrado: su celular (yo_maquinas/{uid}) apunta a un legajo reservado a su nombre
    // o a una invitación que usó él.
    function yoPath() {
      return /databases/$(database)/documents/yo_maquinas/$(request.auth.uid);
    }
    function legPath(id) {
      return /databases/$(database)/documents/legajos_maquinas/$(id);
    }
    function invPath(id) {
      return /databases/$(database)/documents/invitados_maquinas/$(id.split('-')[1]);
    }
    function pasePath(code) {
      return /databases/$(database)/documents/pases_maquinas/$(code);
    }
    function registradoCon(id) {
      return (exists(legPath(id)) && get(legPath(id)).data.uid == request.auth.uid)
        || (id.matches('inv-[a-z0-9]+') && exists(invPath(id))
            && get(invPath(id)).data.get('uid', '') == request.auth.uid);
    }
    function registrado() {
      return request.auth != null && exists(yoPath())
        && registradoCon(string(get(yoPath()).data.get('id', '-')));
    }
    function puedeVer() {
      return esAdmin() || registrado();
    }
    // División: un registrado cuyo legajo (o invitación) está en division_maquinas
    function esDivision() {
      return registrado() && exists(/databases/$(database)/documents/division_maquinas/$(string(get(yoPath()).data.get('id', '-'))));
    }

    // Turnos de cada mes: solo registrados y admin. Publica el admin.
    // La División solo cambia turnos (la misma gente) y colores.
    match /maquinas/{mes} {
      allow read: if puedeVer();
      allow write: if esAdmin();
      allow update: if esDivision()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['people', 'changedAt', 'publicadoPor', 'colores', 'version'])
        && request.resource.data.people.size() == resource.data.people.size();
    }

    // Padrón (legajo → nombre) para "¿Quién sos?": se busca de a un legajo, nunca la lista.
    match /padron_maquinas/{legajo} {
      allow get: if request.auth != null;
      allow list, write: if esAdmin();
    }

    // CJ: lo que cambió cada celular (también en filas ajenas). Solo lo lee el admin.
    match /cj_maquinas/{docId} {
      allow read, delete: if esAdmin();
      allow create, update: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && docId == request.resource.data.mes + "_" + request.auth.uid
        && request.resource.data.edits.size() < 1000;
    }

    // Pedidos de cambio de turno: solo registrados y admin
    match /pedidos_maquinas/{doc} {
      allow read, write: if puedeVer();
    }

    // Qué legajo eligió cada celular: cada uno ve y escribe el suyo; el admin todos
    // (también suma los usos al pasar un legajo). Al pasar de Safari a la app, el nuevo borra el viejo.
    match /yo_maquinas/{uid} {
      allow read: if request.auth != null && (request.auth.uid == uid || esAdmin());
      allow create, update: if request.auth != null && request.auth.uid == uid;
      allow update: if esAdmin();
      allow delete: if request.auth != null && request.auth.uid == uid;
      allow delete: if esAdmin()
                   || (request.auth != null && request.auth.uid != uid
                       && exists(legPath(string(resource.data.get('id', '-'))))
                       && get(legPath(string(resource.data.get('id', '-')))).data.uid == request.auth.uid);
    }

    // Un solo celular por legajo (se consulta de a uno; la lista solo el admin)
    match /legajos_maquinas/{legajo} {
      allow get: if request.auth != null;
      allow list: if esAdmin();
      allow create: if request.auth != null && request.resource.data.uid == request.auth.uid;
      allow update: if request.auth != null && resource.data.uid == request.auth.uid
                    && request.resource.data.uid == request.auth.uid;
      // Pasar de Safari a la app con el código de 6 cifras
      allow update: if request.auth != null
                   && request.resource.data.uid == request.auth.uid
                   && request.resource.data.id == legajo
                   && request.resource.data.pase is string
                   && exists(pasePath(request.resource.data.pase))
                   && get(pasePath(request.resource.data.pase)).data.id == legajo
                   && get(pasePath(request.resource.data.pase)).data.uid == resource.data.uid
                   && request.time.toMillis() < get(pasePath(request.resource.data.pase)).data.hasta;
      allow delete: if request.auth != null &&
        (resource.data.uid == request.auth.uid || esAdmin());
    }

    // Códigos para pasar de Safari a la app instalada (valen 10 minutos)
    match /pases_maquinas/{code} {
      allow get: if request.auth != null;
      allow list: if esAdmin();
      allow create: if request.auth != null
        && code.matches('[0-9]{6}')
        && request.resource.data.keys().hasOnly(['id', 'uid', 'hasta', 'ab'])
        && (!('ab' in request.resource.data) || request.resource.data.ab is number)
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.id is string
        && exists(legPath(request.resource.data.id))
        && get(legPath(request.resource.data.id)).data.uid == request.auth.uid
        && request.resource.data.hasta is number
        && request.resource.data.hasta < request.time.toMillis() + 20 * 60 * 1000;
      allow delete: if esAdmin()
        || (request.auth != null && (resource.data.uid == request.auth.uid
            || get(legPath(resource.data.id)).data.uid == request.auth.uid));
    }

    // Clave personal: qué cuenta (legajo + clave) tiene cada legajo
    match /cuentas_maquinas/{legajo} {
      allow get: if request.auth != null;
      allow list, delete: if esAdmin();
      allow create, update: if esAdmin() || (request.auth != null
        && request.resource.data.uid == request.auth.uid
        && exists(legPath(legajo))
        && get(legPath(legajo)).data.uid == request.auth.uid);
    }

    // Cada uno publica solo su fila (el documento de SU legajo). El admin puede descartar;
    // la División también saca lo del dueño en una celda que ella oficializa.
    match /propios_maquinas/{docId} {
      allow read: if puedeVer();
      allow create, update: if request.auth != null && (
        (request.resource.data.uid == request.auth.uid
         && docId == request.resource.data.mes + "_" + request.resource.data.id
         && get(legPath(request.resource.data.id)).data.uid == request.auth.uid)
        || esAdmin()
      );
      allow update: if esDivision();
      allow delete: if esAdmin();
    }

    // Invitaciones para externos: las crea y borra el admin.
    // Cada una sirve para un solo celular (el primero que la usa pone su uid).
    match /invitados_maquinas/{code} {
      allow get: if request.auth != null;
      allow list, create, delete: if esAdmin();
      allow update: if request.auth != null
        && !('uid' in resource.data)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['uid', 'usadoEn'])
        && request.resource.data.uid == request.auth.uid;
    }

    // Quién es la División: la arma solo el admin; los registrados la pueden leer
    match /division_maquinas/{id} {
      allow read: if puedeVer();
      allow write: if esAdmin();
    }

    // Borrador compartido de la División: lo que cambió y todavía no publicó
    match /borrador_maquinas/{mes} {
      allow read: if esDivision() || esAdmin();
      allow create, update: if (esDivision() || esAdmin())
                   && request.resource.data.keys().hasOnly(['mes', 'e', 'fer', 'col', 'let']);
      allow delete: if esAdmin();
    }

    // Historial de la División: la División agrega; solo el admin lo lee
    match /historial_maquinas/{id} {
      allow create: if esDivision() && request.resource.data.uid == request.auth.uid;
      allow read, delete: if esAdmin();
    }

    // Claves que elige cada usuario de la PC de la División
    match /claves_maquinas/{id} {
      allow read: if esAdmin() || esDivision();
      allow create, update: if esDivision()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.keys().hasOnly(['h', 'k', 'v', 'uid', 't'])
        && id == string(get(yoPath()).data.get('id', '-')) + '_' + request.resource.data.k;
      allow delete: if esAdmin();
    }

    // Mensajes al administrador: cada registrado manda y lee los de su legajo; el admin lee, contesta y borra
    match /mensajes_maquinas/{id} {
      allow read, write: if esAdmin();
      allow read: if registrado()
        && resource.data.id == string(get(yoPath()).data.get('id', '-'));
      allow create: if registrado()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.id == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.keys().hasOnly(['id', 'name', 'uid', 'txt', 't', 'mes'])
        && request.resource.data.txt is string
        && request.resource.data.txt.size() <= 1000;
    }

    // De la División desde la etapa 2 (sin etapa = 3): lee y contesta los mensajes a la División
    function esDivisionMensajes() {
      return esDivision()
        && get(/databases/$(database)/documents/division_maquinas/$(string(get(yoPath()).data.get('id', '-')))).data.get('etapa', 3) >= 2;
    }
    // Charlas entre compañeros: las leen solo los dos (ni el admin). Cada uno manda a su nombre.
    match /chats_maquinas/{id} {
      allow read: if registrado()
        && (resource.data.de == string(get(yoPath()).data.get('id', '-'))
            || resource.data.para == string(get(yoPath()).data.get('id', '-')));
      // Mensajes a la División (para/de "division"): los leen los de la División desde la etapa 2 (el admin no)
      allow read: if esDivisionMensajes()
        && (resource.data.para == 'division' || resource.data.de == 'division');
      // La División contesta como "División" (en por, el legajo de quién fue)
      allow create: if esDivisionMensajes()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.de == 'division'
        && request.resource.data.por == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.para is string
        && request.resource.data.para != 'division'
        && request.resource.data.keys().hasOnly(['de', 'deName', 'por', 'porName', 'para', 'paraName', 'uid', 'txt', 't', 'mes'])
        && request.resource.data.txt is string
        && request.resource.data.txt.size() <= 1000;
      allow create: if registrado()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.de == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.para is string
        && request.resource.data.para != request.resource.data.de
        && request.resource.data.keys().hasOnly(['de', 'deName', 'para', 'paraName', 'uid', 'txt', 't', 'mes'])
        && request.resource.data.txt is string
        && request.resource.data.txt.size() <= 1000;
    }
  }
}
```

## Cómo verificar desde afuera
Con un usuario anónimo nuevo (sin registrar), leer `maquinas`, `pedidos_maquinas`, `propios_maquinas`,
`division_maquinas`, `yo_maquinas` y la lista de `legajos_maquinas` tiene que dar PERMISSION_DENIED.
`padron_maquinas/{legajo}` (de a uno) sí se puede leer.
