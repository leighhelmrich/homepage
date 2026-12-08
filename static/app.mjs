import { TABS, validateSnapshot } from "../snapshot-validator.mjs";
import { filterEntries, phoneHref } from "./snapshot.mjs";

const main = document.getElementById("main-content");
const status = document.getElementById("load-status");
const error = document.getElementById("load-error");
const retry = document.getElementById("retry-load");
const categoryNav = document.getElementById("categories");
const title = document.getElementById("directory-title");
const search = document.getElementById("search");
const categoryFilter = document.getElementById("category-filter");
const locationFilter = document.getElementById("location-filter");
const clearFilters = document.getElementById("clear-filters");
const count = document.getElementById("results-count");
const cards = document.getElementById("cards");
const empty = document.getElementById("empty-state");

const state = { phase: "loading", entries: [], tabs: TABS.filter((tab) => tab.id !== "all"), kind: "favorites", query: "", category: "", location: "" };

function makeElement(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderCategories() {
  const focusedKind = categoryNav.contains(document.activeElement) ? document.activeElement.dataset.kind : null;
  const categories = [{ id: "all", label: "All" }, ...state.tabs];
  const buttons = categories.map((category) => {
    const button = makeElement("button", "category-tab");
    button.type = "button";
    button.dataset.kind = category.id;
    button.disabled = state.phase !== "ready";
    button.setAttribute("aria-pressed", String(state.kind === category.id));

    const label = makeElement("span", "category-label", category.label);
    const total = filterEntries(state.entries, category.id, state.query, state.category, state.location).length;
    const number = makeElement("span", "category-count", String(total));
    button.append(label, number);
    return button;
  });
  categoryNav.replaceChildren(...buttons);
  if (focusedKind) buttons.find((button) => button.dataset.kind === focusedKind)?.focus();
}

function addExternalLink(parent, label, href) {
  const link = makeElement("a", "card-link", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.referrerPolicy = "no-referrer";
  parent.append(link);
}

function addPhoneLink(parent, label, href) {
  const link = makeElement("a", "card-link call-link", label);
  link.href = href;
  parent.append(link);
}

function makeCard(entry) {
  const card = makeElement("article", "directory-card");
  const top = makeElement("div", "card-top");
  const categoryLabel = entry.category || (entry.tags || []).find((tag) => tag.type === "category")?.name;
  if (categoryLabel) {
    top.append(makeElement("span", "card-category", categoryLabel));
    card.append(top);
  }
  card.append(makeElement("h3", "", entry.title));
  if (entry.description) card.append(makeElement("p", "card-description", entry.description));

  const actions = makeElement("div", "card-actions");
  const tel = phoneHref(entry.phone);
  if (tel) addPhoneLink(actions, `Call ${entry.phone}`, tel);
  else if (entry.phone) actions.append(makeElement("span", "card-phone", `Phone: ${entry.phone}`));
  if (entry.url) addExternalLink(actions, "Visit website", entry.url);
  if (actions.childNodes.length) card.append(actions);
  return card;
}

function renderCategoryFilter() {
  const values = [...new Set(state.entries
    .flatMap((entry) => [entry.category, ...(entry.tags || []).filter((tag) => tag.type === "category").map((tag) => tag.name)])
    .filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (!values.includes(state.category)) state.category = "";
  const options = [new Option("All categories", ""), ...values.map((value) => new Option(value, value))];
  categoryFilter.replaceChildren(...options);
  categoryFilter.value = state.category;
  categoryFilter.disabled = state.phase !== "ready" || values.length === 0;
}

function renderLocationFilter() {
  const values = [...new Set(state.entries.flatMap((entry) =>
    (entry.tags || []).filter((tag) => tag.type === "location").map((tag) => tag.name)))].sort((a, b) => a.localeCompare(b));
  if (!values.includes(state.location)) state.location = "";
  locationFilter.replaceChildren(new Option("All locations", ""), ...values.map((value) => new Option(value, value)));
  locationFilter.value = state.location;
  locationFilter.disabled = state.phase !== "ready" || values.length === 0;
}

function render() {
  renderCategoryFilter();
  renderLocationFilter();
  renderCategories();
  clearFilters.disabled = state.phase !== "ready" || !(state.query || state.category || state.location);
  const activeCategory = state.kind === "all"
    ? "All"
    : state.tabs.find((tab) => tab.id === state.kind)?.label || state.kind;
  title.textContent = activeCategory;
  const matches = state.phase === "ready"
    ? filterEntries(state.entries, state.kind, state.query, state.category, state.location)
    : [];
  cards.replaceChildren(...matches.map(makeCard));
  count.textContent = state.phase === "ready"
    ? `${matches.length} ${matches.length === 1 ? "item" : "items"}`
    : state.phase === "loading" ? "Loading directory…" : "Directory unavailable.";
  empty.classList.toggle("hidden", state.phase !== "ready" || matches.length > 0);
  if (state.phase === "ready" && matches.length === 0) {
    empty.textContent = state.entries.length === 0
      ? "There are no entries yet."
      : state.kind === "favorites" && !filterEntries(state.entries, "favorites").length
        ? "No favorites yet."
        : "No items match. Try another category, location, or search.";
  }
}

async function loadSnapshot() {
  state.phase = "loading";
  status.textContent = "Loading directory…";
  error.textContent = "";
  error.classList.add("hidden");
  retry.classList.add("hidden");
  main.setAttribute("aria-busy", "true");
  render();

  try {
    const response = await fetch("./household-public.json", {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Snapshot request failed with HTTP ${response.status}.`);
    const snapshot = validateSnapshot(await response.json());
    state.entries = snapshot.entries;
    state.tabs = snapshot.version === 3
      ? snapshot.tabs.map((name) => ({ id: `tab:${name}`, label: name }))
      : TABS.filter((tab) => tab.id !== "all");
    const favoritesTab = state.tabs.find((tab) => tab.label.toLowerCase() === "favorites");
    state.kind = favoritesTab && filterEntries(state.entries, favoritesTab.id).length ? favoritesTab.id : "all";
    state.phase = "ready";
    status.textContent = `Directory loaded. ${state.entries.length} ${state.entries.length === 1 ? "entry" : "entries"}.`;
  } catch (cause) {
    state.entries = [];
    state.phase = "error";
    status.textContent = "The household snapshot could not be loaded.";
    error.textContent = cause instanceof SyntaxError
      ? "household-public.json is not valid JSON. Check the snapshot file and retry."
      : `${cause.message || "The snapshot could not be read."} Check household-public.json and retry.`;
    error.classList.remove("hidden");
    retry.classList.remove("hidden");
  } finally {
    main.setAttribute("aria-busy", "false");
    render();
  }
}

categoryNav.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-kind]");
  if (button && !button.disabled) {
    state.kind = button.dataset.kind;
    render();
  }
});
search.addEventListener("input", () => {
  state.query = search.value;
  render();
});
categoryFilter.addEventListener("change", () => {
  state.category = categoryFilter.value;
  render();
});
locationFilter.addEventListener("change", () => {
  state.location = locationFilter.value;
  render();
});
retry.addEventListener("click", loadSnapshot);
clearFilters.addEventListener("click", () => {
  state.query = "";
  state.category = "";
  state.location = "";
  search.value = "";
  categoryFilter.value = "";
  locationFilter.value = "";
  render();
});

render();
void loadSnapshot();


