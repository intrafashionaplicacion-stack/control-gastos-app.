(() => {
  "use strict";

  const STORAGE_KEY = "controlDeGastos_v1";
  const CATEGORIES = {
    "Alquiler locales": { label: "¿Cuál local?", placeholder: "Ej. Tienda Jeiny", field: "detalle" },
    "Nómina": { label: "¿A quién se le va a pagar?", placeholder: "Nombre de la persona", field: "detalle" },
    "Condominio": { label: "¿Para cuál tienda o local?", placeholder: "Ej. Tienda Karina", field: "detalle" },
    "Pago Proveedores": { label: "¿Qué proveedor?", placeholder: "Nombre del proveedor", field: "detalle", optional: true },
    "Gastos Personales": { label: "¿En qué se gastó?", placeholder: "Describe el gasto", field: "detalle" },
    "Gastos Generales": { label: "¿En qué se gastó?", placeholder: "Describe el gasto", field: "detalle" }
  };

  const $ = id => document.getElementById(id);
  const form = $("gastoForm");
  const category = $("categoria");
  const dynamicFields = $("camposDinamicos");
  const amount = $("monto");
  const date = $("fecha");
  const list = $("listaGastos");
  const total = $("totalGastos");
  const count = $("totalRegistros");
  const notice = $("notificacion");

  let expenses = loadExpenses();
  let activeFilter = "hoy";
  let customRange = null;
  let noticeTimer;

  function localDateString(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function shiftDate(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - days);
    return localDateString(d);
  }

  function loadExpenses() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(saved)) return [];
      return saved.filter(item =>
        item && typeof item.id === "string" &&
        typeof item.category === "string" &&
        Number.isFinite(Number(item.amount)) &&
        typeof item.date === "string"
      ).map(item => ({
        id: item.id,
        category: item.category,
        detail: String(item.detail || ""),
        extra: String(item.extra || ""),
        amount: Math.round(Number(item.amount) * 100) / 100,
        date: item.date,
        createdAt: Number(item.createdAt) || Date.now()
      }));
    } catch {
      return [];
    }
  }

  function saveExpenses() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
      return true;
    } catch {
      showNotice("No se pudo guardar. Revisa el espacio disponible del navegador.");
      return false;
    }
  }

  function showNotice(message) {
    notice.textContent = message;
    notice.classList.add("show");
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.classList.remove("show"), 2600);
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency", currency: "USD", minimumFractionDigits: 2
    }).format(value);
  }

  function formatDate(value) {
    const [y, m, d] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("es-VE", {
      day: "2-digit", month: "short", year: "numeric"
    }).format(new Date(y, m - 1, d, 12));
  }

  function renderDynamicField(value = "", extra = "") {
    const config = CATEGORIES[category.value];
    dynamicFields.innerHTML = "";
    if (!config) return;

    const wrapper = document.createElement("div");
    wrapper.className = "form-group dynamic-field";
    const label = document.createElement("label");
    label.htmlFor = "detalleDinamico";
    label.textContent = config.label;
    const input = document.createElement("input");
    input.id = "detalleDinamico";
    input.type = "text";
    input.maxLength = 120;
    input.placeholder = config.placeholder;
    input.value = value;
    input.autocomplete = "off";
    input.required = !config.optional;
    wrapper.append(label, input);

    if (category.value === "Pago Proveedores") {
      const secondLabel = document.createElement("label");
      secondLabel.htmlFor = "detalleExtra";
      secondLabel.textContent = "Detalle o número de factura (opcional)";
      secondLabel.style.marginTop = "12px";
      const second = document.createElement("input");
      second.id = "detalleExtra";
      second.type = "text";
      second.maxLength = 120;
      second.placeholder = "Ej. Factura 0025";
      second.value = extra;
      second.autocomplete = "off";
      wrapper.append(secondLabel, second);
    }
    dynamicFields.appendChild(wrapper);
  }

  function selectedExpenses() {
    const categoryFilter = $("filtroCategoria").value;
    let start = null;
    let end = null;

    if (activeFilter === "hoy") start = end = shiftDate(0);
    if (activeFilter === "ayer") start = end = shiftDate(1);
    if (activeFilter === "antier") start = end = shiftDate(2);
    if (activeFilter === "7dias") start = end = shiftDate(7);
    if (activeFilter === "30dias") start = end = shiftDate(30);
    if (activeFilter === "personalizado" && customRange) {
      start = customRange.start || null;
      end = customRange.end || null;
    }

    return expenses.filter(item => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (start && item.date < start) return false;
      if (end && item.date > end) return false;
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  function filterDescription() {
    if (activeFilter === "hoy") return "Gastos de hoy";
    if (activeFilter === "ayer") return "Gastos de ayer";
    if (activeFilter === "antier") return "Gastos de antier";
    if (activeFilter === "7dias") return `Gastos del ${formatDate(shiftDate(7))}`;
    if (activeFilter === "30dias") return `Gastos del ${formatDate(shiftDate(30))}`;
    if (activeFilter === "personalizado" && customRange) {
      if (customRange.start && customRange.end) return `${formatDate(customRange.start)} al ${formatDate(customRange.end)}`;
      if (customRange.start) return `Desde ${formatDate(customRange.start)}`;
      if (customRange.end) return `Hasta ${formatDate(customRange.end)}`;
      return "Todos los días";
    }
    return "Todos los gastos";
  }

  function render() {
    const filtered = selectedExpenses();
    const sum = filtered.reduce((acc, item) => acc + item.amount, 0);
    total.textContent = formatMoney(sum);
    count.textContent = `${filtered.length} ${filtered.length === 1 ? "gasto" : "gastos"}`;
    $("textoPeriodo").textContent = filterDescription();

    if (!filtered.length) {
      list.innerHTML = `<div class="empty-state"><div class="empty-icon">♡</div><h3>No hay gastos en este filtro</h3><p>Prueba otra fecha o registra un nuevo gasto.</p></div>`;
      return;
    }

    list.innerHTML = filtered.map(item => {
      const details = [
        `<span class="expense-tag">${escapeHTML(item.category)}</span>`,
        item.detail ? `<span class="expense-tag">${escapeHTML(item.detail)}</span>` : "",
        item.extra ? `<span class="expense-tag">${escapeHTML(item.extra)}</span>` : ""
      ].filter(Boolean).join("");
      return `
        <article class="expense-item">
          <div class="expense-top">
            <div class="expense-info">
              <h3>${escapeHTML(item.category)}</h3>
              <p>${formatDate(item.date)}</p>
            </div>
            <strong class="expense-amount">${formatMoney(item.amount)}</strong>
          </div>
          <div class="expense-details">${details}</div>
          <div class="expense-actions">
            <button type="button" class="edit-btn" data-action="edit" data-id="${escapeHTML(item.id)}">✎ Editar</button>
            <button type="button" class="delete-btn" data-action="delete" data-id="${escapeHTML(item.id)}">Eliminar</button>
          </div>
        </article>`;
    }).join("");
  }

  function setActiveFilter(filter) {
    activeFilter = filter;
    customRange = null;
    document.querySelectorAll(".filter-btn").forEach(button => {
      button.classList.toggle("active", button.dataset.filter === filter);
    });
    $("fechaInicio").value = "";
    $("fechaFin").value = "";
    render();
  }

  function resetForm() {
    form.reset();
    $("gastoId").value = "";
    $("formTitle").textContent = "Registrar gasto";
    $("guardarGasto").textContent = "Guardar gasto";
    $("cancelarEdicion").hidden = true;
    dynamicFields.innerHTML = "";
    date.value = localDateString();
  }

  category.addEventListener("change", () => renderDynamicField());

  form.addEventListener("submit", event => {
    event.preventDefault();
    const categoryName = category.value;
    const config = CATEGORIES[categoryName];
    const detailInput = $("detalleDinamico");
    const detail = detailInput ? detailInput.value.trim() : "";
    const extraInput = $("detalleExtra");
    const extra = extraInput ? extraInput.value.trim() : "";
    const value = Number(amount.value);
    const expenseDate = date.value;

    if (!config) return showNotice("Selecciona una categoría.");
    if (!config.optional && !detail) return showNotice("Completa el campo adicional.");
    if (!Number.isFinite(value) || value <= 0) return showNotice("Introduce un monto mayor que cero.");
    if (!expenseDate) return showNotice("Selecciona la fecha del gasto.");

    const id = $("gastoId").value;
    const existing = id ? expenses.find(item => item.id === id) : null;
    const record = {
      id: id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
      category: categoryName,
      detail,
      extra,
      amount: Math.round(value * 100) / 100,
      date: expenseDate,
      createdAt: existing ? existing.createdAt : Date.now()
    };

    const previous = expenses.slice();
    if (id) {
      const index = expenses.findIndex(item => item.id === id);
      if (index < 0) return showNotice("No se encontró ese gasto.");
      expenses[index] = record;
    } else {
      expenses.push(record);
    }

    if (!saveExpenses()) {
      expenses = previous;
      return;
    }

    resetForm();
    render();
    if (window.cambiarPestanaGastos) window.cambiarPestanaGastos("panelGuardar");
    showNotice(id ? "Gasto actualizado correctamente." : "Gasto guardado correctamente.");
  });

  $("cancelarEdicion").addEventListener("click", resetForm);

  list.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const item = expenses.find(expense => expense.id === button.dataset.id);
    if (!item) return;

    if (button.dataset.action === "edit") {
      $("gastoId").value = item.id;
      category.value = item.category;
      renderDynamicField(item.detail, item.extra);
      amount.value = item.amount.toFixed(2);
      date.value = item.date;
      $("formTitle").textContent = "Editar gasto";
      $("guardarGasto").textContent = "Guardar cambios";
      $("cancelarEdicion").hidden = false;
      if (window.cambiarPestanaGastos) window.cambiarPestanaGastos("panelGuardar");
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (button.dataset.action === "delete") {
      if (!confirm(`¿Seguro que deseas eliminar este gasto de ${formatMoney(item.amount)}?`)) return;
      const previous = expenses.slice();
      expenses = expenses.filter(expense => expense.id !== item.id);
      if (!saveExpenses()) {
        expenses = previous;
        return;
      }
      if ($("gastoId").value === item.id) resetForm();
      render();
      showNotice("Gasto eliminado.");
    }
  });

  document.querySelectorAll(".filter-btn").forEach(button => {
    button.addEventListener("click", () => setActiveFilter(button.dataset.filter));
  });

  $("filtroCategoria").addEventListener("change", render);

  $("aplicarFechas").addEventListener("click", () => {
    const start = $("fechaInicio").value;
    const end = $("fechaFin").value;
    if (!start && !end) return showNotice("Selecciona al menos una fecha.");
    if (start && end && start > end) return showNotice("La fecha inicial no puede ser posterior a la final.");
    activeFilter = "personalizado";
    customRange = { start, end };
    document.querySelectorAll(".filter-btn").forEach(button => button.classList.remove("active"));
    render();
  });

  $("limpiarFiltros").addEventListener("click", () => {
    $("filtroCategoria").value = "";
    setActiveFilter("todos");
  });

  date.value = localDateString();
  render();

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(error => {
        console.warn("No se pudo registrar el modo sin conexión:", error);
      });
    });
  }
})();