const TOTAL_MEMORY = 16 * 1024 * 1024; // 16 MiB
const SCALE = 64 * 1024; // Para la representación gráfica
let memory = [{ start: 0, size: TOTAL_MEMORY, free: true }];
let pidCounter = 1;

// Programas predefinidos (con tamaño en bytes)
const programs = {
    SO: { name: "SO", size: 2 * 1024 * 1024 },
    NotePad: { name: "NotePad", size: 6 * 1024 * 1024},
    Word: { name: "Word", size: 4 * 1024 * 1024},
    Excel: { name: "Excel", size: 3 * 1024 * 1024},
    VsCode: { name: "VsCode", size: 7 * 1024 * 1024 }
};

const select = document.getElementById("programSelect");
select.innerHTML = ""; // limpiar primero

Object.keys(programs).forEach(key => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = `${programs[key].name} (${(programs[key].size)/(1024*1024)} MiB)`;
    select.appendChild(option);
});

    function formatSize(size) {
        if (size >= 1024*1024) {
            return (size/(1024*1024)).toFixed(2) + " MiB";
        } else {
            return (size/1024).toFixed(0) + " KiB";
        }
        }

        function renderMemory() {
        const container = document.getElementById("memory");
        container.innerHTML = "";
        memory.forEach(block => {
            const div = document.createElement("div");
            div.className = "block";
            div.style.flex = block.size / SCALE;
            div.style.background = block.free ? "#4CAF50" : "#f44336";
            
            // Mostrar PID + tamaño en formato legible
            div.innerText = block.free 
            ? `Libre\n${formatSize(block.size)}` 
            : `${block.pid}\n${formatSize(block.size)}`;
            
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
          <td>${block.start.toString(16).toUpperCase().padStart(6,"0")}</td>
        `;
        tbody.appendChild(row);
      });
    }

    function resetMemory() {
    const method = document.querySelector("input[name='method']:checked").value;
    pidCounter = 1;

    if (method === "fixed") {
        // Ejemplo: 16 particiones de 1 MiB
        memory = [];
        let blockSize = 2 * 1024 * 1024;
        for (let i = 0; i < TOTAL_MEMORY / blockSize; i++) {
        memory.push({ start: i * blockSize, size: blockSize, free: true });
        }
    } else if (method === "variable") {
        // Ejemplo: particiones de 2, 4, 6, 4 MiB
        memory = [];
        let sizes = [2, 4, 6, 4].map(s => s * 1024 * 1024);
        let start = 0;
        sizes.forEach(s => {
        memory.push({ start, size: s, free: true });
        start += s;
        });
    } else {
        // dinámico (sin o con compactación)
        memory = [{ start: 0, size: TOTAL_MEMORY, free: true }];
    }

    renderMemory();
    }


    function addProgram() {
    const method = document.querySelector("input[name='method']:checked").value;
    const program = document.getElementById("programSelect").value;
    const size = programs[program].size; 
    allocate(method, program, size);
    renderMemory();
    }

    function allocate(method, program, size) {
        if (method === "fixed" || method === "variable") {
            allocateStatic(program, size); // usa bloques ya definidos
        } else if (method === "dynamic") {
            allocateVariable(program, size); // huecos sin compactación
        } else if (method === "compact") {
            compactMemory();
            allocateVariable(program, size);
        }
    }
    function allocateStatic(program, size) {
        let candidate = memory.find(b => b.free && b.size >= size);
        if (!candidate) return alert("No hay espacio disponible");

        candidate.free = false;
        candidate.pid = program;
    }

    function allocateVariable(program, size) {
    const algo = document.getElementById("algorithm").value;
    let candidate = null;

    if (algo === "first") {
        // Primer ajuste
        candidate = memory.find(b => b.free && b.size >= size);
    } else if (algo === "best") {
        // Mejor ajuste
        candidate = memory.filter(b => b.free && b.size >= size)
                        .sort((a,b)=>a.size-b.size)[0];
    } else if (algo === "worst") {
        // Peor ajuste
        candidate = memory.filter(b => b.free && b.size >= size)
                        .sort((a,b)=>b.size-a.size)[0];
    }

    if (!candidate) {
        alert("No hay espacio disponible");
        return;
    }

    // Si el bloque libre es más grande que el proceso → dividir
    if (candidate.size > size) {
        const idx = memory.indexOf(candidate);
        memory.splice(idx, 1,
        { start: candidate.start, size: size, free: false, pid: program },
        { start: candidate.start+size, size: candidate.size-size, free: true }
        );
    } else {
        // El bloque encaja exacto
        candidate.free = false;
        candidate.pid = program;
    }
    }


    function freeProgram(pid) {
        let block = memory.find(b => b.pid === pid);
        if (!block) return alert("Proceso no encontrado");

        block.free = true;
        delete block.pid;

        mergeFreeBlocks();
        renderMemory();
        }

        function mergeFreeBlocks() {
        for (let i = 0; i < memory.length-1; i++) {
            if (memory[i].free && memory[i+1].free) {
            memory[i].size += memory[i+1].size;
            memory.splice(i+1,1);
            i--; // retroceder para revisar otra vez
            }
        }
    }



        function compactMemory() {
        let used = memory.filter(b => !b.free);
        let totalUsed = used.reduce((a,b) => a+b.size,0);
        memory = [...used.map((b,i)=>({...b,start: i===0 ? 0 : used[i-1].start+used[i-1].size})), 
                { start: totalUsed, size: TOTAL_MEMORY-totalUsed, free: true }];
        }


    resetMemory();