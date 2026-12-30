/*
 * Objectif nage — Interface (app.js)
 * ------------------------------------------------------------
 * Navigation par hash (#/dashboard, #/calculateur, #/historique,
 * #/analyse, #/parametres), rendu des vues, formulaires et événements.
 * Toute la logique de calcul est dans calc.js, les données dans storage.js.
 */
(function () {
  "use strict";

  var Calc = window.AquallureCalc;
  var Store = window.AquallureStorage;
  var Charts = window.AquallureCharts;

  var ROUTES = ["dashboard", "calculateur", "historique", "analyse", "parametres"];
  var MODE_LABEL = { regular: "Régulier", custom: "Personnalisé" };
  var CHART_IDS = ["dashDistances", "distances", "basins", "evolution", "compare"];
  var MAX_COMPARE = 3;

  var state = {
    route: "dashboard",
    settings: Store.loadSettings(),
    calc: null,
    customSegments: null,
    saved: false,
    history: [],
    filters: { q: "", distance: "", basin: "", sort: "recent" },
    selected: {},
    compareOpen: false,
    evoDistance: null,
    detailId: null,
    clearArmed: false,
    clearTimer: null,
  };

  /* ---------- Utilitaires ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  var fmtDateTime = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  var fmtShort = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" });
  var fmtLongDate = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  function toDate(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  function dateLabel(iso) {
    var d = toDate(iso);
    return d ? fmtDate.format(d) : "–";
  }

  function dateTimeLabel(iso) {
    var d = toDate(iso);
    return d ? fmtDateTime.format(d) : "–";
  }

  function distanceLabel(d) {
    var n = String(d).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
    return n + " m";
  }

  function basinLabel(b) {
    return "Bassin " + b + " m";
  }

  function segmentInputValue(cs) {
    if (cs < 6000) return (cs / 100).toFixed(2);
    return Calc.formatCs(cs).replace(/^0/, "");
  }

  function avgPerLength(entry) {
    return entry.targetCs / entry.segments.length;
  }

  function avgPer100(entry) {
    return (entry.targetCs * 100) / entry.distance;
  }

  function sortByCreatedAsc(list) {
    return list.slice().sort(function (a, b) {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }

  function sortByCreatedDesc(list) {
    return list.slice().sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  function refreshHistory() {
    state.history = Store.loadHistory();
    var ids = {};
    state.history.forEach(function (e) {
      ids[e.id] = true;
    });
    Object.keys(state.selected).forEach(function (id) {
      if (!ids[id]) delete state.selected[id];
    });
    updateNavCount();
  }

  function updateNavCount() {
    var badge = $("navHistoryCount");
    var n = state.history.length;
    badge.textContent = String(n);
    badge.hidden = n === 0;
  }

  var toastTimer = null;

  function toast(message, options) {
    var el = $("toast");
    var opts = options || {};
    el.className = "toast";
    el.innerHTML = "";
    var span = document.createElement("span");
    span.textContent = message;
    el.appendChild(span);
    if (opts.actionLabel && typeof opts.onAction === "function") {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-action";
      btn.textContent = opts.actionLabel;
      btn.addEventListener("click", function () {
        clearTimeout(toastTimer);
        hideToast();
        opts.onAction();
      });
      el.appendChild(btn);
    }
    el.classList.add("is-visible", opts.kind === "error" ? "is-error" : "is-ok");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, opts.duration || 3200);
  }

  function hideToast() {
    var el = $("toast");
    el.classList.remove("is-visible");
  }

  /* ---------- Navigation ---------- */

  function currentRoute() {
    var hash = (window.location.hash || "").replace(/^#\/?/, "").split("?")[0];
    return ROUTES.indexOf(hash) !== -1 ? hash : "dashboard";
  }

  function setSidebar(open) {
    document.body.classList.toggle("sidebar-open", open);
    $("sidebarOverlay").hidden = !open;
    $("menuBtn").setAttribute("aria-expanded", open ? "true" : "false");
    $("sidebar").setAttribute("aria-hidden", window.innerWidth <= 960 && !open ? "true" : "false");
    if (open) {
      var first = $("sidebar").querySelector(".nav-item");
      if (first) first.focus({ preventScroll: true });
    }
  }

  function route() {
    refreshHistory();
    var name = currentRoute();
    state.route = name;

    CHART_IDS.forEach(function (id) {
      Charts.destroy(id);
    });

    ROUTES.forEach(function (r) {
      $("view-" + r).hidden = r !== name;
    });
    Array.prototype.forEach.call(document.querySelectorAll(".nav-item"), function (a) {
      var active = a.getAttribute("data-route") === name;
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    setSidebar(false);
    window.scrollTo(0, 0);

    if (name === "dashboard") renderDashboard();
    else if (name === "calculateur") renderCalculatorView();
    else if (name === "historique") renderHistory();
    else if (name === "analyse") renderAnalysis();
    else if (name === "parametres") renderSettings();

    try {
      $("main").focus({ preventScroll: true });
    } catch (e) {
      /* ignore */
    }
  }

  /* ============================================================
   * TABLEAU DE BORD
   * ============================================================ */

  function countByDistance(list) {
    var counts = {};
    list.forEach(function (e) {
      counts[e.distance] = (counts[e.distance] || 0) + 1;
    });
    return counts;
  }

  function countByBasin(list) {
    var counts = { 25: 0, 50: 0 };
    list.forEach(function (e) {
      counts[e.basin] = (counts[e.basin] || 0) + 1;
    });
    return counts;
  }

  function topDistance(list) {
    var counts = countByDistance(list);
    var best = null;
    Calc.DISTANCES.forEach(function (d) {
      if (counts[d] && (best === null || counts[d] > counts[best])) best = d;
    });
    return best;
  }

  function rowButton(e, extra) {
    return (
      '<button class="row-item" type="button" data-open="' +
      esc(e.id) +
      '">' +
      '<span class="row-main">' +
      '<span class="row-title"><strong class="num">' +
      Calc.formatCs(e.targetCs) +
      "</strong>" +
      '<span class="badge">' +
      distanceLabel(e.distance) +
      "</span>" +
      '<span class="badge badge--soft">' +
      basinLabel(e.basin) +
      "</span>" +
      '<span class="badge badge--mode">' +
      MODE_LABEL[e.mode] +
      "</span></span>" +
      '<span class="row-sub">' +
      esc(extra || dateLabel(e.createdAt)) +
      "</span>" +
      "</span>" +
      '<span class="row-arrow" aria-hidden="true">›</span>' +
      "</button>"
    );
  }

  function renderDashboard() {
    refreshHistory();
    var list = sortByCreatedDesc(state.history);
    var count = list.length;

    var name = state.settings.swimmerName.trim();
    $("dashTitle").textContent = name ? "Bonjour, " + name : "Bienvenue sur Objectif nage";
    $("dashWelcome").textContent = name
      ? "Prêt à préparer votre prochaine course ? Calculez vos temps de passage et suivez vos objectifs chronométriques."
      : "Préparez votre course, calculez vos temps de passage et suivez vos objectifs chronométriques.";
    $("dashDateText").textContent = capitalize(fmtLongDate.format(new Date()));

    $("dashCount").textContent = String(count);
    $("dashCountSub").textContent = count
      ? "Dernier enregistrement le " + dateLabel(list[0].createdAt)
      : "Aucun calcul pour le moment";

    if (count) {
      $("dashLatest").textContent = Calc.formatCs(list[0].targetCs);
      $("dashLatestSub").textContent =
        distanceLabel(list[0].distance) + " · " + basinLabel(list[0].basin) + " · " + dateLabel(list[0].createdAt);
    } else {
      $("dashLatest").textContent = "–";
      $("dashLatestSub").textContent = "Aucun objectif enregistré";
    }

    var fav = topDistance(list);
    if (fav !== null) {
      var counts = countByDistance(list);
      $("dashFavorite").textContent = distanceLabel(fav);
      $("dashFavoriteSub").textContent = counts[fav] + (counts[fav] > 1 ? " calculs sur cette distance" : " calcul sur cette distance");
    } else {
      $("dashFavorite").textContent = "–";
      $("dashFavoriteSub").textContent = "Aucun calcul enregistré";
    }

    /* Derniers calculs */
    var recent = $("dashRecent");
    if (count) {
      recent.innerHTML = '<div class="row-list">' + list.slice(0, 5).map(function (e) {
        return rowButton(e, dateTimeLabel(e.createdAt));
      }).join("") + "</div>";
    } else {
      recent.innerHTML =
        '<div class="empty empty--inline"><p>Aucun calcul enregistré pour le moment.</p><a class="btn btn-secondary btn-sm" href="#/calculateur">Créer mon premier calcul</a></div>';
    }

    /* Derniers objectifs chronométriques : dernier calcul par distance */
    var seen = {};
    var goals = [];
    list.forEach(function (e) {
      if (!seen[e.distance]) {
        seen[e.distance] = true;
        goals.push(e);
      }
    });
    var goalsEl = $("dashGoals");
    if (goals.length) {
      goalsEl.innerHTML = '<div class="row-list">' + goals.slice(0, 5).map(function (e) {
        return rowButton(e, "Objectif du " + dateLabel(e.createdAt));
      }).join("") + "</div>";
    } else {
      goalsEl.innerHTML = '<div class="empty empty--inline"><p>Vos objectifs chronométriques s\'afficheront ici après votre premier calcul.</p></div>';
    }

    /* Aperçu des statistiques */
    var countsAll = countByDistance(list);
    var items = [];
    Calc.DISTANCES.forEach(function (d) {
      if (countsAll[d]) items.push({ label: distanceLabel(d), value: countsAll[d] });
    });
    var wrap = $("dashChartWrap");
    var empty = $("dashChartEmpty");
    if (items.length) {
      wrap.hidden = false;
      empty.hidden = true;
      Charts.distances($("dashChart"), items, "dashDistances");
    } else {
      wrap.hidden = true;
      empty.hidden = false;
    }
  }

  /* ============================================================
   * CALCULATEUR
   * ============================================================ */

  function readCalcForm() {
    var form = $("calcForm");
    var basin = Number(form.querySelector('input[name="basin"]:checked').value);
    var distance = Number(form.querySelector('input[name="distance"]:checked').value);
    var mode = form.querySelector('input[name="mode"]:checked').value;
    return {
      basin: basin,
      distance: distance,
      mode: mode,
      min: $("calcMin").value.trim(),
      sec: $("calcSec").value.trim(),
      hun: $("calcHun").value.trim(),
    };
  }

  function applyDefaultCalcSelection() {
    var form = $("calcForm");
    var basinInput = form.querySelector('input[name="basin"][value="' + state.settings.defaultBasin + '"]');
    var distInput = form.querySelector('input[name="distance"][value="' + state.settings.defaultDistance + '"]');
    if (basinInput) basinInput.checked = true;
    if (distInput) distInput.checked = true;
  }

  function updateTimePreview() {
    var f = readCalcForm();
    var v = Calc.validateTime(f.min, f.sec, f.hun);
    var el = $("calcTimePreview");
    el.textContent = v.ok ? Calc.formatCs(v.totalCs) : "–";
  }

  function updateModeHint() {
    var mode = readCalcForm().mode;
    $("calcModeHint").textContent =
      mode === "custom"
        ? "Le calcul démarre sur une répartition régulière. Vous modifiez ensuite chaque longueur pour construire votre stratégie de course."
        : "Chaque longueur reçoit le même temps. Les centièmes restants sont répartis sans erreur d'arrondi.";
  }

  function showCalcError(message) {
    var el = $("calcError");
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }

  function renderCalculatorView() {
    if (!state.calc) {
      /* Préremplissage uniquement si le calculateur n'a pas encore de résultat */
      var form = $("calcForm");
      if (!form.dataset.touched) applyDefaultCalcSelection();
    }
    updateTimePreview();
    updateModeHint();
  }

  function onSubmitCalc(event) {
    event.preventDefault();
    var form = $("calcForm");
    form.dataset.touched = "1";
    var f = readCalcForm();

    var base = Calc.calculate({
      basin: f.basin,
      distance: f.distance,
      min: f.min,
      sec: f.sec,
      hun: f.hun,
      mode: "regular",
    });

    if (!base.ok) {
      showCalcError(base.errors.join(" "));
      state.calc = null;
      $("calcResults").hidden = true;
      return;
    }
    showCalcError("");

    state.customSegments = base.segments.slice();
    var result = Calc.calculate({
      basin: f.basin,
      distance: f.distance,
      min: f.min,
      sec: f.sec,
      hun: f.hun,
      mode: f.mode === "custom" ? "custom" : "regular",
      segments: f.mode === "custom" ? state.customSegments : undefined,
    });

    if (!result.ok) {
      showCalcError(result.errors.join(" "));
      return;
    }

    state.calc = result;
    markUnsaved();
    $("calcResults").hidden = false;
    renderResults();
    $("calcResults").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function markUnsaved() {
    state.saved = false;
    var btn = $("saveCalcBtn");
    btn.disabled = false;
    btn.classList.remove("is-saved");
    $("saveStatus").textContent = "";
    $("saveStatus").className = "save-status";
  }

  function renderResults() {
    var r = state.calc;
    if (!r) return;

    var rows = Calc.buildRows(r.basin, r.distance, r.segments);
    r.rows = rows;

    $("resTarget").textContent = Calc.formatCs(r.targetCs);
    $("resBadges").innerHTML =
      '<span class="badge">' + distanceLabel(r.distance) + "</span>" +
      '<span class="badge">' + basinLabel(r.basin) + "</span>" +
      '<span class="badge badge--mode">' + MODE_LABEL[r.mode] + "</span>";
    $("resLengths").textContent = String(r.lengths);
    $("resAvgLength").textContent = Calc.formatCs(Math.round(r.avgPerLengthCs * 100) / 100);
    $("resAvg100").textContent = r.distance >= 100 ? Calc.formatCs(Math.round(r.avgPer100Cs * 100) / 100) : "–";

    var isCustom = r.mode === "custom";
    $("customBar").hidden = !isCustom;
    $("customError").hidden = true;
    $("customError").textContent = "";
    $("resTableWrap").classList.toggle("is-custom", isCustom);
    updateCustomDiff();

    renderResultRows();

    /* Pied de résultats : bouton d'enregistrement */
    var btn = $("saveCalcBtn");
    if (state.saved) {
      btn.disabled = true;
      btn.classList.add("is-saved");
    } else {
      btn.disabled = false;
      btn.classList.remove("is-saved");
    }
  }

  function renderResultRows() {
    var r = state.calc;
    var rows = r.rows;
    var isCustom = r.mode === "custom";
    var html = "";
    rows.forEach(function (row, i) {
      html +=
        "<tr>" +
        '<td data-label="Distance"><span class="seg-dist num">' + esc(distanceLabel(row.distance)) + "</span></td>" +
        '<td data-label="Temps cumulé"><span class="cum-cell num">' + Calc.formatCs(row.cumulativeCs) + "</span></td>" +
        '<td data-label="Temps du segment">' +
        (isCustom
          ? '<input class="split-input num" type="text" inputmode="decimal" autocomplete="off" data-idx="' + i + '" value="' + esc(segmentInputValue(row.segmentCs)) + '" aria-label="Temps de la longueur ' + (i + 1) + ' (arrivée à ' + row.distance + ' m)" />'
          : '<span class="seg-cell num">' + Calc.formatCs(row.segmentCs) + "</span>") +
        "</td>" +
        "</tr>";
    });
    $("resRows").innerHTML = html;
  }

  function updateResultSummary() {
    var r = state.calc;
    $("resTarget").textContent = Calc.formatCs(r.targetCs);
    $("resAvgLength").textContent = Calc.formatCs(Math.round(r.avgPerLengthCs * 100) / 100);
    $("resAvg100").textContent = r.distance >= 100 ? Calc.formatCs(Math.round(r.avgPer100Cs * 100) / 100) : "–";
    updateCustomDiff();
  }

  function updateCustomDiff() {
    var r = state.calc;
    if (!r || r.mode !== "custom") {
      $("customDiff").textContent = "";
      return;
    }
    var diff = r.targetCs - r.inputCs;
    $("customDiff").textContent =
      diff === 0
        ? "Total identique à l'objectif saisi"
        : "Écart avec l'objectif saisi : " + Calc.formatDelta(diff) + " s";
    $("customDiff").classList.toggle("is-late", diff > 0);
    $("customDiff").classList.toggle("is-fast", diff < 0);
  }

  function onSplitInput(event) {
    var input = event.target.closest ? event.target.closest(".split-input") : null;
    if (!input || !state.calc || state.calc.mode !== "custom") return;
    var idx = Number(input.getAttribute("data-idx"));
    var cs = Calc.parseTimeInput(input.value);
    var err = $("customError");
    if (cs === null) {
      input.classList.add("is-invalid");
      err.textContent = "Longueur " + (idx + 1) + " : saisissez un temps valide (ex. 15.20 ou 1:02.35).";
      err.hidden = false;
      return;
    }
    input.classList.remove("is-invalid");
    err.hidden = true;
    err.textContent = "";

    var next = state.customSegments.slice();
    next[idx] = cs;
    var f = readCalcForm();
    var result = Calc.calculate({
      basin: state.calc.basin,
      distance: state.calc.distance,
      min: f.min,
      sec: f.sec,
      hun: f.hun,
      mode: "custom",
      segments: next,
    });
    if (!result.ok) return;
    state.customSegments = next;
    state.calc = result;
    markUnsaved();

    /* Mise à jour ciblée : cumuls, totaux (sans reconstruire les champs) */
    var cumCells = $("resRows").querySelectorAll(".cum-cell");
    result.rows.forEach(function (row, i) {
      if (cumCells[i]) cumCells[i].textContent = Calc.formatCs(row.cumulativeCs);
    });
    updateResultSummary();
  }

  function onSplitChange(event) {
    var input = event.target.closest ? event.target.closest(".split-input") : null;
    if (!input || !state.calc || state.calc.mode !== "custom") return;
    if (input.classList.contains("is-invalid")) return;
    var idx = Number(input.getAttribute("data-idx"));
    input.value = segmentInputValue(state.calc.segments[idx]);
  }

  function resetCustomToRegular() {
    if (!state.calc) return;
    var segs = Calc.regularSegments(state.calc.inputCs, state.calc.lengths);
    if (!segs.length) return;
    var f = readCalcForm();
    var result = Calc.calculate({
      basin: state.calc.basin,
      distance: state.calc.distance,
      min: f.min,
      sec: f.sec,
      hun: f.hun,
      mode: "custom",
      segments: segs,
    });
    if (!result.ok) return;
    state.customSegments = segs.slice();
    state.calc = result;
    markUnsaved();
    $("customError").hidden = true;
    renderResults();
  }

  function onCalcReset() {
    $("calcForm").reset();
    delete $("calcForm").dataset.touched;
    applyDefaultCalcSelection();
    $("calcMin").value = "";
    $("calcSec").value = "";
    $("calcHun").value = "";
    showCalcError("");
    state.calc = null;
    state.customSegments = null;
    $("calcResults").hidden = true;
    updateTimePreview();
    updateModeHint();
  }

  function onSaveCalc() {
    if (!state.calc || state.saved) return;
    var rows = Calc.buildRows(state.calc.basin, state.calc.distance, state.calc.segments);
    var payload = {
      basin: state.calc.basin,
      distance: state.calc.distance,
      targetCs: state.calc.targetCs,
      mode: state.calc.mode,
      segments: state.calc.segments.slice(),
    };
    if (!rows.length) return;
    var entry = Store.createEntry(payload, new Date());
    var res = Store.addEntry(entry);
    if (!res.ok) {
      var st = $("saveStatus");
      st.textContent = res.error || "Enregistrement impossible.";
      st.className = "save-status is-error";
      toast(res.error || "Enregistrement impossible.", { kind: "error" });
      return;
    }
    state.saved = true;
    refreshHistory();
    var btn = $("saveCalcBtn");
    btn.disabled = true;
    btn.classList.add("is-saved");
    var status = $("saveStatus");
    status.textContent = "Calcul enregistré dans l'historique.";
    status.className = "save-status is-ok";
    toast("Calcul enregistré dans l'historique.");
  }

  /* ============================================================
   * HISTORIQUE
   * ============================================================ */

  function filteredHistory() {
    var f = state.filters;
    var q = f.q.trim().toLowerCase();
    var list = state.history.filter(function (e) {
      if (f.distance && String(e.distance) !== f.distance) return false;
      if (f.basin && String(e.basin) !== f.basin) return false;
      if (!q) return true;
      var hay = [
        e.distance + " m",
        distanceLabel(e.distance),
        e.basin + " m",
        "bassin " + e.basin + " m",
        "bassin de " + e.basin + " m",
        Calc.formatCs(e.targetCs),
        Calc.formatShort(e.targetCs),
        MODE_LABEL[e.mode],
        e.mode,
        "régulier",
        "personnalisé",
        dateLabel(e.createdAt),
        dateTimeLabel(e.createdAt),
      ].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var sorted;
    if (f.sort === "oldest") sorted = sortByCreatedAsc(list);
    else if (f.sort === "fastest") {
      sorted = list.slice().sort(function (a, b) {
        return a.targetCs - b.targetCs || new Date(b.createdAt) - new Date(a.createdAt);
      });
    } else if (f.sort === "slowest") {
      sorted = list.slice().sort(function (a, b) {
        return b.targetCs - a.targetCs || new Date(b.createdAt) - new Date(a.createdAt);
      });
    } else sorted = sortByCreatedDesc(list);
    return sorted;
  }

  function selectedIds() {
    return Object.keys(state.selected).filter(function (id) {
      return state.selected[id];
    });
  }

  function pruneSelection() {
    var valid = {};
    state.history.forEach(function (e) {
      valid[e.id] = true;
    });
    Object.keys(state.selected).forEach(function (id) {
      if (!valid[id]) delete state.selected[id];
    });
  }

  function histCard(e) {
    var checked = state.selected[e.id] ? " checked" : "";
    return (
      '<article class="hist-card card" data-id="' + esc(e.id) + '">' +
      '<label class="hist-check" title="Sélectionner pour comparer">' +
      '<input type="checkbox" data-check="' + esc(e.id) + '"' + checked + ' aria-label="Sélectionner le calcul ' + distanceLabel(e.distance) + " en " + Calc.formatCs(e.targetCs) + '" />' +
      '<span class="hist-check-ui" aria-hidden="true"></span>' +
      "</label>" +
      '<div class="hist-main">' +
      '<div class="hist-top">' +
      '<strong class="hist-time num">' + Calc.formatCs(e.targetCs) + "</strong>" +
      '<span class="badge">' + distanceLabel(e.distance) + "</span>" +
      '<span class="badge badge--soft">' + basinLabel(e.basin) + "</span>" +
      '<span class="badge badge--mode">' + MODE_LABEL[e.mode] + "</span>" +
      "</div>" +
      '<p class="hist-meta">' + e.segments.length + " longueurs · Moyenne " + Calc.formatCs(Math.round(avgPerLength(e))) +
      " / longueur · Enregistré le " + dateTimeLabel(e.createdAt) + "</p>" +
      "</div>" +
      '<div class="hist-card-actions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-open="' + esc(e.id) + '">Détail</button>' +
      '<button class="btn btn-danger-ghost btn-sm" type="button" data-delete="' + esc(e.id) + '">Supprimer</button>' +
      "</div>" +
      "</article>"
    );
  }

  function renderHistory() {
    refreshHistory();
    var list = filteredHistory();
    var total = state.history.length;
    var hasFilters = !!(state.filters.q || state.filters.distance || state.filters.basin);

    $("histClearFilters").hidden = !hasFilters;

    /* État des boutons d'action */
    var sel = selectedIds().filter(function (id) {
      return Store.getEntryById(id) !== null;
    });
    var compareBtn = $("compareBtn");
    compareBtn.textContent = sel.length >= 2 ? "Comparer la sélection (" + sel.length + ")" : "Comparer la sélection";
    compareBtn.disabled = sel.length < 2;
    var delBtn = $("deleteSelectedBtn");
    delBtn.textContent = sel.length ? "Supprimer la sélection (" + sel.length + ")" : "Supprimer la sélection";
    delBtn.disabled = sel.length < 1;

    $("histCount").textContent = total === 0
      ? ""
      : list.length === total
        ? total + (total > 1 ? " calculs enregistrés" : " calcul enregistré")
        : list.length + (list.length > 1 ? " calculs affichés" : " calcul affiché") + " sur " + total;

    var listEl = $("histList");
    if (list.length) {
      listEl.innerHTML = list.map(histCard).join("");
    } else {
      listEl.innerHTML = "";
    }

    var empty = $("histEmpty");
    if (!list.length) {
      empty.hidden = false;
      if (total === 0) {
        empty.innerHTML =
          '<p class="empty-title">Aucun calcul enregistré</p>' +
          "<p>Lancez un calcul dans le calculateur, puis cliquez sur « Enregistrer ce calcul ». Il apparaîtra ici.</p>" +
          '<a class="btn btn-primary btn-sm" href="#/calculateur">Aller au calculateur</a>';
      } else {
        empty.innerHTML =
          '<p class="empty-title">Aucun résultat</p>' +
          "<p>Aucun calcul ne correspond à votre recherche ou à vos filtres.</p>" +
          '<button class="btn btn-secondary btn-sm" type="button" data-clear-filters>Effacer les filtres</button>';
      }
    } else {
      empty.hidden = true;
      empty.innerHTML = "";
    }

    if (state.compareOpen) {
      var ids = sel.slice(0, MAX_COMPARE);
      if (ids.length >= 2) renderCompare(ids);
      else closeCompare();
    }
  }

  function onHistoryListClick(event) {
    var openBtn = event.target.closest("[data-open]");
    if (openBtn) {
      openDetail(openBtn.getAttribute("data-open"));
      return;
    }
    var delBtn = event.target.closest("[data-delete]");
    if (delBtn) {
      deleteWithUndo(delBtn.getAttribute("data-delete"));
      return;
    }
    if (event.target.closest("[data-clear-filters]")) {
      clearFilters();
    }
  }

  function onHistoryListChange(event) {
    var cb = event.target.closest("[data-check]");
    if (!cb) return;
    var id = cb.getAttribute("data-check");
    if (cb.checked) {
      var current = selectedIds();
      if (current.length >= MAX_COMPARE) {
        cb.checked = false;
        toast("Vous pouvez comparer jusqu'à " + MAX_COMPARE + " calculs à la fois.", { kind: "error" });
        return;
      }
      state.selected[id] = true;
    } else {
      delete state.selected[id];
    }
    renderHistory();
  }

  function clearFilters() {
    state.filters = { q: "", distance: "", basin: "", sort: "recent" };
    $("histSearch").value = "";
    $("histDistance").value = "";
    $("histBasin").value = "";
    $("histSort").value = "recent";
    renderHistory();
  }

  function deleteEntryNow(id) {
    var entry = Store.getEntryById(id);
    if (!entry) return;
    var res = Store.deleteEntry(id);
    if (!res.ok) {
      toast(res.error || "Suppression impossible.", { kind: "error" });
      return;
    }
    delete state.selected[id];
    if (state.detailId === id) closeDetail();
    refreshHistory();
    renderHistory();
    toast("Calcul supprimé.", {
      actionLabel: "Annuler",
      duration: 6000,
      onAction: function () {
        Store.addEntry(entry);
        refreshHistory();
        renderHistory();
        toast("Suppression annulée.");
      },
    });
  }

  function deleteWithUndo(id) {
    deleteEntryNow(id);
  }

  function deleteSelected() {
    refreshHistory();
    var ids = selectedIds();
    if (!ids.length) return;
    var entries = ids.map(function (id) {
      return Store.getEntryById(id);
    }).filter(Boolean);
    var res = Store.deleteMany(ids);
    if (!res.ok) {
      toast(res.error || "Suppression impossible.", { kind: "error" });
      return;
    }
    state.selected = {};
    refreshHistory();
    renderHistory();
    toast(res.removed + (res.removed > 1 ? " calculs supprimés." : " calcul supprimé."), {
      actionLabel: "Annuler",
      duration: 6000,
      onAction: function () {
        entries.forEach(function (e) {
          Store.addEntry(e);
        });
        refreshHistory();
        renderHistory();
        toast("Suppression annulée.");
      },
    });
  }

  function renderCompare(ids) {
    var entries = ids.map(function (id) {
      return Store.getEntryById(id);
    }).filter(Boolean);
    if (entries.length < 2) {
      closeCompare();
      return;
    }
    state.compareOpen = true;
    var panel = $("comparePanel");
    panel.hidden = false;

    var headers = entries.map(function (e, i) {
      return (
        "<th scope=\"col\">" +
        '<span class="cmp-dot cmp-dot-' + (i + 1) + '"></span>' +
        distanceLabel(e.distance) + " · " + Calc.formatCs(e.targetCs) +
        '<small>' + dateLabel(e.createdAt) + "</small>" +
        "</th>"
      );
    }).join("");

    function row(label, cells) {
      return "<tr><th scope=\"row\">" + label + "</th>" + cells.map(function (c) {
        return '<td class="num">' + c + "</td>";
      }).join("") + "</tr>";
    }

    var sameShape = entries.every(function (e) {
      return e.distance === entries[0].distance && e.basin === entries[0].basin;
    });

    var html =
      "<thead><tr><th scope=\"col\">Critère</th>" + headers + "</tr></thead><tbody>" +
      row("Temps objectif", entries.map(function (e) {
        return Calc.formatCs(e.targetCs);
      })) +
      row("Distance", entries.map(function (e) {
        return distanceLabel(e.distance);
      })) +
      row("Bassin", entries.map(function (e) {
        return basinLabel(e.basin);
      })) +
      row("Longueurs", entries.map(function (e) {
        return String(e.segments.length);
      })) +
      row("Moyenne / longueur", entries.map(function (e) {
        return Calc.formatCs(Math.round(avgPerLength(e)));
      })) +
      row("Allure / 100 m", entries.map(function (e) {
        return Calc.formatCs(Math.round(avgPer100(e)));
      })) +
      row("Longueur la plus rapide", entries.map(function (e) {
        var min = Math.min.apply(null, e.segments);
        return Calc.formatCs(min) + " <small>(n° " + (e.segments.indexOf(min) + 1) + ")</small>";
      })) +
      row("Longueur la plus lente", entries.map(function (e) {
        var max = Math.max.apply(null, e.segments);
        return Calc.formatCs(max) + " <small>(n° " + (e.segments.indexOf(max) + 1) + ")</small>";
      })) +
      row("Mode de calcul", entries.map(function (e) {
        return MODE_LABEL[e.mode];
      })) +
      row("Enregistré le", entries.map(function (e) {
        return dateLabel(e.createdAt);
      })) +
      "</tbody>";
    $("compareTable").innerHTML = html;

    var palette = Charts.colors;
    var series = entries.map(function (e, i) {
      var rows = Calc.buildRows(e.basin, e.distance, e.segments);
      var pts = [{ x: 0, y: 0 }];
      rows.forEach(function (row) {
        pts.push({ x: row.distance, y: row.cumulativeCs });
      });
      return {
        label: distanceLabel(e.distance) + " · " + Calc.formatCs(e.targetCs) + " · " + dateLabel(e.createdAt),
        points: pts,
        color: [palette.violet, palette.turquoise, palette.amber][i % 3],
      };
    });
    Charts.comparison($("compareChart"), series);

    var note = $("comparePanel").querySelector(".panel-sub");
    if (sameShape) {
      note.textContent = "Même distance et même bassin : comparez les courbes et les indicateurs ci-dessous.";
    } else {
      note.textContent = "Temps de passage visés, cumulés selon la distance. Plus la courbe est basse, plus l'objectif est rapide.";
    }

    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function closeCompare() {
    state.compareOpen = false;
    $("comparePanel").hidden = true;
    Charts.destroy("compare");
  }

  /* ============================================================
   * DÉTAIL (modale)
   * ============================================================ */

  function rowHtml(e) {
    var rows = Calc.buildRows(e.basin, e.distance, e.segments);
    var body = rows.map(function (row) {
      return (
        "<tr>" +
        '<td data-label="Distance"><span class="num">' + distanceLabel(row.distance) + "</span></td>" +
        '<td data-label="Temps cumulé"><span class="num">' + Calc.formatCs(row.cumulativeCs) + "</span></td>" +
        '<td data-label="Temps du segment"><span class="num">' + Calc.formatCs(row.segmentCs) + "</span></td>" +
        "</tr>"
      );
    }).join("");
    return (
      '<div class="detail-head">' +
      '<p class="detail-target num">' + Calc.formatCs(e.targetCs) + "</p>" +
      '<div class="badges">' +
      '<span class="badge">' + distanceLabel(e.distance) + "</span>" +
      '<span class="badge badge--soft">' + basinLabel(e.basin) + "</span>" +
      '<span class="badge badge--mode">' + MODE_LABEL[e.mode] + "</span>" +
      "</div>" +
      '<p class="detail-meta">' + e.segments.length + " longueurs · " + Calc.formatCs(Math.round(avgPerLength(e))) +
      " de moyenne par longueur · Enregistré le " + dateTimeLabel(e.createdAt) + "</p>" +
      "</div>" +
      '<p class="results-note">Temps objectif visé (non chronométré en compétition).</p>' +
      '<div class="table-wrap"><table class="split-table">' +
      '<thead><tr><th scope="col">Distance</th><th scope="col">Temps cumulé</th><th scope="col">Temps du segment</th></tr></thead>' +
      "<tbody>" + body + "</tbody></table></div>"
    );
  }

  function openDetail(id) {
    var e = Store.getEntryById(id);
    if (!e) {
      toast("Ce calcul n'existe plus.", { kind: "error" });
      refreshHistory();
      if (state.route === "historique") renderHistory();
      return;
    }
    state.detailId = id;
    $("detailTitle").textContent = distanceLabel(e.distance) + " — " + Calc.formatCs(e.targetCs);
    $("detailContent").innerHTML = rowHtml(e);
    $("detailModal").hidden = false;
    document.body.classList.add("modal-open");
    $("detailClose").focus({ preventScroll: true });
  }

  function closeDetail() {
    state.detailId = null;
    $("detailModal").hidden = true;
    document.body.classList.remove("modal-open");
  }

  /* ============================================================
   * ANALYSE
   * ============================================================ */

  function renderAnalysis() {
    refreshHistory();
    var all = state.history;
    var asc = sortByCreatedAsc(all);
    var count = all.length;

    $("anTotal").textContent = String(count);

    var dCounts = countByDistance(all);
    var top = topDistance(all);
    if (top !== null) {
      $("anTopDistance").textContent = distanceLabel(top);
      $("anTopDistanceSub").textContent = dCounts[top] + (dCounts[top] > 1 ? " calculs sur cette distance" : " calcul sur cette distance");
    } else {
      $("anTopDistance").textContent = "–";
      $("anTopDistanceSub").textContent = "Aucun calcul";
    }

    var bCounts = countByBasin(all);
    if (count) {
      var dome = bCounts[25] >= bCounts[50] ? 25 : 50;
      var pct = Math.round((bCounts[dome] / count) * 100);
      $("anTopBasin").textContent = dome + " m";
      $("anTopBasinSub").textContent = bCounts[dome] + " calculs · " + pct + " %";
    } else {
      $("anTopBasin").textContent = "–";
      $("anTopBasinSub").textContent = "Aucun calcul";
    }

    var distinct = Object.keys(dCounts).length;
    $("anDistinct").textContent = String(distinct);

    /* Barres par distance */
    var items = [];
    Calc.DISTANCES.forEach(function (d) {
      if (dCounts[d]) items.push({ label: distanceLabel(d), value: dCounts[d] });
    });
    var distWrap = $("distChartWrap");
    var distEmpty = $("emptyDistances");
    if (items.length) {
      distWrap.hidden = false;
      distEmpty.hidden = true;
      Charts.distances($("chartDistances"), items, "distances");
    } else {
      distWrap.hidden = true;
      distEmpty.hidden = false;
    }

    /* Anneau des bassins */
    var basinWrap = $("basinChartWrap");
    var basinEmpty = $("emptyBasins");
    if (count) {
      basinWrap.hidden = false;
      basinEmpty.hidden = true;
      Charts.basins($("chartBasins"), bCounts[25], bCounts[50]);
    } else {
      basinWrap.hidden = true;
      basinEmpty.hidden = false;
    }

    /* Évolution : distances présentes, triées par nombre de calculs décroissant */
    var evoSelect = $("evoDistance");
    var present = Calc.DISTANCES.filter(function (d) {
      return !!dCounts[d];
    }).sort(function (a, b) {
      return dCounts[b] - dCounts[a] || a - b;
    });
    if (!present.length) {
      state.evoDistance = null;
      evoSelect.innerHTML = "";
      evoSelect.disabled = true;
      $("evoChartWrap").hidden = true;
      $("emptyEvolution").hidden = false;
      $("emptyEvolution").querySelector("p").textContent = "Aucun calcul enregistré : l'évolution des objectifs apparaîtra ici.";
    } else {
      evoSelect.disabled = false;
      if (present.indexOf(state.evoDistance) === -1) state.evoDistance = present[0];
      evoSelect.innerHTML = present.map(function (d) {
        return '<option value="' + d + '"' + (d === state.evoDistance ? " selected" : "") + ">" + distanceLabel(d) + " (" + dCounts[d] + ")</option>";
      }).join("");
      renderEvolutionChart(asc);
    }

    /* Tableau des objectifs enregistrés */
    renderGoalsTable(all, dCounts);
  }

  function renderEvolutionChart(asc) {
    var dist = state.evoDistance;
    var points = asc.filter(function (e) {
      return e.distance === dist;
    }).map(function (e) {
      var d = toDate(e.createdAt);
      return {
        label: d ? fmtShort.format(d) : "–",
        fullLabel: dateTimeLabel(e.createdAt),
        cs: e.targetCs,
      };
    });
    var wrap = $("evoChartWrap");
    var empty = $("emptyEvolution");
    if (!points.length) {
      wrap.hidden = true;
      empty.hidden = false;
      empty.querySelector("p").textContent = "Aucun objectif enregistré sur cette distance.";
      Charts.destroy("evolution");
      return;
    }
    wrap.hidden = false;
    empty.hidden = true;
    Charts.evolution($("chartEvolution"), points);
  }

  function renderGoalsTable(all, dCounts) {
    var wrapEl = $("anGoalsWrap");
    if (!all.length) {
      wrapEl.innerHTML = '<div class="empty empty--inline"><p>Aucun temps objectif enregistré pour le moment.</p></div>';
      return;
    }
    var desc = sortByCreatedDesc(all);
    var latest = {};
    desc.forEach(function (e) {
      if (!latest[e.distance]) latest[e.distance] = e;
    });
    var rows = Calc.DISTANCES.filter(function (d) {
      return !!latest[d];
    }).map(function (d) {
      var e = latest[d];
      return (
        "<tr>" +
        '<td data-label="Distance"><span class="num">' + distanceLabel(d) + "</span></td>" +
        '<td data-label="Dernier objectif"><strong class="num">' + Calc.formatCs(e.targetCs) + "</strong> <span class=\"muted\">(" + basinLabel(e.basin) + ")</span></td>" +
        '<td data-label="Mode"><span class="badge badge--mode">' + MODE_LABEL[e.mode] + "</span></td>" +
        '<td data-label="Calculs"><span class="num">' + dCounts[d] + "</span></td>" +
        '<td data-label="Date"><span class="num">' + dateLabel(e.createdAt) + "</span></td>" +
        "</tr>"
      );
    }).join("");
    wrapEl.innerHTML =
      '<div class="table-wrap"><table class="split-table goals-table">' +
      '<thead><tr><th scope="col">Distance</th><th scope="col">Dernier objectif</th><th scope="col">Mode</th><th scope="col">Calculs</th><th scope="col">Date</th></tr></thead>' +
      "<tbody>" + rows + "</tbody></table></div>";
  }

  /* ============================================================
   * PARAMÈTRES
   * ============================================================ */

  function renderSettings() {
    refreshHistory();
    var s = state.settings;
    $("setName").value = s.swimmerName;
    $("setBasin").value = String(s.defaultBasin);
    $("setDistance").value = String(s.defaultDistance);
    var n = state.history.length;
    $("clearHistoryInfo").textContent =
      n === 0
        ? "Aucun calcul enregistré. Vos futurs calculs resteront stockés uniquement dans ce navigateur."
        : n + (n > 1 ? " calculs sont enregistrés" : " calcul est enregistré") + " dans ce navigateur. Aucune donnée n'est envoyée en ligne.";
    disarmClear();
    $("clearHistoryStatus").textContent = "";
    $("settingsStatus").textContent = "";
    $("settingsStatus").className = "save-status";
  }

  function saveSettings() {
    var payload = {
      swimmerName: $("setName").value.trim(),
      defaultBasin: Number($("setBasin").value),
      defaultDistance: Number($("setDistance").value),
    };
    var res = Store.saveSettings(payload);
    var st = $("settingsStatus");
    if (!res.ok) {
      st.textContent = res.error || "Enregistrement impossible.";
      st.className = "save-status is-error";
      toast(res.error || "Enregistrement impossible.", { kind: "error" });
      return;
    }
    state.settings = Store.loadSettings();
    delete $("calcForm").dataset.touched;
    if (!state.calc) applyDefaultCalcSelection();
    st.textContent = "Préférences enregistrées.";
    st.className = "save-status is-ok";
    toast("Préférences enregistrées.");
  }

  function disarmClear() {
    state.clearArmed = false;
    clearTimeout(state.clearTimer);
    var btn = $("clearHistoryBtn");
    btn.textContent = "Effacer tout l'historique";
    btn.classList.remove("is-armed");
  }

  function onClearHistory() {
    refreshHistory();
    if (!state.history.length) {
      var st = $("clearHistoryStatus");
      st.textContent = "Aucun calcul à supprimer.";
      st.className = "save-status";
      return;
    }
    if (!state.clearArmed) {
      state.clearArmed = true;
      var btn = $("clearHistoryBtn");
      btn.textContent = "Confirmer la suppression définitive";
      btn.classList.add("is-armed");
      state.clearTimer = setTimeout(disarmClear, 5000);
      return;
    }
    disarmClear();
    var res = Store.clearHistory();
    var status = $("clearHistoryStatus");
    if (!res.ok) {
      status.textContent = res.error || "Suppression impossible.";
      status.className = "save-status is-error";
      return;
    }
    state.selected = {};
    closeCompare();
    refreshHistory();
    renderSettings();
    $("clearHistoryStatus").textContent = "Historique effacé.";
    $("clearHistoryStatus").className = "save-status is-ok";
    toast("Historique effacé.");
  }

  /* ============================================================
   * INITIALISATION ET ÉVÉNEMENTS
   * ============================================================ */

  function bindEvents() {
    /* Navigation mobile */
    $("menuBtn").addEventListener("click", function () {
      setSidebar(!document.body.classList.contains("sidebar-open"));
    });
    $("sidebarClose").addEventListener("click", function () {
      setSidebar(false);
    });
    $("sidebarOverlay").addEventListener("click", function () {
      setSidebar(false);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".nav-item"), function (a) {
      a.addEventListener("click", function () {
        setSidebar(false);
      });
    });

    /* Calculateur */
    var form = $("calcForm");
    form.addEventListener("submit", onSubmitCalc);
    form.addEventListener("input", function (e) {
      form.dataset.touched = "1";
      if (e.target.name === "min" || e.target.name === "sec" || e.target.name === "hun") updateTimePreview();
      if (e.target.name === "mode") updateModeHint();
    });
    form.addEventListener("change", function (e) {
      if (e.target.name === "mode") updateModeHint();
    });
    $("calcResetBtn").addEventListener("click", onCalcReset);
    $("saveCalcBtn").addEventListener("click", onSaveCalc);
    $("resetCustomBtn").addEventListener("click", resetCustomToRegular);
    $("resRows").addEventListener("input", onSplitInput);
    $("resRows").addEventListener("change", onSplitChange);

    /* Historique */
    $("histSearch").addEventListener("input", function () {
      state.filters.q = this.value;
      renderHistory();
    });
    $("histDistance").addEventListener("change", function () {
      state.filters.distance = this.value;
      renderHistory();
    });
    $("histBasin").addEventListener("change", function () {
      state.filters.basin = this.value;
      renderHistory();
    });
    $("histSort").addEventListener("change", function () {
      state.filters.sort = this.value;
      renderHistory();
    });
    $("histClearFilters").addEventListener("click", clearFilters);
    $("compareBtn").addEventListener("click", function () {
      var ids = selectedIds();
      if (ids.length < 2) return;
      renderCompare(ids.slice(0, MAX_COMPARE));
    });
    $("compareClose").addEventListener("click", function () {
      closeCompare();
      renderHistory();
    });
    $("deleteSelectedBtn").addEventListener("click", deleteSelected);
    $("histList").addEventListener("click", onHistoryListClick);
    $("histList").addEventListener("change", onHistoryListChange);
    $("histEmpty").addEventListener("click", onHistoryListClick);

    /* Analyse */
    $("evoDistance").addEventListener("change", function () {
      state.evoDistance = Number(this.value);
      var asc = sortByCreatedAsc(state.history);
      Charts.destroy("evolution");
      renderEvolutionChart(asc);
    });

    /* Paramètres */
    $("saveSettingsBtn").addEventListener("click", saveSettings);
    $("clearHistoryBtn").addEventListener("click", onClearHistory);
    $("setName").addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        saveSettings();
      }
    });

    /* Détail : ouverture depuis le tableau de bord et l'historique */
    document.addEventListener("click", function (e) {
      var opener = e.target.closest ? e.target.closest("[data-open]") : null;
      if (opener && !opener.closest("#histList") && !opener.closest("#histEmpty")) {
        openDetail(opener.getAttribute("data-open"));
      }
    });
    $("detailClose").addEventListener("click", closeDetail);
    $("detailModal").addEventListener("click", function (e) {
      if (e.target === this) closeDetail();
    });

    /* Clavier */
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!$("detailModal").hidden) closeDetail();
        else if (document.body.classList.contains("sidebar-open")) setSidebar(false);
      }
      /* Piège simple du focus dans la modale */
      if (e.key === "Tab" && !$("detailModal").hidden) {
        var focusables = $("detailModal").querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 960 && document.body.classList.contains("sidebar-open")) setSidebar(false);
    });

    window.addEventListener("hashchange", route);
  }

  function init() {
    if (!Store.isAvailable()) {
      toast("Stockage local indisponible : l'historique ne pourra pas être conservé.", { kind: "error", duration: 6000 });
    }
    bindEvents();
    updateTimePreview();
    updateModeHint();
    route();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
