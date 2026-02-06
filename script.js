// script.js
(() => {
  "use strict";

  /* ===========================
     Constants
     =========================== */
  const STORAGE_KEY = "velvet_tasks_v1";
  const REDUCED_MOTION = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  /* ===========================
     DOM
     =========================== */
  const taskForm = document.getElementById("taskForm");
  const taskInput = document.getElementById("taskInput");
  const taskList = document.getElementById("taskList");
  const emptyState = document.getElementById("emptyState");
  const statsPill = document.getElementById("statsPill");
  const clearCompletedBtn = document.getElementById("clearCompletedBtn");
  const inputShell = document.getElementById("inputShell");
  const errorEl = document.getElementById("error");

  /* ===========================
     State
     =========================== */
  /** @type {{id:string,text:string,completed:boolean,createdAt:number}[]} */
  let tasks = [];

  /* ===========================
     Utilities
     =========================== */
  function createId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case "&":
          return "&amp;";
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case '"':
          return "&quot;";
        case "'":
          return "&#039;";
        default:
          return ch;
      }
    });
  }

  function safeJsonParse(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function isStorageAvailable() {
    try {
      const testKey = "__vt_test__";
      localStorage.setItem(testKey, "1");
      localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  const CAN_STORE = isStorageAvailable();

  function setError(message) {
    errorEl.textContent = message || "";
  }

  let errorTimer = null;
  function showError(message) {
    setError(message);
    if (!message) return;

    if (errorTimer) window.clearTimeout(errorTimer);
    errorTimer = window.setTimeout(() => setError(""), 2400);

    // Shake the input shell for a premium, clear "nope" signal
    if (inputShell) {
      inputShell.classList.remove("shake");
      // Force reflow so animation re-triggers
      // eslint-disable-next-line no-unused-expressions
      inputShell.offsetWidth;
      inputShell.classList.add("shake");
      inputShell.addEventListener(
        "animationend",
        () => inputShell.classList.remove("shake"),
        { once: true }
      );
    }
  }

  function pluralize(count, singular, plural = `${singular}s`) {
    return count === 1 ? singular : plural;
  }

  function normalizeTasks(input) {
    if (!Array.isArray(input)) return [];
    return input
      .filter((t) => t && typeof t === "object")
      .map((t) => ({
        id: typeof t.id === "string" ? t.id : createId(),
        text: typeof t.text === "string" ? t.text.slice(0, 140) : "",
        completed: Boolean(t.completed),
        createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
      }))
      .filter((t) => t.text.trim().length > 0)
      // newest first
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  /* ===========================
     Storage
     =========================== */
  function loadTasks() {
    if (!CAN_STORE) return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = safeJsonParse(raw);
    return normalizeTasks(parsed);
  }

  function saveTasks() {
    if (!CAN_STORE) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // If storage is full or blocked, we silently fail (app still works for session)
    }
  }

  /* ===========================
     UI
     =========================== */
  function updateEmptyState() {
    emptyState.hidden = tasks.length !== 0;
  }

  function updateStats() {
    const total = tasks.length;
    const done = tasks.reduce((acc, t) => acc + (t.completed ? 1 : 0), 0);

    if (total === 0) {
      statsPill.textContent = "0 tasks";
      clearCompletedBtn.disabled = true;
      return;
    }

    statsPill.textContent = `${total} ${pluralize(total, "task")} • ${done} done`;
    clearCompletedBtn.disabled = done === 0;
  }

  function taskItemTemplate(task) {
    const safeText = escapeHtml(task.text);

    return `
      <li class="task ${task.completed ? "task--done" : ""}" data-id="${task.id}">
        <button class="task__toggle" type="button"
          aria-label="${task.completed ? "Mark as not completed" : "Mark as completed"}"
          aria-pressed="${task.completed ? "true" : "false"}">
          <span class="task__check" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
        </button>

        <div class="task__body">
          <p class="task__text">${safeText}</p>
        </div>

        <button class="task__delete" type="button" aria-label="Delete task">
          <span class="task__trash" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M3 6h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              <path d="M8 6V4h8v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              <path d="M19 6l-1 14H6L5 6" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
              <path d="M10 11v6M14 11v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </span>
        </button>
      </li>
    `.trim();
  }

  function renderAll() {
    taskList.innerHTML = tasks.map(taskItemTemplate).join("");
    updateEmptyState();
    updateStats();
  }

  function animateEnter(el) {
    if (REDUCED_MOTION) return;
    el.classList.add("task--enter");
    requestAnimationFrame(() => el.classList.add("task--enterActive"));
    el.addEventListener(
      "transitionend",
      () => el.classList.remove("task--enter", "task--enterActive"),
      { once: true }
    );
  }

  function animateExit(el, onDone) {
    if (REDUCED_MOTION) {
      onDone();
      return;
    }

    // Lock height for smooth collapse
    const height = el.getBoundingClientRect().height;
    el.style.height = `${height}px`;
    // eslint-disable-next-line no-unused-expressions
    el.offsetHeight;

    el.classList.add("task--exit");
    requestAnimationFrame(() => {
      el.classList.add("task--exitActive");
      el.style.height = "0px";
    });

    const finish = () => {
      el.removeEventListener("transitionend", finish);
      onDone();
    };

    el.addEventListener("transitionend", finish);
  }

  /* ===========================
     Actions
     =========================== */
  function addTask(text) {
    const trimmed = text.trim();
    if (!trimmed) {
      showError("Please enter a task.");
      return;
    }

    const newTask = {
      id: createId(),
      text: trimmed,
      completed: false,
      createdAt: Date.now(),
    };

    tasks.unshift(newTask);
    saveTasks();

    // UI update: avoid full re-render for smoother micro-interaction
    emptyState.hidden = true;

    const wrapper = document.createElement("div");
    wrapper.innerHTML = taskItemTemplate(newTask);
    const li = wrapper.firstElementChild;

    if (li) {
      taskList.prepend(li);
      animateEnter(li);
    } else {
      renderAll();
    }

    updateStats();
    setError("");
  }

  function toggleTask(id) {
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;

    tasks[idx].completed = !tasks[idx].completed;
    saveTasks();

    const li = taskList.querySelector(`.task[data-id="${CSS.escape(id)}"]`);
    if (li) {
      li.classList.toggle("task--done", tasks[idx].completed);
      const toggleBtn = li.querySelector(".task__toggle");
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-pressed", tasks[idx].completed ? "true" : "false");
        toggleBtn.setAttribute(
          "aria-label",
          tasks[idx].completed ? "Mark as not completed" : "Mark as completed"
        );
      }
    } else {
      renderAll();
    }

    updateStats();
  }

  function deleteTask(id) {
    const li = taskList.querySelector(`.task[data-id="${CSS.escape(id)}"]`);
    tasks = tasks.filter((t) => t.id !== id);
    saveTasks();

    if (!li) {
      renderAll();
      return;
    }

    animateExit(li, () => {
      li.remove();
      updateEmptyState();
      updateStats();
    });
  }

  function clearCompleted() {
    const hasCompleted = tasks.some((t) => t.completed);
    if (!hasCompleted) return;

    // Animate exits for completed tasks
    const completedIds = tasks.filter((t) => t.completed).map((t) => t.id);
    const completedEls = completedIds
      .map((id) => taskList.querySelector(`.task[data-id="${CSS.escape(id)}"]`))
      .filter(Boolean);

    tasks = tasks.filter((t) => !t.completed);
    saveTasks();

    if (completedEls.length === 0) {
      renderAll();
      return;
    }

    let remaining = completedEls.length;
    completedEls.forEach((el) => {
      animateExit(el, () => {
        el.remove();
        remaining -= 1;
        if (remaining === 0) {
          updateEmptyState();
          updateStats();
        }
      });
    });
  }

  /* ===========================
     Events
     =========================== */
  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addTask(taskInput.value);
    taskInput.value = "";
    taskInput.focus();
  });

  taskInput.addEventListener("input", () => {
    // Clear errors as user types (premium feel)
    if (errorEl.textContent) setError("");
  });

  taskList.addEventListener("click", (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const li = target.closest(".task");
    if (!li) return;

    const id = li.getAttribute("data-id");
    if (!id) return;

    if (target.closest(".task__toggle")) {
      toggleTask(id);
      return;
    }

    if (target.closest(".task__delete")) {
      deleteTask(id);
    }
  });

  clearCompletedBtn.addEventListener("click", () => {
    clearCompleted();
  });

  // Small quality-of-life keyboard behavior
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.activeElement === taskInput) {
      taskInput.value = "";
      setError("");
    }
  });

  /* ===========================
     Boot
     =========================== */
  function injectMotionStyles() {
    // Task enter/exit transitions are defined here to keep JS+UX consistent even if CSS is edited.
    // (No frameworks, but still robust.)
    const style = document.createElement("style");
    style.textContent = `
      .tasks { list-style: none; padding: 0; margin: 0; }
      .task { display: grid; grid-template-columns: auto 1fr auto; gap: 12px; align-items: center; }

      .task--enter { opacity: 0; transform: translateY(10px); }
      .task--enterActive { opacity: 1; transform: translateY(0); transition: opacity 260ms var(--ease-out, cubic-bezier(0.16,1,0.3,1)), transform 260ms var(--ease-out, cubic-bezier(0.16,1,0.3,1)); }

      .task--exit { opacity: 1; transform: translateY(0); overflow: hidden; }
      .task--exitActive { opacity: 0; transform: translateY(10px); transition: opacity 180ms var(--ease-in, cubic-bezier(0.7,0,0.84,0)), transform 180ms var(--ease-in, cubic-bezier(0.7,0,0.84,0)), height 220ms var(--ease-in, cubic-bezier(0.7,0,0.84,0)); }
    `.trim();
    document.head.appendChild(style);
  }

  function init() {
    injectMotionStyles();

    tasks = loadTasks();
    renderAll();

    // Start focused for fast use
    taskInput.focus();
  }

  init();
})(); 