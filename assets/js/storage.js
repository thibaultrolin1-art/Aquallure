/*
 * Objectif nage — Stockage local (storage.js)
 * ------------------------------------------------------------
 * Isole tous les accès aux données. Remplacer ce module par un client
 * cloud (Supabase, API REST…) suffira pour ajouter la synchronisation.
 *
 * Clés localStorage :
 *   aquallure.history.v1   : liste des calculs enregistrés
 *   aquallure.settings.v1  : préférences
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(root);
  } else {
    root.AquallureStorage = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var HISTORY_KEY = "aquallure.history.v1";
  var SETTINGS_KEY = "aquallure.settings.v1";
  var Calc = root.AquallureCalc || (typeof require === "function" ? require("./calc.js") : null);

  var DEFAULT_SETTINGS = {
    swimmerName: "",
    defaultBasin: 25,
    defaultDistance: 100,
  };

  function getStorage() {
    try {
      var s = root.localStorage;
      if (!s) return null;
      var probe = "__aquallure_probe__";
      s.setItem(probe, "1");
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }

  function isAvailable() {
    return getStorage() !== null;
  }

  function makeId() {
    return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function isValidEntry(e) {
    if (!e || typeof e !== "object") return false;
    if (typeof e.id !== "string" || !e.id) return false;
    if (Calc.BASINS.indexOf(e.basin) === -1) return false;
    if (Calc.DISTANCES.indexOf(e.distance) === -1) return false;
    if (typeof e.targetCs !== "number" || !isFinite(e.targetCs) || e.targetCs <= 0) return false;
    if (e.mode !== "regular" && e.mode !== "custom") return false;
    var count = Calc.lengthsFor(e.basin, e.distance);
    if (!Array.isArray(e.segments) || e.segments.length !== count) return false;
    var sum = 0;
    for (var i = 0; i < e.segments.length; i++) {
      var v = e.segments[i];
      if (typeof v !== "number" || Math.floor(v) !== v || v <= 0) return false;
      sum += v;
    }
    if (sum !== e.targetCs) return false;
    if (typeof e.createdAt !== "string" || isNaN(new Date(e.createdAt).getTime())) return false;
    return true;
  }

  function loadHistory() {
    var s = getStorage();
    if (!s) return [];
    try {
      var raw = s.getItem(HISTORY_KEY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.filter(isValidEntry);
    } catch (e) {
      return [];
    }
  }

  function saveHistory(list) {
    var s = getStorage();
    if (!s) return false;
    try {
      s.setItem(HISTORY_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Crée une entrée à partir d'un résultat du moteur de calcul. */
  function createEntry(calcResult, now) {
    var date = now instanceof Date ? now : new Date();
    return {
      id: makeId(),
      createdAt: date.toISOString(),
      distance: calcResult.distance,
      basin: calcResult.basin,
      targetCs: calcResult.targetCs,
      mode: calcResult.mode,
      segments: calcResult.segments.slice(),
    };
  }

  function addEntry(entry) {
    if (!isValidEntry(entry)) return { ok: false, error: "Calcul invalide." };
    var list = loadHistory();
    list.push(entry);
    if (!saveHistory(list)) return { ok: false, error: "Stockage local indisponible." };
    return { ok: true, entry: entry };
  }

  function deleteEntry(id) {
    var list = loadHistory();
    var next = list.filter(function (e) {
      return e.id !== id;
    });
    if (next.length === list.length) return { ok: false, error: "Calcul introuvable." };
    if (!saveHistory(next)) return { ok: false, error: "Stockage local indisponible." };
    return { ok: true };
  }

  function deleteMany(ids) {
    var set = {};
    ids.forEach(function (id) {
      set[id] = true;
    });
    var list = loadHistory();
    var next = list.filter(function (e) {
      return !set[e.id];
    });
    if (!saveHistory(next)) return { ok: false, error: "Stockage local indisponible." };
    return { ok: true, removed: list.length - next.length };
  }

  function clearHistory() {
    var s = getStorage();
    if (!s) return { ok: false, error: "Stockage local indisponible." };
    try {
      s.removeItem(HISTORY_KEY);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: "Stockage local indisponible." };
    }
  }

  function getEntryById(id) {
    var list = loadHistory();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  /* ---------- Préférences ---------- */

  function normalizeSettings(s) {
    var out = {
      swimmerName: typeof s.swimmerName === "string" ? s.swimmerName.slice(0, 40) : "",
      defaultBasin: Calc.BASINS.indexOf(s.defaultBasin) !== -1 ? s.defaultBasin : 25,
      defaultDistance: Calc.DISTANCES.indexOf(s.defaultDistance) !== -1 ? s.defaultDistance : 100,
    };
    return out;
  }

  function loadSettings() {
    var s = getStorage();
    if (!s) return normalizeSettings({});
    try {
      var raw = s.getItem(SETTINGS_KEY);
      if (!raw) return normalizeSettings({});
      return normalizeSettings(JSON.parse(raw) || {});
    } catch (e) {
      return normalizeSettings({});
    }
  }

  function saveSettings(settings) {
    var s = getStorage();
    if (!s) return { ok: false, error: "Stockage local indisponible." };
    try {
      s.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings || {})));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: "Stockage local indisponible." };
    }
  }

  return {
    HISTORY_KEY: HISTORY_KEY,
    SETTINGS_KEY: SETTINGS_KEY,
    isAvailable: isAvailable,
    makeId: makeId,
    isValidEntry: isValidEntry,
    createEntry: createEntry,
    loadHistory: loadHistory,
    saveHistory: saveHistory,
    addEntry: addEntry,
    deleteEntry: deleteEntry,
    deleteMany: deleteMany,
    clearHistory: clearHistory,
    getEntryById: getEntryById,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
  };
});
