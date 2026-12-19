import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.14.0/firebase-firestore.js";

import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// ============================================================
// State
// ============================================================
let auth = null;
let db = null;
let currentUser = null;
let storageMode = "firestore"; // "firestore" | "local"
let activeFilter = "all";
let searchQuery = "";
let selectedDay = getInitialWeekday();

let tasks = [];
let schedule = [];

const DAY_NAMES = {
  1: "Ponedjeljak",
  2: "Utorak",
  3: "Srijeda",
  4: "Četvrtak",
  5: "Petak"
};

const TYPE_LABELS = {
  obaveza: "Obaveza",
  rok: "Rok",
  podsjetnik: "Podsjetnik"
};

const PRIORITY_LABELS = {
  high: "Visok",
  medium: "Srednji",
  low: "Nizak"
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 50; // r = 50 -> ~314.16

// ============================================================
// DOM Elements
// ============================================================
const loadingOverlay = document.getElementById("loading-overlay");
const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const configWarning = document.getElementById("config-warning");
const authError = document.getElementById("auth-error");

const googleBtn = document.getElementById("google-btn");
const logoutBtn = document.getElementById("logout-btn");

const userAvatar = document.getElementById("user-avatar");
const userInitials = document.getElementById("user-initials");
const userName = document.getElementById("user-name");
const userEmail = document.getElementById("user-email");
const currentDateEl = document.getElementById("current-date");
const syncStatus = document.getElementById("sync-status");
const syncLabel = document.getElementById("sync-label");

// Stats
const statTotal = document.getElementById("stat-total");
const statActiveSub = document.getElementById("stat-active-sub");
const statCompleted = document.getElementById("stat-completed");
const statPercentSub = document.getElementById("stat-percent-sub");
const statDueSoon = document.getElementById("stat-due-soon");
const statOverdueSub = document.getElementById("stat-overdue-sub");
const statClassesToday = document.getElementById("stat-classes-today");
const statTodayName = document.getElementById("stat-today-name");

// Tasks
const taskForm = document.getElementById("task-form");
const taskTitleInput = document.getElementById("task-title");
const taskSubjectInput = document.getElementById("task-subject");
const taskDueInput = document.getElementById("task-due");
const taskTypeSelect = document.getElementById("task-type");
const taskPrioritySelect = document.getElementById("task-priority");
const taskSearchInput = document.getElementById("task-search");
const taskListEl = document.getElementById("task-list");
const tasksEmptyEl = document.getElementById("tasks-empty");
const tasksPendingBadge = document.getElementById("tasks-pending-badge");
const tasksSummaryText = document.getElementById("tasks-summary-text");
const clearCompletedBtn = document.getElementById("clear-completed-btn");
const filterTabs = document.querySelectorAll(".tab-btn");

// Progress
const progressRingFill = document.getElementById("progress-ring-fill");
const progressPercent = document.getElementById("progress-percent");
const barObaveza = document.getElementById("bar-obaveza");
const barObavezaLabel = document.getElementById("bar-obaveza-label");
const barRok = document.getElementById("bar-rok");
const barRokLabel = document.getElementById("bar-rok-label");
const barPodsjetnik = document.getElementById("bar-podsjetnik");
const barPodsjetnikLabel = document.getElementById("bar-podsjetnik-label");

// Reminders
const reminderForm = document.getElementById("reminder-form");
const reminderTitleInput = document.getElementById("reminder-title");
const reminderDueInput = document.getElementById("reminder-due");
const remindersListEl = document.getElementById("reminders-list");
const remindersEmptyEl = document.getElementById("reminders-empty");

// Schedule
const dayTabs = document.querySelectorAll(".day-btn");
const scheduleForm = document.getElementById("schedule-form");
const classTimeInput = document.getElementById("class-time");
const classSubjectInput = document.getElementById("class-subject");
const classRoomInput = document.getElementById("class-room");
const scheduleListEl = document.getElementById("schedule-list");
const scheduleEmptyEl = document.getElementById("schedule-empty");

const toastContainer = document.getElementById("toast-container");

// ============================================================
// Initialization
// ============================================================
init();

function init() {
  renderCurrentDate();
  bindEvents();

  if (!isFirebaseConfigured()) {
    loadingOverlay.hidden = true;
    authView.hidden = false;
    configWarning.hidden = false;
    googleBtn.disabled = true;
    return;
  }

  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    loadingOverlay.hidden = true;
    authView.hidden = false;
    showAuthError("Greška pri pokretanju Firebase-a: " + err.message);
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    loadingOverlay.hidden = true;

    if (user) {
      authView.hidden = true;
      appView.hidden = false;
      renderUserInfo(user);
      await loadUserData(user.uid);
      renderAll();
    } else {
      appView.hidden = true;
      authView.hidden = false;
      tasks = [];
      schedule = [];
    }
  });
}

// ============================================================
// Auth Handlers
// ============================================================
async function handleGoogleLogin() {
  clearAuthError();
  if (!auth) return;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    await signInWithPopup(auth, provider);
    showToast("Uspješna prijava putem Google računa.", "success");
  } catch (err) {
    showAuthError(formatAuthError(err));
  }
}

async function handleLogout() {
  if (!auth) return;
  try {
    await signOut(auth);
    showToast("Uspješno si se odjavio/la.", "success");
  } catch (err) {
    showToast("Greška pri odjavi: " + err.message, "error");
  }
}

function formatAuthError(err) {
  switch (err?.code) {
    case "auth/popup-closed-by-user":
      return "Prijava je otkazana (prozor je zatvoren).";
    case "auth/popup-blocked":
      return "Preglednik je blokirao popup prozor. Dozvoli popupe za ovu stranicu.";
    case "auth/unauthorized-domain":
      return "Ova domena nije dodana u Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/operation-not-allowed":
      return "Odabrani način prijave nije uključen u Firebase konzoli (Sign-in method).";
    default:
      return err?.message || "Došlo je do neočekivane greške pri prijavi.";
  }
}

function showAuthError(msg) {
  authError.textContent = msg;
  authError.hidden = false;
}

function clearAuthError() {
  authError.textContent = "";
  authError.hidden = true;
}

function renderUserInfo(user) {
  const name = user.displayName || "Student";
  const email = user.email || "";
  userName.textContent = name;
  userEmail.textContent = email;

  if (user.photoURL) {
    userAvatar.src = user.photoURL;
    userAvatar.hidden = false;
    userInitials.hidden = true;
  } else {
    userAvatar.hidden = true;
    userInitials.hidden = false;
    userInitials.textContent = getInitials(name);
  }
}

function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "SP";
}

// ============================================================
// Data Persistence (Firestore with automatic LocalStorage fallback)
// ============================================================
function getLocalKey(type) {
  return `student_planner_${currentUser?.uid || "guest"}_${type}`;
}

function updateSyncBadge(mode) {
  storageMode = mode;
  if (mode === "firestore") {
    syncStatus.classList.remove("local");
    syncLabel.textContent = "Cloud sinhronizacija";
  } else {
    syncStatus.classList.add("local");
    syncLabel.textContent = "Lokalno spremanje";
  }
}

async function loadUserData(uid) {
  try {
    const tasksSnap = await getDocs(collection(db, "users", uid, "tasks"));
    const schedSnap = await getDocs(collection(db, "users", uid, "schedule"));

    tasks = tasksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    schedule = schedSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    updateSyncBadge("firestore");

    if (tasks.length === 0 && schedule.length === 0) {
      const defaults = buildDefaultData();
      tasks = defaults.tasks;
      schedule = defaults.schedule;
      await Promise.all([
        ...tasks.map((t) => setDoc(doc(db, "users", uid, "tasks", t.id), stripId(t))),
        ...schedule.map((c) => setDoc(doc(db, "users", uid, "schedule", c.id), stripId(c)))
      ]);
    }
  } catch (err) {
    console.warn("Firestore nije dostupan, prelazim na localStorage:", err.message);
    updateSyncBadge("local");

    const savedTasks = localStorage.getItem(getLocalKey("tasks"));
    const savedSchedule = localStorage.getItem(getLocalKey("schedule"));

    if (savedTasks || savedSchedule) {
      tasks = savedTasks ? JSON.parse(savedTasks) : [];
      schedule = savedSchedule ? JSON.parse(savedSchedule) : [];
    } else {
      const defaults = buildDefaultData();
      tasks = defaults.tasks;
      schedule = defaults.schedule;
      saveLocal();
    }
  }
}

function saveLocal() {
  localStorage.setItem(getLocalKey("tasks"), JSON.stringify(tasks));
  localStorage.setItem(getLocalKey("schedule"), JSON.stringify(schedule));
}

function stripId(obj) {
  const { id, ...rest } = obj;
  return rest;
}

async function saveTask(task) {
  if (storageMode === "firestore" && db && currentUser) {
    try {
      await setDoc(doc(db, "users", currentUser.uid, "tasks", task.id), stripId(task));
      return;
    } catch (err) {
      updateSyncBadge("local");
    }
  }
  saveLocal();
}

async function updateTaskRemote(taskId, patch) {
  if (storageMode === "firestore" && db && currentUser) {
    try {
      await updateDoc(doc(db, "users", currentUser.uid, "tasks", taskId), patch);
      return;
    } catch (err) {
      updateSyncBadge("local");
    }
  }
  saveLocal();
}

async function deleteTaskRemote(taskId) {
  if (storageMode === "firestore" && db && currentUser) {
    try {
      await deleteDoc(doc(db, "users", currentUser.uid, "tasks", taskId));
      return;
    } catch (err) {
      updateSyncBadge("local");
    }
  }
  saveLocal();
}

async function saveClassRemote(item) {
  if (storageMode === "firestore" && db && currentUser) {
    try {
      await setDoc(doc(db, "users", currentUser.uid, "schedule", item.id), stripId(item));
      return;
    } catch (err) {
      updateSyncBadge("local");
    }
  }
  saveLocal();
}

async function deleteClassRemote(id) {
  if (storageMode === "firestore" && db && currentUser) {
    try {
      await deleteDoc(doc(db, "users", currentUser.uid, "schedule", id));
      return;
    } catch (err) {
      updateSyncBadge("local");
    }
  }
  saveLocal();
}

function buildDefaultData() {
  const today = offsetDateISO(0);
  const tomorrow = offsetDateISO(1);
  const inTwoDays = offsetDateISO(2);
  const inFourDays = offsetDateISO(4);

  return {
    tasks: [
      {
        id: createId(),
        title: "Predati 3. seminarski rad na GitHub + dodati collaboratora",
        subject: "Softversko inž.",
        due: tomorrow,
        type: "rok",
        priority: "high",
        completed: false,
        createdAt: Date.now() - 40000
      },
      {
        id: createId(),
        title: "Ponoviti zadatke iz derivacija i integrala",
        subject: "Matematika",
        due: inTwoDays,
        type: "obaveza",
        priority: "medium",
        completed: false,
        createdAt: Date.now() - 30000
      },
      {
        id: createId(),
        title: "Provjeriti Authorized domains u Firebase konzoli",
        subject: "Softversko inž.",
        due: today,
        type: "podsjetnik",
        priority: "high",
        completed: false,
        createdAt: Date.now() - 20000
      },
      {
        id: createId(),
        title: "Pripremiti bilješke za prezentaciju iz Engleskog jezika",
        subject: "Engleski jezik",
        due: inFourDays,
        type: "obaveza",
        priority: "low",
        completed: true,
        createdAt: Date.now() - 10000
      }
    ],
    schedule: [
      { id: createId(), day: 1, time: "08:00", subject: "Matematika", room: "Kab. 102" },
      { id: createId(), day: 1, time: "09:45", subject: "Softversko inž.", room: "IT Lab 1" },
      { id: createId(), day: 1, time: "11:30", subject: "Bosanski jezik", room: "Kab. 204" },
      { id: createId(), day: 2, time: "08:00", subject: "Baze podataka", room: "IT Lab 2" },
      { id: createId(), day: 2, time: "10:35", subject: "Fizika", room: "Kab. 115" },
      { id: createId(), day: 3, time: "08:50", subject: "Engleski jezik", room: "Kab. 208" },
      { id: createId(), day: 3, time: "10:35", subject: "Mreže i sigurnost", room: "IT Lab 1" },
      { id: createId(), day: 4, time: "08:00", subject: "Matematika", room: "Kab. 102" },
      { id: createId(), day: 4, time: "09:45", subject: "Web programiranje", room: "IT Lab 2" },
      { id: createId(), day: 5, time: "08:00", subject: "Softversko inž.", room: "IT Lab 1" },
      { id: createId(), day: 5, time: "10:35", subject: "Tjelesni odgoj", room: "Sala" }
    ]
  };
}

// ============================================================
// Event Listeners
// ============================================================
function bindEvents() {
  googleBtn.addEventListener("click", handleGoogleLogin);
  logoutBtn.addEventListener("click", handleLogout);

  taskForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = taskTitleInput.value.trim();
    if (!title) return;

    const newTask = {
      id: createId(),
      title,
      subject: taskSubjectInput.value.trim(),
      due: taskDueInput.value,
      type: taskTypeSelect.value,
      priority: taskPrioritySelect.value,
      completed: false,
      createdAt: Date.now()
    };

    tasks.unshift(newTask);
    taskForm.reset();
    taskTypeSelect.value = "obaveza";
    taskPrioritySelect.value = "medium";
    renderAll();
    await saveTask(newTask);
    showToast("Obaveza je dodana.", "success");
  });

  filterTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter;
      filterTabs.forEach((b) => b.classList.toggle("active", b === btn));
      renderTasks();
    });
  });

  taskSearchInput.addEventListener("input", () => {
    searchQuery = taskSearchInput.value.trim().toLowerCase();
    renderTasks();
  });

  clearCompletedBtn.addEventListener("click", async () => {
    const completed = tasks.filter((t) => t.completed);
    if (completed.length === 0) return;

    tasks = tasks.filter((t) => !t.completed);
    renderAll();
    await Promise.all(completed.map((t) => deleteTaskRemote(t.id)));
    showToast(`Obrisano ${completed.length} završenih obaveza.`, "success");
  });

  reminderForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = reminderTitleInput.value.trim();
    if (!title) return;

    const newReminder = {
      id: createId(),
      title,
      subject: "",
      due: reminderDueInput.value || offsetDateISO(0),
      type: "podsjetnik",
      priority: "high",
      completed: false,
      createdAt: Date.now()
    };

    tasks.unshift(newReminder);
    reminderForm.reset();
    renderAll();
    await saveTask(newReminder);
    showToast("Podsjetnik je dodan.", "success");
  });

  dayTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedDay = Number(btn.dataset.day);
      renderSchedule();
    });
  });

  scheduleForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const time = classTimeInput.value;
    const subject = classSubjectInput.value.trim();
    if (!time || !subject) return;

    const newClass = {
      id: createId(),
      day: selectedDay,
      time,
      subject,
      room: classRoomInput.value.trim()
    };

    schedule.push(newClass);
    scheduleForm.reset();
    renderSchedule();
    renderStats();
    await saveClassRemote(newClass);
    showToast("Čas dodan u raspored.", "success");
  });
}

// ============================================================
// Rendering
// ============================================================
function renderAll() {
  renderStats();
  renderTasks();
  renderProgress();
  renderReminders();
  renderSchedule();
}

function renderCurrentDate() {
  const formatted = new Intl.DateTimeFormat("bs-BA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());
  currentDateEl.textContent = formatted;
}

function renderStats() {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const active = total - completed;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  const todayISO = offsetDateISO(0);
  const inThreeDaysISO = offsetDateISO(3);

  const dueSoon = tasks.filter(
    (t) => !t.completed && t.due && t.due >= todayISO && t.due <= inThreeDaysISO
  ).length;

  const overdue = tasks.filter(
    (t) => !t.completed && t.due && t.due < todayISO
  ).length;

  const todayWeekday = getInitialWeekday();
  const todayClasses = schedule.filter((c) => c.day === todayWeekday).length;

  statTotal.textContent = total;
  statActiveSub.textContent = `${active} aktivnih`;
  statCompleted.textContent = completed;
  statPercentSub.textContent = `${percent}% ispunjeno`;
  statDueSoon.textContent = dueSoon + overdue;
  statOverdueSub.textContent =
    overdue > 0 ? `${overdue} zakasnjelih` : "U naredna 3 dana";
  statClassesToday.textContent = todayClasses;
  statTodayName.textContent = DAY_NAMES[todayWeekday] || "Danas";
}

function getFilteredTasks() {
  return tasks
    .filter((t) => {
      if (activeFilter === "active" && t.completed) return false;
      if (activeFilter === "completed" && !t.completed) return false;
      if (activeFilter === "rok" && t.type !== "rok") return false;
      if (activeFilter === "podsjetnik" && t.type !== "podsjetnik") return false;

      if (searchQuery) {
        const hay = `${t.title} ${t.subject || ""}`.toLowerCase();
        if (!hay.includes(searchQuery)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.due && b.due && a.due !== b.due) return a.due.localeCompare(b.due);
      if (a.due && !b.due) return -1;
      if (!a.due && b.due) return 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

function renderTasks() {
  const filtered = getFilteredTasks();
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;

  tasksPendingBadge.textContent = `${total - completed} preostalo`;
  tasksSummaryText.textContent = `${completed} od ${total} završeno`;
  clearCompletedBtn.style.visibility = completed > 0 ? "visible" : "hidden";

  taskListEl.innerHTML = "";
  if (filtered.length === 0) {
    tasksEmptyEl.hidden = false;
    return;
  }
  tasksEmptyEl.hidden = true;

  filtered.forEach((task) => {
    const li = document.createElement("li");
    li.className = `task-item${task.completed ? " completed" : ""}`;

    // Custom checkbox
    const checkLabel = document.createElement("label");
    checkLabel.className = "check-wrap";
    checkLabel.title = task.completed ? "Označi kao nezavršeno" : "Označi kao završeno";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.completed);
    checkbox.setAttribute("aria-label", `Završi: ${task.title}`);
    checkbox.addEventListener("change", () => toggleTask(task.id, checkbox.checked));

    const checkBoxVisual = document.createElement("span");
    checkBoxVisual.className = "check-box";
    checkBoxVisual.innerHTML = '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>';

    checkLabel.append(checkbox, checkBoxVisual);

    // Content
    const content = document.createElement("div");
    content.className = "task-content";

    const titleEl = document.createElement("span");
    titleEl.className = "task-title-text";
    titleEl.textContent = task.title;

    const meta = document.createElement("div");
    meta.className = "task-meta";

    const typeChip = document.createElement("span");
    typeChip.className = `chip chip-type-${task.type || "obaveza"}`;
    typeChip.textContent = TYPE_LABELS[task.type] || "Obaveza";
    meta.appendChild(typeChip);

    if (task.subject) {
      const subjectChip = document.createElement("span");
      subjectChip.className = "chip chip-subject";
      subjectChip.textContent = task.subject;
      meta.appendChild(subjectChip);
    }

    const priorityChip = document.createElement("span");
    const prio = task.priority || "medium";
    priorityChip.className = `chip chip-priority-${prio}`;
    priorityChip.textContent = PRIORITY_LABELS[prio] || "Srednji";
    meta.appendChild(priorityChip);

    if (task.due) {
      const dueState = getDueState(task.due, task.completed);
      const dueChip = document.createElement("span");
      dueChip.className = `chip chip-due${dueState ? " " + dueState : ""}`;
      dueChip.textContent = formatShortDate(task.due, dueState);
      meta.appendChild(dueChip);
    }

    content.append(titleEl, meta);

    // Delete button
    const delBtn = document.createElement("button");
    delBtn.className = "icon-delete";
    delBtn.type = "button";
    delBtn.title = "Obriši obavezu";
    delBtn.setAttribute("aria-label", `Obriši: ${task.title}`);
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => removeTask(task.id));

    li.append(checkLabel, content, delBtn);
    taskListEl.appendChild(li);
  });
}

async function toggleTask(id, completed) {
  const target = tasks.find((t) => t.id === id);
  if (!target) return;
  target.completed = completed;
  renderAll();
  await updateTaskRemote(id, { completed });
}

async function removeTask(id) {
  tasks = tasks.filter((t) => t.id !== id);
  renderAll();
  await deleteTaskRemote(id);
}

function renderProgress() {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  progressPercent.textContent = `${pct}%`;
  const offset = RING_CIRCUMFERENCE - (pct / 100) * RING_CIRCUMFERENCE;
  progressRingFill.style.strokeDashoffset = offset;

  updateBreakdown("obaveza", barObaveza, barObavezaLabel);
  updateBreakdown("rok", barRok, barRokLabel);
  updateBreakdown("podsjetnik", barPodsjetnik, barPodsjetnikLabel);
}

function updateBreakdown(type, barEl, labelEl) {
  const subset = tasks.filter((t) => (t.type || "obaveza") === type);
  const done = subset.filter((t) => t.completed).length;
  const pct = subset.length > 0 ? (done / subset.length) * 100 : 0;
  barEl.style.width = `${pct}%`;
  labelEl.textContent = `${done}/${subset.length}`;
}

function renderReminders() {
  const todayISO = offsetDateISO(0);
  const items = tasks
    .filter((t) => !t.completed && (t.type === "podsjetnik" || t.type === "rok" || t.priority === "high"))
    .sort((a, b) => (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31"))
    .slice(0, 6);

  remindersListEl.innerHTML = "";
  if (items.length === 0) {
    remindersEmptyEl.hidden = false;
    return;
  }
  remindersEmptyEl.hidden = true;

  items.forEach((item) => {
    const li = document.createElement("li");
    const isUrgent = item.due && item.due <= todayISO;
    li.className = `reminder-item${isUrgent ? " urgent" : ""}`;

    const left = document.createElement("div");
    left.className = "reminder-left";

    const check = document.createElement("label");
    check.className = "check-wrap";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = false;
    input.setAttribute("aria-label", `Završi podsjetnik: ${item.title}`);
    input.addEventListener("change", () => toggleTask(item.id, true));

    const box = document.createElement("span");
    box.className = "check-box";
    box.innerHTML = '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    check.append(input, box);

    const title = document.createElement("span");
    title.className = "reminder-title";
    title.textContent = item.title;
    title.title = item.title;

    left.append(check, title);

    const due = document.createElement("span");
    due.className = "reminder-due";
    due.textContent = item.due ? formatShortDate(item.due, getDueState(item.due, false)) : "Bez roka";

    li.append(left, due);
    remindersListEl.appendChild(li);
  });
}

function renderSchedule() {
  dayTabs.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.day) === selectedDay);
  });

  const dayClasses = schedule
    .filter((c) => Number(c.day) === selectedDay)
    .sort((a, b) => a.time.localeCompare(b.time));

  scheduleListEl.innerHTML = "";
  if (dayClasses.length === 0) {
    scheduleEmptyEl.hidden = false;
    return;
  }
  scheduleEmptyEl.hidden = true;

  dayClasses.forEach((item) => {
    const card = document.createElement("article");
    card.className = "class-card";

    const info = document.createElement("div");
    const timeEl = document.createElement("div");
    timeEl.className = "class-time";
    timeEl.textContent = item.time;

    const subjectEl = document.createElement("div");
    subjectEl.className = "class-subject";
    subjectEl.textContent = item.subject;

    info.append(timeEl, subjectEl);

    if (item.room) {
      const roomEl = document.createElement("div");
      roomEl.className = "class-room";
      roomEl.textContent = item.room;
      info.appendChild(roomEl);
    }

    const delBtn = document.createElement("button");
    delBtn.className = "icon-delete";
    delBtn.type = "button";
    delBtn.title = "Ukloni čas";
    delBtn.setAttribute("aria-label", `Ukloni čas: ${item.subject}`);
    delBtn.textContent = "×";
    delBtn.addEventListener("click", async () => {
      schedule = schedule.filter((c) => c.id !== item.id);
      renderSchedule();
      renderStats();
      await deleteClassRemote(item.id);
    });

    card.append(info, delBtn);
    scheduleListEl.appendChild(card);
  });
}

// ============================================================
// Utilities
// ============================================================
function createId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function getInitialWeekday() {
  const day = new Date().getDay(); // 0=Sun..6=Sat
  return day >= 1 && day <= 5 ? day : 1;
}

function offsetDateISO(daysOffset) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDueState(isoDate, completed) {
  if (completed || !isoDate) return "";
  const today = offsetDateISO(0);
  if (isoDate < today) return "overdue";
  if (isoDate === today) return "today";
  return "";
}

function formatShortDate(isoDate, dueState) {
  if (dueState === "today") return "Danas";
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const formatted = `${d}. ${m}.`;
  return dueState === "overdue" ? `Kasni (${formatted})` : formatted;
}

function showToast(message, type = "success") {
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}
