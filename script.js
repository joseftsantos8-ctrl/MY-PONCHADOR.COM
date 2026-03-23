// IndexedDB setup
let db;
const DB_NAME = "PonchadorJeneufry80764";
const DB_VERSION = 1;
const STORE_NAME = "registros";

const hoy = new Date().toLocaleDateString("es-DO", {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const JORNADA_NORMAL = 7;
const BREAK_HORAS = 1;
const MIN_HORAS_PARA_BREAK = 5;

// Elementos (pueden no existir en todas las páginas)
const diag           = document.getElementById("diag");
const btnEntrada     = document.getElementById("btnEntrada");
const btnSalida      = document.getElementById("btnSalida");
const estadoDiv      = document.getElementById("estado");
const tbody          = document.querySelector("#historial tbody");
const btnExport      = document.getElementById("btnExport");
const btnExportSide  = document.getElementById("btnExportSide");

let registros = [];

// ─── IndexedDB ────────────────────────────────────────────────
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = (e) => {
      if (diag) diag.textContent = "Error al abrir base de datos";
      reject(e.target.error);
    };
    request.onsuccess = (e) => {
      db = e.target.result;
      if (diag) diag.textContent = "Base de datos lista ✓";
      resolve(db);
    };
    request.onupgradeneeded = (e) => {
      db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "fecha" });
      }
    };
  });
}

function getAllRegistros() {
  return new Promise((resolve) => {
    if (!db) return resolve([]);
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => resolve([]);
  });
}

function saveRegistro(reg) {
  return new Promise((resolve, reject) => {
    if (!db) return reject("DB no inicializada");
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(reg);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject("Error al guardar");
  });
}

// ─── Helpers ──────────────────────────────────────────────────
function formatearHora(fecha) {
  return fecha.toLocaleTimeString("es-DO", {
    hour12: true,
    hour: "numeric",
    minute: "2-digit"
  });
}

function minutosDesdeMedianoche(fecha) {
  return fecha.getHours() * 60 + fecha.getMinutes();
}

function calcularTodo(entrada, salida) {
  let minEnt = minutosDesdeMedianoche(entrada);
  let minSal = minutosDesdeMedianoche(salida);
  if (minSal < minEnt) minSal += 1440;

  let minutosTotal = minSal - minEnt;
  let horasTotal = minutosTotal / 60;
  let horasEfectivas = horasTotal;
  let breakAplicado = false;

  if (horasTotal >= MIN_HORAS_PARA_BREAK) {
    horasEfectivas -= BREAK_HORAS;
    breakAplicado = true;
  }

  let extras = Math.max(0, horasEfectivas - JORNADA_NORMAL);

  return {
    total: horasTotal.toFixed(2),
    efectivas: horasEfectivas.toFixed(2),
    extras: extras.toFixed(2),
    breakAplicado
  };
}

// ─── Mostrar estado hoy (index.html) ──────────────────────────
function mostrarHoy() {
  if (!estadoDiv) return;
  const reg = registros.find(r => r.fecha === hoy);

  if (!reg || !reg.entrada) {
    estadoDiv.innerHTML = "Aún no has registrado la entrada hoy";
    if (btnSalida) btnSalida.disabled = true;
    return;
  }

  let txt = `Entrada registrada: <b>${reg.entrada.hora}</b>`;
  if (reg.salida) {
    const diff = calcularTodo(new Date(reg.entrada.full), new Date(reg.salida.full));
    txt += `<br>Salida: <b>${reg.salida.hora}</b><br>`;
    txt += `Total efectivo: <b>${diff.efectivas} h</b>`;
    if (diff.extras > 0) txt += ` <span style="color:#ef4444">+${diff.extras} extras</span>`;
  } else {
    txt += "<br><small>Esperando registrar salida...</small>";
    if (btnSalida) btnSalida.disabled = false;
  }
  estadoDiv.innerHTML = txt;
}

// ─── Actualizar tabla historial ───────────────────────────────
function actualizarTabla() {
  if (!tbody) return;
  tbody.innerHTML = "";

  const sorted = [...registros].sort((a,b) => new Date(b.fecha) - new Date(a.fecha));

  sorted.forEach(r => {
    if (!r.entrada || !r.salida) return;
    const diff = calcularTodo(new Date(r.entrada.full), new Date(r.salida.full));

    const tr = document.createElement("tr");
    tr.className = diff.extras > 0 ? "row-extra" : "row-normal";

    tr.innerHTML = `
      <td>${r.fecha}</td>
      <td>${r.entrada?.hora || '-'}</td>
      <td>${r.salida?.hora || '-'}</td>
      <td>${diff.total} h</td>
      <td>${diff.efectivas} h</td>
      <td class="${diff.extras > 0 ? 'extra-positive' : 'extra-zero'}">
        ${diff.extras > 0 ? '+' + diff.extras : '0'} h
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (sorted.filter(r => r.entrada && r.salida).length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="padding:2rem; color:#6b7280;">No hay ponches completos registrados aún</td></tr>';
  }
}

// ─── Exportar ─────────────────────────────────────────────────
function exportarExcel() {
  if (registros.length === 0 || !registros.some(r => r.entrada && r.salida)) {
    alert("No hay ponches completos para exportar");
    return;
  }

  const data = registros
    .filter(r => r.entrada && r.salida)
    .map(r => {
      const diff = calcularTodo(new Date(r.entrada.full), new Date(r.salida.full));
      return {
        Fecha: r.fecha,
        Código: "80764",
        Nombre: "Jeneufry Areche De Los Santos",
        Entrada: r.entrada.hora,
        Salida: r.salida.hora,
        "Total en sitio (h)": diff.total,
        "Efectivas (h)": diff.efectivas,
        "Horas extras (h)": diff.extras
      };
    });

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Ponches");
  XLSX.writeFile(wb, `Ponches_80764_${new Date().toISOString().slice(0,10)}.xlsx`);
}

// ─── Eventos ──────────────────────────────────────────────────
if (btnEntrada) {
  btnEntrada.onclick = async () => {
    try {
      const ahora = new Date();
      let reg = registros.find(r => r.fecha === hoy) || { fecha: hoy, entrada: null, salida: null };

      if (reg.entrada) {
        alert("Ya registraste la entrada hoy a las " + reg.entrada.hora);
        return;
      }

      reg.entrada = { hora: formatearHora(ahora), full: ahora.toISOString() };
      await saveRegistro(reg);
      registros = await getAllRegistros();
      mostrarHoy();

      // Mensaje de éxito
      estadoDiv.innerHTML += '<br><span style="color:#10b981; font-weight:bold;">✓ Ponche de entrada registrado con éxito</span>';
      setTimeout(() => mostrarHoy(), 3000); // refresca después de 3s
    } catch (err) {
      alert("Error al guardar entrada: " + err);
    }
  };
}

if (btnSalida) {
  btnSalida.onclick = async () => {
    try {
      const reg = registros.find(r => r.fecha === hoy);
      if (!reg?.entrada) {
        alert("No se puede registrar salida.\nPrimero registra la ENTRADA de hoy.");
        return;
      }
      if (reg.salida) {
        alert("Ya registraste la salida hoy a las " + reg.salida.hora);
        return;
      }

      const ahora = new Date();
      reg.salida = { hora: formatearHora(ahora), full: ahora.toISOString() };
      await saveRegistro(reg);
      registros = await getAllRegistros();
      mostrarHoy();

      // Mensaje de éxito
      estadoDiv.innerHTML += '<br><span style="color:#10b981; font-weight:bold;">✓ Ponche de salida registrado – jornada cerrada</span>';
      setTimeout(() => mostrarHoy(), 3000);
    } catch (err) {
      alert("Error al guardar salida: " + err);
    }
  };
}

if (btnExport) btnExport.onclick = exportarExcel;
if (btnExportSide) btnExportSide.onclick = exportarExcel;

// ─── Init ─────────────────────────────────────────────────────
async function init() {
  try {
    await openDB();
    registros = await getAllRegistros();

    if (diag) diag.textContent = "Base de datos lista ✓";

    if (estadoDiv) {
      mostrarHoy();
    }

    if (tbody) {
      actualizarTabla();
    }
  } catch (err) {
    console.error(err);
    if (diag) diag.textContent = "Error al cargar la base de datos";
  }
}

init();

if (btnEntrada) {
  btnEntrada.onclick = async () => {
    try {
      const ahora = new Date();
      let reg = registros.find(r => r.fecha === hoy) || { fecha: hoy, entrada: null, salida: null };

      if (reg.entrada) {
        alert("Ya registraste la entrada hoy a las " + reg.entrada.hora);
        return;
      }

      reg.entrada = { hora: formatearHora(ahora), full: ahora.toISOString() };
      await saveRegistro(reg);
      registros = await getAllRegistros();

      // Mostrar mensaje de éxito temporal
      estadoDiv.innerHTML = `
        Entrada registrada: <b>${reg.entrada.hora}</b><br>
        <span style="color:#10b981; font-weight:bold; font-size:1.2rem;">
          ✓ Ponche de entrada registrado con éxito
        </span>
      `;

      setTimeout(() => {
        mostrarHoy();  // Después de 4 segundos vuelve al estado normal
      }, 4000);

    } catch (err) {
      alert("Error al guardar entrada: " + err);
    }
  };
}

if (btnSalida) {
  btnSalida.onclick = async () => {
    try {
      const reg = registros.find(r => r.fecha === hoy);
      if (!reg?.entrada) {
        alert("No se puede registrar salida.\nPrimero registra la ENTRADA de hoy.");
        return;
      }
      if (reg.salida) {
        alert("Ya registraste la salida hoy a las " + reg.salida.hora);
        return;
      }

      const ahora = new Date();
      reg.salida = { hora: formatearHora(ahora), full: ahora.toISOString() };
      await saveRegistro(reg);
      registros = await getAllRegistros();

      // Calcular para mostrar en el mensaje
      const diff = calcularTodo(new Date(reg.entrada.full), new Date(reg.salida.full));

      // Mostrar mensaje de éxito temporal
      estadoDiv.innerHTML = `
        Entrada: <b>${reg.entrada.hora}</b> • Salida: <b>${reg.salida.hora}</b><br>
        Efectivas: <b>${diff.efectivas} h</b>
        ${diff.extras > 0 ? ` (+${diff.extras} extras)` : ''}<br>
        <span style="color:#10b981; font-weight:bold; font-size:1.2rem;">
          ✓ Egreso realizado con éxito – jornada cerrada
        </span>
      `;

      setTimeout(() => {
        mostrarHoy();  // Vuelve al estado normal después de 4 segundos
      }, 4000);

    } catch (err) {
      alert("Error al guardar salida: " + err);
    }
  };
}