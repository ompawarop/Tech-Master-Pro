const STORAGE_KEY = "taskmaster_pro_saved_tasks";
const OLD_STORAGE_KEY = "tasks";
const DB_NAME = "TaskMasterProDB";
const DB_STORE = "tasksStore";

let tasks = [];

let editingTaskId = null;
let currentCategory = "";
let currentFilter = "all";
let activeView = "list";
let calendarCursor = new Date();
let selectedCalendarDate = null;
let draggedItem = null;

const taskContainer = document.getElementById("taskContainer");
const modal = document.getElementById("taskModal");

const addTaskBtn = document.getElementById("addTaskBtn");
const closeModalBtn = document.getElementById("closeModalBtn");
const saveTaskBtn = document.getElementById("saveTaskBtn");

const taskTitle = document.getElementById("taskTitle");
const taskDescription = document.getElementById("taskDescription");
const taskCategory = document.getElementById("taskCategory");
const taskPriority = document.getElementById("taskPriority");
const taskDueDate = document.getElementById("taskDueDate");

const modalTitle = document.getElementById("modalTitle");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");

const calendarView = document.getElementById("calendarView");
const calendarGrid = document.getElementById("calendarGrid");
const calendarMonthLabel = document.getElementById("calendarMonthLabel");
const calendarPrev = document.getElementById("calendarPrev");
const calendarNext = document.getElementById("calendarNext");
const calendarTodayBtn = document.getElementById("calendarTodayBtn");

const dayDetailOverlay = document.getElementById("dayDetailOverlay");
const dayDetailTitle = document.getElementById("dayDetailTitle");
const dayDetailBody = document.getElementById("dayDetailBody");
const closeDayDetailBtn = document.getElementById("closeDayDetailBtn");
const addTaskForDayBtn = document.getElementById("addTaskForDayBtn");

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(DB_STORE)) {
                db.createObjectStore(DB_STORE);
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function saveToIndexedDB() {
    try {
        const db = await openDatabase();
        const tx = db.transaction(DB_STORE, "readwrite");

        tx.objectStore(DB_STORE).put(tasks, STORAGE_KEY);

        return new Promise(resolve => {
            tx.oncomplete = resolve;
            tx.onerror = resolve;
        });
    } catch (error) {
        console.warn("IndexedDB save failed:", error);
    }
}

async function loadFromIndexedDB() {
    try {
        const db = await openDatabase();
        const tx = db.transaction(DB_STORE, "readonly");
        const request = tx.objectStore(DB_STORE).get(STORAGE_KEY);

        return new Promise(resolve => {
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => resolve([]);
        });
    } catch (error) {
        console.warn("IndexedDB load failed:", error);
        return [];
    }
}

function safeParseTasks(value) {
    try {
        const parsed = JSON.parse(value);

        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

async function loadTasks() {
    const savedPrimary = localStorage.getItem(STORAGE_KEY);
    const savedOld = localStorage.getItem(OLD_STORAGE_KEY);
    const indexedTasks = await loadFromIndexedDB();

    const localTasks = savedPrimary
        ? safeParseTasks(savedPrimary)
        : savedOld
            ? safeParseTasks(savedOld)
            : [];

    tasks = indexedTasks.length >= localTasks.length
        ? indexedTasks
        : localTasks;

    saveTasks();
}

function saveTasks() {
    const data = JSON.stringify(tasks);

    localStorage.setItem(STORAGE_KEY, data);
    localStorage.setItem(OLD_STORAGE_KEY, data);

    saveToIndexedDB();
}

function todayString() {
    return new Date().toISOString().split("T")[0];
}

function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function isOverdue(task) {
    if (!task.dueDate || task.completed) return false;
    return task.dueDate < todayString();
}

function isToday(task) {
    return task.dueDate === todayString();
}

function openModal() {
    modal.classList.add("active");
}

function closeModal() {
    modal.classList.remove("active");

    taskTitle.value = "";
    taskDescription.value = "";
    taskCategory.value = "Work";
    taskPriority.value = "High";
    taskDueDate.value = "";

    editingTaskId = null;
    modalTitle.textContent = "Add Task";
}

function createTaskObject() {
    return {
        id: Date.now(),
        title: taskTitle.value.trim(),
        description: taskDescription.value.trim(),
        category: taskCategory.value,
        priority: taskPriority.value,
        dueDate: taskDueDate.value || todayString(),
        completed: false,
        createdAt: Date.now(),
        completedAt: null
    };
}

function getPriorityClass(priority) {
    switch(priority){
        case "High":
            return "priority-high";
        case "Medium":
            return "priority-medium";
        case "Low":
            return "priority-low";
        default:
            return "";
    }
}

function getCategoryClass(category) {
    switch(category){
        case "Work":
            return "work";
        case "Personal":
            return "personal";
        case "Health":
            return "health";
        case "Learning":
            return "learning";
        default:
            return "";
    }
}

function renderTasks(taskList = tasks) {
    taskContainer.innerHTML = "";

    taskList.forEach(task => {
        const card = document.createElement("div");

        card.className = "card task-card";
        card.dataset.id = task.id;
        card.draggable = true;

        let dueLabel = "";

        if (isOverdue(task)) {
            dueLabel = `<span class="badge priority-high">Overdue</span>`;
        } else if (isToday(task)) {
            dueLabel = `<span class="badge priority-medium">Today</span>`;
        }

        card.innerHTML = `
            <div class="task-left">
                <div class="drag">⠿</div>

                <div class="task-info">
                    <h3>
                        ${task.completed ? "✅ " : ""}
                        ${escapeHtml(task.title)}
                    </h3>

                    <p>${escapeHtml(task.description || "")}</p>
                </div>
            </div>

            <div class="task-right">
                <span class="badge ${getCategoryClass(task.category)}">
                    ${escapeHtml(task.category)}
                </span>

                <span class="badge ${getPriorityClass(task.priority)}">
                    ${escapeHtml(task.priority)}
                </span>

                ${dueLabel}

                <button class="action-btn complete-btn" onclick="toggleComplete(${task.id})">
                    ✓
                </button>

                <button class="action-btn" onclick="editTask(${task.id})">
                    ✎
                </button>

                <button class="action-btn delete-btn" onclick="deleteTask(${task.id})">
                    🗑
                </button>
            </div>
        `;

        taskContainer.appendChild(card);
    });

    enableDrag();
}

function deleteTask(id) {
    const confirmed = confirm("Delete this task?");

    if (!confirmed) return;

    tasks = tasks.filter(task => task.id !== id);

    saveTasks();
    applyFilters();
    updateDashboard();
    updateAnalytics();
    updateCalendarIfNeeded();
}

function editTask(id) {
    const task = tasks.find(t => t.id === id);

    if (!task) return;

    editingTaskId = id;
    modalTitle.textContent = "Edit Task";

    taskTitle.value = task.title;
    taskDescription.value = task.description;
    taskCategory.value = task.category;
    taskPriority.value = task.priority;
    taskDueDate.value = task.dueDate || "";

    openModal();
}

function toggleComplete(id) {
    const task = tasks.find(t => t.id === id);

    if (!task) return;

    task.completed = !task.completed;
    task.completedAt = task.completed ? Date.now() : null;

    saveTasks();
    applyFilters();
    updateDashboard();
    updateAnalytics();
    updateCalendarIfNeeded();
}

function updateDashboard() {
    const todayTasks = tasks.filter(t => isToday(t));
    const total = todayTasks.length;
    const completed = todayTasks.filter(t => t.completed).length;
    const pending = total - completed;
    const overdue = tasks.filter(t => isOverdue(t)).length;

    document.getElementById("totalTasks").textContent = total;
    document.getElementById("doneTasks").textContent = completed;
    document.getElementById("pendingTasks").textContent = pending;
    document.getElementById("overdueTasks").textContent = overdue;

    updateSidebarCounts();
    updateProgressBar();
}

function updateSidebarCounts() {
    const todayTasks = tasks.filter(t => isToday(t));

    document.getElementById("allCount").textContent = todayTasks.length;
    document.getElementById("todayCount").textContent = todayTasks.length;
    document.getElementById("highCount").textContent =
        todayTasks.filter(t => t.priority === "High").length;
    document.getElementById("completedCount").textContent =
        todayTasks.filter(t => t.completed).length;
}

function updateProgressBar() {
    const todayTasks = tasks.filter(t => isToday(t));
    const total = todayTasks.length;
    const completed = todayTasks.filter(t => t.completed).length;

    let percent = 0;

    if (total > 0) {
        percent = Math.round((completed / total) * 100);
    }

    document.getElementById("progressFill").style.width = percent + "%";
    document.getElementById("progressPercent").textContent = percent + "%";
}

function applyFilters() {
    let filtered = tasks.filter(task => isToday(task));

    const keyword = searchInput.value.toLowerCase();

    if (keyword) {
        filtered = filtered.filter(task =>
            task.title.toLowerCase().includes(keyword) ||
            task.description.toLowerCase().includes(keyword)
        );
    }

    if (currentCategory) {
        filtered = filtered.filter(task => task.category === currentCategory);
    }

    switch(currentFilter){
        case "today":
            filtered = filtered.filter(task => isToday(task));
            break;
        case "high":
            filtered = filtered.filter(task => task.priority === "High");
            break;
        case "completed":
            filtered = filtered.filter(task => task.completed);
            break;
    }

    switch(sortSelect.value){
        case "created":
            filtered.sort((a,b) => b.createdAt - a.createdAt);
            break;
        case "dueDate":
            filtered.sort((a,b) => (a.dueDate || "").localeCompare(b.dueDate || ""));
            break;
        case "priority":
            const rank = {
                High:1,
                Medium:2,
                Low:3
            };

            filtered.sort((a,b) => rank[a.priority] - rank[b.priority]);
            break;
    }

    renderTasks(filtered);
}

function updateAnalytics() {
    const completed = tasks.filter(t => t.completed && t.completedAt);
    const stats = {};

    completed.forEach(task => {
        const day = new Date(task.completedAt).toLocaleDateString(
            "en-US",
            { weekday:"long" }
        );

        stats[day] = (stats[day] || 0) + 1;
    });

    let bestDay = "No Data";
    let worstDay = "No Data";

    if (Object.keys(stats).length > 0) {
        let max = -1;
        let min = Number.MAX_VALUE;

        for (const day in stats) {
            if (stats[day] > max) {
                max = stats[day];
                bestDay = `${day} (${max})`;
            }

            if (stats[day] < min) {
                min = stats[day];
                worstDay = `${day} (${min})`;
            }
        }
    }

    document.getElementById("bestDay").textContent = bestDay;
    document.getElementById("worstDay").textContent = worstDay;

    updateStreak();
}

function updateStreak() {
    const dates = tasks
        .filter(t => t.completed && t.completedAt)
        .map(t => new Date(t.completedAt).toISOString().split("T")[0]);

    const uniqueDates = [...new Set(dates)].sort().reverse();

    let streak = 0;
    let current = new Date();

    for(;;){
        const date = current.toISOString().split("T")[0];

        if (uniqueDates.includes(date)) {
            streak++;
            current.setDate(current.getDate() - 1);
        } else {
            break;
        }
    }

    document.getElementById("streakCount").textContent = streak + " Days";
}

function updateGreeting() {
    const hour = new Date().getHours();

    let greeting = "Hello 👋";

    if(hour < 12) {
        greeting = "Good Morning ☀️";
    } else if(hour < 18) {
        greeting = "Good Afternoon 🌤";
    } else {
        greeting = "Good Evening 🌙";
    }

    document.getElementById("greeting").textContent = greeting;

    document.getElementById("currentDate").textContent =
        new Date().toLocaleDateString(
            "en-IN",
            {
                weekday:"long",
                year:"numeric",
                month:"long",
                day:"numeric"
            }
        );
}

function enableDrag() {
    document.querySelectorAll(".task-card").forEach(card => {
        card.draggable = true;
    });
}

function getDragAfterElement(container, y) {
    const elements = [
        ...container.querySelectorAll(".task-card:not(.dragging)")
    ];

    return elements.reduce(
        (closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;

            if(offset < 0 && offset > closest.offset){
                return {
                    offset,
                    element:child
                };
            }

            return closest;
        },
        {
            offset:Number.NEGATIVE_INFINITY
        }
    ).element;
}

function getTasksForDate(dateString) {
    return tasks.filter(task => task.dueDate === dateString);
}

function updateCalendarIfNeeded() {
    if (activeView === "calendar") {
        renderCalendar();
    }

    if (selectedCalendarDate) {
        renderDayDetails(selectedCalendarDate);
    }
}

function switchView(view) {
    activeView = view;

    document.querySelectorAll(".view-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.view === view);
    });

    const showCalendar = view === "calendar";

    taskContainer.style.display = showCalendar ? "none" : "grid";
    calendarView.classList.toggle("active", showCalendar);

    const toolbarSection = document.getElementById("toolbarSection");
    if (toolbarSection) {
        toolbarSection.style.display = showCalendar ? "none" : "block";
    }

    if (showCalendar) {
        renderCalendar();
    }
}

function renderCalendar() {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();

    calendarMonthLabel.textContent = calendarCursor.toLocaleDateString(
        "en-US",
        {
            month:"long",
            year:"numeric"
        }
    );

    const firstDay = new Date(year, month, 1);
    const startDay = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPreviousMonth = new Date(year, month, 0).getDate();

    const cells = [];

    for (let i = startDay - 1; i >= 0; i--) {
        cells.push({
            date:new Date(year, month - 1, daysInPreviousMonth - i),
            otherMonth:true
        });
    }

    for (let day = 1; day <= daysInMonth; day++) {
        cells.push({
            date:new Date(year, month, day),
            otherMonth:false
        });
    }

    let nextDay = 1;

    while (cells.length % 7 !== 0 || cells.length < 35) {
        cells.push({
            date:new Date(year, month + 1, nextDay),
            otherMonth:true
        });

        nextDay++;
    }

    calendarGrid.innerHTML = "";

    const today = todayString();

    cells.forEach(cell => {
        const dateString = localDateString(cell.date);
        const dayTasks = getTasksForDate(dateString);
        const visibleTasks = dayTasks.slice(0, 3);
        const extraCount = dayTasks.length - visibleTasks.length;

        const dayElement = document.createElement("div");

        dayElement.className =
            `calendar-day${cell.otherMonth ? " other-month" : ""}${dateString === today ? " today" : ""}`;

        dayElement.innerHTML = `
            <div class="calendar-day-number">
                ${cell.date.getDate()}
            </div>

            <div class="calendar-task-list">
                ${visibleTasks.map(task => `
                    <div class="calendar-task-chip ${getPriorityClass(task.priority)}${task.completed ? " completed" : ""}">
                        ${escapeHtml(task.title)}
                    </div>
                `).join("")}

                ${extraCount > 0 ? `<div class="calendar-more">+${extraCount} more</div>` : ""}
            </div>
        `;

        dayElement.addEventListener("click", () => {
            openDayDetails(dateString, cell.date);
        });

        calendarGrid.appendChild(dayElement);
    });
}

function openDayDetails(dateString, dateObject) {
    selectedCalendarDate = dateString;

    dayDetailTitle.textContent = dateObject.toLocaleDateString(
        "en-US",
        {
            weekday:"long",
            month:"long",
            day:"numeric"
        }
    );

    renderDayDetails(dateString);
    dayDetailOverlay.classList.add("active");
}

function closeDayDetails() {
    dayDetailOverlay.classList.remove("active");
    selectedCalendarDate = null;
}

function renderDayDetails(dateString) {
    const dayTasks = getTasksForDate(dateString);

    if (dayTasks.length === 0) {
        dayDetailBody.innerHTML = `
            <div class="day-empty">
                No tasks due on this day.
            </div>
        `;
        return;
    }

    dayDetailBody.innerHTML = "";

    dayTasks.forEach(task => {
        const row = document.createElement("div");

        row.className =
            `day-task-row ${getPriorityClass(task.priority)}${task.completed ? " completed" : ""}`;

        row.innerHTML = `
            <div class="day-task-info">
                <h4>${escapeHtml(task.title)}</h4>
                <p>${escapeHtml(task.category)} | ${escapeHtml(task.priority)}</p>
            </div>

            <div class="day-task-actions">
                <button class="action-btn complete-btn" data-action="complete">
                    <i class="fa-solid fa-check"></i>
                </button>

                <button class="action-btn" data-action="edit">
                    <i class="fa-solid fa-pen"></i>
                </button>
            </div>
        `;

        row.querySelector('[data-action="complete"]').addEventListener("click", () => {
            toggleComplete(task.id);
            renderDayDetails(dateString);
            renderCalendar();
        });

        row.querySelector('[data-action="edit"]').addEventListener("click", () => {
            closeDayDetails();
            editTask(task.id);
        });

        dayDetailBody.appendChild(row);
    });
}

function createBackupTools() {
    const sidebar = document.querySelector(".sidebar");

    if (!sidebar || document.getElementById("exportTasksBtn")) return;

    const backupBox = document.createElement("div");
    backupBox.className = "categories";

    backupBox.innerHTML = `
        <h3>Backup</h3>

        <button class="category-btn" id="exportTasksBtn">
            <i class="fa-solid fa-download"></i>
            Export Tasks
        </button>

        <button class="category-btn" id="importTasksBtn">
            <i class="fa-solid fa-upload"></i>
            Import Tasks
        </button>

        <input type="file" id="importTasksInput" accept=".json" style="display:none">
    `;

    sidebar.appendChild(backupBox);

    document.getElementById("exportTasksBtn").addEventListener("click", exportTasks);
    document.getElementById("importTasksBtn").addEventListener("click", () => {
        document.getElementById("importTasksInput").click();
    });

    document.getElementById("importTasksInput").addEventListener("change", importTasks);
}

function exportTasks() {
    saveTasks();

    const backup = {
        app:"TaskMaster Pro",
        exportedAt:new Date().toISOString(),
        tasks
    };

    const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type:"application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `taskmaster-backup-${todayString()}.json`;
    link.click();

    URL.revokeObjectURL(url);
}

function importTasks(event) {
    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
        const imported = safeParseTasksFromBackup(reader.result);

        if (!imported.length) {
            alert("No valid tasks found in this backup file.");
            return;
        }

        const replace = confirm(
            "Press OK to replace current tasks with backup.\nPress Cancel to merge backup with current tasks."
        );

        if (replace) {
            tasks = imported;
        } else {
            const existingIds = new Set(tasks.map(task => task.id));

            imported.forEach(task => {
                if (!existingIds.has(task.id)) {
                    tasks.push(task);
                }
            });
        }

        saveTasks();
        refreshApp();

        alert("Tasks restored successfully.");
    };

    reader.readAsText(file);
    event.target.value = "";
}

function safeParseTasksFromBackup(value) {
    try {
        const parsed = JSON.parse(value);

        if (Array.isArray(parsed)) return parsed;
        if (parsed && Array.isArray(parsed.tasks)) return parsed.tasks;

        return [];
    } catch {
        return [];
    }
}

function setupEvents() {
    addTaskBtn.addEventListener("click", openModal);
    closeModalBtn.addEventListener("click", closeModal);

    window.addEventListener("click", (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });

    saveTaskBtn.addEventListener("click", () => {
        if (taskTitle.value.trim() === "") {
            alert("Task title is required");
            return;
        }

        if (editingTaskId) {
            const task = tasks.find(t => t.id === editingTaskId);

            if (task) {
                task.title = taskTitle.value.trim();
                task.description = taskDescription.value.trim();
                task.category = taskCategory.value;
                task.priority = taskPriority.value;
                task.dueDate = taskDueDate.value || todayString();
            }
        } else {
            tasks.push(createTaskObject());
        }

        saveTasks();
        applyFilters();
        updateDashboard();
        updateAnalytics();
        updateCalendarIfNeeded();
        closeModal();
    });

    searchInput.addEventListener("input", applyFilters);
    sortSelect.addEventListener("change", applyFilters);

    document.querySelectorAll(".category-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            if (!btn.dataset.category) return;

            const category = btn.dataset.category;

            currentCategory = currentCategory === category ? "" : category;

            applyFilters();
        });
    });

    document.querySelectorAll(".menu li").forEach(item => {
        item.addEventListener("click", () => {
            document.querySelectorAll(".menu li").forEach(li => {
                li.classList.remove("active");
            });

            item.classList.add("active");
            currentFilter = item.dataset.filter;

            applyFilters();
        });
    });

    taskContainer.addEventListener("dragstart", e => {
        draggedItem = e.target;
        e.target.style.opacity = ".5";
    });

    taskContainer.addEventListener("dragend", e => {
        e.target.style.opacity = "1";
    });

    taskContainer.addEventListener("dragover", e => {
        e.preventDefault();

        const after = getDragAfterElement(taskContainer, e.clientY);

        if(after == null){
            taskContainer.appendChild(draggedItem);
        } else {
            taskContainer.insertBefore(draggedItem, after);
        }
    });

    calendarPrev.addEventListener("click", () => {
        calendarCursor.setMonth(calendarCursor.getMonth() - 1);
        renderCalendar();
    });

    calendarNext.addEventListener("click", () => {
        calendarCursor.setMonth(calendarCursor.getMonth() + 1);
        renderCalendar();
    });

    calendarTodayBtn.addEventListener("click", () => {
        calendarCursor = new Date();
        renderCalendar();
    });

    document.querySelectorAll(".view-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            switchView(btn.dataset.view);
        });
    });

    closeDayDetailBtn.addEventListener("click", closeDayDetails);

    dayDetailOverlay.addEventListener("click", e => {
        if (e.target === dayDetailOverlay) {
            closeDayDetails();
        }
    });

    addTaskForDayBtn.addEventListener("click", () => {
        const date = selectedCalendarDate;

        closeDayDetails();
        openModal();

        taskDueDate.value = date || "";
    });

    window.addEventListener("beforeunload", saveTasks);
}

function refreshApp(){
    applyFilters();
    updateDashboard();
    updateAnalytics();
    updateGreeting();
    renderCalendar();
}

async function startApp() {
    await loadTasks();
    createBackupTools();
    setupEvents();
    refreshApp();
}

startApp();