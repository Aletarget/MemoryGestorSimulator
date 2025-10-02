// scriptLaboratorio.js
const TOTAL_MEMORY = 16 * 1024 * 1024; // 16 MiB
const SCALE = 64 * 1024; // Para la representación gráfica
let memory = [{ start: 0, size: TOTAL_MEMORY, free: true }];
let pidCounter = 1;

// Programas predefinidos (con tamaño en bytes)
const programs = {
  SO:    { name: "SO", size: 2 * 1024 * 1024 },
  NotePad:{ name: "NotePad", size: 6 * 1024 * 1024 },
  Word:  { name: "Word", size: 4 * 1024 * 1024 },
  Excel: { name: "Excel", size: 3 * 1024 * 1024 },
  VsCode:{ name: "VsCode", size: 7 * 1024 * 1024 }
};

// Poblar select (asegura que el DOM ya exista)
document.addEventListener("DOMContentLoaded", () => {
  const select = document.getElementById("programSelect");
  select.innerHTML = "";
  Object.keys(programs).forEach(key => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = `${programs[key].name} (${(programs[key].size)/(1024*1024)} MiB)`;
    select.appendChild(option);
  });

  // Auto reset cuando cambias método
  document.querySelectorAll("input[name='method']").forEach(r => {
    r.addEventListener("change", resetMemory);
  });

  // Inicializa vista
  resetMemory();
});

function formatSize(size) {
  if (size >= 1024*1024) return (size/(1024*1024)).toFixed(2) + " MiB";
  return (size/1024).toFixed(0) + " KiB";
}

function renderMemory() {
  const container = document.getElementById("memory");
  container.innerHTML = "";
  const method = document.querySelector("input[name='method']:checked").value;

  memory.forEach(block => {
    const div = document.createElement("div");
    div.className = "block";
    // evitar flex = 0 / infinitos; aplicar mínimo
    const flexVal = Math.max(block.size / SCALE, 0.2);
    div.style.flex = flexVal;
    // estilos por método para visualizar diferencias
    if (method === "fixed") {
      div.style.border = "1px solid #000";
    } else if (method === "variable") {
      div.style.border = "2px dashed #0b74de";
    } else {
      div.style.border = "1px solid #aaa";
    }

    div.style.background = block.free ? "#4CAF50" : "#f44336";
    div.style.whiteSpace = "pre-line";
    div.innerText = block.free
      ? `Libre\n${formatSize(block.size)}\nBase: 0x${block.start.toString(16).toUpperCase().padStart(6,"0")}`
      : `${block.pid}\n${formatSize(block.size)}\nBase: 0x${block.start.toString(16).toUpperCase().padStart(6,"0")}`;
    container.appendChild(div);
  });

  renderTable();
}

function renderTable() {
  const tbody = document.querySelector("#partitionTable tbody");
  tbody.innerHTML = "";
  memory.forEach((block, i) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${i+1}</td>
      <td>${block.free ? 0 : block.pid}</td>
      <td>${block.free ? 0 : 1}</td>
      <td>${block.start}</td>
      <td>0x${block.start.toString(16).toUpperCase().padStart(6,"0")}</td>
    `;
    tbody.appendChild(row);
  });
}

function resetMemory() {
  const method = document.querySelector("input[name='method']:checked").value;
  pidCounter = 1;

  if (method === "fixed") {
    // Particiones fijas: ejemplo 8 particiones de 2 MiB (8*2 = 16 MiB)
    memory = [];
    let blockSize = 2 * 1024 * 1024; // cambia si quieres otra granularidad
    const count = Math.floor(TOTAL_MEMORY / blockSize);
    for (let i = 0; i < count; i++) {
      memory.push({ start: i * blockSize, size: blockSize, free: true });
    }
    // Si hay resto (< blockSize), añadirlo como bloque libre final
    const used = blockSize * count;
    if (used < TOTAL_MEMORY) {
      memory.push({ start: used, size: TOTAL_MEMORY - used, free: true });
    }
  } else if (method === "variable") {
    // Particiones variables predefinidas que suman 16 MiB
    memory = [];
    const sizes = [2, 4, 6, 4].map(s => s * 1024 * 1024); // ejemplo
    let start = 0;
    sizes.forEach(s => {
      memory.push({ start, size: s, free: true });
      start += s;
    });
    // si sobra (no debería en este ejemplo) añadir resto
    if (start < TOTAL_MEMORY) memory.push({ start, size: TOTAL_MEMORY - start, free: true });
  } else {
    // dinámico (sin o con compactación)
    memory = [{ start: 0, size: TOTAL_MEMORY, free: true }];
  }

  renderMemory();
}

function addProgram() {
  const method = document.querySelector("input[name='method']:checked").value;
  const programKey = document.getElementById("programSelect").value;
  const size = programs[programKey].size;
  const pid = `${programKey}-${pidCounter++}`; // hace PID único para cada carga
  allocate(method, pid, size);
  renderMemory();
}

function allocate(method, pid, size) {
  if (method === "fixed" || method === "variable") {
    allocateStatic(method, pid, size);
  } else if (method === "dynamic") {
    allocateVariable(pid, size);
  } else if (method === "compact") {
    // intentar asignar sin compactar; si falla, compactar y volver a intentar
    if (!tryAllocateVariable(pid, size)) {
      compactMemory();
      if (!tryAllocateVariable(pid, size)) {
        alert("No hay espacio aún después de compactar");
      }
    }
  }
}

/* --------------------
   Particiones estáticas
   -------------------- */
function allocateStatic(method, pid, size) {
  // Buscar partición (o particiones contiguas) que puedan alojar 'size'
  // Primero intento encajar en una partición sola
  let single = memory.find(b => b.free && b.size >= size);
  if (single) {
    // si la partición es mayor, la dejamos tal cual (fragmentación interna)
    single.free = false;
    single.pid = pid;
    return;
  }

  // Si no hay partición única suficientemente grande, intentar ocupar varias particiones contiguas (solo para 'fixed' o 'variable' si quieres comportamiento más flexible)
  // Calculamos cuántas particiones contiguas necesitamos según tamaño de primer bloque libre en la secuencia
  // NOTE: esto solo aplica si memorias están definidas como particiones discretas (fijas/variables)
  // Buscamos secuencia de particiones libres contiguas cuya suma >= size
  let startIdx = -1;
  let acc = 0;
  for (let i = 0; i < memory.length; i++) {
    if (memory[i].free) {
      if (startIdx === -1) startIdx = i;
      acc += memory[i].size;
      if (acc >= size) {
        // marcar desde startIdx hasta i como ocupadas con el mismo pid
        for (let j = startIdx; j <= i; j++) {
          memory[j].free = false;
          memory[j].pid = pid;
        }
        // Si la última partición queda con espacio sobrante (si queremos dividirla), podríamos fragmentarla,
        // pero para simplicidad dejamos cada partición con su tamaño original.
        return;
      }
    } else {
      startIdx = -1;
      acc = 0;
    }
  }

  alert("No hay partición disponible (estática) para " + pid);
}

/* ---------------------------------
   Particiones dinámicas (sin/with)
   --------------------------------- */
function tryAllocateVariable(pid, size) {
  const algo = document.getElementById("algorithm").value;
  let candidate = null;

  if (algo === "first") {
    candidate = memory.find(b => b.free && b.size >= size);
  } else if (algo === "best") {
    candidate = memory.filter(b => b.free && b.size >= size).sort((a,b)=>a.size-b.size)[0];
  } else if (algo === "worst") {
    candidate = memory.filter(b => b.free && b.size >= size).sort((a,b)=>b.size-a.size)[0];
  }

  if (!candidate) return false;

  if (candidate.size > size) {
    const idx = memory.indexOf(candidate);
    // Reemplazamos candidate por bloque ocupado + bloque libre restante
    memory.splice(idx, 1,
      { start: candidate.start, size: size, free: false, pid: pid },
      { start: candidate.start + size, size: candidate.size - size, free: true }
    );
  } else {
    candidate.free = false;
    candidate.pid = pid;
  }
  return true;
}

function allocateVariable(pid, size) {
  if (!tryAllocateVariable(pid, size)) {
    alert("No hay espacio disponible (dinámica)");
  }
}

/* ----------------
   Liberar proceso
   ---------------- */
function freeProgramByPid(pid) {
  let found = false;
  memory.forEach(b => {
    if (!b.free && b.pid === pid) {
      b.free = true;
      delete b.pid;
      found = true;
    }
  });
  if (!found) return alert("Proceso no encontrado: " + pid);
  mergeFreeBlocks();
  renderMemory();
}

function mergeFreeBlocks() {
  for (let i = 0; i < memory.length - 1; i++) {
    if (memory[i].free && memory[i+1].free) {
      memory[i].size += memory[i+1].size;
      memory.splice(i+1, 1);
      i--; // revisar de nuevo posición i
    }
  }
}

/* -------------
   Compactación
   ------------- */
function compactMemory() {
  const used = memory.filter(b => !b.free);
  let currentStart = 0;
  const newUsed = used.map(u => {
    const nb = {...u, start: currentStart};
    currentStart += nb.size;
    return nb;
  });
  const freeSize = TOTAL_MEMORY - currentStart;
  memory = [...newUsed];
  if (freeSize > 0) memory.push({ start: currentStart, size: freeSize, free: true });
}

/* exportar algunas funciones al scope global si quieres llamarlas desde HTML (ej: botones) */
window.addProgram = addProgram;
window.resetMemory = resetMemory;
window.freeProgramByPid = freeProgramByPid;

// Nota: resetMemory ya es llamada en DOMContentLoaded
