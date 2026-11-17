// Artemis Biolabs — Kusminski/Scherer portal interactivity.
// Hash router across Projects / Data / Scope, a real client-side gene-table
// explorer (search + sort over data loaded from JSON), a figure gallery +
// lightbox, and the two dodecahedron canvas instances. Pure vanilla JS.
(function () {
  "use strict";

  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------------------------- *
   * Formatting helpers (typographic rules from the design spec)
   * ---------------------------------------------------------------- */
  function escapeHtml(s) {
    if (s === null || s === undefined) return "";
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtInt(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return "—";
    return Number(n).toLocaleString("en-US");
  }
  function fmtNum(x, dec) {
    if (x === null || x === undefined || Number.isNaN(x)) return "—";
    return Number(x).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function fmtFC(x) {
    if (x === null || x === undefined || Number.isNaN(x)) return "—";
    var n = Number(x);
    var out = Math.abs(n).toFixed(2);
    return n < 0 ? "−" + out : "+" + out;
  }
  function fmtPadjText(p) {
    if (p === null || p === undefined || p === "" || Number.isNaN(Number(p))) return "—";
    var n = Number(p);
    if (n === 0) return "0";
    if (Math.abs(n) >= 0.001) {
      var fixed = n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
      return fixed;
    }
    var exp = Math.floor(Math.log10(Math.abs(n)));
    var mant = n / Math.pow(10, exp);
    mant = Math.round(mant * 10) / 10;
    if (Math.abs(mant) >= 10) { mant = mant / 10; exp += 1; }
    var expStr = (exp < 0 ? "-" : "+") + String(Math.abs(exp)).padStart(2, "0");
    return mant.toFixed(1) + "e" + expStr;
  }
  function padjCellHtml(p) {
    if (p === null || p === undefined) return '<span class="null-cell" aria-label="not available">—</span>';
    var n = Number(p);
    var txt = fmtPadjText(n);
    if (Math.abs(n) < 0.05) return '<span class="padj-sig">' + txt + "</span>";
    return '<span class="padj-ns">' + txt + '<span class="ns-tag">ns</span></span>';
  }

  /* ---------------------------------------------------------------- *
   * Dodecahedron mounts
   * ---------------------------------------------------------------- */
  var heroDodeca = null, glyphDodeca = null, scopeMarkDrawn = false;

  function mountHero() {
    var c = document.getElementById("hero-dodeca");
    if (!c || heroDodeca) return;
    heroDodeca = window.ArtemisDodeca.mount(c, { mode: "hero", reducedMotion: reducedMotion });
  }
  function unmountHero() {
    if (heroDodeca) { heroDodeca.unmount(); heroDodeca = null; }
  }
  function mountGlyph() {
    var c = document.getElementById("glyph-dodeca");
    if (!c || glyphDodeca) return;
    glyphDodeca = window.ArtemisDodeca.mount(c, { mode: "glyph", reducedMotion: reducedMotion });
    var brand = document.getElementById("brand-btn");
    brand.addEventListener("mouseenter", function () { glyphDodeca.hoverBrighten(true); });
    brand.addEventListener("mouseleave", function () { glyphDodeca.hoverBrighten(false); });
  }
  function drawScopeStaticMark() {
    if (scopeMarkDrawn) return;
    var c = document.getElementById("scope-mark-static");
    if (!c) return;
    window.ArtemisDodeca.mount(c, { mode: "glyph", reducedMotion: true });
    scopeMarkDrawn = true;
  }

  /* ---------------------------------------------------------------- *
   * Welcome <-> workspace
   * ---------------------------------------------------------------- */
  var welcomeEl = document.getElementById("welcome");
  var appEl = document.getElementById("app");
  var mainEl = document.getElementById("main");

  function enterWorkspace(route) {
    welcomeEl.classList.add("leaving");
    setTimeout(function () {
      welcomeEl.setAttribute("hidden", "");
      welcomeEl.classList.remove("leaving");
      unmountHero();
    }, 260);
    appEl.removeAttribute("hidden");
    appEl.style.opacity = "0";
    appEl.style.transform = "translateY(8px)";
    requestAnimationFrame(function () {
      appEl.style.transition = "opacity 320ms var(--e-out), transform 320ms var(--e-out)";
      appEl.style.opacity = "1";
      appEl.style.transform = "translateY(0)";
    });
    mountGlyph();
    navigate(route || "#/projects", true);
  }

  function returnToWelcome() {
    appEl.setAttribute("hidden", "");
    welcomeEl.removeAttribute("hidden");
    welcomeEl.style.animation = "none";
    welcomeEl.classList.add("returning");
    document.title = "Welcome — Kusminski & Scherer Results Portal";
    mountHero();
    history.pushState(null, "", location.pathname + location.search);
    setTimeout(function () { welcomeEl.classList.remove("returning"); }, 200);
  }

  document.getElementById("enter-workspace").addEventListener("click", function () {
    enterWorkspace("#/projects");
  });
  document.getElementById("brand-btn").addEventListener("click", function () {
    if (glyphDodeca) glyphDodeca.settle();
    closeSidebarDrawer();
    returnToWelcome();
  });

  /* ---------------------------------------------------------------- *
   * Status announcer
   * ---------------------------------------------------------------- */
  var announcer = document.getElementById("status-announcer");
  function announce(msg) { announcer.textContent = msg; }

  /* ---------------------------------------------------------------- *
   * Sidebar: active states, sub-items, rail, mobile drawer
   * ---------------------------------------------------------------- */
  var navTabs = Array.prototype.slice.call(document.querySelectorAll(".nav-tab"));
  var navRail = document.getElementById("nav-rail");
  var subGroups = { projects: document.getElementById("sub-projects"), data: document.getElementById("sub-data") };

  function setActiveSection(section) {
    navTabs.forEach(function (t) {
      var isActive = t.dataset.section === section;
      t.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    Object.keys(subGroups).forEach(function (k) {
      subGroups[k].hidden = k !== section;
    });
    var activeTab = navTabs.find(function (t) { return t.dataset.section === section; });
    if (activeTab) {
      var top = activeTab.offsetTop + (activeTab.offsetHeight - 20) / 2;
      navRail.style.transform = "translateY(" + top + "px)";
      navRail.style.top = "0px";
    }
    document.querySelectorAll(".mobile-segctl button").forEach(function (b) {
      var r = b.getAttribute("data-route");
      var match = (section === "projects" && r.indexOf("projects") >= 0) ||
        (section === "data" && r.indexOf("data") >= 0) ||
        (section === "scope" && r.indexOf("scope") >= 0);
      b.setAttribute("aria-selected", match ? "true" : "false");
    });
  }

  function setActiveSub(section, subId) {
    var group = subGroups[section];
    if (!group) return;
    group.querySelectorAll(".sub-item[data-sub]").forEach(function (el) {
      el.setAttribute("aria-current", el.dataset.sub === subId ? "true" : "false");
    });
  }

  // mobile drawer
  var sidebar = document.getElementById("sidebar");
  var scrim = document.getElementById("sidebar-scrim");
  var hamburger = document.getElementById("hamburger");
  function openSidebarDrawer() {
    sidebar.classList.add("is-open");
    scrim.classList.add("is-open");
    hamburger.setAttribute("aria-expanded", "true");
    document.addEventListener("keydown", onDrawerKeydown);
  }
  function closeSidebarDrawer() {
    sidebar.classList.remove("is-open");
    scrim.classList.remove("is-open");
    hamburger.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", onDrawerKeydown);
  }
  function onDrawerKeydown(e) { if (e.key === "Escape") closeSidebarDrawer(); }
  hamburger.addEventListener("click", function () {
    if (sidebar.classList.contains("is-open")) closeSidebarDrawer(); else openSidebarDrawer();
  });
  scrim.addEventListener("click", closeSidebarDrawer);

  function navigateFromClick(e) {
    var el = e.target.closest("[data-route]");
    if (!el || el.getAttribute("aria-disabled") === "true") return;
    e.preventDefault();
    navigate(el.getAttribute("data-route"));
    closeSidebarDrawer();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-route], button[data-route]");
    if (a) navigateFromClick(e);
  });

  /* ---------------------------------------------------------------- *
   * Router
   * ---------------------------------------------------------------- */
  var panels = {
    projects: document.getElementById("panel-projects"),
    data: document.getElementById("panel-data"),
    scope: document.getElementById("panel-scope")
  };
  var scrollMemory = new Map();

  function switchPanel(section) {
    var current = Object.keys(panels).find(function (k) { return !panels[k].hidden; });
    if (current === section) return;
    appEl.classList.add("is-switching");
    if (current) {
      scrollMemory.set(current, mainEl.scrollTop);
      panels[current].classList.add("panel-fade-out");
      setTimeout(function () {
        panels[current].hidden = true;
        panels[current].classList.remove("panel-fade-out");
      }, 120);
    }
    setTimeout(function () {
      panels[section].hidden = false;
      panels[section].classList.add("panel-fade-in");
      mainEl.scrollTop = scrollMemory.get(section) || 0;
      setTimeout(function () {
        panels[section].classList.remove("panel-fade-in");
        appEl.classList.remove("is-switching");
      }, 200);
    }, current ? 70 : 0);
  }

  var breadcrumbEl = document.getElementById("breadcrumb");
  function setBreadcrumb(parts) {
    breadcrumbEl.innerHTML = parts.map(function (p, i) {
      var isLast = i === parts.length - 1;
      return (i > 0 ? '<span class="sep">/</span>' : "") + '<span' + (isLast ? ' class="current"' : "") + ">" + escapeHtml(p) + "</span>";
    }).join("");
  }

  var topbarRight = document.getElementById("topbar-right");
  var confidentialChipHtml = topbarRight.innerHTML;
  function setTopbarRightExtras(html) {
    topbarRight.innerHTML = (html || "") + confidentialChipHtml;
  }

  function parseRoute(hash) {
    var h = (hash || "#/projects").replace(/^#\/?/, "");
    return h.split("/").filter(Boolean);
  }

  function navigate(hash, replace) {
    if (!/^#\//.test(hash)) hash = "#/" + hash.replace(/^#?\/?/, "");
    if (replace) history.replaceState(null, "", hash);
    else if (location.hash !== hash) history.pushState(null, "", hash);
    render(hash);
  }

  window.addEventListener("popstate", function () { render(location.hash); });
  // Plain <a href="#/..."> elements (sidebar primary nav, the welcome
  // layer's "go straight to the gene tables" link) change location.hash
  // natively rather than through our pushState-based navigate(), so pick
  // those up here too.
  window.addEventListener("hashchange", function () { render(location.hash); });

  function render(hash) {
    var parts = parseRoute(hash);
    var section = parts[0] || "projects";

    if (appEl.hasAttribute("hidden")) {
      // boot directly into the workspace for a deep link
      appEl.removeAttribute("hidden");
      welcomeEl.setAttribute("hidden", "");
      mountGlyph();
    }

    if (section === "projects") renderProjects(parts);
    else if (section === "data") renderData(parts);
    else if (section === "scope") renderScope(parts);
    else { navigate("#/projects", true); return; }

    setActiveSection(section);
  }

  /* ---------------------------------------------------------------- *
   * PROJECTS
   * ---------------------------------------------------------------- */
  var listView = document.getElementById("projects-list-view");
  var project1View = document.getElementById("project1-view");
  var p1Subtabs = { overview: document.getElementById("p1-overview"), methods: document.getElementById("p1-methods"), findings: document.getElementById("p1-findings"), caveats: document.getElementById("p1-caveats") };

  function renderProjects(parts) {
    switchPanel("projects");
    var sub = parts[1];
    if (!sub) {
      listView.hidden = false;
      project1View.hidden = true;
      setBreadcrumb(["Projects"]);
      setActiveSub("projects", null);
      document.title = "Projects — Kusminski & Scherer Results Portal";
      setTopbarRightExtras("");
      announce("Projects workspace.");
      return;
    }
    listView.hidden = true;
    project1View.hidden = false;
    var validSub = p1Subtabs[sub] ? sub : "overview";
    Object.keys(p1Subtabs).forEach(function (k) { p1Subtabs[k].hidden = k !== validSub; });
    document.querySelectorAll("#project1-subtabs button").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-route") === "#/projects/" + validSub ? "true" : "false");
    });
    setActiveSub("projects", validSub);
    var label = validSub.charAt(0).toUpperCase() + validSub.slice(1);
    setBreadcrumb(["Project 1", label]);
    document.title = "Project 1 — " + label + " — Kusminski & Scherer Results Portal";
    setTopbarRightExtras("");
    announce("Project 1, " + label + ".");
    if (validSub === "methods") renderModelSummary();
    if (validSub === "findings") { renderConcordance(); renderEnergyPathways(); }
  }

  document.getElementById("project1-card").addEventListener("click", function () { navigate("#/projects/overview"); });
  document.getElementById("project1-card").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate("#/projects/overview"); }
  });

  /* mini tables: model summary, concordance, energy pathways */
  var mountedMini = {};
  function renderModelSummary() {
    if (mountedMini.model) return;
    mountedMini.model = true;
    var rows = window.EMBEDDED_DATA.deSummary;
    var label = {
      "C1_GIPRveh_vs_WTveh": "C1 — GIPR-Adip vs WT, vehicle",
      "C2_WTrosi_vs_WTveh": "C2 — Rosi vs vehicle, WT",
      "C3_GIPRrosi_vs_GIPRveh": "C3 — Rosi vs vehicle, GIPR-Adip",
      "C4_GIPRrosi_vs_WTrosi": "C4 — GIPR-Adip vs WT, rosiglitazone",
      "INT_genotype_x_Rosi": "Interaction — genotype × rosiglitazone"
    };
    var head = '<tr><th rowspan="2">Contrast</th><th colspan="3">Primary M0</th><th>M1 muscle term</th><th>M2 composition-adj.</th><th>M3 voom/QW</th></tr>' +
      '<tr><th>padj&lt;0.05</th><th>Up</th><th>Down</th><th>padj&lt;0.05</th><th>padj&lt;0.05</th><th>padj&lt;0.05</th></tr>';
    var body = rows.map(function (r) {
      return "<tr><td>" + escapeHtml(label[r.contrast] || r.contrast) + "</td>" +
        '<td class="num">' + fmtInt(r.M0_primary_padj05) + "</td>" +
        '<td class="num">' + fmtInt(r.M0_up) + "</td>" +
        '<td class="num">' + fmtInt(r.M0_down) + "</td>" +
        '<td class="num">' + (r.M1_muscleTerm_padj05 != null ? fmtInt(r.M1_muscleTerm_padj05) : "—") + "</td>" +
        '<td class="num">' + (r.M2_compAdj_padj05 != null ? fmtInt(r.M2_compAdj_padj05) : "—") + "</td>" +
        '<td class="num">' + (r.M3_voomQW_padj05 != null ? fmtInt(r.M3_voomQW_padj05) : "—") + "</td></tr>";
    }).join("");
    document.getElementById("mount-model-summary").innerHTML =
      '<div class="table-scroll"><table class="datatable"><caption style="text-align:left;padding:10px 12px;font-size:12.5px;color:var(--ink-500)">Differential-expression gene counts, primary model vs. sensitivity refits.</caption><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" +
      '<p class="foot-note" style="margin-top:8px">M0 (~0 + group) is primary; every count quoted in Findings comes from it.</p>';
  }

  function renderConcordance() {
    if (mountedMini.concordance) return;
    mountedMini.concordance = true;
    var rows = window.EMBEDDED_DATA.concordance;
    var body = rows.map(function (r) {
      var v = r.value;
      var disp = typeof v === "number" ? (Number.isInteger(v) ? fmtInt(v) : fmtNum(v, 3)) : escapeHtml(v);
      return "<tr><td>" + escapeHtml(r.metric) + '</td><td class="num">' + disp + "</td></tr>";
    }).join("");
    document.getElementById("mount-concordance").innerHTML =
      '<table class="mini"><caption>Baseline genotype signature (C1) vs. published GIPR-Adip dataset (<a class="linklike" href="https://pubmed.ncbi.nlm.nih.gov/39642881/" target="_blank" rel="noopener noreferrer">PMID 39642881</a>)</caption><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>' + body + "</tbody></table>";
  }

  function renderEnergyPathways() {
    if (mountedMini.energy) return;
    mountedMini.energy = true;
    var rows = window.EMBEDDED_DATA.energyPathways;
    var blocks = [];
    rows.forEach(function (r) { if (blocks.indexOf(r.block) === -1) blocks.push(r.block); });
    var head = "<tr><th>Gene</th><th>C1</th><th>C1 padj</th><th>C2</th><th>C2 padj</th><th>C3</th><th>C3 padj</th><th>INT</th><th>INT padj</th></tr>";
    var body = blocks.map(function (block) {
      var groupRows = rows.filter(function (r) { return r.block === block; });
      var groupHead = '<tr><th colspan="9" style="background:var(--surface-sunken);color:var(--ink-500)">' + escapeHtml(block) + "</th></tr>";
      var trs = groupRows.map(function (r) {
        var dimmed = r.tested === false ? ' style="opacity:.6"' : "";
        return "<tr" + dimmed + "><td><strong>" + escapeHtml(r.gene) + "</strong>" + (r.tested === false ? ' <span class="ns-tag">not tested</span>' : "") + "</td>" +
          '<td class="num">' + fmtFC(r.C1) + '</td><td class="num">' + padjCellHtml(r.C1_padj) + "</td>" +
          '<td class="num">' + fmtFC(r.C2) + '</td><td class="num">' + padjCellHtml(r.C2_padj) + "</td>" +
          '<td class="num">' + fmtFC(r.C3) + '</td><td class="num">' + padjCellHtml(r.C3_padj) + "</td>" +
          '<td class="num">' + fmtFC(r.INT) + '</td><td class="num">' + padjCellHtml(r.INT_padj) + "</td></tr>";
      }).join("");
      return groupHead + trs;
    }).join("");
    document.getElementById("mount-energy").innerHTML =
      '<div class="table-scroll"><table class="datatable"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" +
      '<p class="foot-note" style="margin-top:8px">46 genes across glucose uptake, glycolysis, TCA and PDH blocks. C1/C2/C3/INT columns are log2FC; rows at reduced opacity were not tested.</p>';
  }

  /* ---------------------------------------------------------------- *
   * DATA — gene table explorer
   * ---------------------------------------------------------------- */
  var COLS_TIERA = [
    { key: "rank", label: "Rank", type: "num" },
    { key: "gene", label: "Gene", type: "gene" },
    { key: "description", label: "Description", type: "desc" },
    { key: "pattern", label: "Pattern", type: "pattern" },
    { key: "secreted_uniprot", label: "Secreted", type: "bool" },
    { key: "INT_log2FC", label: "Interaction log2FC", type: "fc", bar: true },
    { key: "INT_padj", label: "Interaction padj", type: "padj" },
    { key: "RosiInGIPR_log2FC", label: "Rosi in GIPR-Adip log2FC", type: "fc", bar: true },
    { key: "RosiInGIPR_padj", label: "Rosi in GIPR-Adip padj", type: "padj" },
    { key: "RosiInWT_log2FC", label: "Rosi in WT log2FC", type: "fc", bar: true },
    { key: "RosiInWT_padj", label: "Rosi in WT padj", type: "padj" },
    { key: "ref_top_compartment", label: "Top reference compartment", type: "text" }
  ];
  function colsTop50() {
    return [
      { key: "gene", label: "Gene", type: "gene" },
      { key: "description", label: "Description", type: "desc" },
      { key: "direction", label: "Direction", type: "pattern" },
      { key: "log2FC", label: "log2FC", type: "fc", bar: true },
      { key: "CI95_low", label: "CI95 low", type: "fc" },
      { key: "CI95_high", label: "CI95 high", type: "fc" },
      { key: "padj", label: "padj", type: "padj" },
      { key: "baseMean", label: "Base mean", type: "num", dec: 1 },
      { key: "composition_class", label: "Composition class", type: "pattern" },
      { key: "robust_to_muscle_term", label: "Robust: muscle term", type: "bool" },
      { key: "robust_to_voom_weights", label: "Robust: voom/QW", type: "bool" },
      { key: "ref_top_compartment", label: "Top reference compartment", type: "text" }
    ];
  }
  var COLS_SECRETED = [
    { key: "rank", label: "Rank", type: "num" },
    { key: "gene", label: "Gene", type: "gene" },
    { key: "tier", label: "Tier", type: "text" },
    { key: "pattern", label: "Pattern", type: "pattern" },
    { key: "description", label: "Description", type: "desc" },
    { key: "hormone_cytokine_GF", label: "Hormone/cytokine/GF", type: "bool" },
    { key: "ref_top_compartment", label: "Top reference compartment", type: "text" },
    { key: "C1_log2FC", label: "C1 log2FC", type: "fc", bar: true },
    { key: "C1_padj", label: "C1 padj", type: "padj" },
    { key: "INT_log2FC", label: "Interaction log2FC", type: "fc", bar: true },
    { key: "INT_padj", label: "Interaction padj", type: "padj" },
    { key: "RosiInWT_log2FC", label: "Rosi in WT log2FC", type: "fc", bar: true },
    { key: "RosiInWT_padj", label: "Rosi in WT padj", type: "padj" },
    { key: "RosiInGIPR_log2FC", label: "Rosi in GIPR-Adip log2FC", type: "fc", bar: true },
    { key: "RosiInGIPR_padj", label: "Rosi in GIPR-Adip padj", type: "padj" },
    { key: "GIPRvsWT_onRosi_log2FC", label: "GIPR vs WT on Rosi log2FC", type: "fc", bar: true },
    { key: "GIPRvsWT_onRosi_padj", label: "GIPR vs WT on Rosi padj", type: "padj" }
  ];
  var COLS_PERPOOL = [
    { key: "sample", label: "Sample", type: "gene" },
    { key: "group", label: "Group", type: "text" },
    { key: "Gipr", label: "Gipr (norm. counts)", type: "num", dec: 1 },
    { key: "Ucp1", label: "Ucp1 (norm. counts)", type: "num", dec: 2 },
    { key: "Lep", label: "Lep (norm. counts)", type: "num", dec: 0 },
    { key: "Gdf15", label: "Gdf15 (norm. counts)", type: "num", dec: 2 },
    { key: "Gipr_ratio_to_WT_mean_same_treatment", label: "Gipr ratio to WT mean (same tx)", type: "num", dec: 3 }
  ];

  var TABS = [
    { id: "tierA", label: "Tier A", count: 53, key: "tierA", columns: COLS_TIERA, searchKeys: ["gene", "description"],
      desc: "The 53 robust, GIPR-specific rosiglitazone-responsive genes — significant in the formal interaction test, showing a rosiglitazone response in GIPR-Adip fat but not WT fat, and surviving both the muscle-covariate and composition-adjusted sensitivity refits." },
    { id: "top50_c4", label: "Top C4", count: 100, key: "top50_c4", columns: colsTop50(), searchKeys: ["gene", "description"],
      desc: "The top-ranked genes from contrast C4 — GIPR-Adip versus WT, both on rosiglitazone (10,493 significant genes overall; this table lists the top 100 by effect size)." },
    { id: "top50_int", label: "Top interaction", count: 100, key: "top50_int", columns: colsTop50(), searchKeys: ["gene", "description"],
      desc: "The top-ranked genes from the formal genotype × rosiglitazone interaction test (861 significant genes overall; this table lists the top 100 by effect size)." },
    { id: "secreted", label: "Secreted", count: 137, key: "secreted", columns: COLS_SECRETED, searchKeys: ["gene", "description"],
      desc: "All 137 UniProt-annotated secreted-factor candidates surfaced across the analysis, with their baseline genotype (C1), interaction, and within-genotype rosiglitazone statistics." },
    { id: "perpool", label: "Per-pool markers", count: 12, key: "perpool", columns: COLS_PERPOOL, searchKeys: ["sample", "group"],
      desc: "Per-pool normalized expression for Gipr, Ucp1, Lep and Gdf15 across all 12 sequencing pools, plus the Gipr induction ratio used for transgene validation." }
  ];

  var explorerState = { tabId: "tierA", query: "", sortKey: null, sortDir: 1, density: "comfortable", selectedRow: null };
  var colMaxCache = {};

  function getData(tabId) {
    var tab = TABS.find(function (t) { return t.id === tabId; });
    return window.EMBEDDED_DATA[tab.key] || [];
  }
  function colMax(tabId, key) {
    var ck = tabId + "::" + key;
    if (colMaxCache[ck] !== undefined) return colMaxCache[ck];
    var rows = getData(tabId);
    var m = 0;
    rows.forEach(function (r) { var v = Math.abs(Number(r[key])); if (!Number.isNaN(v) && v > m) m = v; });
    colMaxCache[ck] = m || 1;
    return colMaxCache[ck];
  }

  function fcCellHtml(val, tabId, key, withBar) {
    if (val === null || val === undefined) return '<span class="null-cell" aria-label="not available">—</span>';
    var n = Number(val);
    var txt = fmtFC(n);
    if (!withBar) return txt;
    var max = colMax(tabId, key);
    var pct = Math.min(100, (Math.abs(n) / max) * 50);
    var fillHtml = n === 0 ? "" : (n > 0
      ? '<span class="fill up" style="width:' + pct + '%"></span>'
      : '<span class="fill down" style="width:' + pct + '%"></span>');
    return '<span class="fc-cell">' + txt + '<span class="fc-bar" aria-hidden="true"><span class="zero"></span>' + fillHtml + "</span></span>";
  }
  function boolCellHtml(val) {
    if (val === true) return '<span class="bool-dot yes"><span class="d"></span>yes</span>';
    if (val === false) return '<span class="bool-dot no"><span class="d"></span>no</span>';
    return '<span class="null-cell">—</span>';
  }
  var TEAL_PATTERNS = ["persists after composition adjustment", "Rosi effect only in GIPR"];
  function patternCellHtml(val) {
    if (!val) return '<span class="null-cell">—</span>';
    if (TEAL_PATTERNS.indexOf(val) !== -1) return '<span class="pill teal">' + escapeHtml(val) + "</span>";
    if (val === "up") return '<span class="pill up">up</span>';
    if (val === "down") return '<span class="pill down">down</span>';
    return '<span class="pill">' + escapeHtml(val) + "</span>";
  }
  function cellHtml(tab, col, row) {
    var v = row[col.key];
    switch (col.type) {
      case "gene": return '<span class="gene-cell">' + escapeHtml(v) + "</span>";
      case "desc": return v ? '<span class="desc-cell" title="' + escapeHtml(v) + '">' + escapeHtml(v) + "</span>" : '<span class="null-cell">—</span>';
      case "pattern": return patternCellHtml(v);
      case "bool": return boolCellHtml(v);
      case "fc": return fcCellHtml(v, tab.id, col.key, !!col.bar);
      case "padj": return padjCellHtml(v);
      case "num": return (v === null || v === undefined) ? '<span class="null-cell" aria-label="not available">—</span>' : '<span class="mono">' + fmtNum(v, col.dec || 0) + "</span>";
      default: return v === null || v === undefined ? '<span class="null-cell">—</span>' : escapeHtml(v);
    }
  }

  function pillsBar() {
    var el = document.getElementById("dataset-pills");
    el.innerHTML = TABS.map(function (t) {
      return '<button type="button" role="tab" data-tab="' + t.id + '" aria-selected="' + (t.id === explorerState.tabId ? "true" : "false") + '">' +
        escapeHtml(t.label) + ' <span class="n mono">· ' + t.count + "</span></button>";
    }).join("");
    el.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () { activateTab(b.getAttribute("data-tab")); });
    });
    el.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var idx = TABS.findIndex(function (t) { return t.id === explorerState.tabId; });
      idx = e.key === "ArrowRight" ? (idx + 1) % TABS.length : (idx - 1 + TABS.length) % TABS.length;
      activateTab(TABS[idx].id);
      el.querySelectorAll("button")[idx].focus();
    });
  }

  function activateTab(tabId) {
    explorerState.tabId = tabId;
    explorerState.query = "";
    explorerState.sortKey = null;
    explorerState.sortDir = 1;
    var tab = TABS.find(function (t) { return t.id === tabId; });
    document.querySelectorAll("#dataset-pills button").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-tab") === tabId ? "true" : "false");
    });
    document.getElementById("search-input").value = "";
    document.getElementById("search-input").placeholder = tabId === "perpool" ? "Search sample or group…" : "Search gene name…";
    document.getElementById("search-clear").hidden = true;
    document.getElementById("reset-sort-btn").hidden = true;
    document.getElementById("dataset-desc").textContent = tab.desc;
    // Update the URL silently (no re-render — activateTab is itself called
    // from inside render(), and routing back through navigate() here would
    // re-enter renderData() -> activateTab() recursively).
    history.replaceState(null, "", "#/data/tables/" + tabId);
    drawTable();
    announce("Data — gene tables, " + getData(tabId).length + " rows.");
    setBreadcrumb(["Data", "Gene tables", tab.label]);
    document.title = "Data — " + tab.label + " — Kusminski & Scherer Results Portal";
    var ctr = document.getElementById("topbar-copy-tsv");
    if (ctr && ctr.parentElement) {
      var counterEl = ctr.parentElement.querySelector(".row-counter");
      if (counterEl) counterEl.textContent = fmtInt(getData(tabId).length) + " rows";
    }
  }

  function filteredSortedRows() {
    var tab = TABS.find(function (t) { return t.id === explorerState.tabId; });
    var rows = getData(explorerState.tabId);
    var q = explorerState.query.trim().toLowerCase();
    var out = rows;
    if (q) {
      out = rows.filter(function (row) {
        return tab.searchKeys.some(function (k) {
          var v = row[k];
          return v !== null && v !== undefined && String(v).toLowerCase().indexOf(q) !== -1;
        });
      });
    }
    if (explorerState.sortKey) {
      var col = tab.columns.find(function (c) { return c.key === explorerState.sortKey; });
      var dir = explorerState.sortDir;
      out = out.slice().sort(function (a, b) {
        var av = a[explorerState.sortKey], bv = b[explorerState.sortKey];
        var numeric = col.type === "fc" || col.type === "num" || col.type === "bool";
        if (av === null || av === undefined) av = numeric ? -Infinity : "";
        if (bv === null || bv === undefined) bv = numeric ? -Infinity : "";
        if (col.type === "bool") return ((av ? 1 : 0) - (bv ? 1 : 0)) * dir;
        if (numeric) return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    }
    return { tab: tab, rows: out, total: rows.length };
  }

  function drawTable() {
    var mount = document.getElementById("table-mount");
    var data = filteredSortedRows();
    var tab = data.tab;

    if (data.rows.length === 0) {
      mount.innerHTML = '<div class="table-empty">' +
        '<div class="title">No rows match “' + escapeHtml(explorerState.query) + '” in ' + escapeHtml(tab.label) + " · " + tab.count + "</div>" +
        '<div class="hint">Try a different gene symbol, or search across all five tables at once.</div>' +
        '<div class="actions"><button type="button" class="btn-ghost" id="empty-clear" style="height:36px;padding:0 14px">Clear search</button>' +
        '<button type="button" class="btn-ghost" id="empty-search-all" style="height:36px;padding:0 14px">Search all 5 tables</button></div></div>';
      document.getElementById("empty-clear").addEventListener("click", function () { setQuery(""); });
      document.getElementById("empty-search-all").addEventListener("click", searchAllTables);
      updateRowCounter(0, data.total);
      return;
    }

    var thead = tab.columns.map(function (c, i) {
      var sortAttr = "none";
      if (explorerState.sortKey === c.key) sortAttr = explorerState.sortDir === 1 ? "ascending" : "descending";
      var numericLike = c.type === "num" || c.type === "fc" || c.type === "padj";
      return '<th data-key="' + c.key + '" aria-sort="' + sortAttr + '" scope="col"' + (numericLike ? ' class="num"' : "") + (i === 0 ? ' class="sticky-col"' : "") + ">" +
        '<button type="button">' + escapeHtml(c.label) +
        '<span class="arrow" aria-hidden="true">' + (explorerState.sortKey === c.key ? (explorerState.sortDir === 1 ? "▲" : "▼") : "↕") + "</span></button></th>";
    }).join("");

    var rowKeyField = tab.id === "perpool" ? "sample" : "gene";
    var tbody = data.rows.map(function (row, ri) {
      var cells = tab.columns.map(function (c, i) {
        var numericLike = c.type === "num" || c.type === "fc" || c.type === "padj";
        return "<td" + (numericLike ? ' class="num"' : "") + (i === 0 ? ' class="sticky-col"' : "") + ">" + cellHtml(tab, c, row) + "</td>";
      }).join("");
      var selected = explorerState.selectedRow === row[rowKeyField] ? " selected" : "";
      return '<tr tabindex="0" data-row="' + ri + '" class="' + selected.trim() + '">' + cells + "</tr>";
    }).join("");

    mount.innerHTML = '<div class="table-scroll"><table class="datatable' + (explorerState.density === "compact" ? " compact" : "") + '"><thead><tr>' + thead + "</tr></thead><tbody>" + tbody + "</tbody></table></div>";

    mount.querySelectorAll("thead th").forEach(function (th) {
      th.querySelector("button").addEventListener("click", function () {
        var key = th.getAttribute("data-key");
        if (explorerState.sortKey === key) explorerState.sortDir *= -1;
        else { explorerState.sortKey = key; explorerState.sortDir = -1; }
        document.getElementById("reset-sort-btn").hidden = false;
        drawTable();
      });
    });
    mount.querySelectorAll("tbody tr").forEach(function (tr) {
      function open() { openDrawer(tab, data.rows[Number(tr.getAttribute("data-row"))]); }
      tr.addEventListener("click", open);
      tr.addEventListener("keydown", function (e) { if (e.key === "Enter") open(); });
    });

    updateRowCounter(data.rows.length, data.total);
  }

  function updateRowCounter(shown, total) {
    document.getElementById("row-counter").textContent = fmtInt(shown) + " of " + fmtInt(total) + " rows";
  }

  function setQuery(q) {
    explorerState.query = q;
    document.getElementById("search-input").value = q;
    document.getElementById("search-clear").hidden = !q;
    drawTable();
  }

  document.getElementById("search-input").addEventListener("input", function (e) { setQuery(e.target.value); });
  document.getElementById("search-clear").addEventListener("click", function () { setQuery(""); document.getElementById("search-input").focus(); });
  document.getElementById("reset-sort-btn").addEventListener("click", function () {
    explorerState.sortKey = null; explorerState.sortDir = 1;
    document.getElementById("reset-sort-btn").hidden = true;
    drawTable();
  });
  document.getElementById("density-comfortable").addEventListener("click", function () { setDensity("comfortable"); });
  document.getElementById("density-compact").addEventListener("click", function () { setDensity("compact"); });
  function setDensity(d) {
    explorerState.density = d;
    try { localStorage.setItem("artemis-density", d); } catch (e) {}
    document.getElementById("density-comfortable").setAttribute("aria-pressed", d === "comfortable" ? "true" : "false");
    document.getElementById("density-compact").setAttribute("aria-pressed", d === "compact" ? "true" : "false");
    drawTable();
  }
  try { var savedDensity = localStorage.getItem("artemis-density"); if (savedDensity) setDensity(savedDensity); } catch (e) {}

  document.getElementById("copy-tsv-btn").addEventListener("click", function () {
    var data = filteredSortedRows();
    var header = data.tab.columns.map(function (c) { return c.label; }).join("\t");
    var lines = data.rows.map(function (row) {
      return data.tab.columns.map(function (c) {
        var v = row[c.key];
        if (v === null || v === undefined) return "";
        return String(v);
      }).join("\t");
    });
    var tsv = header + "\n" + lines.join("\n");
    copyToClipboard(tsv, this);
  });
  function copyToClipboard(text, btn) {
    function done() {
      if (!btn) return;
      var orig = btn.textContent;
      btn.textContent = "Copied ✓";
      setTimeout(function () { btn.textContent = orig; }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(done);
    } else {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
  }

  function searchAllTables() {
    var q = explorerState.query.trim().toLowerCase();
    var mount = document.getElementById("table-mount");
    if (!q) return;
    var hits = TABS.map(function (t) {
      var rows = getData(t.id).filter(function (row) {
        return t.searchKeys.some(function (k) { var v = row[k]; return v && String(v).toLowerCase().indexOf(q) !== -1; });
      });
      return { tab: t, n: rows.length };
    });
    mount.innerHTML = '<div class="table-empty"><div class="title">“' + escapeHtml(q) + '” across all tables</div>' +
      '<div class="chip-row" style="justify-content:center">' + hits.map(function (h) {
        return '<button type="button" class="chip" style="cursor:pointer;border:none" data-jump="' + h.tab.id + '">' + escapeHtml(h.tab.label) + ": " + h.n + "</button>";
      }).join("") + "</div></div>";
    mount.querySelectorAll("[data-jump]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-jump");
        activateTab(id);
        setQuery(q);
      });
    });
  }

  /* row detail drawer */
  var drawerEl = document.getElementById("row-drawer");
  var drawerScrim = document.getElementById("sidebar-scrim");
  var lastFocusedRow = null;
  function openDrawer(tab, row) {
    lastFocusedRow = document.activeElement;
    var keyField = tab.id === "perpool" ? "sample" : "gene";
    explorerState.selectedRow = row[keyField];
    document.getElementById("drawer-gene").textContent = row[keyField] || "";
    document.getElementById("drawer-geneid").textContent = row.gene_id || (row.description ? row.description : "");
    document.getElementById("drawer-body").innerHTML = buildDrawerGroups(row).map(function (g) {
      return '<div class="dl-group-label">' + escapeHtml(g.label) + "</div>" + g.rows.map(function (r) {
        return '<div class="dl-row"><span class="k">' + escapeHtml(r.k) + '</span><span class="v mono">' + escapeHtml(r.v) + "</span></div>";
      }).join("");
    }).join("");
    drawerEl.classList.add("is-open");
    drawerScrim.classList.add("is-open");
    document.body.style.overflow = "hidden";
    document.getElementById("drawer-close").focus();
    document.addEventListener("keydown", onDrawerEsc);
    drawTable();

    document.getElementById("drawer-copy").onclick = function () {
      var lines = buildDrawerGroups(row).flatMap(function (g) { return g.rows.map(function (r) { return r.k + "\t" + r.v; }); });
      copyToClipboard(lines.join("\n"), this);
    };
    document.getElementById("drawer-find").onclick = function () {
      var q = row[keyField];
      closeDrawer();
      var hits = TABS.map(function (t) {
        var n = getData(t.id).filter(function (r2) { return String(r2.gene || r2.sample || "").toLowerCase() === String(q).toLowerCase(); }).length;
        return t.label + ": " + n;
      });
      announce("Found " + q + " in: " + hits.join(", "));
      setQuery(q);
    };
  }
  function closeDrawer() {
    drawerEl.classList.remove("is-open");
    drawerScrim.classList.remove("is-open");
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onDrawerEsc);
    if (lastFocusedRow) lastFocusedRow.focus();
  }
  function onDrawerEsc(e) { if (e.key === "Escape") closeDrawer(); }
  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  drawerScrim.addEventListener("click", function () { if (drawerEl.classList.contains("is-open")) closeDrawer(); });

  function buildDrawerGroups(row) {
    var groups = [];
    function add(label, defs) {
      var rows = defs.filter(function (d) { return d.v !== undefined && d.v !== null && d.v !== ""; });
      if (rows.length) groups.push({ label: label, rows: rows });
    }
    if (row.INT_log2FC !== undefined) {
      add("Interaction", [
        { k: "log2FC", v: fmtFC(row.INT_log2FC) },
        { k: "95% CI", v: (row.INT_CI95_low != null && row.INT_CI95_high != null) ? (fmtFC(row.INT_CI95_low) + " … " + fmtFC(row.INT_CI95_high)) : undefined },
        { k: "padj", v: fmtPadjText(row.INT_padj) }
      ]);
    }
    if (row.RosiInWT_log2FC !== undefined) {
      add("Rosiglitazone in WT", [{ k: "log2FC", v: fmtFC(row.RosiInWT_log2FC) }, { k: "padj", v: fmtPadjText(row.RosiInWT_padj) }]);
    }
    if (row.RosiInGIPR_log2FC !== undefined) {
      add("Rosiglitazone in GIPR-Adip", [{ k: "log2FC", v: fmtFC(row.RosiInGIPR_log2FC) }, { k: "padj", v: fmtPadjText(row.RosiInGIPR_padj) }]);
    }
    if (row.C1_log2FC !== undefined) {
      add("Baseline (C1)", [{ k: "log2FC", v: fmtFC(row.C1_log2FC) }, { k: "padj", v: fmtPadjText(row.C1_padj) }]);
    }
    if (row.GIPRvsWT_onRosi_log2FC !== undefined) {
      add("GIPR vs WT on Rosi", [{ k: "log2FC", v: fmtFC(row.GIPRvsWT_onRosi_log2FC) }, { k: "padj", v: fmtPadjText(row.GIPRvsWT_onRosi_padj) }]);
    }
    if (row.log2FC !== undefined) {
      add("Contrast statistics", [
        { k: "log2FC", v: fmtFC(row.log2FC) },
        { k: "95% CI", v: (row.CI95_low != null && row.CI95_high != null) ? (fmtFC(row.CI95_low) + " … " + fmtFC(row.CI95_high)) : undefined },
        { k: "padj", v: fmtPadjText(row.padj) },
        { k: "base mean", v: row.baseMean != null ? fmtNum(row.baseMean, 1) : undefined }
      ]);
    }
    if (row.Gipr !== undefined) {
      add("Per-pool values", [
        { k: "group", v: row.group },
        { k: "Gipr", v: fmtNum(row.Gipr, 1) },
        { k: "Ucp1", v: fmtNum(row.Ucp1, 2) },
        { k: "Lep", v: fmtNum(row.Lep, 0) },
        { k: "Gdf15", v: fmtNum(row.Gdf15, 2) },
        { k: "Gipr ratio to WT mean", v: fmtNum(row.Gipr_ratio_to_WT_mean_same_treatment, 3) }
      ]);
    }
    add("Robustness & annotation", [
      { k: "pattern", v: row.pattern || row.direction || row.composition_class },
      { k: "secreted (UniProt)", v: row.secreted_uniprot !== undefined ? (row.secreted_uniprot ? "yes" : "no") : undefined },
      { k: "hormone / cytokine / GF", v: row.hormone_cytokine_GF !== undefined ? (row.hormone_cytokine_GF ? "yes" : "no") : undefined },
      { k: "robust: muscle", v: row.robust_muscle !== undefined ? (row.robust_muscle ? "yes" : "no") : (row.robust_to_muscle_term !== undefined ? (row.robust_to_muscle_term ? "yes" : "no") : undefined) },
      { k: "robust: composition/voom", v: row.robust_composition !== undefined ? (row.robust_composition ? "yes" : "no") : (row.robust_to_voom_weights !== undefined ? (row.robust_to_voom_weights ? "yes" : "no") : undefined) },
      { k: "top reference compartment", v: row.ref_top_compartment },
      { k: "tier", v: row.tier },
      { k: "rank", v: row.rank },
      { k: "gene id", v: row.gene_id },
      { k: "description", v: row.description }
    ]);
    return groups;
  }

  /* ---------------------------------------------------------------- *
   * DATA — figure gallery + lightbox
   * ---------------------------------------------------------------- */
  var REPORT_CAPTIONS = {
    Fig01_QC_PCA: "Figure 1. Genotype separates the pools on PC1, and two WT Rosi pools carry the strongest skeletal-muscle signal.",
    Fig02_pipeline: "Figure 2. Analysis workflow.",
    Fig03_volcano_C1_INT: "Figure 3. The baseline genotype contrast has 10,379 significant genes, and the interaction 861, led by Chst11, Tsku and Aldh1a1.",
    Fig04_composition: "Figure 4. GIPR-Adip fat has a lower adipocyte signal and a higher myeloid and stromal signal in both treatments.",
    Fig05_PPARg_benchmark: "Figure 5. Rosi-induced 3T3-L1 genes rise in both genotypes, whereas Rosi-repressed genes fall only in WT fat.",
    Fig06_GSEA: "Figure 6. Cell-cycle and matrix sets respond to Rosi only in GIPR-Adip fat, and the matrix signal weakens after composition adjustment.",
    Fig07_TierA_heatmap: "Figure 7. Tier A genes split into a matrix group raised in GIPR-Adip Rosi pools and a myeloid group highest in GIPR-Adip vehicle pools.",
    Fig08_candidates_baseline: "Figure 8. Gipr, Gdf15, Ucp1, Lep and Fgf21 differ mainly at baseline; Rosi raises Gdf15 significantly only in GIPR-Adip fat, and the Smpd3 Rosi response differs by genotype.",
    Fig09_KEGG_pathway_bars: "Figure 9. Rosi enriches oxidative, TCA, thermogenic and PPAR pathways in WT fat more strongly than in GIPR-Adip fat.",
    Fig10_glycolysis_TCA_PDH_heatmap: "Figure 10. GIPR-Adip fat is low on PDH and TCA genes, and Rosi raises them only in WT fat.",
    Fig11_two_calcium_modules: "Figure 11. Atp2a2 and Ryr2 separate by genotype with little pool-to-pool spread, whereas the fast-skeletal genes vary by up to 11.7 log2 units within groups.",
    Fig12_published_concordance: "Figure 12. Genes significant in both datasets agree in direction 92.6% of the time.",
    Fig13_leave_one_pool_out: "Figure 13. Rosi contrasts depend on individual pools more than genotype contrasts do.",
    Fig14_composition_robustness: "Figure 14. Reference donor choice changes few results; the marker set matters more.",
    Fig15_candidates_calcium_remodeling: "Figure 15. Ccl2, Timp1 and Atp2a1 show a genotype-dependent Rosi response, whereas Atp2a2, Ryr2 and S100g differ only at baseline.",
    Fig16_secreted_TierA: "Figure 16. Six secreted Tier A genes respond to Rosi only in GIPR-Adip fat.",
    Fig17_energy_metabolism_heatmap: "Figure 17. Rosi raises fatty-acid oxidation, lipolysis and lipogenesis genes in WT fat, and GIPR-Adip fat is low on these genes in both treatments.",
    Fig18_radar_energy_pathways: "Figure 18. WT Rosi rises on adipocyte metabolic axes, whereas GIPR-Adip fat is low on them and higher on creatine cycling.",
    Fig19_PPARg_KEGG_heatmap: "Figure 19. Some PPAR-signalling genes rise with Rosi in both genotypes, whereas others, including Ucp1 and Cpt1b, rise only in WT fat.",
    Fig20_muscle_signature: "Figure 20. Fast-skeletal genes co-vary with Myh4 across pools; cardiac-type calcium-handling genes do not.",
    Fig21_myeloid_states: "Figure 21. Smpd3 and the baseline GIPR-Adip programme are highest in lipid-associated macrophages, and Gdf15 in lipid-associated and chemokine-high macrophages.",
    Archive_01_volcano_C1: "Contrast C1 volcano, GIPR-Adip versus WT on vehicle. Not printed in the report; the C1 panel of Figure 3 is the same contrast.",
    Archive_02_volcano_C2: "Contrast C2 volcano, Rosi versus vehicle in WT fat. Not printed in the report.",
    Archive_03_volcano_C3: "Contrast C3 volcano, Rosi versus vehicle in GIPR-Adip fat. Not printed in the report.",
    Archive_04_volcano_C4: "Contrast C4 volcano, GIPR-Adip versus WT on Rosi. Not printed in the report.",
    Archive_05_volcano_INT: "Interaction volcano, the Rosi effect in GIPR-Adip fat minus that in WT fat. Not printed in the report; the interaction panel of Figure 3 is the same contrast.",
    Archive_06_volcanoes_C1_C4: "Combined volcanoes for contrasts C1 to C4. Not printed in the report.",
    Archive_07_KEGG_PPAR_signaling_mmu03320: "KEGG PPAR signalling pathway map (mmu03320) for contrasts C1, C2 and C3. Mentioned in the Figure 9 caption; not printed in the report.",
    Archive_08_KEGG_thermogenesis_mmu04714: "KEGG thermogenesis pathway map (mmu04714) for contrasts C1, C2 and C3. Mentioned in the Figure 9 caption; not printed in the report."
  };
  var FILE_NAMES = {
    Fig01_QC_PCA: "Fig01_QC_PCA.png", Fig02_pipeline: "Fig02_pipeline.png", Fig03_volcano_C1_INT: "Fig03_volcano_C1_INT.png",
    Fig04_composition: "Fig04_composition.png", Fig05_PPARg_benchmark: "Fig05_PPARg_benchmark.png", Fig06_GSEA: "Fig06_GSEA.png",
    Fig07_TierA_heatmap: "Fig07_TierA_heatmap.png", Fig08_candidates_baseline: "Fig08_candidates_baseline.png", Fig09_KEGG_pathway_bars: "Fig09_KEGG_pathway_bars.png",
    Fig10_glycolysis_TCA_PDH_heatmap: "Fig10_glycolysis_TCA_PDH_heatmap.png", Fig11_two_calcium_modules: "Fig11_two_calcium_modules.png",
    Fig12_published_concordance: "Fig12_published_concordance.png", Fig13_leave_one_pool_out: "Fig13_leave_one_pool_out.png",
    Fig14_composition_robustness: "Fig14_composition_robustness.png", Fig15_candidates_calcium_remodeling: "Fig15_candidates_calcium_remodeling.png",
    Fig16_secreted_TierA: "Fig16_secreted_TierA.png", Fig17_energy_metabolism_heatmap: "Fig17_energy_metabolism_heatmap.png",
    Fig18_radar_energy_pathways: "Fig18_radar_energy_pathways.png", Fig19_PPARg_KEGG_heatmap: "Fig19_PPARg_KEGG_heatmap.png",
    Fig20_muscle_signature: "Fig20_muscle_signature.png", Fig21_myeloid_states: "Fig21_myeloid_states.png",
    Archive_01_volcano_C1: "Archive_01_volcano_C1.png", Archive_02_volcano_C2: "Archive_02_volcano_C2.png",
    Archive_03_volcano_C3: "Archive_03_volcano_C3.png", Archive_04_volcano_C4: "Archive_04_volcano_C4.png",
    Archive_05_volcano_INT: "Archive_05_volcano_INT.png", Archive_06_volcanoes_C1_C4: "Archive_06_volcanoes_C1_C4.png",
    Archive_07_KEGG_PPAR_signaling_mmu03320: "Archive_07_KEGG_PPAR_signaling_mmu03320.png", Archive_08_KEGG_thermogenesis_mmu04714: "Archive_08_KEGG_thermogenesis_mmu04714.png"
  };
  var FIGURES = Object.keys(REPORT_CAPTIONS).map(function (id) {
    var isReport = /^Fig\d\d/.test(id);
    var num = id.match(/\d+/)[0].replace(/^0+(?=\d)/, "");
    return { id: id, file: FILE_NAMES[id], caption: REPORT_CAPTIONS[id], group: isReport ? "report" : "archive", no: isReport ? "Figure " + num : "Archive " + num };
  });

  var figState = { filter: "all", query: "" };

  function figuresFiltered() {
    var q = figState.query.trim().toLowerCase();
    return FIGURES.filter(function (f) {
      if (figState.filter !== "all" && f.group !== figState.filter) return false;
      if (q && f.caption.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  function renderFigureGrid() {
    var mount = document.getElementById("fig-grid-mount");
    var visible = figuresFiltered();
    var report = visible.filter(function (f) { return f.group === "report"; });
    var archive = visible.filter(function (f) { return f.group === "archive"; });

    function cardHtml(f, idx, flatIdx) {
      return '<figure class="fig-card" data-fig="' + f.id + '">' +
        '<button type="button" class="thumb" data-idx="' + flatIdx + '">' +
        '<div class="well"><img src="figures/' + f.file + '" alt="' + escapeHtml(f.caption) + '" loading="lazy" decoding="async" width="300" height="225"></div>' +
        '<div class="meta"><div class="fig-no mono">' + escapeHtml(f.no) + '</div><div class="fig-cap">' + escapeHtml(f.caption) + "</div></div>" +
        "</button></figure>";
    }

    var html = "";
    if (report.length) {
      html += '<div class="fig-group-label">Report figures (Fig01–Fig21)</div><div class="fig-grid">' +
        report.map(function (f) { return cardHtml(f, 0, visible.indexOf(f)); }).join("") + "</div>";
    }
    if (archive.length) {
      html += '<div class="fig-group-label">Supplementary &amp; archive (Archive_01–08)</div><div class="fig-grid">' +
        archive.map(function (f) { return cardHtml(f, 0, visible.indexOf(f)); }).join("") + "</div>";
    }
    if (!visible.length) {
      html = '<div class="table-empty"><div class="title">No figures match your filter.</div></div>';
    }
    mount.innerHTML = html;
    mount.querySelectorAll(".thumb").forEach(function (btn) {
      btn.addEventListener("click", function () { openLightbox(visible, Number(btn.getAttribute("data-idx"))); });
    });
  }

  document.getElementById("fig-filter").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-ffilter]");
    if (!b) return;
    figState.filter = b.getAttribute("data-ffilter");
    document.querySelectorAll("#fig-filter button").forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
    renderFigureGrid();
  });
  document.getElementById("fig-caption-filter").addEventListener("input", function (e) {
    figState.query = e.target.value;
    renderFigureGrid();
  });

  /* lightbox */
  var lightbox = document.getElementById("lightbox");
  var lbImg = document.getElementById("lightbox-img");
  var lbCap = document.getElementById("lightbox-cap");
  var lbCounter = document.getElementById("lightbox-counter");
  var lbFullsize = document.getElementById("lightbox-fullsize");
  var lbList = [], lbIdx = 0, lbLastFocused = null;

  function openLightbox(list, idx) {
    lbList = list; lbIdx = idx;
    lbLastFocused = document.activeElement;
    drawLightbox();
    lightbox.classList.add("is-open");
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onLightboxKey);
    document.getElementById("lightbox-close").focus();
    history.replaceState(null, "", "#/data/figures/" + lbList[lbIdx].id);
  }
  function drawLightbox() {
    var f = lbList[lbIdx];
    lbImg.src = "figures/" + f.file;
    lbImg.alt = f.caption;
    lbCap.textContent = f.caption;
    var groupTotal = lbList.filter(function (x) { return x.group === f.group; }).length;
    var groupIdx = lbList.filter(function (x) { return x.group === f.group; }).indexOf(f) + 1;
    lbCounter.textContent = (f.group === "report" ? "Figure " : "Archive ") + groupIdx + " of " + groupTotal;
    lbFullsize.href = "figures/" + f.file;
  }
  function lbStep(dir) {
    lbIdx = (lbIdx + dir + lbList.length) % lbList.length;
    drawLightbox();
    history.replaceState(null, "", "#/data/figures/" + lbList[lbIdx].id);
  }
  function closeLightbox() {
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onLightboxKey);
    if (lbLastFocused) lbLastFocused.focus();
    history.replaceState(null, "", "#/data/figures");
  }
  function onLightboxKey(e) {
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") lbStep(-1);
    else if (e.key === "ArrowRight") lbStep(1);
  }
  document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
  document.getElementById("lightbox-prev").addEventListener("click", function () { lbStep(-1); });
  document.getElementById("lightbox-next").addEventListener("click", function () { lbStep(1); });
  lightbox.addEventListener("click", function (e) { if (e.target === lightbox) closeLightbox(); });

  /* ---------------------------------------------------------------- *
   * DATA router glue
   * ---------------------------------------------------------------- */
  var dataTablesView = document.getElementById("data-tables-view");
  var dataFiguresView = document.getElementById("data-figures-view");
  var pillsBuilt = false;

  function renderData(parts) {
    switchPanel("data");
    var dsub = parts[1] || "tables";
    document.querySelectorAll("#data-subtabs button").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-dsub") === dsub ? "true" : "false");
    });
    setActiveSub("data", dsub);

    if (dsub === "figures") {
      dataTablesView.hidden = true;
      dataFiguresView.hidden = false;
      if (!FIGURES.length) {}
      renderFigureGrid();
      var figId = parts[2];
      setBreadcrumb(["Data", "Figure gallery"]);
      document.title = "Figures — Kusminski & Scherer Results Portal";
      setTopbarRightExtras('<span class="row-counter mono">29 figures · 21 report / 8 archive</span>');
      if (figId) {
        var idx = FIGURES.findIndex(function (f) { return f.id === figId; });
        if (idx !== -1) openLightbox(FIGURES, idx);
      }
      announce("Data — figure gallery, 29 figures.");
    } else {
      dataFiguresView.hidden = true;
      dataTablesView.hidden = false;
      if (!pillsBuilt) { pillsBar(); pillsBuilt = true; }
      var tabId = parts[2] || "tierA";
      if (!TABS.find(function (t) { return t.id === tabId; })) tabId = "tierA";
      if (tabId !== explorerState.tabId || !document.getElementById("table-mount").firstChild) {
        activateTab(tabId);
      }
      var tab = TABS.find(function (t) { return t.id === tabId; });
      setBreadcrumb(["Data", "Gene tables", tab.label]);
      document.title = "Data — " + tab.label + " — Kusminski & Scherer Results Portal";
      setTopbarRightExtras('<button type="button" class="btn-ghost" id="topbar-copy-tsv" style="height:32px;padding:0 10px;font-size:12px">Copy TSV</button><span class="row-counter mono">' + fmtInt(getData(tabId).length) + ' rows</span>');
      var topbarCopyBtn = document.getElementById("topbar-copy-tsv");
      if (topbarCopyBtn) topbarCopyBtn.addEventListener("click", function () { document.getElementById("copy-tsv-btn").click(); });
    }
  }

  document.getElementById("data-subtabs").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-dsub]");
    if (!b) return;
    var dsub = b.getAttribute("data-dsub");
    navigate(dsub === "figures" ? "#/data/figures" : "#/data/tables/" + explorerState.tabId);
  });

  /* ---------------------------------------------------------------- *
   * SCOPE
   * ---------------------------------------------------------------- */
  function renderScope(parts) {
    switchPanel("scope");
    drawScopeStaticMark();
    setBreadcrumb(["Scope"]);
    document.title = "Scope — Kusminski & Scherer Results Portal";
    setTopbarRightExtras("");
    setActiveSub("scope", null);
    announce("Scope, provenance and limits.");
    var anchor = parts[1];
    if (anchor) {
      var map = { proven: "sec-proven", provenance: "sec-provenance", model: "sec-model", sensitivity: "sec-sensitivity", artifacts: "sec-artifacts", confidentiality: "sec-confidentiality" };
      var id = map[anchor] || anchor;
      setTimeout(function () {
        var el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: "auto", block: "start" });
      }, 90);
    }
  }

  var tocLinks = Array.prototype.slice.call(document.querySelectorAll("#scope-toc a"));
  if ("IntersectionObserver" in window && tocLinks.length) {
    var tocObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          tocLinks.forEach(function (l) { l.classList.toggle("active", l.getAttribute("data-toc") === en.target.id); });
        }
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    ["sec-model", "sec-sensitivity", "sec-proven", "sec-provenance", "sec-artifacts", "sec-confidentiality"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) tocObserver.observe(el);
    });
  }

  /* ---------------------------------------------------------------- *
   * Topbar scroll shadow
   * ---------------------------------------------------------------- */
  var topbar = document.getElementById("topbar");
  var sentinel = document.createElement("div");
  mainEl.prepend(sentinel);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      topbar.classList.toggle("scrolled", !entries[0].isIntersecting);
    }).observe(sentinel);
  }

  /* ---------------------------------------------------------------- *
   * Boot
   * ---------------------------------------------------------------- */
  if (document.documentElement.dataset.boot === "app") {
    welcomeEl.setAttribute("hidden", "");
    appEl.removeAttribute("hidden");
    mountGlyph();
    render(location.hash || "#/projects");
  } else {
    mountHero();
    if (location.hash && /^#\//.test(location.hash)) {
      // non-deep-link hash present but boot=app wasn't set (e.g. first paint
      // raced the inline script) — still honor it without the welcome flash
      appEl.removeAttribute("hidden");
      welcomeEl.setAttribute("hidden", "");
      unmountHero();
      mountGlyph();
      render(location.hash);
    }
  }
})();
