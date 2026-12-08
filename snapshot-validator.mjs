export const CATEGORIES = Object.freeze([
  { id: "all", label: "Everything", shortLabel: "All" },
  { id: "bookmarks", label: "Saved bookmarks", shortLabel: "Bookmarks" },
  { id: "providers", label: "Providers", shortLabel: "Providers" },
  { id: "bill_contacts", label: "Bill contacts", shortLabel: "Bills" },
  { id: "properties", label: "Properties", shortLabel: "Properties" },
  { id: "home_insurance", label: "Home insurance", shortLabel: "Home insurance" },
  { id: "auto_insurance", label: "Auto insurance", shortLabel: "Auto insurance" },
]);

export const TABS = Object.freeze([
  { id: "favorites", label: "Favorites" },
  { id: "all", label: "All" },
  { id: "bills", label: "Bills" },
  { id: "benefits", label: "Benefits" },
  { id: "health", label: "Health" },
]);

const SNAPSHOT_KEYS = ["format", "version", "tabs", "entries"];
const ENTRY_KEYS = ["kind", "category", "title", "description", "url", "phone"];
const TAG_KEYS = ["type", "name"];
const KINDS = new Set(CATEGORIES.slice(1).map(({ id }) => id));

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function exactKeys(value, expected, name) {
  const actual = Object.keys(value);
  const unknown = actual.filter((key) => !expected.includes(key));
  const missing = expected.filter((key) => !Object.hasOwn(value, key));
  if (unknown.length || missing.length) {
    const details = [
      unknown.length ? `unknown key${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}` : "",
      missing.length ? `missing key${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}` : "",
    ].filter(Boolean).join("; ");
    throw new TypeError(`${name} has ${details}.`);
  }
}

function validateUrl(value, index) {
  if (value === "") return;
  if (value !== value.trim() || /[\u0000-\u0020\u007f]/.test(value)) {
    throw new TypeError(`entries[${index}].url must not contain whitespace or control characters.`);
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError(`entries[${index}].url must be an absolute HTTP or HTTPS URL.`);
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new TypeError(`entries[${index}].url must use HTTP or HTTPS and must not contain credentials.`);
  }
}

export function validateSnapshot(value) {
  if (!isRecord(value)) throw new TypeError("Snapshot must be a JSON object.");
  if (value.format !== "household-public") throw new TypeError('Snapshot format must be "household-public".');
  if (value.version !== 1 && value.version !== 2 && value.version !== 3) throw new TypeError("Snapshot version must be 1, 2, or 3.");
  exactKeys(value, value.version === 3 ? SNAPSHOT_KEYS : ["format", "version", "entries"], "Snapshot");
  if (value.version === 3) {
    if (!Array.isArray(value.tabs)) throw new TypeError("Snapshot tabs must be an array.");
    const names = new Set();
    value.tabs.forEach((tab, index) => {
      if (typeof tab !== "string" || !tab.trim() || tab !== tab.trim() || tab.length > 100 || tab.toLowerCase() === "all") {
        throw new TypeError(`tabs[${index}] must be a non-empty tab name other than All.`);
      }
      const key = tab.toLocaleLowerCase();
      if (names.has(key)) throw new TypeError(`tabs[${index}] duplicates another tab name.`);
      names.add(key);
    });
  }
  if (!Array.isArray(value.entries)) throw new TypeError("Snapshot entries must be an array.");

  value.entries.forEach((entry, index) => {
    const name = `entries[${index}]`;
    if (!isRecord(entry)) throw new TypeError(`${name} must be a JSON object.`);
    exactKeys(entry, value.version >= 2 ? [...ENTRY_KEYS, "tags"] : ENTRY_KEYS, name);
    for (const key of ENTRY_KEYS) {
      if (typeof entry[key] !== "string") throw new TypeError(`${name}.${key} must be a string.`);
    }
    if (!KINDS.has(entry.kind)) throw new TypeError(`${name}.kind is not supported.`);
    if (!entry.title.trim()) throw new TypeError(`${name}.title must not be empty.`);
    validateUrl(entry.url, index);
    if (value.version >= 2) {
      if (!Array.isArray(entry.tags)) throw new TypeError(`${name}.tags must be an array.`);
      entry.tags.forEach((tag, tagIndex) => {
        const tagName = `${name}.tags[${tagIndex}]`;
        if (!isRecord(tag)) throw new TypeError(`${tagName} must be an object.`);
        exactKeys(tag, TAG_KEYS, tagName);
        if (!["category", "location", "section"].includes(tag.type)) throw new TypeError(`${tagName}.type is not supported.`);
        if (typeof tag.name !== "string" || !tag.name.trim() || tag.name !== tag.name.trim()) {
          throw new TypeError(`${tagName}.name must be a non-empty trimmed string.`);
        }
        if (tag.type === "section" && value.version < 3 &&
            !KINDS.has(tag.name) && !TABS.some((tab) => tab.id !== "all" && tab.id === tag.name)) {
          throw new TypeError(`${tagName}.name is not a supported section.`);
        }
        if (tag.type === "section" && value.version === 3 && !value.tabs.includes(tag.name)) {
          throw new TypeError(`${tagName}.name is not listed in snapshot tabs.`);
        }
      });
    }
  });

  return value;
}
