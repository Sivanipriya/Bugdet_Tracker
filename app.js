"use strict";

const STORAGE_KEY = "pennywise-expense-tracker-v1";
const DEFAULT_CATEGORIES = [
  { id: "food", name: "Outside food", icon: "🍜", color: "#e5a078" },
  { id: "hostel", name: "Hostel", icon: "🏠", color: "#8bb79a" },
  { id: "travel", name: "Travel", icon: "🚌", color: "#8bb4c5" },
  { id: "snacks", name: "Snacks", icon: "🍪", color: "#c5a6d9" },
];

const elements = {
  todayLabel: document.getElementById("today-label"),
  monthPicker: document.getElementById("month-picker"),
  totalSpent: document.getElementById("total-spent"),
  totalCaption: document.getElementById("total-caption"),
  budgetCaption: document.getElementById("budget-caption"),
  entryCount: document.getElementById("entry-count"),
  averageCaption: document.getElementById("average-caption"),
  topCategory: document.getElementById("top-category"),
  topCategoryCaption: document.getElementById("top-category-caption"),
  topCategoryTotal: document.getElementById("top-category-total"),
  todayTotal: document.getElementById("today-total"),
  todaySpendDate: document.getElementById("today-spend-date"),
  todayEntryCount: document.getElementById("today-entry-count"),
  todayCategoryBreakdown: document.getElementById("today-category-breakdown"),
  todayEmpty: document.getElementById("today-empty"),
  dailyTotalCaption: document.getElementById("daily-total-caption"),
  monthDailyList: document.getElementById("month-daily-list"),
  budgetAmount: document.getElementById("budget-amount"),
  budgetSubtitle: document.getElementById("budget-subtitle"),
  budgetInput: document.getElementById("budget-input"),
  budgetSubmit: document.getElementById("budget-submit"),
  budgetProgress: document.getElementById("budget-progress"),
  budgetTrack: document.querySelector(".budget-track"),
  budgetSpentLabel: document.getElementById("budget-spent-label"),
  budgetRemainingLabel: document.getElementById("budget-remaining-label"),
  categoryBreakdown: document.getElementById("category-breakdown"),
  expenseForm: document.getElementById("expense-form"),
  expenseTitle: document.getElementById("expense-title"),
  expenseAmount: document.getElementById("expense-amount"),
  expenseDate: document.getElementById("expense-date"),
  expenseCategory: document.getElementById("expense-category"),
  expenseNote: document.getElementById("expense-note"),
  formError: document.getElementById("form-error"),
  transactionList: document.getElementById("transaction-list"),
  emptyState: document.getElementById("empty-state"),
  emptyTitle: document.getElementById("empty-title"),
  emptyCopy: document.getElementById("empty-copy"),
  historyCount: document.getElementById("history-count"),
  search: document.getElementById("search-expenses"),
  filterCategory: document.getElementById("filter-category"),
  categoryDialog: document.getElementById("category-dialog"),
  categoryForm: document.getElementById("category-form"),
  categoryName: document.getElementById("category-name"),
  categoryEmoji: document.getElementById("category-emoji"),
  categoryColor: document.getElementById("category-color"),
  categoryError: document.getElementById("category-error"),
  toast: document.getElementById("toast"),
};

function currentMonth() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function localDateInputValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function validDateInputValue(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return {
        entries: [],
        categories: [...DEFAULT_CATEGORIES],
        budgets: {},
        recurring: { dailyLunchStart: localDateInputValue(new Date()), skippedLunchDates: [] },
      };
    }
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.entries) || !Array.isArray(parsed.categories)) {
      throw new Error("Saved tracker data has an unexpected format.");
    }
    const savedRecurring = parsed.recurring && typeof parsed.recurring === "object" ? parsed.recurring : {};
    const dailyLunchStart = validDateInputValue(savedRecurring.dailyLunchStart)
      ? savedRecurring.dailyLunchStart
      : localDateInputValue(new Date());
    return {
      entries: parsed.entries.filter((entry) =>
        entry &&
        typeof entry.id === "string" &&
        typeof entry.title === "string" &&
        typeof entry.categoryId === "string" &&
        typeof entry.date === "string" &&
        Number.isFinite(entry.amount) &&
        entry.amount > 0
      ),
      categories: parsed.categories.filter((category) =>
        category &&
        typeof category.id === "string" &&
        typeof category.name === "string" &&
        typeof category.icon === "string" &&
        /^#[0-9a-f]{6}$/i.test(category.color)
      ),
      budgets: parsed.budgets && typeof parsed.budgets === "object" ? parsed.budgets : {},
      recurring: {
        dailyLunchStart,
        skippedLunchDates: Array.isArray(savedRecurring.skippedLunchDates)
          ? savedRecurring.skippedLunchDates.filter(validDateInputValue)
          : [],
      },
    };
  } catch (error) {
    console.error("Could not load saved expense tracker data:", error);
    window.setTimeout(() => showToast("Saved data could not be read. New entries will still work.", true), 0);
    return {
      entries: [],
      categories: [...DEFAULT_CATEGORIES],
      budgets: {},
      recurring: { dailyLunchStart: localDateInputValue(new Date()), skippedLunchDates: [] },
    };
  }
}

const state = loadState();
let activeMonth = currentMonth();
let toastTimer;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error("Could not save expense tracker data:", error);
    showToast("Could not save. Check your browser storage settings.", true);
    return false;
  }
}

function syncDailyLunch() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(`${state.recurring.dailyLunchStart}T00:00:00`);
  if (Number.isNaN(start.getTime()) || start > today) return;

  let changed = false;
  for (const date = start; date <= today; date.setDate(date.getDate() + 1)) {
    const dateValue = localDateInputValue(date);
    if (date.getDay() === 0 || state.recurring.skippedLunchDates.includes(dateValue)) continue;

    const alreadyLogged = state.entries.some((entry) =>
      entry.date === dateValue && entry.recurringId === "daily-lunch"
    );
    if (alreadyLogged) continue;

    const manuallyLoggedLunch = state.entries.find((entry) =>
      entry.date === dateValue &&
      entry.categoryId === "food" &&
      entry.amount === 84 &&
      /\blunch\b/i.test(entry.title)
    );
    if (manuallyLoggedLunch) {
      manuallyLoggedLunch.recurringId = "daily-lunch";
      changed = true;
      continue;
    }

    state.entries.push({
      id: makeId(),
      title: "Daily lunch",
      amount: 84,
      date: dateValue,
      categoryId: "food",
      note: "Auto-added · delete if skipped",
      recurringId: "daily-lunch",
      createdAt: date.getTime(),
    });
    changed = true;
  }

  if (changed) saveState();
}

function showToast(message, isError) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", Boolean(isError));
  elements.toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("visible"), 3000);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function formatCurrency(value, compact) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    notation: compact ? "compact" : "standard",
  }).format(value);
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" })
    .format(new Date(year, month - 1, day));
}

function monthEntries() {
  return state.entries.filter((entry) => entry.date.startsWith(activeMonth));
}

function renderCategoryOptions() {
  const previousSelection = elements.expenseCategory.value;
  const categories = [...state.categories].sort((a, b) => a.name.localeCompare(b.name));
  elements.expenseCategory.replaceChildren();
  elements.filterCategory.replaceChildren(new Option("All categories", "all"));

  categories.forEach((category) => {
    elements.expenseCategory.add(new Option(`${category.icon}  ${category.name}`, category.id));
    elements.filterCategory.add(new Option(`${category.icon}  ${category.name}`, category.id));
  });

  if (categories.some((category) => category.id === previousSelection)) {
    elements.expenseCategory.value = previousSelection;
  }
}

function renderSummary() {
  const entries = monthEntries();
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const sums = new Map();
  entries.forEach((entry) => sums.set(entry.categoryId, (sums.get(entry.categoryId) || 0) + entry.amount));
  const top = [...sums.entries()].sort((a, b) => b[1] - a[1])[0];
  const budget = Number(state.budgets[activeMonth]) || 0;
  const [year, month] = activeMonth.split("-").map(Number);
  const monthName = new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(year, month - 1, 1));

  elements.totalSpent.textContent = formatCurrency(total);
  elements.totalCaption.textContent = `Across all your ${monthName} expenses`;
  elements.entryCount.textContent = String(entries.length);
  elements.averageCaption.textContent = entries.length
    ? `${formatCurrency(total / entries.length)} average per entry`
    : "Add your first expense";

  if (top) {
    const category = state.categories.find((item) => item.id === top[0]);
    elements.topCategory.textContent = category ? category.name : "Other";
    elements.topCategoryCaption.textContent = `Your biggest spend in ${monthName}`;
    elements.topCategoryTotal.textContent = formatCurrency(top[1]);
  } else {
    elements.topCategory.textContent = "—";
    elements.topCategoryCaption.textContent = `Your biggest spend in ${monthName}`;
    elements.topCategoryTotal.textContent = "No spending yet";
  }

  if (budget > 0) {
    const remaining = budget - total;
    const progress = Math.min((total / budget) * 100, 100);
    elements.budgetAmount.textContent = formatCurrency(budget);
    elements.budgetSubtitle.textContent = remaining >= 0
      ? `${formatCurrency(remaining)} left to spend this month`
      : `${formatCurrency(Math.abs(remaining))} over your budget`;
    elements.budgetInput.value = String(budget);
    elements.budgetSubmit.textContent = "Update";
    elements.budgetProgress.style.width = `${progress}%`;
    elements.budgetTrack.classList.toggle("over-budget", remaining < 0);
    elements.budgetTrack.setAttribute("aria-valuenow", String(Math.round(progress)));
    elements.budgetSpentLabel.textContent = `${formatCurrency(total)} spent`;
    elements.budgetRemainingLabel.textContent = remaining >= 0
      ? `${formatCurrency(remaining)} left`
      : `${formatCurrency(Math.abs(remaining))} over`;
    elements.budgetCaption.textContent = remaining >= 0
      ? `${formatCurrency(remaining)} left in your budget`
      : `${formatCurrency(Math.abs(remaining))} over budget`;
  } else {
    elements.budgetAmount.textContent = "Not set";
    elements.budgetSubtitle.textContent = "Choose a limit that feels right for you.";
    elements.budgetInput.value = "";
    elements.budgetSubmit.textContent = "Set";
    elements.budgetProgress.style.width = "0";
    elements.budgetTrack.classList.remove("over-budget");
    elements.budgetTrack.setAttribute("aria-valuenow", "0");
    elements.budgetSpentLabel.textContent = `${formatCurrency(total)} spent`;
    elements.budgetRemainingLabel.textContent = "No budget set";
    elements.budgetCaption.textContent = "Set a monthly budget below";
  }
}

function renderCategories() {
  const totals = new Map();
  monthEntries().forEach((entry) => {
    totals.set(entry.categoryId, (totals.get(entry.categoryId) || 0) + entry.amount);
  });
  const maximum = Math.max(...totals.values(), 0);
  const categories = [...state.categories].sort(
    (a, b) => (totals.get(b.id) || 0) - (totals.get(a.id) || 0) || a.name.localeCompare(b.name)
  );

  if (!categories.length) {
    elements.categoryBreakdown.innerHTML = '<div class="category-empty">Create a category to start organizing your spending.</div>';
    return;
  }

  elements.categoryBreakdown.innerHTML = categories.map((category) => {
    const total = totals.get(category.id) || 0;
    const percent = maximum ? (total / maximum) * 100 : 0;
    return `<div class="category-row">
      <div class="category-info">
        <span class="category-emoji" style="background-color:${category.color}20">${escapeHtml(category.icon)}</span>
        <span class="category-name">${escapeHtml(category.name)}</span>
      </div>
      <span class="category-total">${formatCurrency(total)}</span>
      <div class="category-progress"><span style="width:${percent}%;background-color:${category.color}"></span></div>
    </div>`;
  }).join("");
}

function renderDailyInsights() {
  const today = new Date();
  const todayValue = localDateInputValue(today);
  const todayEntries = state.entries.filter((entry) => entry.date === todayValue);
  const todayTotal = todayEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const todayCategoryTotals = new Map();
  todayEntries.forEach((entry) => {
    todayCategoryTotals.set(entry.categoryId, (todayCategoryTotals.get(entry.categoryId) || 0) + entry.amount);
  });

  elements.todayTotal.textContent = formatCurrency(todayTotal);
  elements.todaySpendDate.textContent = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(today);
  elements.todayEntryCount.textContent = `${todayEntries.length} ${todayEntries.length === 1 ? "expense" : "expenses"}`;
  elements.todayEmpty.hidden = todayCategoryTotals.size > 0;
  const todayCategoryList = [...todayCategoryTotals.entries()].sort((a, b) => b[1] - a[1]);
  elements.todayCategoryBreakdown.innerHTML = todayCategoryList.map(([categoryId, total]) => {
    const category = state.categories.find((item) => item.id === categoryId) || {
      name: "Other",
      icon: "📦",
      color: "#a7afa8",
    };
    const share = todayTotal ? (total / todayTotal) * 100 : 0;
    return `<div class="category-row today-category-row" role="listitem">
      <div class="category-info">
        <span class="category-emoji" style="background-color:${category.color}20">${escapeHtml(category.icon)}</span>
        <span class="category-name">${escapeHtml(category.name)}</span>
      </div>
      <span class="category-total">${formatCurrency(total)}</span>
      <div class="category-progress"><span style="width:${share}%;background-color:${category.color}"></span></div>
    </div>`;
  }).join("");

  const [year, month] = activeMonth.split("-").map(Number);
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long" }).format(new Date(year, month - 1, 1));
  const totalsByDate = new Map();
  monthEntries().forEach((entry) => {
    totalsByDate.set(entry.date, (totalsByDate.get(entry.date) || 0) + entry.amount);
  });
  const daysInMonth = new Date(year, month, 0).getDate();
  const maximum = Math.max(...totalsByDate.values(), 0);
  elements.dailyTotalCaption.textContent =
    `${monthName} ${year} · ${daysInMonth} days · ${totalsByDate.size} with spending`;
  elements.monthDailyList.innerHTML = Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;
    const date = new Date(year, month - 1, day);
    const dateValue = localDateInputValue(date);
    const total = totalsByDate.get(dateValue) || 0;
    const width = maximum ? (total / maximum) * 100 : 0;
    const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", weekday: "short" }).format(date);
    return `<div class="month-day-row${total ? "" : " no-spending"}" role="listitem">
      <span class="month-day-date">${escapeHtml(dayLabel)}</span>
      <span class="month-day-bar" role="progressbar" aria-label="${escapeHtml(dayLabel)} spending" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(width)}"><span style="width:${width}%"></span></span>
      <span class="month-day-total">${formatCurrency(total)}</span>
    </div>`;
  }).join("");
}

function renderTransactions() {
  const search = elements.search.value.trim().toLocaleLowerCase();
  const filter = elements.filterCategory.value;
  const entries = monthEntries()
    .filter((entry) => filter === "all" || entry.categoryId === filter)
    .filter((entry) => {
      if (!search) return true;
      const category = state.categories.find((item) => item.id === entry.categoryId);
      return `${entry.title} ${entry.note || ""} ${category ? category.name : ""}`.toLocaleLowerCase().includes(search);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  elements.historyCount.textContent = String(entries.length);
  elements.transactionList.innerHTML = entries.map((entry) => {
    const category = state.categories.find((item) => item.id === entry.categoryId) || {
      name: "Other",
      icon: "📦",
      color: "#a7afa8",
    };
    return `<tr>
      <td><div class="expense-cell">
        <span class="expense-icon" style="background-color:${category.color}20">${escapeHtml(category.icon)}</span>
        <span><span class="expense-name">${escapeHtml(entry.title)}</span>${entry.note ? `<span class="expense-note">${escapeHtml(entry.note)}</span>` : ""}</span>
      </div></td>
      <td><span class="category-pill" style="background-color:${category.color}20;color:${category.color}">${escapeHtml(category.name)}</span></td>
      <td>${escapeHtml(formatDate(entry.date))}</td>
      <td class="amount-cell">${formatCurrency(entry.amount)}</td>
      <td><button class="delete-button" type="button" data-delete="${escapeHtml(entry.id)}" aria-label="Delete ${escapeHtml(entry.title)}" title="Delete expense">×</button></td>
    </tr>`;
  }).join("");

  const noMonthEntries = monthEntries().length === 0;
  elements.emptyState.hidden = entries.length > 0;
  if (!entries.length) {
    elements.emptyTitle.textContent = noMonthEntries ? "No expenses just yet" : "No matching expenses";
    elements.emptyCopy.textContent = noMonthEntries
      ? "Add your first expense and your story starts here."
      : "Try another search or category filter.";
    document.getElementById("empty-add").hidden = !noMonthEntries;
  }
}

function render() {
  elements.monthPicker.value = activeMonth;
  renderCategoryOptions();
  renderSummary();
  renderCategories();
  renderDailyInsights();
  renderTransactions();
}

function openCategoryDialog() {
  elements.categoryError.hidden = true;
  elements.categoryForm.reset();
  elements.categoryDialog.showModal();
  elements.categoryName.focus();
}

function closeCategoryDialog() {
  elements.categoryDialog.close();
}

function addCategory(event) {
  event.preventDefault();
  const name = elements.categoryName.value.trim();
  const normalizedName = name.toLocaleLowerCase();
  if (!name) {
    elements.categoryError.textContent = "Enter a name for this category.";
    elements.categoryError.hidden = false;
    return;
  }
  if (state.categories.some((category) => category.name.toLocaleLowerCase() === normalizedName)) {
    elements.categoryError.textContent = "A category with that name already exists.";
    elements.categoryError.hidden = false;
    return;
  }

  const category = {
    id: `custom-${makeId()}`,
    name,
    icon: elements.categoryEmoji.value,
    color: elements.categoryColor.value,
  };
  state.categories.push(category);
  if (!saveState()) {
    state.categories.pop();
    return;
  }
  closeCategoryDialog();
  render();
  elements.expenseCategory.value = category.id;
  showToast(`${name} category added`);
}

function addExpense(event) {
  event.preventDefault();
  elements.formError.hidden = true;
  const title = elements.expenseTitle.value.trim();
  const amount = Number(elements.expenseAmount.value);
  const date = elements.expenseDate.value;
  const categoryId = elements.expenseCategory.value;
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T00:00:00`).getTime());

  if (!title || title.length > 70 || !Number.isFinite(amount) || amount <= 0 || !validDate ||
      !state.categories.some((category) => category.id === categoryId)) {
    elements.formError.textContent = "Add a description, a valid amount, date, and category.";
    elements.formError.hidden = false;
    return;
  }

  const entry = {
    id: makeId(),
    title,
    amount: Math.round(amount * 100) / 100,
    date,
    categoryId,
    note: elements.expenseNote.value.trim(),
    createdAt: Date.now(),
  };
  state.entries.push(entry);
  if (!saveState()) {
    state.entries.pop();
    return;
  }
  activeMonth = date.slice(0, 7);
  elements.search.value = "";
  elements.filterCategory.value = "all";
  elements.expenseForm.reset();
  elements.expenseDate.value = localDateInputValue(new Date());
  render();
  showToast("Expense saved");
}

function setBudget(event) {
  event.preventDefault();
  const value = Number(elements.budgetInput.value);
  if (!Number.isFinite(value) || value <= 0) {
    showToast("Enter a budget greater than zero.", true);
    elements.budgetInput.focus();
    return;
  }
  const previous = state.budgets[activeMonth];
  state.budgets[activeMonth] = Math.round(value * 100) / 100;
  if (!saveState()) {
    if (previous === undefined) delete state.budgets[activeMonth];
    else state.budgets[activeMonth] = previous;
    return;
  }
  render();
  showToast("Monthly budget updated");
}

function deleteExpense(id) {
  const index = state.entries.findIndex((entry) => entry.id === id);
  if (index < 0) return;
  const [removed] = state.entries.splice(index, 1);
  const addedSkip = removed.recurringId === "daily-lunch" &&
    !state.recurring.skippedLunchDates.includes(removed.date);
  if (addedSkip) state.recurring.skippedLunchDates.push(removed.date);
  if (!saveState()) {
    state.entries.splice(index, 0, removed);
    if (addedSkip) {
      state.recurring.skippedLunchDates = state.recurring.skippedLunchDates.filter((date) => date !== removed.date);
    }
    return;
  }
  render();
  showToast(removed.recurringId === "daily-lunch" ? "Lunch removed for this day" : "Expense deleted");
}

function changeMonth(offset) {
  const [year, month] = activeMonth.split("-").map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  activeMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  render();
}

function init() {
  const today = new Date();
  elements.todayLabel.textContent = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(today);
  elements.expenseDate.value = localDateInputValue(today);
  syncDailyLunch();
  render();

  elements.expenseForm.addEventListener("submit", addExpense);
  document.getElementById("budget-form").addEventListener("submit", setBudget);
  elements.categoryForm.addEventListener("submit", addCategory);
  elements.monthPicker.addEventListener("change", () => {
    if (/^\d{4}-\d{2}$/.test(elements.monthPicker.value)) {
      activeMonth = elements.monthPicker.value;
      render();
    }
  });
  document.getElementById("previous-month").addEventListener("click", () => changeMonth(-1));
  document.getElementById("next-month").addEventListener("click", () => changeMonth(1));
  document.getElementById("this-month").addEventListener("click", () => {
    activeMonth = currentMonth();
    render();
  });
  document.getElementById("add-category-open").addEventListener("click", openCategoryDialog);
  document.getElementById("add-category-inline").addEventListener("click", openCategoryDialog);
  document.getElementById("close-category").addEventListener("click", closeCategoryDialog);
  document.getElementById("cancel-category").addEventListener("click", closeCategoryDialog);
  document.getElementById("empty-add").addEventListener("click", () => {
    document.getElementById("add-expense").scrollIntoView({ behavior: "smooth", block: "center" });
    elements.expenseTitle.focus({ preventScroll: true });
  });
  elements.search.addEventListener("input", renderTransactions);
  elements.filterCategory.addEventListener("change", renderTransactions);
  elements.transactionList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete]");
    if (button) deleteExpense(button.dataset.delete);
  });
}

init();
