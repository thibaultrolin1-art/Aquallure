/*
 * Objectif nage — Moteur de calcul (calc.js)
 * ------------------------------------------------------------
 * Fonctions pures, sans dépendance à l'interface.
 * Tous les temps sont manipulés en centièmes de seconde (entiers)
 * pour éviter toute accumulation d'erreurs d'arrondi.
 *
 * Exposé en navigateur : window.AquallureCalc
 * Exposé en CommonJS  : module.exports (tests Bun)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.AquallureCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DISTANCES = [25, 50, 100, 200, 400, 800, 1500];
  var BASINS = [25, 50];
  var MODES = ["regular", "custom"];
  var MAX_CS = 180 * 60 * 100; // 3 h, garde-fou de saisie

  function isInt(n) {
    return typeof n === "number" && isFinite(n) && Math.floor(n) === n;
  }

  /* Conversion saisie (min, sec, centièmes) -> centièmes de seconde. */
  function toCs(min, sec, hun) {
    return (min * 60 + sec) * 100 + hun;
  }

  /* Validation des trois champs de temps. Retourne { ok, errors, totalCs }. */
  function validateTime(min, sec, hun) {
    var errors = [];
    var m = min === "" || min === null || min === undefined ? 0 : Number(min);
    var s = sec === "" || sec === null || sec === undefined ? 0 : Number(sec);
    var h = hun === "" || hun === null || hun === undefined ? 0 : Number(hun);

    if (!isInt(m) || m < 0 || m > 180) {
      errors.push("Les minutes doivent être un nombre entier entre 0 et 180.");
    }
    if (!isInt(s) || s < 0 || s > 59) {
      errors.push("Les secondes doivent être un nombre entier entre 0 et 59.");
    }
    if (!isInt(h) || h < 0 || h > 99) {
      errors.push("Les centièmes doivent être un nombre entier entre 0 et 99.");
    }
    if (errors.length) return { ok: false, errors: errors, totalCs: null };

    var totalCs = toCs(m, s, h);
    if (totalCs <= 0) {
      return { ok: false, errors: ["Le temps doit être supérieur à 0."], totalCs: null };
    }
    if (totalCs > MAX_CS) {
      return { ok: false, errors: ["Le temps ne doit pas dépasser 3 heures."], totalCs: null };
    }
    return { ok: true, errors: [], totalCs: totalCs };
  }

  /* Formate des centièmes en "m:ss.cc" (ou "h:mm:ss.cc" au-delà d'une heure). */
  function formatCs(cs) {
    if (typeof cs !== "number" || !isFinite(cs)) return "–";
    var sign = cs < 0 ? "-" : "";
    var abs = Math.round(Math.abs(cs));
    var hun = abs % 100;
    var totalSec = (abs - hun) / 100;
    var sec = totalSec % 60;
    var min = ((totalSec - sec) / 60) % 60;
    var hours = Math.floor(totalSec / 3600);
    var two = function (n) {
      return n < 10 ? "0" + n : String(n);
    };
    var out = two(min) + ":" + two(sec) + "." + two(hun);
    if (hours > 0) out = hours + ":" + two(min) + ":" + two(sec) + "." + two(hun);
    return sign + out;
  }

  /* Formate des centièmes en "m:ss" sans centièmes (affichage compact). */
  function formatShort(cs) {
    var full = formatCs(cs);
    return full.replace(/\.\d\d$/, "");
  }

  /* Écart signé : "+1.20" ou "-0.35". */
  function formatDelta(cs) {
    var sign = cs > 0 ? "+" : cs < 0 ? "-" : "";
    var abs = Math.abs(Math.round(cs));
    var hun = abs % 100;
    var sec = (abs - hun) / 100;
    return sign + sec + "." + (hun < 10 ? "0" + hun : hun);
  }

  /* Analyse un temps saisi librement : "29.50", "29,5", "1:02.35", "62.35". */
  function parseTimeInput(str) {
    if (typeof str !== "string") return null;
    var s = str.trim().replace(",", ".");
    if (!s) return null;
    var m = /^(?:(\d+):)?(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (m) {
      var min = m[1] ? parseInt(m[1], 10) : 0;
      var sec = parseInt(m[2], 10);
      var frac = m[3] ? (m[3].length === 1 ? m[3] + "0" : m[3]) : "00";
      var hun = parseInt(frac, 10);
      if (sec > 59 && !m[1]) {
        /* seconds seuls au-delà de 59 (ex : 75.20) : on accepte comme secondes */
      } else if (sec > 59) {
        return null;
      }
      var cs = toCs(min, sec, hun);
      return cs > 0 && cs <= MAX_CS ? cs : null;
    }
    /* Nombre décimal brut de secondes : "62.35" */
    var m2 = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (m2) {
      var secs = parseInt(m2[1], 10);
      var fr = m2[2] ? (m2[2].length === 1 ? m2[2] + "0" : m2[2]) : "00";
      var cs2 = secs * 100 + parseInt(fr, 10);
      return cs2 > 0 && cs2 <= MAX_CS ? cs2 : null;
    }
    return null;
  }

  /* Nombre de longueurs pour un bassin et une distance. */
  function lengthsFor(basin, distance) {
    if (BASINS.indexOf(basin) === -1 || DISTANCES.indexOf(distance) === -1) return 0;
    return Math.ceil(distance / basin);
  }

  /*
   * Répartition régulière : la somme des segments vaut exactement totalCs.
   * Les centièmes restants sont attribués aux dernières longueurs (1 centième chacune).
   * Exemple : 1:00.01 sur 100 m en bassin de 25 m → 15.00 / 15.00 / 15.00 / 15.01.
   */
  function regularSegments(totalCs, count) {
    if (!isInt(totalCs) || totalCs <= 0 || !isInt(count) || count <= 0) return [];
    if (totalCs < count) return [];
    var base = Math.floor(totalCs / count);
    var rest = totalCs - base * count;
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push(base + (i >= count - rest ? 1 : 0));
    }
    return out;
  }

  /*
   * Construit les lignes de passage à partir des durées de segment.
   * rows[i] = { index, distance, segmentCs, cumulativeCs }
   */
  function buildRows(basin, distance, segments) {
    var count = lengthsFor(basin, distance);
    if (segments.length !== count) return [];
    var rows = [];
    var cum = 0;
    for (var i = 0; i < count; i++) {
      cum += segments[i];
      rows.push({
        index: i + 1,
        distance: Math.min((i + 1) * basin, distance),
        segmentCs: segments[i],
        cumulativeCs: cum,
      });
    }
    return rows;
  }

  function validateCustomSegments(segments, count) {
    var errors = [];
    if (!Array.isArray(segments) || segments.length !== count) {
      return { ok: false, errors: ["Le nombre de segments ne correspond pas à la distance."] };
    }
    for (var i = 0; i < count; i++) {
      var v = segments[i];
      if (!isInt(v) || v <= 0) {
        errors.push("Longueur " + (i + 1) + " : le temps doit être supérieur à 0.");
      }
    }
    return { ok: errors.length === 0, errors: errors };
  }

  /*
   * Calcul complet.
   * params = {
   *   basin: 25 | 50,
   *   distance: 25 | 50 | 100 | 200 | 400 | 800 | 1500,
   *   min, sec, hun,            // temps objectif saisi
   *   mode: "regular" | "custom",
   *   segments: [cs, ...]       // uniquement en mode custom
   * }
   * Retourne { ok, errors, ... } ou { ok: false, errors }.
   */
  function calculate(params) {
    var p = params || {};
    var errors = [];

    if (BASINS.indexOf(p.basin) === -1) {
      errors.push("Choisissez un bassin de 25 m ou de 50 m.");
    }
    if (DISTANCES.indexOf(p.distance) === -1) {
      errors.push("Choisissez une distance valide.");
    }
    var mode = p.mode === "custom" ? "custom" : "regular";
    if (MODES.indexOf(p.mode) === -1 && p.mode !== undefined) {
      errors.push("Mode de calcul inconnu.");
    }
    if (errors.length) return { ok: false, errors: errors };

    var time = validateTime(p.min, p.sec, p.hun);
    if (!time.ok) return { ok: false, errors: time.errors };

    var count = lengthsFor(p.basin, p.distance);
    if (time.totalCs < count) {
      return {
        ok: false,
        errors: ["Temps trop court : il faut au moins 0,01 s par longueur (" + count + " longueurs)."],
      };
    }
    var segments;

    if (mode === "custom") {
      var check = validateCustomSegments(p.segments, count);
      if (!check.ok) return { ok: false, errors: check.errors };
      segments = p.segments.slice();
    } else {
      segments = regularSegments(time.totalCs, count);
    }

    var rows = buildRows(p.basin, p.distance, segments);
    var totalCs = rows.length ? rows[rows.length - 1].cumulativeCs : 0;

    return {
      ok: true,
      errors: [],
      basin: p.basin,
      distance: p.distance,
      mode: mode,
      inputCs: time.totalCs,
      targetCs: totalCs,
      lengths: count,
      segments: segments,
      rows: rows,
      avgPerLengthCs: totalCs / count,
      avgPer100Cs: (totalCs * 100) / p.distance,
    };
  }

  return {
    DISTANCES: DISTANCES,
    BASINS: BASINS,
    MODES: MODES,
    toCs: toCs,
    validateTime: validateTime,
    formatCs: formatCs,
    formatShort: formatShort,
    formatDelta: formatDelta,
    parseTimeInput: parseTimeInput,
    lengthsFor: lengthsFor,
    regularSegments: regularSegments,
    buildRows: buildRows,
    validateCustomSegments: validateCustomSegments,
    calculate: calculate,
  };
});
