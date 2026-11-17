// Artemis Biolabs — Kusminski/Scherer portal interactivity.
// Pure client-side: data explorer (search + sort), figure lightbox, mini
// summary tables. No network calls beyond same-origin JSON fetch, and a
// same-page embedded fallback for environments (e.g. a double-clicked
// local file) where fetch() of file:// JSON is blocked by the browser.
(function () {
  "use strict";

  /* ---------------------------------------------------------------- *
   * Small utilities
   * ---------------------------------------------------------------- */

  function escapeHtml(s) {
    if (s === null || s === undefined) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var SUP = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "" };
  function superscript(n) {
    return String(n).split("").map(function (c) { return SUP[c] !== undefined ? SUP[c] : c; }).join("");
  }

  function fmtP(p) {
    if (p === null || p === undefined || p === "" || Number.isNaN(p)) return "—";
    var n = Number(p);
    if (n === 0) return "0";
    var a = Math.abs(n);
    if (a < 0.001) {
      var s = n.toExponential(2); // "2.64e-9"
      var parts = s.split("e");
      var exp = parseInt(parts[1], 10);
      return parts[0] + "×10" + superscript(exp);
    }
    var fixed = n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
    return fixed === "" || fixed === "-" ? n.toFixed(4) : fixed;
  }

  function fmtFC(x, dec) {
    if (x === null || x === undefined || Number.isNaN(x)) return "—";
    // Guard against being used directly as a table-cell formatter, where
    // the caller also passes the full row object as a second argument.
    dec = typeof dec === "number" ? dec : 3;
    var n = Number(x);
    var out = n.toFixed(dec);
    return n > 0 ? "+" + out : out;
  }

  function fmtNum(x, dec) {
    if (x === null || x === undefined || Number.isNaN(x)) return "—";
    var n = Number(x);
    return n.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function badge(val) {
    if (val === true) return '<span class="badge-yes">yes</span>';
    if (val === false) return '<span class="badge-no">no</span>';
    return '<span class="badge-no">—</span>';
  }

  function pill(val) {
    if (!val) return "—";
    return '<span class="pattern-pill">' + escapeHtml(val) + "</span>";
  }

  /* ---------------------------------------------------------------- *
   * Data loading: try fetch(data/<file>.json); fall back to the
   * embedded copy (assets/embedded-data.js, generated from the same
   * source JSON) if fetch is unavailable — e.g. file:// in Chrome.
   * ---------------------------------------------------------------- */

  function loadDataset(file, embeddedKey) {
    return fetch("data/" + file)
      .then(function (r) {
        if (!r.ok) throw new Error("bad status " + r.status);
        return r.json();
      })
      .catch(function () {
        if (window.EMBEDDED_DATA && window.EMBEDDED_DATA[embeddedKey]) {
          return window.EMBEDDED_DATA[embeddedKey];
        }
        throw new Error("No data available for " + file);
      });
  }

  /* ---------------------------------------------------------------- *
   * Column configs per tab
   * ---------------------------------------------------------------- */

  var COLS_TIERA = [
    { key: "rank", label: "Rank", type: "num" },
    { key: "gene", label: "Gene", type: "text", format: function (v) { return "<strong>" + escapeHtml(v) + "</strong>"; } },
    { key: "description", label: "Description", type: "text", wrap: true },
    { key: "pattern", label: "Pattern", type: "text", format: pill },
    { key: "secreted_uniprot", label: "Secreted", type: "bool", format: badge },
    { key: "INT_log2FC", label: "Interaction log2FC", type: "num", format: fmtFC },
    { key: "INT_padj", label: "Interaction padj", type: "num", format: fmtP },
    { key: "RosiInGIPR_log2FC", label: "Rosi in GIPR-Adip log2FC", type: "num", format: fmtFC },
    { key: "RosiInGIPR_padj", label: "Rosi in GIPR-Adip padj", type: "num", format: fmtP },
    { key: "RosiInWT_log2FC", label: "Rosi in WT log2FC", type: "num", format: fmtFC },
    { key: "RosiInWT_padj", label: "Rosi in WT padj", type: "num", format: fmtP },
    { key: "ref_top_compartment", label: "Top reference compartment", type: "text" }
  ];

  function colsTop50() {
    return [
      { key: "gene", label: "Gene", type: "text", format: function (v) { return "<strong>" + escapeHtml(v) + "</strong>"; } },
      { key: "description", label: "Description", type: "text", wrap: true },
      { key: "direction", label: "Direction", type: "text", format: pill },
      { key: "log2FC", label: "log2FC", type: "num", format: fmtFC },
      { key: "CI95_low", label: "CI95 low", type: "num", format: fmtFC },
      { key: "CI95_high", label: "CI95 high", type: "num", format: fmtFC },
      { key: "padj", label: "padj", type: "num", format: fmtP },
      { key: "baseMean", label: "Base mean", type: "num", format: function (v) { return fmtNum(v, 1); } },
      { key: "composition_class", label: "Composition class", type: "text", wrap: true },
      { key: "robust_to_muscle_term", label: "Robust: muscle term", type: "bool", format: badge },
      { key: "robust_to_voom_weights", label: "Robust: voom/QW", type: "bool", format: badge },
      { key: "ref_top_compartment", label: "Top reference compartment", type: "text" }
    ];
  }

  var COLS_SECRETED = [
    { key: "rank", label: "Rank", type: "num" },
    { key: "gene", label: "Gene", type: "text", format: function (v) { return "<strong>" + escapeHtml(v) + "</strong>"; } },
    { key: "tier", label: "Tier", type: "text" },
    { key: "pattern", label: "Pattern", type: "text", format: pill },
    { key: "description", label: "Description", type: "text", wrap: true },
    { key: "hormone_cytokine_GF", label: "Hormone/cytokine/GF", type: "bool", format: badge },
    { key: "ref_top_compartment", label: "Top reference compartment", type: "text" },
    { key: "C1_log2FC", label: "C1 log2FC", type: "num", format: fmtFC },
    { key: "C1_padj", label: "C1 padj", type: "num", format: fmtP },
    { key: "INT_log2FC", label: "Interaction log2FC", type: "num", format: fmtFC },
    { key: "INT_padj", label: "Interaction padj", type: "num", format: fmtP },
    { key: "RosiInWT_log2FC", label: "Rosi in WT log2FC", type: "num", format: fmtFC },
    { key: "RosiInWT_padj", label: "Rosi in WT padj", type: "num", format: fmtP },
    { key: "RosiInGIPR_log2FC", label: "Rosi in GIPR-Adip log2FC", type: "num", format: fmtFC },
    { key: "RosiInGIPR_padj", label: "Rosi in GIPR-Adip padj", type: "num", format: fmtP },
    { key: "GIPRvsWT_onRosi_log2FC", label: "GIPR vs WT on Rosi log2FC", type: "num", format: fmtFC },
    { key: "GIPRvsWT_onRosi_padj", label: "GIPR vs WT on Rosi padj", type: "num", format: fmtP }
  ];

  var COLS_PERPOOL = [
    { key: "sample", label: "Sample", type: "text", format: function (v) { return "<strong>" + escapeHtml(v) + "</strong>"; } },
    { key: "group", label: "Group", type: "text" },
    { key: "Gipr", label: "Gipr (norm. counts)", type: "num", format: function (v) { return fmtNum(v, 1); } },
    { key: "Ucp1", label: "Ucp1 (norm. counts)", type: "num", format: function (v) { return fmtNum(v, 2); } },
    { key: "Lep", label: "Lep (norm. counts)", type: "num", format: function (v) { return fmtNum(v, 0); } },
    { key: "Gdf15", label: "Gdf15 (norm. counts)", type: "num", format: function (v) { return fmtNum(v, 2); } },
    { key: "Gipr_ratio_to_WT_mean_same_treatment", label: "Gipr ratio to WT mean (same tx)", type: "num", format: function (v) { return fmtNum(v, 3); } }
  ];

  /* ---------------------------------------------------------------- *
   * Explorer wiring
   * ---------------------------------------------------------------- */

  var TABS = [
    {
      id: "tierA", label: "Tier A (53)", file: "GIPR_specific_TierA.json", embeddedKey: "tierA",
      desc: "The 53 robust, GIPR-specific rosiglitazone-responsive genes — significant in the formal interaction test, showing a rosiglitazone response in GIPR-Adip fat but not WT fat, and surviving both the muscle-covariate and composition-adjusted sensitivity refits.",
      columns: COLS_TIERA, searchKeys: ["gene", "description"]
    },
    {
      id: "top50_c4", label: "Top C4 (100)", file: "Top50_C4.json", embeddedKey: "top50_c4",
      desc: "The top-ranked genes from contrast C4 — GIPR-Adip versus WT, both on rosiglitazone (10,493 significant genes overall; this table lists the top 100 by effect size).",
      columns: colsTop50(), searchKeys: ["gene", "description"]
    },
    {
      id: "top50_int", label: "Top interaction (100)", file: "Top50_INT.json", embeddedKey: "top50_int",
      desc: "The top-ranked genes from the formal genotype × rosiglitazone interaction test (861 significant genes overall; this table lists the top 100 by effect size).",
      columns: colsTop50(), searchKeys: ["gene", "description"]
    },
    {
      id: "secreted", label: "Secreted candidates (137)", file: "Secreted_candidates.json", embeddedKey: "secreted",
      desc: "All 137 UniProt-annotated secreted-factor candidates surfaced across the analysis, with their baseline genotype (C1), interaction, and within-genotype rosiglitazone statistics.",
      columns: COLS_SECRETED, searchKeys: ["gene", "description"]
    },
    {
      id: "perpool", label: "Per-pool markers (12)", file: "Per_pool_Gipr_Ucp1_Lep_Gdf15.json", embeddedKey: "perpool",
      desc: "Per-pool normalized expression for Gipr, Ucp1, Lep and Gdf15 across all 12 sequencing pools, plus the Gipr induction ratio used for transgene validation.",
      columns: COLS_PERPOOL, searchKeys: ["sample", "group"]
    }
  ];

  function initExplorer() {
    var root = document.getElementById("explorer");
    if (!root) return;
    var tabBar = root.querySelector(".explorer-tabs");
    var toolbar = root.querySelector(".explorer-toolbar .desc");
    var mount = root.querySelector(".explorer-table-mount");
    var searchInput = root.querySelector(".search-input");
    var cache = {};

    tabBar.innerHTML = TABS.map(function (t, i) {
      return '<button role="tab" id="tab-' + t.id + '" aria-selected="' + (i === 0 ? "true" : "false") +
        '" data-tab="' + t.id + '">' + escapeHtml(t.label.replace(/\s*\(\d+\)$/, "")) +
        '<span class="n">' + (t.label.match(/\((\d+)\)/) || ["", "?"])[1] + "</span></button>";
    }).join("");

    function activate(tabId) {
      var tab = TABS.find(function (t) { return t.id === tabId; });
      tabBar.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-selected", b.getAttribute("data-tab") === tabId ? "true" : "false");
      });
      toolbar.textContent = tab.desc;
      searchInput.value = "";
      searchInput.placeholder = tab.id === "perpool" ? "Search sample or group…" : "Search gene name…";
      mount.innerHTML = '<div class="explorer-empty">Loading ' + escapeHtml(tab.label) + '…</div>' +
        '<div class="row-count"></div>';

      var go = function (rows) {
        cache[tab.id] = rows;
        mount.innerHTML = '<div class="tablewrap"></div><div class="row-count"></div>';
        bindAndRender(mount, rows, tab);
      };

      if (cache[tab.id]) {
        go(cache[tab.id]);
      } else {
        loadDataset(tab.file, tab.embeddedKey)
          .then(go)
          .catch(function (err) {
            mount.innerHTML = '<div class="explorer-empty">Could not load this dataset (' + escapeHtml(err.message) + ').</div>';
          });
      }
    }

    function bindAndRender(mount, rows, tab) {
      // The search input lives once in the shared toolbar (not per-tab),
      // so wire it to this tab's filter/sort state manually here.
      var state = { sortKey: null, sortDir: 1, query: "" };

      function filteredSorted() {
        var q = state.query.trim().toLowerCase();
        var out = rows;
        if (q) {
          out = rows.filter(function (row) {
            return tab.searchKeys.some(function (k) {
              var v = row[k];
              return v !== null && v !== undefined && String(v).toLowerCase().indexOf(q) !== -1;
            });
          });
        }
        if (state.sortKey) {
          var col = tab.columns.find(function (c) { return c.key === state.sortKey; });
          var dir = state.sortDir;
          out = out.slice().sort(function (a, b) {
            var av = a[state.sortKey], bv = b[state.sortKey];
            if (av === null || av === undefined) av = col.type === "num" ? -Infinity : "";
            if (bv === null || bv === undefined) bv = col.type === "num" ? -Infinity : "";
            if (col.type === "num") return (av - bv) * dir;
            if (col.type === "bool") return ((av ? 1 : 0) - (bv ? 1 : 0)) * dir;
            return String(av).localeCompare(String(bv)) * dir;
          });
        }
        return out;
      }

      function draw() {
        var data = filteredSorted();
        var thead = tab.columns.map(function (c) {
          var sortAttr = "none";
          if (state.sortKey === c.key) sortAttr = state.sortDir === 1 ? "ascending" : "descending";
          return '<th data-key="' + c.key + '" aria-sort="' + sortAttr + '" scope="col">' +
            escapeHtml(c.label) + '<span class="arrow" aria-hidden="true">' +
            (state.sortKey === c.key ? (state.sortDir === 1 ? "▲" : "▼") : "↕") +
            "</span></th>";
        }).join("");

        var tbody = data.map(function (row) {
          var cells = tab.columns.map(function (c) {
            var raw = row[c.key];
            var html = c.format ? c.format(raw, row) : escapeHtml(raw === null || raw === undefined ? "—" : raw);
            var cls = [];
            if (c.type === "num") cls.push("num");
            if (c.wrap) cls.push("wrap-cell");
            return "<td" + (cls.length ? ' class="' + cls.join(" ") + '"' : "") + ">" + html + "</td>";
          }).join("");
          return "<tr>" + cells + "</tr>";
        }).join("");

        mount.querySelector(".tablewrap").innerHTML =
          '<table class="datatable"><thead><tr>' + thead + "</tr></thead><tbody>" + tbody + "</tbody></table>" +
          (data.length === 0 ? '<div class="explorer-empty">No rows match your search.</div>' : "");
        mount.querySelector(".row-count").textContent = data.length.toLocaleString() + " of " + rows.length.toLocaleString() + " rows shown";

        mount.querySelectorAll("thead th").forEach(function (th) {
          th.addEventListener("click", function () {
            var key = th.getAttribute("data-key");
            if (state.sortKey === key) { state.sortDir *= -1; } else { state.sortKey = key; state.sortDir = 1; }
            draw();
          });
        });
      }

      searchInput.oninput = function (e) { state.query = e.target.value; draw(); };
      draw();
    }

    tabBar.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-tab]");
      if (!btn) return;
      activate(btn.getAttribute("data-tab"));
    });

    activate(TABS[0].id);
  }

  /* ---------------------------------------------------------------- *
   * Supplementary mini tables (DE model summary, published
   * concordance, energy pathways) — real data, small enough not to
   * need search/sort, but still loaded rather than hand-typed.
   * ---------------------------------------------------------------- */

  function renderDeSummary() {
    var mount = document.getElementById("mini-de-summary");
    if (!mount) return;
    loadDataset("DE_summary_models.json", "deSummary").then(function (rows) {
      var contrastLabel = {
        "C1_GIPRveh_vs_WTveh": "C1 — GIPR-Adip vs WT, vehicle",
        "C2_WTrosi_vs_WTveh": "C2 — Rosi vs vehicle, WT",
        "C3_GIPRrosi_vs_GIPRveh": "C3 — Rosi vs vehicle, GIPR-Adip",
        "C4_GIPRrosi_vs_WTrosi": "C4 — GIPR-Adip vs WT, rosiglitazone",
        "INT_genotype_x_rosi": "Interaction — genotype × rosiglitazone"
      };
      var head = "<tr><th>Contrast</th><th>Primary model, padj&lt;0.05</th><th>Up</th><th>Down</th><th>Muscle-covariate model</th><th>Composition-adjusted model</th><th>voom/QW model</th></tr>";
      var body = rows.map(function (r) {
        var label = contrastLabel[r.contrast] || r.contrast;
        return "<tr><td>" + escapeHtml(label) + "</td>" +
          '<td class="num">' + fmtNum(r.M0_primary_padj05, 0) + "</td>" +
          '<td class="num">' + (r.M0_up !== null && r.M0_up !== undefined ? fmtNum(r.M0_up, 0) : "—") + "</td>" +
          '<td class="num">' + (r.M0_down !== null && r.M0_down !== undefined ? fmtNum(r.M0_down, 0) : "—") + "</td>" +
          '<td class="num">' + (r.M1_muscleTerm_padj05 !== null && r.M1_muscleTerm_padj05 !== undefined ? fmtNum(r.M1_muscleTerm_padj05, 0) : "—") + "</td>" +
          '<td class="num">' + (r.M2_compAdj_padj05 !== null && r.M2_compAdj_padj05 !== undefined ? fmtNum(r.M2_compAdj_padj05, 0) : "—") + "</td>" +
          '<td class="num">' + (r.M3_voomQW_padj05 !== null && r.M3_voomQW_padj05 !== undefined ? fmtNum(r.M3_voomQW_padj05, 0) : "—") + "</td></tr>";
      }).join("");
      mount.innerHTML = '<table class="mini"><caption>Differential-expression gene counts, primary model vs. sensitivity refits</caption><thead>' +
        head + "</thead><tbody>" + body + "</tbody></table>";
    }).catch(function () {
      mount.innerHTML = '<div class="explorer-empty">Table unavailable.</div>';
    });
  }

  function renderConcordance() {
    var mount = document.getElementById("mini-concordance");
    if (!mount) return;
    loadDataset("Published_concordance_Part1.json", "concordance").then(function (rows) {
      var body = rows.map(function (r) {
        var v = r.value;
        var disp = (typeof v === "number") ? (Number.isInteger(v) ? fmtNum(v, 0) : fmtNum(v, 2)) : escapeHtml(v);
        return "<tr><td>" + escapeHtml(r.metric) + '</td><td class="num">' + disp + "</td></tr>";
      }).join("");
      mount.innerHTML = '<table class="mini"><caption>Baseline genotype signature (C1) vs. published GIPR-Adip dataset (PMID 39642881)</caption><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>' +
        body + "</tbody></table>";
    }).catch(function () {
      mount.innerHTML = '<div class="explorer-empty">Table unavailable.</div>';
    });
  }

  function renderEnergyPathways() {
    var mount = document.getElementById("mini-energy");
    if (!mount) return;
    loadDataset("Energy_glycolysis_TCA_PDH.json", "energyPathways").then(function (rows) {
      var head = "<tr><th>Pathway block</th><th>Gene</th><th>C1 log2FC</th><th>C1 padj</th><th>C2 (Rosi, WT) log2FC</th><th>C2 padj</th><th>C3 (Rosi, GIPR-Adip) log2FC</th><th>C3 padj</th><th>Interaction log2FC</th><th>Interaction padj</th></tr>";
      var body = rows.map(function (r) {
        return "<tr><td>" + escapeHtml(r.block) + "</td><td><strong>" + escapeHtml(r.gene) + "</strong></td>" +
          '<td class="num">' + fmtFC(r.C1) + '</td><td class="num">' + fmtP(r.C1_padj) + "</td>" +
          '<td class="num">' + fmtFC(r.C2) + '</td><td class="num">' + fmtP(r.C2_padj) + "</td>" +
          '<td class="num">' + fmtFC(r.C3) + '</td><td class="num">' + fmtP(r.C3_padj) + "</td>" +
          '<td class="num">' + fmtFC(r.INT) + '</td><td class="num">' + fmtP(r.INT_padj) + "</td></tr>";
      }).join("");
      mount.innerHTML = '<table class="mini"><caption>Glycolysis, TCA cycle and PDH gene block (46 genes tested)</caption><thead>' +
        head + "</thead><tbody>" + body + "</tbody></table>";
    }).catch(function () {
      mount.innerHTML = '<div class="explorer-empty">Table unavailable.</div>';
    });
  }

  /* ---------------------------------------------------------------- *
   * Figure gallery + lightbox
   * ---------------------------------------------------------------- */

  function initLightbox() {
    var figButtons = Array.prototype.slice.call(document.querySelectorAll("figure.fig-card button.thumb"));
    if (!figButtons.length) return;
    var lb = document.getElementById("lightbox");
    var lbImg = lb.querySelector("img");
    var lbCap = lb.querySelector(".lightbox-cap");
    var closeBtn = lb.querySelector(".lightbox-close");
    var prevBtn = lb.querySelector(".lightbox-prev");
    var nextBtn = lb.querySelector(".lightbox-next");
    var idx = 0;
    var lastFocused = null;

    function open(i) {
      idx = i;
      var btn = figButtons[idx];
      var img = btn.querySelector("img");
      lbImg.src = img.getAttribute("src");
      lbImg.alt = img.getAttribute("alt");
      lbCap.innerHTML = btn.closest("figure").querySelector("figcaption").innerHTML;
      lastFocused = document.activeElement;
      lb.hidden = false;
      closeBtn.focus();
    }
    function close() {
      lb.hidden = true;
      lbImg.src = "";
      if (lastFocused) lastFocused.focus();
    }
    function step(delta) {
      idx = (idx + delta + figButtons.length) % figButtons.length;
      open(idx);
    }

    figButtons.forEach(function (btn, i) {
      btn.addEventListener("click", function () { open(i); });
    });
    closeBtn.addEventListener("click", close);
    prevBtn.addEventListener("click", function () { step(-1); });
    nextBtn.addEventListener("click", function () { step(1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    document.addEventListener("keydown", function (e) {
      if (lb.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });
  }

  /* ---------------------------------------------------------------- *
   * Boot
   * ---------------------------------------------------------------- */

  document.addEventListener("DOMContentLoaded", function () {
    initExplorer();
    renderDeSummary();
    renderConcordance();
    renderEnergyPathways();
    initLightbox();

    var yearEl = document.getElementById("cur-year");
    if (yearEl) yearEl.textContent = new Date().getFullYear();
  });
})();
