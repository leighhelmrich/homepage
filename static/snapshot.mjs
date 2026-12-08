const legacyTabIds = new Set(["favorites", "bills", "benefits", "health"]);
const titleOrder = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

export function filterEntries(entries, kind = "all", query = "", category = "", location = "") {
  const term = query.trim().toLowerCase();
  return entries.filter((entry) => {
    const tags = entry.tags || [];
    const tabName = kind.startsWith("tab:") ? kind.slice(4) : kind;
    const isTab = kind.startsWith("tab:") || legacyTabIds.has(kind);
    if (kind !== "all" && (isTab || entry.kind !== kind) &&
        !tags.some((tag) => tag.type === "section" && tag.name === tabName)) return false;
    if (category && entry.category !== category && !tags.some((tag) => tag.type === "category" && tag.name === category)) return false;
    if (location && !tags.some((tag) => tag.type === "location" && tag.name === location)) return false;
    return !term || [...Object.values(entry).filter((value) => typeof value === "string"), ...tags.map((tag) => tag.name)]
      .some((value) => value.toLowerCase().includes(term));
  }).sort((a, b) => titleOrder.compare(a.title.trim(), b.title.trim()));
}

export function phoneHref(phone) {
  const value = phone.trim();
  if (!/^(?:\+?1[ .-]*)?(?:\(\d{3}\)|\d{3})[ .-]*\d{3}[ .-]*\d{4}$/.test(value)) return "";
  return `tel:${value.replace(/[^\d+]/g, "")}`;
}
