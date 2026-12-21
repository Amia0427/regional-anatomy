/* ==========================================================================
   Regional Anatomy Study Library — Quiz Bank Interactive Workspace
   Multi-Dimensional Filters, URL ?region= Deep-Link, Live Progress & Wrong-Book
   100% Offline file:// Safe
   ========================================================================== */
(function (global, doc) {
  "use strict";

  var VALID_REGIONS = {
    "lower-limb": true,
    "upper-limb": true,
    "neck": true,
    "thorax": true,
    "abdomen": true,
    "pelvis-perineum": true
  };

  var state = {
    region: "all",
    type: "all",
    origin: "all",
    status: "all",
    search: "",
    viewMode: "all",  // "all" | "paged"
    page: 1,
    pageSize: 30,
    highlightedId: ""
  };

  function getAllQuestions() {
    if (global.RA_DATA && Array.isArray(global.RA_DATA.allQuizzes)) {
      return global.RA_DATA.allQuizzes.slice();
    }
    return [];
  }

  function getProgress() {
    if (global.RA_QUIZ_ENGINE && typeof global.RA_QUIZ_ENGINE.getProgress === "function") {
      return global.RA_QUIZ_ENGINE.getProgress();
    }
    return { answers: {}, wrongIds: [] };
  }

  function isCurrentAnswer(ans) {
    if (global.RA_QUIZ_ENGINE && typeof global.RA_QUIZ_ENGINE.isCurrentEditionAnswer === "function") {
      return global.RA_QUIZ_ENGINE.isCurrentEditionAnswer(ans);
    }
    return Boolean(ans);
  }

  function getFilteredQuestions() {
    var all = getAllQuestions();
    var prog = getProgress();
    var answers = prog.answers || {};
    var wrongSet = Object.create(null);
    var wrongIds = prog.wrongIds || [];
    for (var w = 0; w < wrongIds.length; w++) {
      wrongSet[wrongIds[w]] = true;
    }

    var q = (state.search || "").trim().toLowerCase();
    var tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    return all.filter(function (item) {
      if (state.region !== "all" && item.region !== state.region) {
        return false;
      }
      if (state.type !== "all" && item.type !== state.type) {
        return false;
      }
      if (state.origin !== "all" && item.origin !== state.origin) {
        return false;
      }
      if (state.status === "unanswered" && isCurrentAnswer(answers[item.id])) {
        return false;
      }
      if (state.status === "wrong" && !wrongSet[item.id]) {
        return false;
      }
      if (tokens.length > 0) {
        var opts = Array.isArray(item.options) ? item.options.join(" ") : "";
        var ans = Array.isArray(item.answer) ? item.answer.join(" ") : String(item.answer || "");
        var pts = Array.isArray(item.scoringPoints) ? item.scoringPoints.join(" ") : "";
        var hay = [
          item.id,
          item.stem,
          opts,
          ans,
          pts,
          item.explanation,
          item.sourceRef,
          item.origin
        ].join(" ").toLowerCase();
        for (var t = 0; t < tokens.length; t++) {
          if (hay.indexOf(tokens[t]) === -1) return false;
        }
      }
      return true;
    });
  }

  function refreshStats(filteredList) {
    var all = getAllQuestions();
    var filtered = Array.isArray(filteredList) ? filteredList : getFilteredQuestions();
    var prog = getProgress();
    var answers = prog.answers || {};
    var wrongCount = Array.isArray(prog.wrongIds) ? prog.wrongIds.length : 0;

    var doneCount = 0;
    var correctCount = 0;
    for (var i = 0; i < all.length; i++) {
      var ans = answers[all[i].id];
      if (isCurrentAnswer(ans)) {
        doneCount++;
        if (ans.isCorrect) correctCount++;
      }
    }
    var accuracy = doneCount > 0 ? Math.round((correctCount / doneCount) * 100) : 0;

    var elTotal = doc.getElementById("qb-stat-total");
    var elFiltSub = doc.getElementById("qb-stat-filtered-sub");
    var elDone = doc.getElementById("qb-stat-done");
    var elAcc = doc.getElementById("qb-stat-accuracy");
    var elCorrSub = doc.getElementById("qb-stat-correct-sub");
    var elWrong = doc.getElementById("qb-stat-wrong");
    var elBadge = doc.getElementById("qb-list-badge");
    var elSum = doc.getElementById("qb-summary-bar");

    if (elTotal) elTotal.textContent = String(all.length);
    if (elFiltSub) elFiltSub.textContent = "当前筛选 " + filtered.length + " 题";
    if (elDone) elDone.textContent = String(doneCount);
    if (elAcc) elAcc.textContent = accuracy + "%";
    if (elCorrSub) elCorrSub.textContent = "答对 " + correctCount + " 题";
    if (elWrong) elWrong.textContent = String(wrongCount);
    if (elBadge) elBadge.textContent = "当前 " + filtered.length + " 题";

    if (elSum) {
      if (all.length === 0) {
        elSum.textContent = "暂未检测到区域题库数据（请确认各区域 data-*.js 已加载）。";
      } else {
        elSum.textContent = "已筛选出 " + filtered.length + " / " + all.length + " 题 · 全库已作答 " + doneCount + " 题 · 错题本共 " + wrongCount + " 题";
      }
    }
  }

  function updateFilterChipsUI() {
    var regBtns = doc.querySelectorAll("[data-qb-region]");
    for (var i = 0; i < regBtns.length; i++) {
      regBtns[i].classList.toggle("is-active", regBtns[i].getAttribute("data-qb-region") === state.region);
    }

    var typeBtns = doc.querySelectorAll("[data-qb-type]");
    for (var j = 0; j < typeBtns.length; j++) {
      typeBtns[j].classList.toggle("is-active", typeBtns[j].getAttribute("data-qb-type") === state.type);
    }

    var orgBtns = doc.querySelectorAll("[data-qb-origin]");
    for (var k = 0; k < orgBtns.length; k++) {
      orgBtns[k].classList.toggle("is-active", orgBtns[k].getAttribute("data-qb-origin") === state.origin);
    }

    var stBtns = doc.querySelectorAll("[data-qb-status]");
    for (var m = 0; m < stBtns.length; m++) {
      stBtns[m].classList.toggle("is-active", stBtns[m].getAttribute("data-qb-status") === state.status);
    }

    var viewBtns = doc.querySelectorAll("[data-qb-view]");
    for (var v = 0; v < viewBtns.length; v++) {
      viewBtns[v].classList.toggle("is-active", viewBtns[v].getAttribute("data-qb-view") === state.viewMode);
    }

    var searchEl = doc.getElementById("qb-search-input");
    if (searchEl && searchEl.value !== state.search) {
      searchEl.value = state.search;
    }
  }

  function renderQuestions() {
    updateFilterChipsUI();
    var filtered = getFilteredQuestions();
    refreshStats(filtered);

    var container = doc.getElementById("qb-question-container");
    var pagBar = doc.getElementById("qb-pagination-bar");
    var pageInfo = doc.getElementById("qb-page-info");
    var prevBtn = doc.getElementById("qb-prev-page-btn");
    var nextBtn = doc.getElementById("qb-next-page-btn");

    if (!container) return;

    var toRender = filtered;
    if (state.viewMode === "paged" && filtered.length > state.pageSize) {
      var totalPages = Math.ceil(filtered.length / state.pageSize);
      if (state.page < 1) state.page = 1;
      if (state.page > totalPages) state.page = totalPages;
      var start = (state.page - 1) * state.pageSize;
      toRender = filtered.slice(start, start + state.pageSize);
      if (pagBar) pagBar.style.display = "flex";
      if (pageInfo) pageInfo.textContent = "第 " + state.page + " / " + totalPages + " 页（共 " + filtered.length + " 题）";
      if (prevBtn) prevBtn.disabled = state.page <= 1;
      if (nextBtn) nextBtn.disabled = state.page >= totalPages;
    } else {
      if (pagBar) pagBar.style.display = "none";
    }

    if (global.RA_QUIZ_ENGINE && typeof global.RA_QUIZ_ENGINE.renderQuestionList === "function") {
      global.RA_QUIZ_ENGINE.renderQuestionList(container, toRender, {
        showRemoveWrong: true,
        onUpdate: function () {
          if (state.status === "wrong") {
            renderQuestions();
          } else {
            refreshStats();
          }
        }
      });
    } else {
      container.innerHTML = '<div class="card text-muted">题库引擎未加载，请检查 core.js。</div>';
    }

    if (state.highlightedId) {
      var targetCard = doc.getElementById(state.highlightedId);
      if (targetCard) {
        targetCard.classList.add("is-deeplink-highlight");
      }
    }
  }

  function applyQueryRegion() {
    try {
      var params = new URLSearchParams(global.location.search || "");
      var regionParam = params.get("region");
      if (regionParam && VALID_REGIONS[regionParam]) {
        state.region = regionParam;
      }
    } catch (e) {
      // Fallback manual query parse
      var search = String((global.location && global.location.search) || "");
      var match = search.match(/[?&]region=([^&]+)/);
      if (match && match[1]) {
        var decoded = decodeURIComponent(match[1]);
        if (VALID_REGIONS[decoded]) state.region = decoded;
      }
    }
  }

  function handleDeepLink() {
    var rawHash = (global.location && global.location.hash) || "";
    if (!rawHash || rawHash.length <= 1) return;
    var targetId = "";
    try {
      targetId = decodeURIComponent(rawHash.slice(1));
    } catch (e) {
      targetId = rawHash.slice(1);
    }
    if (!targetId) return;

    var all = getAllQuestions();
    var found = false;
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === targetId) {
        found = true;
        break;
      }
    }
    if (!found) return;

    // Reset filters so deep-linked question from search modal is guaranteed visible
    state.region = "all";
    state.type = "all";
    state.origin = "all";
    state.status = "all";
    state.search = "";
    state.viewMode = "all";
    state.highlightedId = targetId;
    renderQuestions();

    var cardEl = doc.getElementById(targetId);
    if (cardEl) {
      setTimeout(function () {
        cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    }
  }

  function bindEvents() {
    var filterPanel = doc.getElementById("qb-filter-panel");
    if (filterPanel) {
      filterPanel.addEventListener("click", function (e) {
        var regBtn = e.target.closest ? e.target.closest("[data-qb-region]") : null;
        if (regBtn) {
          state.region = regBtn.getAttribute("data-qb-region");
          state.page = 1;
          state.highlightedId = "";
          renderQuestions();
          return;
        }
        var typeBtn = e.target.closest ? e.target.closest("[data-qb-type]") : null;
        if (typeBtn) {
          state.type = typeBtn.getAttribute("data-qb-type");
          state.page = 1;
          state.highlightedId = "";
          renderQuestions();
          return;
        }
        var orgBtn = e.target.closest ? e.target.closest("[data-qb-origin]") : null;
        if (orgBtn) {
          state.origin = orgBtn.getAttribute("data-qb-origin");
          state.page = 1;
          state.highlightedId = "";
          renderQuestions();
          return;
        }
        var stBtn = e.target.closest ? e.target.closest("[data-qb-status]") : null;
        if (stBtn) {
          state.status = stBtn.getAttribute("data-qb-status");
          state.page = 1;
          state.highlightedId = "";
          renderQuestions();
        }
      });
    }

    var searchInput = doc.getElementById("qb-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.search = searchInput.value;
        state.page = 1;
        state.highlightedId = "";
        renderQuestions();
      });
    }

    var resetFiltersBtn = doc.getElementById("qb-reset-filters-btn");
    if (resetFiltersBtn) {
      resetFiltersBtn.addEventListener("click", function () {
        state.region = "all";
        state.type = "all";
        state.origin = "all";
        state.status = "all";
        state.search = "";
        state.page = 1;
        state.highlightedId = "";
        renderQuestions();
      });
    }

    var quickWrong = doc.getElementById("qb-quick-wrong-btn");
    if (quickWrong) {
      quickWrong.addEventListener("click", function () {
        state.status = state.status === "wrong" ? "all" : "wrong";
        state.page = 1;
        renderQuestions();
      });
    }

    var quickSource = doc.getElementById("qb-quick-source-btn");
    if (quickSource) {
      quickSource.addEventListener("click", function () {
        state.origin = state.origin === "课件原题/原病例" ? "all" : "课件原题/原病例";
        state.page = 1;
        renderQuestions();
      });
    }

    var clearBtn = doc.getElementById("qb-clear-progress-btn");
    var confirmBar = doc.getElementById("qb-reset-confirm");
    var confirmClearBtn = doc.getElementById("qb-confirm-clear-btn");
    var cancelClearBtn = doc.getElementById("qb-cancel-clear-btn");

    if (clearBtn && confirmBar) {
      clearBtn.addEventListener("click", function () {
        confirmBar.classList.toggle("is-open");
      });
    }
    if (cancelClearBtn && confirmBar) {
      cancelClearBtn.addEventListener("click", function () {
        confirmBar.classList.remove("is-open");
      });
    }
    if (confirmClearBtn && confirmBar) {
      confirmClearBtn.addEventListener("click", function () {
        if (global.RA_QUIZ_ENGINE && typeof global.RA_QUIZ_ENGINE.resetProgress === "function") {
          global.RA_QUIZ_ENGINE.resetProgress();
        }
        confirmBar.classList.remove("is-open");
        renderQuestions();
      });
    }

    doc.addEventListener("click", function (e) {
      var viewBtn = e.target.closest ? e.target.closest("[data-qb-view]") : null;
      if (viewBtn) {
        state.viewMode = viewBtn.getAttribute("data-qb-view");
        state.page = 1;
        renderQuestions();
      }
    });

    var prevBtn = doc.getElementById("qb-prev-page-btn");
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (state.page > 1) {
          state.page--;
          renderQuestions();
          global.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    }

    var nextBtn = doc.getElementById("qb-next-page-btn");
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        state.page++;
        renderQuestions();
        global.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    global.addEventListener("hashchange", handleDeepLink);
    global.addEventListener("ra:progress-updated", function () {
      refreshStats();
    });
  }

  function init() {
    applyQueryRegion();
    bindEvents();
    renderQuestions();
    handleDeepLink();
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window, document);
