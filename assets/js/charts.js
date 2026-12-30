/*
 * Objectif nage — Graphiques (charts.js)
 * ------------------------------------------------------------
 * Habillage Chart.js (copie locale, licence MIT).
 * Toutes les séries proviennent uniquement de l'historique local réel.
 */
(function (global) {
  "use strict";

  var COLORS = {
    violet: "#6C63FF",
    turquoise: "#2EC4B6",
    blue: "#5B8DEF",
    amber: "#F2B45C",
    text: "#F8FAFC",
    muted: "#93A0B8",
    grid: "rgba(147, 160, 184, 0.10)",
    tooltipBg: "rgba(15, 22, 40, 0.97)",
    tooltipBorder: "rgba(147, 160, 184, 0.24)",
  };

  var FONT_BODY = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var FONT_NUM = '"Space Grotesk", "Inter", ui-monospace, Consolas, monospace';
  var FONT_DISPLAY = '"Manrope", "Inter", system-ui, sans-serif';

  var instances = {};
  var Calc = null;

  function fmt(cs) {
    Calc = Calc || global.AquallureCalc;
    return Calc ? Calc.formatCs(cs) : String(cs);
  }

  function ready() {
    return !!global.Chart;
  }

  function motionOk() {
    return !(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function setup() {
    if (!ready()) return;
    var Chart = global.Chart;
    Chart.defaults.color = COLORS.muted;
    Chart.defaults.font.family = FONT_BODY;
    Chart.defaults.font.size = 11;
    Chart.defaults.borderColor = COLORS.grid;
    Chart.defaults.responsive = true;
    Chart.defaults.maintainAspectRatio = false;

    var tooltip = Chart.defaults.plugins.tooltip;
    tooltip.backgroundColor = COLORS.tooltipBg;
    tooltip.borderColor = COLORS.tooltipBorder;
    tooltip.borderWidth = 1;
    tooltip.titleColor = COLORS.text;
    tooltip.titleFont = { family: FONT_DISPLAY, size: 12, weight: 700 };
    tooltip.titleMarginBottom = 6;
    tooltip.bodyColor = "#D3DCEC";
    tooltip.bodyFont = { family: FONT_NUM, size: 12, weight: 500 };
    tooltip.padding = 12;
    tooltip.cornerRadius = 10;
    tooltip.caretSize = 5;
    tooltip.displayColors = false;
  }

  function animation() {
    return motionOk() ? { duration: 550, easing: "easeOutQuart" } : false;
  }

  function destroy(id) {
    if (instances[id]) {
      try {
        instances[id].destroy();
      } catch (e) {
        /* déjà détruite */
      }
      delete instances[id];
    }
  }

  function mount(id, canvas, config) {
    if (!ready() || !canvas) return null;
    destroy(id);
    try {
      instances[id] = new global.Chart(canvas.getContext("2d"), config);
    } catch (e) {
      instances[id] = null;
    }
    return instances[id];
  }

  /* Barres : nombre de calculs par distance. */
  function distanceBars(canvas, items, id) {
    var labels = items.map(function (i) {
      return i.label;
    });
    var values = items.map(function (i) {
      return i.value;
    });
    return mount(id || "distances", canvas, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          {
            data: values,
            backgroundColor: "rgba(108, 99, 255, 0.62)",
            hoverBackgroundColor: COLORS.violet,
            borderColor: "rgba(108, 99, 255, 0.9)",
            borderWidth: 1,
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 46,
          },
        ],
      },
      options: {
        animation: animation(),
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: COLORS.muted, font: { family: FONT_NUM, size: 11 }, padding: 6 },
          },
          y: {
            beginAtZero: true,
            grid: { color: COLORS.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: COLORS.muted,
              precision: 0,
              stepSize: 1,
              maxTicksLimit: 5,
              padding: 8,
              font: { family: FONT_NUM, size: 11 },
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ctx.parsed.y + (ctx.parsed.y > 1 ? " calculs enregistrés" : " calcul enregistré");
              },
            },
          },
        },
      },
    });
  }

  /* Anneau : répartition des bassins 25 m / 50 m. */
  function basinDoughnut(canvas, data25, data50) {
    return mount("basins", canvas, {
      type: "doughnut",
      data: {
        labels: ["Bassin de 25 m", "Bassin de 50 m"],
        datasets: [
          {
            data: [data25, data50],
            backgroundColor: ["rgba(108, 99, 255, 0.9)", "rgba(46, 196, 182, 0.9)"],
            hoverBackgroundColor: [COLORS.violet, COLORS.turquoise],
            borderColor: "#121826",
            borderWidth: 3,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        animation: animation(),
        cutout: "68%",
        plugins: {
          legend: {
            display: true,
            position: "bottom",
            labels: {
              color: "#C9D3E6",
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: "circle",
              padding: 16,
              font: { family: FONT_BODY, size: 12 },
            },
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                var total = ctx.dataset.data.reduce(function (a, b) {
                  return a + b;
                }, 0);
                var pct = total ? Math.round((ctx.parsed / total) * 100) : 0;
                return ctx.parsed + (ctx.parsed > 1 ? " calculs" : " calcul") + " · " + pct + " %";
              },
            },
          },
        },
      },
    });
  }

  /* Courbe : évolution des temps objectifs enregistrés pour une distance. */
  function evolution(canvas, points) {
    return mount("evolution", canvas, {
      type: "line",
      data: {
        labels: points.map(function (p) {
          return p.label;
        }),
        datasets: [
          {
            data: points.map(function (p) {
              return p.cs;
            }),
            borderColor: COLORS.violet,
            backgroundColor: "rgba(108, 99, 255, 0.14)",
            fill: true,
            tension: 0.32,
            borderWidth: 2,
            pointRadius: points.length > 24 ? 2 : 4,
            pointHoverRadius: 6,
            pointBackgroundColor: COLORS.turquoise,
            pointBorderColor: "#121826",
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        animation: animation(),
        spanGaps: false,
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: COLORS.muted,
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 7,
              padding: 6,
              font: { family: FONT_NUM, size: 11 },
            },
          },
          y: {
            reverse: true,
            grid: { color: COLORS.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: COLORS.muted,
              maxTicksLimit: 5,
              padding: 8,
              font: { family: FONT_NUM, size: 11 },
              callback: function (value) {
                return fmt(value);
              },
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: function (items) {
                return items.length ? points[items[0].dataIndex].fullLabel : "";
              },
              label: function (ctx) {
                return "Objectif : " + fmt(ctx.parsed.y);
              },
            },
          },
        },
      },
    });
  }

  /* Pas régulier pour l'axe des distances (1, 2, 2.5 ou 5 × 10^n). */
  function niceStep(maxValue, targetTicks) {
    var raw = maxValue / targetTicks;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var norm = raw / mag;
    var step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return Math.max(1, step * mag);
  }

  /* Comparaison : temps cumulé en fonction de la distance, une courbe par calcul. */
  function comparison(canvas, series) {
    var palette = [COLORS.violet, COLORS.turquoise, COLORS.amber];
    var maxX = 0;
    series.forEach(function (s) {
      s.points.forEach(function (p) {
        if (p.x > maxX) maxX = p.x;
      });
    });
    var xStep = niceStep(maxX || 100, 6);
    return mount("compare", canvas, {
      type: "line",
      data: {
        datasets: series.map(function (s, i) {
          var color = palette[i % palette.length];
          return {
            label: s.label,
            data: s.points,
            borderColor: color,
            backgroundColor: color,
            fill: false,
            tension: 0.25,
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: color,
            pointBorderColor: "#121826",
            pointBorderWidth: 1.5,
          };
        }),
      },
      options: {
        animation: animation(),
        parsing: false,
        scales: {
          x: {
            type: "linear",
            title: {
              display: true,
              text: "Distance (m)",
              color: COLORS.muted,
              font: { family: FONT_BODY, size: 11 },
              padding: 6,
            },
            grid: { color: COLORS.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: COLORS.muted,
              padding: 6,
              stepSize: xStep,
              autoSkip: false,
              font: { family: FONT_NUM, size: 11 },
              callback: function (v) {
                return v + " m";
              },
            },
          },
          y: {
            reverse: true,
            title: {
              display: true,
              text: "Temps cumulé",
              color: COLORS.muted,
              font: { family: FONT_BODY, size: 11 },
              padding: 6,
            },
            grid: { color: COLORS.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: COLORS.muted,
              maxTicksLimit: 5,
              padding: 8,
              font: { family: FONT_NUM, size: 11 },
              callback: function (value) {
                return fmt(value);
              },
            },
          },
        },
        plugins: {
          legend: {
            display: true,
            position: "bottom",
            labels: {
              color: "#C9D3E6",
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: "circle",
              padding: 14,
              font: { family: FONT_BODY, size: 12 },
            },
          },
          tooltip: {
            callbacks: {
              title: function (items) {
                return items.length ? items[0].parsed.x + " m" : "";
              },
              label: function (ctx) {
                return ctx.dataset.label + " : " + fmt(ctx.parsed.y);
              },
            },
          },
        },
      },
    });
  }

  setup();

  global.AquallureCharts = {
    colors: COLORS,
    ready: ready,
    setup: setup,
    destroy: destroy,
    distances: distanceBars,
    basins: basinDoughnut,
    evolution: evolution,
    comparison: comparison,
  };
})(typeof window !== "undefined" ? window : this);
