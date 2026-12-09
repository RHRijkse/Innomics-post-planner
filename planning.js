// Planning: een mindmap van projecten met per project een eigen werkplek.
// Projecten worden als rijen met type "__planning_project__" in dezelfde Supabase-tabel
// bewaard als de posts, zodat er geen extra SQL nodig is. De gegevens staan in 'attachment'.
// Wordt vóór het hoofdscript geladen; globale variabelen van index.html (posts,
// supabaseClient, remoteReady, openEditor, ...) worden pas bij gebruik aangesproken.
window.Planning = (() => {
  const rowType = "__planning_project__";
  const storageKey = "linkedin-planning-projects-v1";
  const syncedKey = "linkedin-planning-synced-v1";
  const deletedKey = "linkedin-planning-deleted-v1";
  const viewKey = "linkedin-planning-view-v1";

  const colors = ["#0a66c2", "#16a34a", "#f59e0b", "#7c3aed", "#e11d48", "#0d9488", "#ea580c", "#475569"];
  const icons = ["🚀", "🎯", "📣", "🎤", "🤝", "💡", "📊", "🌱", "🏆", "📸", "🗓️", "🧭", "🎓", "💬", "⭐", "🔬"];
  const statuses = [
    { id: "idee", label: "Idee", color: "#6772e5" },
    { id: "actief", label: "Actief", color: "#16a34a" },
    { id: "wacht", label: "On hold", color: "#f59e0b" },
    { id: "klaar", label: "Afgerond", color: "#64748b" }
  ];
  const lanes = [
    { id: "todo", label: "Te doen" },
    { id: "doing", label: "Bezig" },
    { id: "done", label: "Klaar" }
  ];
  const noteColors = ["#fff4b8", "#ffd9e2", "#d6f5e3", "#dbeafe", "#ede4ff"];
  const templates = [
    { id: "leeg", icon: "✨", name: "Leeg project", hint: "Begin met een schone lei", branches: [], tasks: [], milestones: [] },
    { id: "campagne", icon: "📣", name: "Campagne", hint: "Een reeks posts rond één thema",
      branches: ["Boodschap", "Doelgroep", "Content", "Resultaten"],
      tasks: ["Doel en doelgroep bepalen", "Kernboodschap formuleren", "Reeks posts bedenken", "Beeldmateriaal verzamelen", "Resultaten evalueren"],
      milestones: ["Kick-off", "Eerste post live", "Evaluatie"] },
    { id: "event", icon: "🎤", name: "Event", hint: "Voor, tijdens en na een evenement",
      branches: ["Vooraf", "Tijdens", "Achteraf"],
      tasks: ["Aankondiging posten", "Fotograaf of filmer regelen", "Sprekers en partners taggen", "Live updates delen", "Terugblik schrijven"],
      milestones: ["Aankondiging", "Eventdag", "Terugblik online"] },
    { id: "klantcase", icon: "🤝", name: "Klantcase", hint: "Succesverhaal van een klant",
      branches: ["Klant", "Uitdaging", "Oplossing", "Resultaat"],
      tasks: ["Interview plannen", "Cijfers en resultaten verzamelen", "Quote van de klant", "Akkoord van de klant", "Post schrijven"],
      milestones: ["Interview", "Akkoord klant", "Publicatie"] },
    { id: "werving", icon: "🌱", name: "Werving", hint: "Laat zien waarom mensen hier willen werken",
      branches: ["Vacatures", "Team", "Cultuur", "Groei"],
      tasks: ["Vacature samenvatten", "Teamfoto maken", "Quote van een collega", "Dag-uit-het-leven idee uitwerken"],
      milestones: ["Vacature online", "Sluitingsdatum"] },
    { id: "thought", icon: "💡", name: "Thought leadership", hint: "Visie en kennis delen",
      branches: ["Stelling", "Onderbouwing", "Voorbeelden", "Discussie"],
      tasks: ["Stelling kiezen", "Bronnen en cijfers zoeken", "Eerste versie schrijven", "Review door collega"],
      milestones: ["Eerste versie", "Publicatie"] }
  ];

  let projects = loadJson(storageKey, []).map(normalizeProject);
  let syncedIds = new Set(loadJson(syncedKey, []));
  let deletedIds = new Set(loadJson(deletedKey, []));
  let mapView = { x: 0, y: 0, scale: 1, fitted: false, ...loadJson(viewKey, {}) };
  let statusFilter = "";
  let mapDepth = [0, 1, 99].includes(loadJson("linkedin-planning-depth-v1", 99)) ? loadJson("linkedin-planning-depth-v1", 99) : 99;
  let openId = "";
  let branchId = "";
  const expandedTasks = new Set();
  let visible = false;
  let root = null;
  const saveTimers = new Map();
  const writeQueue = new Map();
  let dragState = null;
  let taskDragId = "";

  function loadJson(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch (error) { return fallback; }
  }
  function storeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; }
  }
  function uid() { return crypto.randomUUID(); }
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
  }
  function list(value, map) { return Array.isArray(value) ? value.filter(Boolean).map(map) : []; }
  function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : ""; }

  function normalizeProject(item) {
    const p = item && typeof item === "object" ? item : {};
    return {
      id: p.id || uid(),
      name: String(p.name || "Nieuw project"),
      icon: p.icon || "🚀",
      color: p.color || colors[0],
      status: statuses.some(s => s.id === p.status) ? p.status : "idee",
      why: String(p.why || ""),
      audience: String(p.audience || ""),
      start: validDate(p.start),
      end: validDate(p.end),
      branches: list(p.branches, b => normalizeBranch(b)),
      tasks: list(p.tasks, t => ({ id: t.id || uid(), text: String(t.text || ""), body: String(t.body || ""), state: lanes.some(l => l.id === t.state) ? t.state : "todo" })),
      milestones: list(p.milestones, m => ({ id: m.id || uid(), text: String(m.text || ""), date: validDate(m.date), done: Boolean(m.done) })),
      notes: list(p.notes, n => ({ id: n.id || uid(), text: String(n.text || ""), color: n.color || noteColors[0] })),
      links: list(p.links, l => ({ id: l.id || uid(), url: String(l.url || ""), label: String(l.label || "") })),
      memo: String(p.memo || ""),
      postIds: Array.isArray(p.postIds) ? p.postIds.filter(Boolean) : [],
      x: Number.isFinite(p.x) ? p.x : null,
      y: Number.isFinite(p.y) ? p.y : null,
      pinned: Boolean(p.pinned),
      createdAt: p.createdAt || new Date().toISOString(),
      updatedAt: p.updatedAt || new Date().toISOString()
    };
  }

  function normalizeBranch(b, depth = 0) {
    return {
      id: b.id || uid(),
      text: String(b.text || ""),
      body: String(b.body || ""),
      children: depth < 12 ? list(b.children, c => normalizeBranch(c, depth + 1)) : []
    };
  }

  // Zoek het pad (lijst van takken) naar een tak binnen een project.
  function findBranchPath(branches, id, trail = []) {
    for (const branch of branches) {
      const path = [...trail, branch];
      if (branch.id === id) return path;
      const deeper = findBranchPath(branch.children, id, path);
      if (deeper) return deeper;
    }
    return null;
  }

  function countDescendants(branch) {
    return branch.children.reduce((sum, child) => sum + 1 + countDescendants(child), 0);
  }

  function excerpt(text, length = 110) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
  }

  function projectToRow(project) {
    return {
      id: project.id,
      title: project.name || "Project",
      date: (project.createdAt || new Date().toISOString()).slice(0, 10),
      time: "09:00",
      type: rowType,
      media: "tekst",
      attachment: { kind: "planning_project", ...project },
      status: "idea",
      hook: "",
      text: "",
      goal: "",
      updated_at: project.updatedAt
    };
  }

  function rowToProject(row) {
    const data = row.attachment && row.attachment.kind === "planning_project" ? row.attachment : {};
    return normalizeProject({ ...data, id: row.id, updatedAt: data.updatedAt || row.updated_at });
  }

  // ---------- opslag ----------
  function persistLocal() {
    storeJson(storageKey, projects);
    storeJson(syncedKey, Array.from(syncedIds));
    storeJson(deletedKey, Array.from(deletedIds));
  }

  function touch(project, { rerender = false, mapOnly = false } = {}) {
    project.updatedAt = new Date().toISOString();
    persistLocal();
    scheduleRemote(project);
    setSaveState("Opslaan…");
    if (rerender) render();
    else if (mapOnly && !openId) renderMap();
    else updateLiveBits(project);
  }

  function scheduleRemote(project) {
    clearTimeout(saveTimers.get(project.id));
    saveTimers.set(project.id, setTimeout(() => {
      saveTimers.delete(project.id);
      pushRemote(project);
    }, 600));
  }

  async function pushRemote(project) {
    if (!remoteReadyNow()) { setSaveState("Lokaal opgeslagen"); return false; }
    const row = JSON.parse(JSON.stringify(projectToRow(project)));
    const previous = writeQueue.get(project.id) || Promise.resolve();
    const request = previous.then(async () => {
      try {
        const { error } = await supabaseClient.from(supabaseConfig.table).upsert(row, { onConflict: "id" });
        if (error) { console.warn("Project opslaan mislukt:", error.message); return false; }
        syncedIds.add(project.id);
        persistLocal();
        return true;
      } catch (error) { console.warn(error); return false; }
    });
    writeQueue.set(project.id, request);
    const ok = await request;
    if (writeQueue.get(project.id) === request) writeQueue.delete(project.id);
    setSaveState(ok ? "Alles online opgeslagen" : "Online opslaan mislukt, wordt later opnieuw geprobeerd");
    return ok;
  }

  async function removeRemote(id) {
    if (!remoteReadyNow()) return false;
    try {
      const { error } = await supabaseClient.from(supabaseConfig.table).delete().eq("id", id);
      if (error) { console.warn("Project verwijderen mislukt:", error.message); return false; }
      deletedIds.delete(id);
      syncedIds.delete(id);
      persistLocal();
      return true;
    } catch (error) { console.warn(error); return false; }
  }

  function remoteReadyNow() {
    return typeof remoteReady !== "undefined" && remoteReady && typeof supabaseClient !== "undefined" && supabaseClient;
  }

  function flushPending() {
    return Promise.all([...saveTimers.keys()].map(id => {
      clearTimeout(saveTimers.get(id));
      saveTimers.delete(id);
      const project = projects.find(p => p.id === id);
      return project ? pushRemote(project) : null;
    }).concat([...writeQueue.values()]));
  }

  async function onRemoteReady() {
    for (const id of Array.from(deletedIds)) await removeRemote(id);
    for (const project of projects.filter(p => !syncedIds.has(p.id))) await pushRemote(project);
  }

  function ingestRows(rows) {
    const remote = rows.filter(row => row.type === rowType && !deletedIds.has(row.id)).map(rowToProject);
    const remoteIds = new Set(remote.map(p => p.id));
    const localById = new Map(projects.map(p => [p.id, p]));
    const merged = [];
    for (const incoming of remote) {
      const local = localById.get(incoming.id);
      const pendingHere = saveTimers.has(incoming.id) || writeQueue.has(incoming.id);
      if (local && (pendingHere || local.updatedAt > incoming.updatedAt)) merged.push(local);
      else merged.push(incoming);
      syncedIds.add(incoming.id);
    }
    // Lokaal gemaakt en nog niet online: houden. Eerder online maar nu weg: elders verwijderd.
    for (const local of projects) {
      if (remoteIds.has(local.id)) continue;
      if (!syncedIds.has(local.id)) merged.push(local);
      else syncedIds.delete(local.id);
    }
    const order = new Map(projects.map((p, i) => [p.id, i]));
    merged.sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9) || a.createdAt.localeCompare(b.createdAt));
    const changed = JSON.stringify(merged) !== JSON.stringify(projects);
    projects = merged;
    persistLocal();
    if (changed && visible) {
      const typing = root && root.contains(document.activeElement) && document.activeElement.matches("input, textarea, [contenteditable]");
      if (openId && !projects.some(p => p.id === openId)) { openId = ""; render(); }
      else if (!typing) render();
    }
  }

  // ---------- algemene weergave ----------
  function init() {
    root = document.getElementById("planningRoot");
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onChange);
    root.addEventListener("keydown", onKeydown);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("drop", onDrop);
    root.addEventListener("dragend", () => { taskDragId = ""; root.querySelectorAll(".pl-lane.drop").forEach(el => el.classList.remove("drop")); });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("blur", onPointerUp);
    root.addEventListener("lostpointercapture", () => { if (dragState) onPointerUp(); });
    window.addEventListener("resize", () => { if (visible && !openId) applyView(); });
    window.addEventListener("hashchange", () => {
      const id = deepLinkId();
      const tak = deepLinkBranch();
      if (id && (id !== openId || tak !== branchId) && projects.some(p => p.id === id)) { openId = id; branchId = tak; if (visible) render(); }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && visible && openId && !document.querySelector(".pl-modal")) {
        if (!event.target.matches("input, textarea")) { if (branchId) goUp(); else closeProject(); }
      }
    });
    const linked = deepLinkId();
    if (linked) { openId = linked; branchId = deepLinkBranch(); }
  }

  function deepLinkBranch() {
    const match = location.hash.match(/tak=([\w-]+)/);
    return match ? match[1] : "";
  }

  function deepLinkId() {
    const match = location.hash.match(/project=([\w-]+)/);
    return match ? match[1] : "";
  }
  function hasDeepLink() { return Boolean(deepLinkId()); }

  function show() {
    visible = true;
    mapView.fitted = false;
    if (openId && !projects.some(p => p.id === openId)) openId = "";
    render();
  }
  function hide() {
    visible = false;
    if (location.hash.includes("project=")) history.replaceState(null, "", location.pathname + location.search);
  }
  function refresh() {
    if (!visible || !root) return;
    const typing = root.contains(document.activeElement) && document.activeElement.matches("input, textarea");
    if (openId && !typing) renderLinkedPosts();
    if (!openId) renderMap();
  }

  function render() {
    if (!root) return;
    const project = current();
    if (project && branchId && !findBranchPath(project.branches, branchId)) branchId = "";
    if (openId && branchId) renderBranch();
    else if (openId) renderWorkspace();
    else renderMap();
    const target = openId ? `#project=${openId}${branchId ? `&tak=${branchId}` : ""}` : "";
    if (visible && location.hash !== target) history.replaceState(null, "", location.pathname + location.search + target);
  }

  function setSaveState(text) {
    const el = root && root.querySelector("[data-save-state]");
    if (el) el.textContent = text;
  }

  function progress(project) {
    const total = project.tasks.length;
    const done = project.tasks.filter(t => t.state === "done").length;
    return { total, done, pct: total ? Math.round(done / total * 100) : 0 };
  }

  function nextMilestone(project) {
    return project.milestones.filter(m => !m.done && m.date).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  }

  function daysFromToday(value) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const [y, m, d] = value.split("-").map(Number);
    return Math.round((new Date(y, m - 1, d) - today) / 86400000);
  }

  function shortDate(value) {
    if (!value) return "";
    const months = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
    const [y, m, d] = value.split("-").map(Number);
    const sameYear = y === new Date().getFullYear();
    return `${d} ${months[m - 1]}${sameYear ? "" : ` ${y}`}`;
  }

  function relative(value) {
    const days = daysFromToday(value);
    if (days === 0) return "vandaag";
    if (days === 1) return "morgen";
    if (days === -1) return "gisteren";
    if (days < 0) return `${-days} dagen geleden`;
    if (days < 14) return `over ${days} dagen`;
    return shortDate(value);
  }

  function statusOf(id) { return statuses.find(s => s.id === id) || statuses[0]; }

  function tint(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${alpha})`;
  }

  // ---------- mindmap ----------
  // Gewicht = aantal zichtbare eindtakken; bepaalt hoeveel ruimte een tak of project krijgt.
  function branchWeight(branch, depth) {
    if (depth >= mapDepth || !branch.children.length) return 1;
    return branch.children.reduce((sum, child) => sum + branchWeight(child, depth + 1), 0);
  }

  function projectWeight(project) {
    if (!mapDepth) return 1;
    return Math.max(1, project.branches.filter(b => b.text.trim()).reduce((sum, b) => sum + branchWeight(b, 1), 0));
  }

  function layout() {
    // Projecten die nooit zijn versleept, krijgen ruimte rond het midden naar verhouding van hun takken.
    const free = projects.filter(p => !p.pinned);
    const weights = free.map(p => Math.max(2, projectWeight(p)));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    const radius = Math.max(330, 140 + projects.reduce((sum, p) => sum + projectWeight(p), 0) * 15);
    let changed = false;
    let cursor = -Math.PI / 2 - (weights[0] || 0) / total * Math.PI;
    if (free.length === 2) cursor = -Math.PI;
    free.forEach((project, i) => {
      const share = weights[i] / total * Math.PI * 2;
      const angle = cursor + share / 2;
      cursor += share;
      const x = Math.round(Math.cos(angle) * radius * 1.3);
      const y = Math.round(Math.sin(angle) * radius * 0.85);
      if (project.x !== x || project.y !== y) { project.x = x; project.y = y; changed = true; }
    });
    return changed;
  }

  // Boomindeling: takken waaieren uit vanaf het project, subtakken verder naar buiten.
  function branchLayout(project) {
    const out = [];
    if (!mapDepth) return out;
    const top = project.branches.filter(b => b.text.trim());
    if (!top.length) return out;
    const base = project.x || project.y ? Math.atan2(project.y, project.x) : -Math.PI / 2;
    const span = Math.max(0.6, Math.min(3.1, projectWeight(project) * 0.4));
    const levelRadius = depth => 225 + (depth - 1) * 205;
    const place = (list, depth, from, to, parent) => {
      const total = list.reduce((sum, b) => sum + branchWeight(b, depth), 0) || 1;
      let cursor = from;
      list.forEach(branch => {
        const share = (to - from) * branchWeight(branch, depth) / total;
        const angle = cursor + share / 2;
        const r = levelRadius(depth);
        const node = {
          branch, depth, angle, r,
          x: Math.round(project.x + Math.cos(angle) * r * 1.12),
          y: Math.round(project.y + Math.sin(angle) * r * 0.9),
          parent,
          desc: countDescendants(branch)
        };
        out.push(node);
        if (depth < mapDepth && branch.children.length) place(branch.children.filter(c => c.text.trim()), depth + 1, cursor, cursor + share, node);
        cursor += share;
      });
    };
    place(top, 1, base - span / 2, base + span / 2, { x: project.x, y: project.y, r: 0 });
    return out;
  }

  function branchCurve(project, node) {
    const p = node.parent;
    const a = node.angle;
    const c1r = p.r + 70, c2r = node.r - 70;
    const c1x = p.r ? project.x + Math.cos(a) * c1r * 1.12 : p.x + Math.cos(a) * 70;
    const c1y = p.r ? project.y + Math.sin(a) * c1r * 0.9 : p.y + Math.sin(a) * 60;
    const c2x = project.x + Math.cos(a) * c2r * 1.12, c2y = project.y + Math.sin(a) * c2r * 0.9;
    return `M${p.x},${p.y} C${Math.round(c1x)},${Math.round(c1y)} ${Math.round(c2x)},${Math.round(c2y)} ${node.x},${node.y}`;
  }

  function renderMap() {
    if (!root) return;
    if (layout()) persistLocal();
    const counts = Object.fromEntries(statuses.map(s => [s.id, projects.filter(p => p.status === s.id).length]));
    const upcoming = projects.flatMap(p => p.milestones.filter(m => !m.done && m.date && daysFromToday(m.date) <= 21).map(m => ({ p, m })))
      .sort((a, b) => a.m.date.localeCompare(b.m.date)).slice(0, 6);
    const openTasks = projects.reduce((sum, p) => sum + p.tasks.filter(t => t.state !== "done").length, 0);
    const ideas = projects.reduce((sum, p) => sum + p.notes.length, 0);

    const lines = [];
    const nodes = [];
    projects.forEach(project => {
      const dim = statusFilter && project.status !== statusFilter ? " dim" : "";
      const midX = project.x * 0.5, midY = project.y * 0.5;
      const trunk = Math.min(11, 4 + projectWeight(project) * 0.45);
      lines.push(`<path class="pl-line${dim}" style="stroke-width:${trunk}" d="M0,0 C${midX * 0.6},${midY * 1.4} ${midX * 1.4},${midY * 0.6} ${project.x},${project.y}" stroke="${project.color}" />`);
      branchLayout(project).forEach(node => {
        const { branch, depth, x, y, desc } = node;
        const width = depth === 1 ? Math.min(7, 2.6 + desc * 0.45) : Math.max(1.4, 2.6 - depth * 0.35 + Math.min(desc, 6) * 0.25);
        lines.push(`<path class="pl-line branch d${Math.min(depth, 4)}${dim}" style="stroke-width:${width.toFixed(1)}" d="${branchCurve(project, node)}" stroke="${project.color}" />`);
        const scale = desc ? Math.min(1.45, 1.06 + desc * 0.05) : 1;
        const hidden = desc && depth >= mapDepth;
        nodes.push(`<button type="button" class="pl-leaf d${Math.min(depth, 4)}${desc ? " has-kids" : ""}${dim}" data-open-branch="${branch.id}" data-project="${project.id}" style="left:${x}px;top:${y}px;--c:${project.color};--soft:${tint(project.color, .12)};--k:${scale.toFixed(2)}" title="${esc(branch.text)}${branch.body.trim() ? ` — ${esc(excerpt(branch.body, 160))}` : ""}">${esc(branch.text)}${desc ? `<b title="${desc} subtakken${hidden ? " (verborgen)" : ""}">${hidden ? "+" : ""}${desc}</b>` : ""}</button>`);
      });
      const pr = progress(project);
      const st = statusOf(project.status);
      const next = nextMilestone(project);
      const ring = `conic-gradient(${project.color} ${pr.pct * 3.6}deg, ${tint(project.color, .14)} 0)`;
      nodes.push(`
        <div class="pl-node${dim}" data-node="${project.id}" style="left:${project.x}px;top:${project.y}px;--c:${project.color};--soft:${tint(project.color, .1)}" tabindex="0" role="button" aria-label="Open ${esc(project.name)}">
          <div class="pl-node-icon" style="background:${ring}"><span>${esc(project.icon)}</span></div>
          <div class="pl-node-body">
            <div class="pl-node-name">${esc(project.name)}</div>
            <div class="pl-node-meta">
              <span class="pl-status" style="--s:${st.color}">${st.label}</span>
              ${pr.total ? `<span>${pr.done}/${pr.total} taken</span>` : ""}
              ${project.notes.length ? `<span>💡 ${project.notes.length}</span>` : ""}
            </div>
            ${next ? `<div class="pl-node-next ${daysFromToday(next.date) < 0 ? "late" : ""}">⚑ ${esc(next.text || "Mijlpaal")} · ${relative(next.date)}</div>` : ""}
          </div>
        </div>`);
    });

    root.innerHTML = `
      <div class="pl-map">
        <div class="pl-map-toolbar">
          <div class="pl-title">
            <h2>Planning</h2>
            <span>Klik op een project om de werkplek te openen. Sleep om te ordenen.</span>
          </div>
          <div class="pl-filters" role="group" aria-label="Filter op status">
            <button type="button" class="pl-chip ${statusFilter ? "" : "on"}" data-filter="">Alles <b>${projects.length}</b></button>
            ${statuses.map(s => `<button type="button" class="pl-chip ${statusFilter === s.id ? "on" : ""}" data-filter="${s.id}"><i style="background:${s.color}"></i>${s.label} <b>${counts[s.id]}</b></button>`).join("")}
          </div>
          <div class="pl-actions">
            <div class="pl-depth" role="group" aria-label="Hoeveel takken tonen">
              <span>Takken</span>
              ${[[0, "Uit"], [1, "Hoofdtakken"], [99, "Alles"]].map(([d, label]) => `<button type="button" data-depth="${d}" class="${mapDepth === d ? "on" : ""}">${label}</button>`).join("")}
            </div>
            <button type="button" class="primary" data-new-project>+ Nieuw project</button>
          </div>
        </div>
        <div class="pl-viewport" data-viewport>
          <div class="pl-stage" data-stage>
            <svg class="pl-lines" width="1" height="1" aria-hidden="true">${lines.join("")}</svg>
            <div class="pl-center" data-new-project title="Nieuw project">
              <strong>Innomics</strong>
              <span>${projects.length ? `${projects.length} ${projects.length === 1 ? "project" : "projecten"}` : "Start hier"}</span>
              <em>+ project</em>
            </div>
            ${nodes.join("")}
          </div>
          ${projects.length ? "" : `
            <div class="pl-empty">
              <h3>Breng je plannen in kaart</h3>
              <p>Elk project wordt een tak van de mindmap. Kies een sjabloon om snel te starten.</p>
              <div class="pl-template-row">${templates.map(t => `<button type="button" data-quick-template="${t.id}"><span>${t.icon}</span>${esc(t.name)}</button>`).join("")}</div>
            </div>`}
          <div class="pl-zoom">
            <button type="button" data-zoom="in" title="Inzoomen" aria-label="Inzoomen">+</button>
            <button type="button" data-zoom="out" title="Uitzoomen" aria-label="Uitzoomen">−</button>
            <button type="button" data-zoom="fit" title="Alles in beeld" aria-label="Alles in beeld">⤢</button>
          </div>
          ${projects.length ? `
          <aside class="pl-panel">
            <h3>In één oogopslag</h3>
            <div class="pl-kpis">
              <div><strong>${counts.actief}</strong><span>actief</span></div>
              <div><strong>${openTasks}</strong><span>open taken</span></div>
              <div><strong>${ideas}</strong><span>postideeën</span></div>
            </div>
            <h3>Komende mijlpalen</h3>
            ${upcoming.length ? `<ul class="pl-upcoming">${upcoming.map(({ p, m }) => `
              <li><button type="button" data-open="${p.id}">
                <i style="background:${p.color}"></i>
                <span><b>${esc(m.text || "Mijlpaal")}</b><small>${esc(p.name)}</small></span>
                <em class="${daysFromToday(m.date) < 0 ? "late" : ""}">${relative(m.date)}</em>
              </button></li>`).join("")}</ul>` : `<p class="pl-muted">Geen mijlpalen in de komende drie weken.</p>`}
          </aside>` : ""}
        </div>
      </div>`;
    if (!mapView.fitted) fitView();
    else applyView();
  }

  function applyView() {
    const viewport = root && root.querySelector("[data-viewport]");
    const stage = root && root.querySelector("[data-stage]");
    if (!viewport || !stage) return;
    const cx = viewport.clientWidth / 2 + mapView.x;
    const cy = viewport.clientHeight / 2 + mapView.y;
    stage.style.transform = `translate(${cx}px, ${cy}px) scale(${mapView.scale})`;
  }

  function fitView() {
    const viewport = root && root.querySelector("[data-viewport]");
    if (!viewport || !viewport.clientWidth || !viewport.clientHeight) return;
    const points = [{ x: 0, y: 0 }];
    projects.forEach(p => {
      points.push({ x: p.x, y: p.y });
      branchLayout(p).forEach(b => points.push(b));
    });
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const minX = Math.min(...xs) - 180, maxX = Math.max(...xs) + 180;
    const minY = Math.min(...ys) - 90, maxY = Math.max(...ys) + 90;
    const panel = viewport.clientWidth > 900 && projects.length ? 300 : 0;
    const width = Math.max(1, viewport.clientWidth - panel), height = Math.max(1, viewport.clientHeight);
    const scale = Math.max(0.25, Math.min(1.15, width / (maxX - minX), height / (maxY - minY)));
    mapView = { scale, x: -((minX + maxX) / 2) * scale - panel / 2, y: -((minY + maxY) / 2) * scale, fitted: true };
    storeJson(viewKey, mapView);
    applyView();
  }

  function zoom(factor, around) {
    const viewport = root.querySelector("[data-viewport]");
    const rect = viewport.getBoundingClientRect();
    const px = around ? around.x - rect.left - rect.width / 2 : 0;
    const py = around ? around.y - rect.top - rect.height / 2 : 0;
    const next = Math.max(0.25, Math.min(2.2, mapView.scale * factor));
    const ratio = next / mapView.scale;
    mapView.x = px - (px - mapView.x) * ratio;
    mapView.y = py - (py - mapView.y) * ratio;
    mapView.scale = next;
    storeJson(viewKey, mapView);
    applyView();
  }

  function onWheel(event) {
    if (!event.target.closest("[data-viewport]") || event.target.closest(".pl-panel")) return;
    event.preventDefault();
    zoom(event.deltaY < 0 ? 1.1 : 1 / 1.1, { x: event.clientX, y: event.clientY });
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    const viewport = event.target.closest("[data-viewport]");
    if (!viewport || event.target.closest(".pl-zoom, .pl-panel, .pl-empty, .pl-center, .pl-leaf")) return;
    const node = event.target.closest("[data-node]");
    dragState = node
      ? { type: "node", id: node.dataset.node, el: node, startX: event.clientX, startY: event.clientY, moved: false }
      : { type: "pan", startX: event.clientX, startY: event.clientY, originX: mapView.x, originY: mapView.y, moved: false };
    if (node) {
      const project = projects.find(p => p.id === node.dataset.node);
      dragState.originX = project.x; dragState.originY = project.y;
    }
    // Geen tekstselectie tijdens slepen, en de muis vasthouden tot loslaten (ook buiten het venster).
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    try { root.setPointerCapture(event.pointerId); dragState.pointerId = event.pointerId; } catch (error) { /* niet ondersteund */ }
    viewport.classList.add("grabbing");
  }

  function onPointerMove(event) {
    if (!dragState) return;
    // Knop al losgelaten maar geen pointerup gezien: slepen stoppen.
    if (event.buttons === 0) { onPointerUp(); return; }
    const dx = event.clientX - dragState.startX, dy = event.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) < 5) return;
    dragState.moved = true;
    if (dragState.type === "pan") {
      mapView.x = dragState.originX + dx;
      mapView.y = dragState.originY + dy;
      applyView();
    } else {
      const project = projects.find(p => p.id === dragState.id);
      if (!project) return;
      project.x = Math.round(dragState.originX + dx / mapView.scale);
      project.y = Math.round(dragState.originY + dy / mapView.scale);
      dragState.el.style.left = `${project.x}px`;
      dragState.el.style.top = `${project.y}px`;
      dragState.el.classList.add("dragging");
      redrawLines();
    }
  }

  function onPointerUp() {
    if (!dragState) return;
    const state = dragState;
    dragState = null;
    if (state.pointerId !== undefined && root.hasPointerCapture?.(state.pointerId)) root.releasePointerCapture(state.pointerId);
    root.querySelector("[data-viewport]")?.classList.remove("grabbing");
    if (state.type === "pan") { if (state.moved) storeJson(viewKey, mapView); return; }
    const project = projects.find(p => p.id === state.id);
    if (!project) return;
    if (state.moved) { project.pinned = true; touch(project, { mapOnly: true }); }
    else openProject(project.id);
  }

  function redrawLines() {
    // Snel bijwerken tijdens slepen: volledige kaart opnieuw tekenen behoudt de huidige weergave.
    const keepFocus = dragState;
    renderMap();
    if (keepFocus) {
      const el = root.querySelector(`[data-node="${keepFocus.id}"]`);
      if (el) { el.classList.add("dragging"); keepFocus.el = el; }
    }
  }

  // ---------- nieuw project ----------
  function openNewProjectDialog() {
    let chosen = templates[0];
    let color = colors[projects.length % colors.length];
    let icon = chosen.icon === "✨" ? icons[projects.length % icons.length] : chosen.icon;
    const modal = document.createElement("div");
    modal.className = "pl-modal";
    modal.innerHTML = `
      <div class="pl-dialog" role="dialog" aria-modal="true" aria-labelledby="plNewTitle">
        <h2 id="plNewTitle">Nieuw project</h2>
        <label class="pl-field">Naam<input data-new-name placeholder="Bijv. Innovatiedag 2027" autocomplete="off"></label>
        <div class="pl-field">Begin met een sjabloon
          <div class="pl-templates">${templates.map(t => `
            <button type="button" data-template="${t.id}" class="${t.id === chosen.id ? "on" : ""}">
              <span>${t.icon}</span><b>${esc(t.name)}</b><small>${esc(t.hint)}</small>
            </button>`).join("")}</div>
        </div>
        <div class="pl-dialog-row">
          <div class="pl-field">Kleur<div class="pl-swatches">${colors.map(c => `<button type="button" data-color="${c}" style="background:${c}" class="${c === color ? "on" : ""}" aria-label="Kleur ${c}"></button>`).join("")}</div></div>
          <div class="pl-field">Icoon<div class="pl-icons">${icons.map(i => `<button type="button" data-icon="${i}" class="${i === icon ? "on" : ""}">${i}</button>`).join("")}</div></div>
        </div>
        <div class="pl-dialog-actions">
          <button type="button" data-cancel>Annuleren</button>
          <button type="button" class="primary" data-create>Project maken</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const nameInput = modal.querySelector("[data-new-name]");
    nameInput.focus();
    const close = () => modal.remove();
    const create = () => {
      createProject({ name: nameInput.value.trim() || (chosen.id === "leeg" ? "Nieuw project" : chosen.name), template: chosen, color, icon });
      close();
    };
    modal.addEventListener("click", event => {
      if (event.target === modal || event.target.closest("[data-cancel]")) { close(); return; }
      const t = event.target.closest("[data-template]");
      if (t) {
        chosen = templates.find(x => x.id === t.dataset.template);
        if (chosen.id !== "leeg") { icon = chosen.icon; modal.querySelectorAll("[data-icon]").forEach(b => b.classList.toggle("on", b.dataset.icon === icon)); }
        modal.querySelectorAll("[data-template]").forEach(b => b.classList.toggle("on", b === t));
      }
      const c = event.target.closest("[data-color]");
      if (c) { color = c.dataset.color; modal.querySelectorAll("[data-color]").forEach(b => b.classList.toggle("on", b === c)); }
      const i = event.target.closest("[data-icon]");
      if (i) { icon = i.dataset.icon; modal.querySelectorAll("[data-icon]").forEach(b => b.classList.toggle("on", b === i)); }
      if (event.target.closest("[data-create]")) create();
    });
    modal.addEventListener("keydown", event => {
      if (event.key === "Escape") close();
      if (event.key === "Enter" && event.target === nameInput) create();
    });
  }

  function createProject({ name, template, color, icon, open = true }) {
    const t = template || templates[0];
    const project = normalizeProject({
      name, color, icon,
      status: "idee",
      branches: t.branches.map(text => ({ text })),
      tasks: t.tasks.map(text => ({ text, state: "todo" })),
      milestones: t.milestones.map(text => ({ text, date: "" }))
    });
    projects.push(project);
    mapView.fitted = false;
    touch(project);
    if (open) openProject(project.id);
    else render();
    return project;
  }

  function openProject(id, tak = "") {
    openId = id;
    branchId = tak;
    render();
    root.scrollTop = 0;
    root.querySelector(".pl-workspace")?.scrollTo?.(0, 0);
  }

  function goUp() {
    const project = current();
    const path = project ? findBranchPath(project.branches, branchId) : null;
    branchId = path && path.length > 1 ? path[path.length - 2].id : "";
    render();
    root.scrollTop = 0;
  }

  function closeProject() {
    openId = "";
    branchId = "";
    render();
  }

  // ---------- projectwerkplek ----------
  function current() { return projects.find(p => p.id === openId); }

  function renderWorkspace() {
    const project = current();
    if (!project) { openId = ""; renderMap(); return; }
    const st = statusOf(project.status);
    const pr = progress(project);
    const sortedMilestones = project.milestones.slice().sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    root.innerHTML = `
      <div class="pl-workspace" style="--c:${project.color};--soft:${tint(project.color, .1)};--mid:${tint(project.color, .22)}">
        <div class="pl-crumbs">
          <button type="button" data-back>← Mindmap</button>
          <span>/</span><b>${esc(project.name)}</b>
          <span class="pl-save" data-save-state>Alles opgeslagen</span>
        </div>
        <header class="pl-hero">
          <button type="button" class="pl-hero-icon" data-cycle-icon title="Ander icoon">${esc(project.icon)}</button>
          <div class="pl-hero-main">
            <input class="pl-hero-name" data-field="name" value="${esc(project.name)}" aria-label="Projectnaam" spellcheck="true" lang="nl">
            <div class="pl-hero-row">
              <div class="pl-seg" role="group" aria-label="Status">
                ${statuses.map(s => `<button type="button" data-status="${s.id}" class="${s.id === project.status ? "on" : ""}" style="--s:${s.color}">${s.label}</button>`).join("")}
              </div>
              <label class="pl-date">Start <input type="date" data-field="start" value="${project.start}"></label>
              <label class="pl-date">Einde <input type="date" data-field="end" value="${project.end}"></label>
              <div class="pl-swatches small">${colors.map(c => `<button type="button" data-set-color="${c}" style="background:${c}" class="${c === project.color ? "on" : ""}" aria-label="Kleur ${c}"></button>`).join("")}</div>
            </div>
          </div>
          <div class="pl-hero-progress" data-progress>
            ${progressBlock(pr, st)}
          </div>
        </header>

        <div class="pl-grid">
          <section class="pl-card">
            <h3><span>🎯</span> Waarom dit project?</h3>
            <textarea data-field="why" placeholder="Wat willen we bereiken en waarom is dat belangrijk?" spellcheck="true" lang="nl">${esc(project.why)}</textarea>
            <label class="pl-sub">Voor wie?<input data-field="audience" value="${esc(project.audience)}" placeholder="Bijv. HR-managers, partners, studenten" spellcheck="true" lang="nl"></label>
          </section>

          <section class="pl-card">
            <h3><span>🌿</span> Takken in de mindmap</h3>
            <p class="pl-muted">Klik op een tak om informatie in te vullen en subtakken toe te voegen.</p>
            <div class="pl-branch-list">
              ${project.branches.map(b => branchRowHtml(b)).join("") || `<p class="pl-muted">Nog geen takken.</p>`}
            </div>
            <form class="pl-add" data-add="branches"><input placeholder="Nieuwe tak, bijv. Doelgroep" spellcheck="true" lang="nl"><button type="submit">+</button></form>
          </section>

          <section class="pl-card">
            <h3><span>⚑</span> Mijlpalen</h3>
            <ol class="pl-timeline">
              ${sortedMilestones.map(m => `
                <li class="${m.done ? "done" : ""} ${m.date && !m.done && daysFromToday(m.date) < 0 ? "late" : ""}">
                  <button type="button" class="pl-dot" data-toggle-milestone="${m.id}" aria-label="Markeer als ${m.done ? "open" : "gehaald"}">${m.done ? "✓" : ""}</button>
                  <div>
                    <input class="pl-inline" data-list="milestones" data-id="${m.id}" data-key="text" value="${esc(m.text)}" placeholder="Mijlpaal">
                    <input type="date" class="pl-inline-date" data-list="milestones" data-id="${m.id}" data-key="date" value="${m.date}">
                    ${m.date ? `<small>${relative(m.date)}</small>` : ""}
                  </div>
                  <button type="button" class="pl-x" data-remove="milestones" data-id="${m.id}" aria-label="Verwijder mijlpaal">×</button>
                </li>`).join("") || `<li class="pl-muted">Nog geen mijlpalen.</li>`}
            </ol>
            <form class="pl-add" data-add="milestones"><input placeholder="Nieuwe mijlpaal" spellcheck="true" lang="nl"><input type="date" aria-label="Datum"><button type="submit">+</button></form>
          </section>

          <section class="pl-card wide">
            <h3><span>✅</span> Takenbord <small data-task-count>${pr.done}/${pr.total} klaar</small></h3>
            <div class="pl-lanes">
              ${lanes.map(lane => `
                <div class="pl-lane" data-lane="${lane.id}">
                  <div class="pl-lane-head">${lane.label}<b>${project.tasks.filter(t => t.state === lane.id).length}</b></div>
                  ${project.tasks.filter(t => t.state === lane.id).map(t => `
                    ${taskHtml(t, lane)}`).join("")}
                  ${lane.id === "todo" ? `<form class="pl-add" data-add="tasks"><input placeholder="Nieuwe taak" spellcheck="true" lang="nl"><button type="submit">+</button></form>` : ""}
                </div>`).join("")}
            </div>
          </section>

          <section class="pl-card wide2">
            <h3><span>💡</span> Postideeën</h3>
            <div class="pl-notes">
              ${project.notes.map(n => `
                <div class="pl-note" style="background:${n.color}">
                  <textarea data-list="notes" data-id="${n.id}" data-key="text" placeholder="Idee voor een post…" spellcheck="true" lang="nl">${esc(n.text)}</textarea>
                  <div class="pl-note-actions">
                    <button type="button" data-note-color="${n.id}" title="Andere kleur" aria-label="Andere kleur">◐</button>
                    <button type="button" data-plan-note="${n.id}" title="Zet in de kalender">📅 Inplannen</button>
                    <button type="button" data-remove="notes" data-id="${n.id}" aria-label="Verwijder idee">×</button>
                  </div>
                </div>`).join("")}
              <button type="button" class="pl-note-add" data-add-note>+ Idee</button>
            </div>
          </section>

          <section class="pl-card">
            <h3><span>🔗</span> Links en materiaal</h3>
            <ul class="pl-links">
              ${project.links.map(l => `
                <li>
                  <a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label || l.url)}</a>
                  <button type="button" class="pl-x" data-remove="links" data-id="${l.id}" aria-label="Verwijder link">×</button>
                </li>`).join("") || `<li class="pl-muted">Nog geen links.</li>`}
            </ul>
            <form class="pl-add" data-add="links"><input placeholder="https://…" inputmode="url" aria-label="Link"><input placeholder="Naam (optioneel)" aria-label="Naam"><button type="submit">+</button></form>
          </section>

          <section class="pl-card wide2">
            <h3><span>📝</span> Notities</h3>
            <textarea class="pl-memo" data-field="memo" placeholder="Afspraken, gedachten, contactpersonen…" spellcheck="true" lang="nl">${esc(project.memo)}</textarea>
          </section>

          <section class="pl-card" data-linked-posts>${linkedPostsHtml(project)}</section>
        </div>

        <div class="pl-footer">
          <button type="button" class="danger" data-delete-project>Project verwijderen</button>
        </div>
      </div>`;
  }

  function taskHtml(t, lane) {
    const open = expandedTasks.has(t.id);
    return `
      <div class="pl-task ${open ? "open" : ""}" draggable="${open ? "false" : "true"}" data-task="${t.id}">
        <div class="pl-task-head">
          <button type="button" class="pl-task-toggle" data-expand-task="${t.id}" aria-expanded="${open}" aria-label="${open ? "Inklappen" : "Uitklappen"}">${open ? "▾" : "▸"}</button>
          <span data-expand-task="${t.id}">${esc(t.text)}${!open && t.body.trim() ? `<small class="pl-task-has">📝</small>` : ""}</span>
          <div class="pl-task-actions">
            ${lane.id !== "todo" ? `<button type="button" data-move-task="${t.id}" data-dir="-1" aria-label="Terug">←</button>` : ""}
            ${lane.id !== "done" ? `<button type="button" data-move-task="${t.id}" data-dir="1" aria-label="Verder">→</button>` : ""}
            <button type="button" data-remove="tasks" data-id="${t.id}" aria-label="Verwijder taak">×</button>
          </div>
        </div>
        ${!open && t.body.trim() ? `<div class="pl-task-preview" data-expand-task="${t.id}">${esc(excerpt(t.body, 90))}</div>` : ""}
        ${open ? `
          <div class="pl-task-body">
            <input data-list="tasks" data-id="${t.id}" data-key="text" value="${esc(t.text)}" aria-label="Taak" spellcheck="true" lang="nl">
            <textarea data-list="tasks" data-id="${t.id}" data-key="body" placeholder="Omschrijving, afspraken, links…" spellcheck="true" lang="nl">${esc(t.body)}</textarea>
          </div>` : ""}
      </div>`;
  }

  function branchRowHtml(b) {
    const sub = countDescendants(b);
    return `
      <div class="pl-branch-row">
        <button type="button" class="pl-branch-open" data-open-branch="${b.id}">
          <b>${esc(b.text || "Naamloze tak")}</b>
          ${b.body.trim() ? `<small>${esc(excerpt(b.body, 90))}</small>` : `<small class="pl-faint">Nog geen informatie</small>`}
          ${b.children.length ? `<span class="pl-branch-kids">${b.children.slice(0, 4).map(c => `<i>${esc(c.text)}</i>`).join("")}${b.children.length > 4 ? `<i>+${b.children.length - 4}</i>` : ""}</span>` : ""}
        </button>
        ${sub ? `<span class="pl-count" title="Subtakken">${sub}</span>` : ""}
        <button type="button" class="pl-x" data-remove-branch="${b.id}" aria-label="Verwijder ${esc(b.text)}">×</button>
      </div>`;
  }

  // ---------- takpagina ----------
  function outlineHtml(branches, depth = 0) {
    return `<ul class="pl-outline depth-${Math.min(depth, 4)}">${branches.map(b => `
      <li>
        <div class="pl-outline-item">
          <button type="button" data-open-branch="${b.id}">${esc(b.text || "Naamloze tak")}</button>
          ${b.body.trim() ? `<p>${esc(b.body)}</p>` : `<p class="pl-faint">Nog geen informatie</p>`}
        </div>
        ${b.children.length ? outlineHtml(b.children, depth + 1) : ""}
      </li>`).join("")}</ul>`;
  }

  function renderBranch() {
    const project = current();
    const path = findBranchPath(project.branches, branchId);
    const branch = path[path.length - 1];
    const total = countDescendants(branch);
    root.innerHTML = `
      <div class="pl-workspace pl-branch-page" style="--c:${project.color};--soft:${tint(project.color, .1)};--mid:${tint(project.color, .22)}">
        <div class="pl-crumbs">
          <button type="button" data-up>← Terug</button>
          <button type="button" class="pl-crumb" data-back>Mindmap</button><span>/</span>
          <button type="button" class="pl-crumb" data-open-branch="">${esc(project.icon)} ${esc(project.name)}</button>
          ${path.map((b, i) => `<span>/</span>${i === path.length - 1 ? `<b>${esc(b.text || "Naamloze tak")}</b>` : `<button type="button" class="pl-crumb" data-open-branch="${b.id}">${esc(b.text || "Naamloze tak")}</button>`}`).join("")}
          <span class="pl-save" data-save-state>Alles opgeslagen</span>
        </div>

        <header class="pl-hero pl-branch-hero">
          <div class="pl-level">Tak · niveau ${path.length}</div>
          <input class="pl-hero-name" data-branch-field="text" value="${esc(branch.text)}" placeholder="Naam van de tak" aria-label="Naam van de tak" spellcheck="true" lang="nl">
          <div class="pl-branch-stats"><span>🌿 ${branch.children.length} subtakken</span>${total > branch.children.length ? `<span>${total} in totaal</span>` : ""}</div>
        </header>

        <div class="pl-tree">
          <div class="pl-tree-root">${esc(branch.text || "Naamloze tak")}</div>
          ${branch.children.length ? `<div class="pl-tree-kids">${branch.children.map(c => `
            <button type="button" class="pl-tree-kid" data-open-branch="${c.id}">
              <b>${esc(c.text || "Naamloze tak")}</b>
              ${c.body.trim() ? `<small>${esc(excerpt(c.body, 120))}</small>` : `<small class="pl-faint">Nog leeg</small>`}
              ${c.children.length ? `<span class="pl-branch-kids">${c.children.slice(0, 5).map(g => `<i>${esc(g.text)}</i>`).join("")}${c.children.length > 5 ? `<i>+${c.children.length - 5}</i>` : ""}</span>` : ""}
            </button>`).join("")}</div>` : ""}
          <form class="pl-add pl-tree-add" data-add="subbranch"><input placeholder="Nieuwe subtak" spellcheck="true" lang="nl"><button type="submit">+</button></form>
        </div>

        <section class="pl-card pl-info">
          <h3><span>📝</span> Informatie</h3>
          <textarea data-branch-field="body" placeholder="Vul hier alles in over ${esc(branch.text || "deze tak")}: wie, wat, waarom, voorbeelden, afspraken…" spellcheck="true" lang="nl">${esc(branch.body)}</textarea>
        </section>

        ${total ? `
        <section class="pl-card pl-overview">
          <h3><span>🗂️</span> Alles onder "${esc(branch.text || "deze tak")}"</h3>
          <p class="pl-muted">Overzicht van alle subtakken en wat erin staat. Klik op een naam om die tak te openen.</p>
          ${outlineHtml(branch.children)}
        </section>` : ""}

        <div class="pl-footer">
          <button type="button" class="danger" data-delete-branch>Tak verwijderen</button>
        </div>
      </div>`;
  }

  function currentBranch() {
    const project = current();
    const path = project && branchId ? findBranchPath(project.branches, branchId) : null;
    return path ? path[path.length - 1] : null;
  }

  function removeBranch(project, id) {
    const path = findBranchPath(project.branches, id);
    if (!path) return;
    const parentList = path.length > 1 ? path[path.length - 2].children : project.branches;
    parentList.splice(parentList.findIndex(b => b.id === id), 1);
  }

  function progressBlock(pr, st) {
    return `
      <div class="pl-ring" style="background:conic-gradient(var(--c) ${pr.pct * 3.6}deg, var(--mid) 0)"><span>${pr.pct}%</span></div>
      <div><b>${pr.done} van ${pr.total}</b><small>taken klaar</small><small class="pl-status" style="--s:${st.color}">${st.label}</small></div>`;
  }

  function updateLiveBits(project) {
    if (!openId || project.id !== openId) return;
    const pr = progress(project);
    const box = root.querySelector("[data-progress]");
    if (box) box.innerHTML = progressBlock(pr, statusOf(project.status));
    const crumb = root.querySelector(".pl-crumbs b");
    if (crumb) crumb.textContent = project.name;
  }

  function safeUrl(value) {
    const url = String(value || "").trim();
    if (!url) return "#";
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
    return /^(https?:|mailto:)/i.test(withScheme) ? withScheme : "#";
  }

  function postsList() { return typeof posts !== "undefined" ? posts : []; }

  function linkedPostsHtml(project) {
    const all = postsList();
    const linked = project.postIds.map(id => all.find(p => p.id === id)).filter(Boolean);
    const options = all.filter(p => !project.postIds.includes(p.id))
      .sort((a, b) => `${b.date}`.localeCompare(`${a.date}`)).slice(0, 80);
    const labels = { idea: "Idee", draft: "Concept", ready: "Klaar", posted: "Geplaatst" };
    return `
      <h3><span>📅</span> Posts uit de kalender</h3>
      <p class="pl-muted">Optioneel: koppel posts die bij dit project horen.</p>
      <ul class="pl-posts">
        ${linked.map(p => `
          <li>
            <button type="button" data-open-post="${p.id}"><i class="dot ${p.status}"></i><span>${esc(p.title || "Zonder titel")}</span><small>${p.date ? shortDate(p.date) : ""} · ${labels[p.status] || ""}</small></button>
            <button type="button" class="pl-x" data-unlink-post="${p.id}" aria-label="Ontkoppel">×</button>
          </li>`).join("") || `<li class="pl-muted">Geen posts gekoppeld.</li>`}
      </ul>
      ${options.length ? `<select data-link-post aria-label="Koppel een post"><option value="">+ Bestaande post koppelen…</option>${options.map(p => `<option value="${p.id}">${esc(p.title || "Zonder titel")}${p.date ? ` (${shortDate(p.date)})` : ""}</option>`).join("")}</select>` : ""}`;
  }

  function renderLinkedPosts() {
    const project = current();
    const box = root && root.querySelector("[data-linked-posts]");
    if (project && box) box.innerHTML = linkedPostsHtml(project);
  }

  function onPostSaved(post) {
    if (!pendingPlanNote) return;
    const { projectId, postId } = pendingPlanNote;
    pendingPlanNote = null;
    if (post.id !== postId) return;
    const project = projects.find(p => p.id === projectId);
    if (!project || project.postIds.includes(postId)) return;
    project.postIds.push(postId);
    touch(project);
    if (openId === projectId) renderLinkedPosts();
  }
  let pendingPlanNote = null;

  // ---------- interactie ----------
  function onClick(event) {
    const t = event.target;
    const project = current();
    const q = sel => t.closest(sel);
    if (q("[data-new-project]")) { openNewProjectDialog(); return; }
    if (q("[data-quick-template]")) {
      const template = templates.find(x => x.id === q("[data-quick-template]").dataset.quickTemplate);
      createProject({ name: template.id === "leeg" ? "Nieuw project" : template.name, template, color: colors[projects.length % colors.length], icon: template.id === "leeg" ? "🚀" : template.icon });
      return;
    }
    if (q("[data-open]")) { openProject(q("[data-open]").dataset.open); return; }
    if (q("[data-open-branch][data-project]")) { const b = q("[data-open-branch]"); openProject(b.dataset.project, b.dataset.openBranch); return; }
    if (q("[data-depth]") && !openId) {
      mapDepth = Number(q("[data-depth]").dataset.depth);
      storeJson("linkedin-planning-depth-v1", mapDepth);
      mapView.fitted = false;
      renderMap();
      return;
    }
    if (q("[data-filter]") && !openId) { statusFilter = q("[data-filter]").dataset.filter; renderMap(); return; }
    if (q("[data-zoom]")) {
      const kind = q("[data-zoom]").dataset.zoom;
      if (kind === "fit") fitView(); else zoom(kind === "in" ? 1.2 : 1 / 1.2);
      return;
    }
    if (q("[data-back]")) { closeProject(); return; }
    if (!project) return;
    if (q("[data-up]")) { goUp(); return; }
    if (q("[data-open-branch]")) { branchId = q("[data-open-branch]").dataset.openBranch; render(); root.scrollTop = 0; return; }
    if (q("[data-remove-branch]")) {
      const id = q("[data-remove-branch]").dataset.removeBranch;
      const found = findBranchPath(project.branches, id);
      const branch = found && found[found.length - 1];
      if (branch && countDescendants(branch) && !confirm(`"${branch.text}" heeft subtakken. Alles verwijderen?`)) return;
      removeBranch(project, id);
      touch(project, { rerender: true });
      return;
    }
    if (q("[data-delete-branch]")) {
      const branch = currentBranch();
      if (!branch || !confirm(`Tak "${branch.text}"${branch.children.length ? " en alle subtakken" : ""} verwijderen?`)) return;
      const path = findBranchPath(project.branches, branch.id);
      removeBranch(project, branch.id);
      branchId = path.length > 1 ? path[path.length - 2].id : "";
      touch(project, { rerender: true });
      return;
    }
    if (q("[data-expand-task]")) {
      const id = q("[data-expand-task]").dataset.expandTask;
      if (expandedTasks.has(id)) expandedTasks.delete(id); else expandedTasks.add(id);
      render();
      if (expandedTasks.has(id)) root.querySelector(`[data-task="${id}"] textarea`)?.focus();
      return;
    }
    if (q("[data-status]")) { project.status = q("[data-status]").dataset.status; root.querySelectorAll("[data-status]").forEach(b => b.classList.toggle("on", b.dataset.status === project.status)); touch(project); return; }
    if (q("[data-set-color]")) { project.color = q("[data-set-color]").dataset.setColor; touch(project, { rerender: true }); return; }
    if (q("[data-cycle-icon]")) { project.icon = icons[(icons.indexOf(project.icon) + 1) % icons.length]; q("[data-cycle-icon]").textContent = project.icon; touch(project); return; }
    if (q("[data-remove]")) {
      const btn = q("[data-remove]");
      project[btn.dataset.remove] = project[btn.dataset.remove].filter(item => item.id !== btn.dataset.id);
      touch(project, { rerender: true });
      return;
    }
    if (q("[data-toggle-milestone]")) {
      const m = project.milestones.find(x => x.id === q("[data-toggle-milestone]").dataset.toggleMilestone);
      if (m) { m.done = !m.done; touch(project, { rerender: true }); }
      return;
    }
    if (q("[data-move-task]")) {
      const btn = q("[data-move-task]");
      const task = project.tasks.find(x => x.id === btn.dataset.moveTask);
      const index = lanes.findIndex(l => l.id === task.state) + Number(btn.dataset.dir);
      if (task && lanes[index]) { task.state = lanes[index].id; touch(project, { rerender: true }); }
      return;
    }
    if (q("[data-add-note]")) {
      project.notes.push({ id: uid(), text: "", color: noteColors[project.notes.length % noteColors.length] });
      touch(project, { rerender: true });
      const areas = root.querySelectorAll(".pl-note textarea");
      areas[areas.length - 1]?.focus();
      return;
    }
    if (q("[data-note-color]")) {
      const note = project.notes.find(n => n.id === q("[data-note-color]").dataset.noteColor);
      if (note) { note.color = noteColors[(noteColors.indexOf(note.color) + 1) % noteColors.length]; q(".pl-note").style.background = note.color; touch(project); }
      return;
    }
    if (q("[data-plan-note]")) {
      const note = project.notes.find(n => n.id === q("[data-plan-note]").dataset.planNote);
      if (!note || typeof openEditor !== "function") return;
      const postId = uid();
      pendingPlanNote = { projectId: project.id, postId };
      const firstLine = note.text.split("\n").find(line => line.trim()) || project.name;
      openEditor({ id: postId, title: firstLine.slice(0, 80), text: note.text, notes: `Project: ${project.name}`, status: "idea", date: typeof toDateInput === "function" ? toDateInput(new Date()) : "" });
      document.getElementById("deleteBtn").style.visibility = "hidden";
      return;
    }
    if (q("[data-open-post]")) {
      const post = postsList().find(p => p.id === q("[data-open-post]").dataset.openPost);
      if (post && typeof openEditor === "function") openEditor(post);
      return;
    }
    if (q("[data-unlink-post]")) {
      project.postIds = project.postIds.filter(id => id !== q("[data-unlink-post]").dataset.unlinkPost);
      touch(project);
      renderLinkedPosts();
      return;
    }
    if (q("[data-delete-project]")) {
      if (!confirm(`Project "${project.name}" verwijderen? Dit kan niet ongedaan worden gemaakt.`)) return;
      deleteProject(project.id);
    }
  }

  async function deleteProject(id) {
    clearTimeout(saveTimers.get(id));
    saveTimers.delete(id);
    projects = projects.filter(p => p.id !== id);
    deletedIds.add(id);
    persistLocal();
    openId = "";
    render();
    await (writeQueue.get(id) || Promise.resolve());
    await removeRemote(id);
  }

  function onInput(event) {
    const project = current();
    if (!project) return;
    const t = event.target;
    if (t.dataset.branchField) {
      const branch = currentBranch();
      if (branch) {
        branch[t.dataset.branchField] = t.value;
        if (t.dataset.branchField === "text") {
          const crumb = root.querySelector(".pl-crumbs b"); if (crumb) crumb.textContent = t.value || "Naamloze tak";
          const rootPill = root.querySelector(".pl-tree-root"); if (rootPill) rootPill.textContent = t.value || "Naamloze tak";
        }
        touch(project);
      }
      return;
    }
    if (t.dataset.field) {
      project[t.dataset.field] = t.value;
      touch(project);
      return;
    }
    if (t.dataset.list) {
      const item = project[t.dataset.list].find(x => x.id === t.dataset.id);
      if (item) { item[t.dataset.key] = t.value; touch(project); }
    }
  }

  function onChange(event) {
    const t = event.target;
    const project = current();
    if (!project) return;
    if (t.matches("[data-link-post]") && t.value) {
      project.postIds.push(t.value);
      touch(project);
      renderLinkedPosts();
      return;
    }
    // Datums: na wijzigen de tijdlijn opnieuw sorteren.
    if (t.type === "date" && t.dataset.list === "milestones") render();
    if (t.matches(".pl-hero-name") && !t.value.trim()) { project.name = "Naamloos project"; t.value = project.name; touch(project); }
  }

  function onKeydown(event) {
    const node = event.target.closest("[data-node]");
    if (node && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openProject(node.dataset.node); return; }
    if (event.key === "Enter" && event.target.closest("form.pl-add")) {
      event.preventDefault();
      submitAdd(event.target.closest("form.pl-add"));
    }
  }

  document.addEventListener("submit", event => {
    const form = event.target.closest && event.target.closest("form.pl-add");
    if (!form || !root || !root.contains(form)) return;
    event.preventDefault();
    submitAdd(form);
  });

  function submitAdd(form) {
    const project = current();
    if (!project) return;
    const inputs = form.querySelectorAll("input");
    const value = inputs[0].value.trim();
    if (!value) { inputs[0].focus(); return; }
    const kind = form.dataset.add;
    if (kind === "branches") project.branches.push(normalizeBranch({ text: value }));
    if (kind === "subbranch") { const branch = currentBranch(); if (branch) branch.children.push(normalizeBranch({ text: value })); }
    if (kind === "tasks") project.tasks.push({ id: uid(), text: value, body: "", state: "todo" });
    if (kind === "milestones") project.milestones.push({ id: uid(), text: value, date: validDate(inputs[1].value), done: false });
    if (kind === "links") project.links.push({ id: uid(), url: value, label: inputs[1].value.trim() });
    touch(project, { rerender: true });
    root.querySelector(`form.pl-add[data-add="${kind}"] input`)?.focus();
  }

  function onDragStart(event) {
    const task = event.target.closest("[data-task]");
    if (!task) return;
    taskDragId = task.dataset.task;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", taskDragId);
  }
  function onDragOver(event) {
    const lane = event.target.closest("[data-lane]");
    if (!lane || !taskDragId) return;
    event.preventDefault();
    root.querySelectorAll(".pl-lane.drop").forEach(el => { if (el !== lane) el.classList.remove("drop"); });
    lane.classList.add("drop");
  }
  function onDrop(event) {
    const lane = event.target.closest("[data-lane]");
    const project = current();
    if (!lane || !taskDragId || !project) return;
    event.preventDefault();
    const task = project.tasks.find(t => t.id === taskDragId);
    taskDragId = "";
    if (task && task.state !== lane.dataset.lane) { task.state = lane.dataset.lane; touch(project, { rerender: true }); }
    else render();
  }

  return {
    rowType, init, show, hide, refresh, ingestRows, onRemoteReady, onPostSaved, hasDeepLink, flushPending, openBranch: (projectId, id) => openProject(projectId, id),
    // Voor tests en debugging.
    get projects() { return projects; }, createProject, openProject, closeProject, templates, render
  };
})();
