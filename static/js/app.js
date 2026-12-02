// index.html is served from the repo root, with static/ and the core/ dir
// (INDEX and the *.tar.xz files) next to it.
// INDEX lines: name|version|file|size|sha256|depends|origin|maintainer|desc
// Lines starting with @ are metadata, such as @serial|<timestamp>.
const REPO = "core";
const ARCH = "x86_64";

const $ = (id) => document.getElementById(id);
const pkgs = new Map();
const rdeps = new Map();

function human(b) {
  if (b >= 1048576) return (b / 1048576).toFixed(1) + " MiB";
  if (b >= 1024) return (b / 1024).toFixed(1) + " KiB";
  return b + " B";
}

function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  Object.assign(e, attrs);
  return e;
}

function pkgLink(name) {
  return el("a", name, { href: "?pkg=" + encodeURIComponent(name) });
}

function fillList(ul, names) {
  ul.replaceChildren();
  if (!names.length) return ul.append(el("li", "none", { className: "muted" }));
  for (const n of names) {
    const li = el("li");
    if (pkgs.has(n)) li.append(pkgLink(n));
    else li.append(el("span", n + " (missing)", { className: "muted" }));
    ul.append(li);
  }
}

const ORIGINS = { core: "Core Linux", alpine: "Alpine Linux" };

// "Name <email>" shows the name, linked to the email
function showMaintainer(td, maint) {
  td.replaceChildren();
  const m = /^(.*?)\s*<([^>]+)>$/.exec(maint || "");
  if (m) td.append(el("a", m[1] || m[2], { href: "mailto:" + m[2] }));
  else td.append(el("span", maint || "unknown", { className: maint ? "" : "muted" }));
}

function showPkg(p) {
  document.title = p.name + " - Core Package Repository";
  $("p-name").textContent = p.name;
  $("p-ver").textContent = p.ver;
  $("p-desc").textContent = p.desc;
  $("d-arch").textContent = ARCH;
  $("d-origin").textContent = ORIGINS[p.origin] || p.origin || "unknown";
  showMaintainer($("d-maint"), p.maint);
  $("d-size").textContent = human(p.size);
  $("d-sum").textContent = p.sum;
  $("d-file").textContent = p.file;
  $("d-file").href = REPO + "/" + encodeURIComponent(p.file);
  $("d-install").textContent = "core add " + p.name;
  const rd = rdeps.get(p.name) || [];
  fillList($("p-deps"), p.deps);
  fillList($("p-rdeps"), rd);
  $("n-deps").textContent = p.deps.length || "";
  $("n-rdeps").textContent = rd.length || "";
  setCopy($("copy"), "Copy");
  $("copy-sum").classList.remove("copied");
}

function route() {
  const name = new URLSearchParams(location.search).get("pkg");
  const p = pkgs.get(name);
  const missing = !!name && !p;
  $("list-view").hidden = !!p || missing;
  $("pkg-view").hidden = !p;
  $("not-found").hidden = !missing;
  if (p) showPkg(p);
  if (missing) {
    document.title = "Not found - Core Package Repository";
    $("nf-name").textContent = name;
  }
}

async function main() {
  $("arch").textContent = ARCH;
  let text;
  try {
    const res = await fetch(REPO + "/INDEX", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status + " " + res.statusText);
    text = await res.text();
  } catch (e) {
    $("error").textContent = "Could not load INDEX: " + e.message;
    $("error").hidden = false;
    return;
  }

  for (const line of text.split("\n")) {
    const [name, ver, file, size, sum, deps = "", origin = "", maint = "", ...desc] = line.split("|");
    if (!name || name.startsWith("@")) continue;
    pkgs.set(name, {
      name, ver, file, sum, origin, maint,
      size: Number(size),
      deps: deps.split(" ").filter(Boolean),
      desc: desc.join("|"),
    });
  }
  for (const p of pkgs.values())
    for (const d of p.deps) rdeps.set(d, [...(rdeps.get(d) || []), p.name]);

  const tbody = $("list");
  for (const p of pkgs.values()) {
    const tr = el("tr");
    const td = el("td");
    td.append(pkgLink(p.name));
    tr.append(td, el("td", p.ver, { className: "v" }), el("td", p.desc, { className: "hide-s" }));
    tbody.append(tr);
  }
  const search = () => {
    const s = $("q").value.toLowerCase();
    for (const tr of tbody.rows) tr.hidden = !tr.textContent.toLowerCase().includes(s);
  };
  // Keep the search in the URL (?q=) so it can be shared and survives reload
  $("q").value = new URLSearchParams(location.search).get("q") || "";
  search();
  $("q").addEventListener("input", () => {
    const url = new URL(location);
    if ($("q").value) url.searchParams.set("q", $("q").value);
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
    search();
  });
  $("foot").textContent = pkgs.size + (pkgs.size === 1 ? " package" : " packages") + " indexed.";

  route();
}

// Old links used #name.
if (location.hash.length > 1)
  location.replace("?pkg=" + encodeURIComponent(decodeURIComponent(location.hash.slice(1))));

// Theme: "system" = nothing stored, follow the OS
const THEMES = ["light", "dark", "system"];
const systemDark = matchMedia("(prefers-color-scheme: dark)");

function storedTheme() {
  try {
    const t = localStorage.getItem("theme");
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function applyTheme(theme) {
  const dark = theme === "dark" || (theme === "system" && systemDark.matches);
  document.documentElement.classList.toggle("dark", dark);
  $("dark-mode").checked = dark;
  document.querySelector(".theme-value").textContent = theme;
}

function setTheme(theme) {
  try {
    if (theme === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", theme);
  } catch {}
  applyTheme(theme);
}

$("dark-mode").addEventListener("change", (e) => setTheme(e.target.checked ? "dark" : "light"));
$("theme-cycle").addEventListener("click", () =>
  setTheme(THEMES[(THEMES.indexOf(storedTheme()) + 1) % THEMES.length]));
systemDark.addEventListener("change", () => storedTheme() === "system" && applyTheme("system"));
applyTheme(storedTheme());

// "Copied" shows as a green check, the label stays for screen readers
function setCopy(b, state) {
  b.classList.toggle("copied", state === "Copied");
  b.textContent = state === "Copied" ? "" : state;
  b.setAttribute("aria-label", state);
}

function copyButton(button, source) {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(source.textContent);
      setCopy(button, "Copied");
    } catch {
      setCopy(button, "Failed");
    }
    setTimeout(() => setCopy(button, "Copy"), 1500);
  });
}

copyButton($("copy"), $("d-install"));

$("copy-sum").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  try {
    await navigator.clipboard.writeText($("d-sum").textContent);
    b.classList.add("copied");
    b.setAttribute("aria-label", "Copied");
  } catch {
    return;
  }
  setTimeout(() => {
    b.classList.remove("copied");
    b.setAttribute("aria-label", "Copy SHA-256");
  }, 1500);
});

main();

document.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a || a.href.startsWith("mailto:") || a.closest("#d-file")) return;
  const href = a.getAttribute("href");
  if (!href.startsWith("?") && href !== "/" && href !== "./") return;
  e.preventDefault();
  history.pushState(null, "", href.startsWith("?") ? href : location.pathname);
  route();
  scrollTo(0, 0);
});
addEventListener("popstate", route);
