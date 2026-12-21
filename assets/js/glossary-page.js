/* ==========================================================================
   Regional Anatomy Study Library — Glossary Interactive Workspace
   4 Modes: 精讲列表 | 遮罩背诵 | 闪卡自测 | 中英互测 + Deep-Link & Mastery Sync
   100% Offline file:// Safe
   ========================================================================== */
(function (global, doc) {
  "use strict";

  var KEYS = (global.RA_APP && global.RA_APP.KEYS) || {
    GLOSSARY: "ra_glossary_mastery"
  };

  function getStorage() {
    if (global.RA_APP && global.RA_APP.storage) return global.RA_APP.storage;
    if (global.RA_STORAGE) return global.RA_STORAGE;
    var mem = Object.create(null);
    return {
      getJson: function (k, fb) { return mem[k] || fb; },
      setJson: function (k, v) { mem[k] = v; }
    };
  }

  function escapeHtml(str) {
    if (global.RA_APP && typeof global.RA_APP.escapeHtml === "function") {
      return global.RA_APP.escapeHtml(str);
    }
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeEn(str) {
    var s = String(str == null ? "" : str).replace(/[\uFF01-\uFF5E]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    });
    return s
      .toLowerCase()
      .replace(/['’‘′`\-–—_.,:;()\[\]{}]/g, " ")
      .replace(/\s+/g, "")
      .trim();
  }

  function getAllTerms() {
    var list = (global.RA_DATA && Array.isArray(global.RA_DATA.glossary))
      ? global.RA_DATA.glossary.slice()
      : [];
    list.sort(function (a, b) {
      if (Boolean(a.isMandatory) !== Boolean(b.isMandatory)) {
        return a.isMandatory ? -1 : 1;
      }
      return (a.order || 999) - (b.order || 999);
    });
    return list;
  }

  function getRegionMeta(regionId) {
    var regions = (global.RA_DATA && global.RA_DATA.regions) || [];
    for (var i = 0; i < regions.length; i++) {
      if (regions[i].id === regionId) return regions[i];
    }
    return { id: regionId, title: regionId, file: "index.html" };
  }

  function getMasteredIds() {
    var data = getStorage().getJson(KEYS.GLOSSARY, { masteredIds: [] });
    return Array.isArray(data.masteredIds) ? data.masteredIds.slice() : [];
  }

  function setTermMastered(termId, shouldMaster) {
    var ids = getMasteredIds();
    var idx = ids.indexOf(termId);
    if (shouldMaster && idx === -1) {
      ids.push(termId);
    } else if (!shouldMaster && idx !== -1) {
      ids.splice(idx, 1);
    }
    getStorage().setJson(KEYS.GLOSSARY, { masteredIds: ids });
    try {
      global.dispatchEvent(new CustomEvent("ra:progress-updated"));
    } catch (e) {}
    updateMasteryBar();
  }

  function toggleTermMastered(termId) {
    var ids = getMasteredIds();
    var willMaster = ids.indexOf(termId) === -1;
    setTermMastered(termId, willMaster);
    return willMaster;
  }

  function shuffleArray(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  var state = {
    mode: "list",            // "list" | "mask" | "flashcard" | "quiz"
    mandatoryFilter: "all",  // "all" | "mandatory"
    regionFilter: "all",     // "all" | regionId
    searchQuery: "",
    maskTarget: "details",   // "details" | "en" | "cn" | "all"
    maskRevealedAll: false,
    flash: {
      deck: [],
      index: 0,
      flipped: false,
      frontLang: "en"        // "en" | "cn"
    },
    quiz: {
      roundSize: "10",       // "10" | "31" | "all"
      direction: "mixed",    // "en2cn" | "cn2en" | "mixed"
      items: [],
      responses: {},         // index -> { ok, userVal, hintShown }
      started: false
    },
    highlightedId: ""
  };

  function getFilteredTerms() {
    var all = getAllTerms();
    var q = (state.searchQuery || "").trim().toLowerCase();
    var tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    return all.filter(function (term) {
      if (state.mandatoryFilter === "mandatory" && !term.isMandatory) {
        return false;
      }
      if (state.regionFilter !== "all" && term.region !== state.regionFilter) {
        return false;
      }
      if (tokens.length > 0) {
        var hay = [
          term.id,
          term.cn,
          term.en,
          (term.enAliases || []).join(" "),
          term.position,
          term.boundaries,
          term.contents,
          term.clinical,
          term.mnemonic,
          term.shortSummary,
          term.source
        ].join(" ").toLowerCase();
        for (var i = 0; i < tokens.length; i++) {
          if (hay.indexOf(tokens[i]) === -1) return false;
        }
      }
      return true;
    });
  }

  function updateMasteryBar() {
    var all = getAllTerms();
    var mastered = getMasteredIds();
    var masteredSet = Object.create(null);
    for (var i = 0; i < mastered.length; i++) {
      masteredSet[mastered[i]] = true;
    }

    var totalCount = all.length;
    var masteredCount = 0;
    var mandatoryTotal = 0;
    var mandatoryMastered = 0;

    for (var j = 0; j < all.length; j++) {
      var t = all[j];
      var isM = Boolean(masteredSet[t.id]);
      if (isM) masteredCount++;
      if (t.isMandatory) {
        mandatoryTotal++;
        if (isM) mandatoryMastered++;
      }
    }

    var pct = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;
    var labelEl = doc.getElementById("glossary-mastery-label");
    var pctEl = doc.getElementById("glossary-mastery-pct");
    var barEl = doc.getElementById("glossary-progress-bar");
    var fillEl = doc.getElementById("glossary-progress-fill");

    if (labelEl) {
      labelEl.textContent = "总掌握进度：" + masteredCount + " / " + totalCount +
        "（原表重点词 " + mandatoryTotal + " 词已掌握 " + mandatoryMastered + " / " + mandatoryTotal + "）";
    }
    if (pctEl) pctEl.textContent = pct + "%";
    if (barEl) barEl.setAttribute("aria-valuenow", String(pct));
    if (fillEl) fillEl.style.width = pct + "%";
  }

  function updateFilterControlsUI() {
    var modeBtns = doc.querySelectorAll(".mode-tab-btn[data-mode]");
    for (var i = 0; i < modeBtns.length; i++) {
      var active = modeBtns[i].getAttribute("data-mode") === state.mode;
      modeBtns[i].classList.toggle("is-active", active);
      modeBtns[i].setAttribute("aria-selected", active ? "true" : "false");
    }

    var mandBtns = doc.querySelectorAll("[data-mandatory-filter]");
    for (var j = 0; j < mandBtns.length; j++) {
      mandBtns[j].classList.toggle(
        "is-active",
        mandBtns[j].getAttribute("data-mandatory-filter") === state.mandatoryFilter
      );
    }

    var regBtns = doc.querySelectorAll("[data-region-filter]");
    for (var k = 0; k < regBtns.length; k++) {
      regBtns[k].classList.toggle(
        "is-active",
        regBtns[k].getAttribute("data-region-filter") === state.regionFilter
      );
    }

    var searchInput = doc.getElementById("glossary-search-input");
    if (searchInput && searchInput.value !== state.searchQuery) {
      searchInput.value = state.searchQuery;
    }

    var filtered = getFilteredTerms();
    var countEl = doc.getElementById("glossary-result-count");
    if (countEl) {
      var mandInFiltered = 0;
      for (var m = 0; m < filtered.length; m++) {
        if (filtered[m].isMandatory) mandInFiltered++;
      }
      countEl.textContent = "当前显示 " + filtered.length + " 个词条（其中原表重点词 " + mandInFiltered + " 个，已置顶）";
    }

    var hintEl = doc.getElementById("glossary-mode-hint");
    if (hintEl) {
      if (state.mode === "list") {
        hintEl.textContent = "提示：精讲列表完整呈现五维踩分点；点击“标为已掌握”实时保存至本地进度。";
      } else if (state.mode === "mask") {
        hintEl.textContent = "提示：遮罩背诵支持点击单项揭晓或再次遮罩；打印/导出 PDF 时将自动全部显示。";
      } else if (state.mode === "flashcard") {
        hintEl.textContent = "提示：点击闪卡正反面翻转，支持切换英文/中文正面及洗牌自测。";
      } else {
        hintEl.textContent = "提示：中英互测支持“看英文选中文”单选与“看中文写英文”拼写判分。";
      }
    }
  }

  /* ========================================================================
     Render Mode 1 & 2: List Mode & Mask Recitation Mode
     ======================================================================== */
  function buildCardBadgeHTML(term) {
    var reg = getRegionMeta(term.region);
    var mandBadge = term.isMandatory
      ? '<span class="badge badge-mandatory">原表重点词·中英双语</span>'
      : '<span class="badge badge-highyield">拓展词</span>';
    return (
      '<div class="badge-row">' +
      mandBadge +
      '  <a class="badge badge-source" href="' + escapeHtml(reg.file) + '">' + escapeHtml(reg.title) + '章节 →</a>' +
      '</div>'
    );
  }

  function renderListOrMask(container, filtered, isMaskMode) {
    if (filtered.length === 0) {
      container.innerHTML =
        '<div class="card text-muted">当前筛选条件下暂无匹配词条，请放宽区域或关键词筛选。</div>';
      return;
    }

    var masteredSet = Object.create(null);
    var mastered = getMasteredIds();
    for (var m = 0; m < mastered.length; m++) masteredSet[mastered[m]] = true;

    var html = "";
    if (isMaskMode) {
      html +=
        '<div class="quiz-toolbar-bar">' +
        '  <div class="glossary-filter-row" style="gap:6px;">' +
        '    <span style="font-size:0.84rem;font-weight:700;color:var(--navy);">遮罩对象：</span>' +
        '    <button type="button" class="filter-chip ' + (state.maskTarget === "details" ? "is-active" : "") + '" data-mask-target="details">遮罩五维解析</button>' +
        '    <button type="button" class="filter-chip ' + (state.maskTarget === "en" ? "is-active" : "") + '" data-mask-target="en">遮罩英文术语</button>' +
        '    <button type="button" class="filter-chip ' + (state.maskTarget === "cn" ? "is-active" : "") + '" data-mask-target="cn">遮罩中文名</button>' +
        '    <button type="button" class="filter-chip ' + (state.maskTarget === "all" ? "is-active" : "") + '" data-mask-target="all">全要素遮罩</button>' +
        '  </div>' +
        '  <div class="glossary-filter-row" style="gap:6px;">' +
        '    <button type="button" class="btn btn-sm" id="mask-show-all-btn">显示全部</button>' +
        '    <button type="button" class="btn btn-sm btn-primary" id="mask-hide-all-btn">隐藏全部</button>' +
        '  </div>' +
        '</div>';
    }

    for (var i = 0; i < filtered.length; i++) {
      var term = filtered[i];
      var isMastered = Boolean(masteredSet[term.id]);
      var isHl = state.highlightedId === term.id;

      var maskCn = isMaskMode && !state.maskRevealedAll && (state.maskTarget === "cn" || state.maskTarget === "all");
      var maskEn = isMaskMode && !state.maskRevealedAll && (state.maskTarget === "en" || state.maskTarget === "all");
      var maskDetails = isMaskMode && !state.maskRevealedAll && (state.maskTarget === "details" || state.maskTarget === "all");

      var cnClass = isMaskMode ? ("glossary-mask-field print-reveal" + (maskCn ? " is-masked" : "")) : "";
      var enClass = isMaskMode ? ("glossary-mask-field print-reveal" + (maskEn ? " is-masked" : "")) : "";
      var dimClass = isMaskMode ? ("glossary-dim-val glossary-mask-field print-reveal" + (maskDetails ? " is-masked" : "")) : "glossary-dim-val";

      html +=
        '<article class="glossary-card ' +
        (term.isMandatory ? "is-mandatory-card " : "") +
        (isMastered ? "is-mastered " : "") +
        (isHl ? "is-deeplink-highlight" : "") +
        '" id="' + escapeHtml(term.id) + '" data-term-id="' + escapeHtml(term.id) + '">' +
        '  <div class="glossary-card-head">' +
        '    <div>' +
        '      <h3 class="glossary-term-cn">' +
        '        <span class="glossary-term-num">#' + escapeHtml(term.order) + '</span>' +
        '        <span class="' + cnClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.cn) + '</span>' +
        '      </h3>' +
        '      <div class="glossary-term-en"><span class="' + enClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.en) + '</span></div>' +
        '    </div>' +
        buildCardBadgeHTML(term) +
        '  </div>' +
        '  <div class="glossary-dims">' +
        '    <div class="glossary-dim-row">' +
        '      <span class="glossary-dim-label">1. 位置</span>' +
        '      <div class="' + dimClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.position) + '</div>' +
        '    </div>' +
        '    <div class="glossary-dim-row">' +
        '      <span class="glossary-dim-label">2. 构成境界</span>' +
        '      <div class="' + dimClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.boundaries) + '</div>' +
        '    </div>' +
        '    <div class="glossary-dim-row">' +
        '      <span class="glossary-dim-label">3. 内容物</span>' +
        '      <div class="' + dimClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.contents) + '</div>' +
        '    </div>' +
        '    <div class="glossary-dim-row">' +
        '      <span class="glossary-dim-label">4. 临床意义</span>' +
        '      <div class="' + dimClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.clinical) + '</div>' +
        '    </div>' +
        '    <div class="glossary-dim-row glossary-dim-row--mnemonic">' +
        '      <span class="glossary-dim-label">5. 记忆口诀</span>' +
        '      <div class="' + dimClass + '" data-maskable="' + (isMaskMode ? "1" : "0") + '">' + escapeHtml(term.mnemonic) + '</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="glossary-card-foot">' +
        '    <span class="source-cite" style="margin-top:0;">来源: ' + escapeHtml(term.source) + '</span>' +
        '    <button type="button" class="btn btn-sm glossary-master-btn ' + (isMastered ? "is-active" : "") + '" data-master-id="' + escapeHtml(term.id) + '">' +
        (isMastered ? "✓ 已掌握" : "标为已掌握") +
        '    </button>' +
        '  </div>' +
        '</article>';
    }

    container.innerHTML = html;
  }

  /* ========================================================================
     Render Mode 3: Flashcard Mode
     ======================================================================== */
  function syncFlashDeck(filtered, preserveOrder) {
    if (!preserveOrder || state.flash.deck.length === 0) {
      state.flash.deck = filtered.slice();
      state.flash.index = 0;
      state.flash.flipped = false;
      return;
    }
    var allowed = Object.create(null);
    for (var i = 0; i < filtered.length; i++) allowed[filtered[i].id] = true;
    var kept = state.flash.deck.filter(function (t) { return Boolean(allowed[t.id]); });
    if (kept.length !== filtered.length) {
      state.flash.deck = filtered.slice();
      state.flash.index = 0;
      state.flash.flipped = false;
    } else {
      state.flash.deck = kept;
      if (state.flash.index >= kept.length) state.flash.index = 0;
    }
  }

  function renderFlashcard(container, filtered) {
    syncFlashDeck(filtered, true);
    var deck = state.flash.deck;
    if (deck.length === 0) {
      container.innerHTML = '<div class="card text-muted">当前筛选下没有可用于闪卡自测的词条。</div>';
      return;
    }

    var idx = Math.max(0, Math.min(state.flash.index, deck.length - 1));
    state.flash.index = idx;
    var term = deck[idx];
    var mastered = getMasteredIds().indexOf(term.id) !== -1;
    var reg = getRegionMeta(term.region);
    var frontIsEn = state.flash.frontLang === "en";

    var frontHtml =
      '<div class="flashcard-front-center">' +
      '  <div>' + (term.isMandatory ? '<span class="badge badge-mandatory">原表重点词·中英双语</span>' : '<span class="badge badge-highyield">拓展词</span>') +
      '  <span class="badge badge-source" style="margin-left:6px;">' + escapeHtml(reg.title) + '</span></div>' +
      '  <div class="flashcard-prompt-word">' + escapeHtml(frontIsEn ? term.en : term.cn) + '</div>' +
      '  <p class="flashcard-hint">请在脑中回忆对应的' + (frontIsEn ? "中文名称" : "英文术语") + '及“位置 / 境界 / 内容 / 临床”，点击卡片翻转核对。</p>' +
      '</div>';

    var backHtml =
      '<div>' +
      '  <div class="glossary-card-head">' +
      '    <div>' +
      '      <h3 class="glossary-term-cn"><span class="glossary-term-num">#' + escapeHtml(term.order) + '</span>' + escapeHtml(term.cn) + '</h3>' +
      '      <div class="glossary-term-en">' + escapeHtml(term.en) + '</div>' +
      '    </div>' +
      buildCardBadgeHTML(term) +
      '  </div>' +
      '  <div class="glossary-dims">' +
      '    <div class="glossary-dim-row"><span class="glossary-dim-label">位置</span><div class="glossary-dim-val">' + escapeHtml(term.position) + '</div></div>' +
      '    <div class="glossary-dim-row"><span class="glossary-dim-label">构成境界</span><div class="glossary-dim-val">' + escapeHtml(term.boundaries) + '</div></div>' +
      '    <div class="glossary-dim-row"><span class="glossary-dim-label">内容物</span><div class="glossary-dim-val">' + escapeHtml(term.contents) + '</div></div>' +
      '    <div class="glossary-dim-row"><span class="glossary-dim-label">临床意义</span><div class="glossary-dim-val">' + escapeHtml(term.clinical) + '</div></div>' +
      '    <div class="glossary-dim-row glossary-dim-row--mnemonic"><span class="glossary-dim-label">记忆口诀</span><div class="glossary-dim-val">' + escapeHtml(term.mnemonic) + '</div></div>' +
      '  </div>' +
      '</div>';

    container.innerHTML =
      '<div class="flashcard-shell">' +
      '  <div class="flashcard-controls-top">' +
      '    <span style="font-weight:700;color:var(--navy);">闪卡进度：第 ' + (idx + 1) + ' / ' + deck.length + ' 张 ' + (mastered ? '<span class="badge badge-source">✓ 已掌握</span>' : '') + '</span>' +
      '    <div class="glossary-filter-row" style="gap:6px;">' +
      '      <button type="button" class="btn btn-sm" id="flash-toggle-lang">正面：' + (frontIsEn ? "英文术语" : "中文名称") + '（点击切换）</button>' +
      '      <button type="button" class="btn btn-sm" id="flash-shuffle-btn">洗牌乱序</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="flashcard-card" id="flashcard-surface" tabindex="0" role="button" aria-label="点击翻转闪卡">' +
      (state.flash.flipped ? backHtml : frontHtml) +
      '    <div style="text-align:center;font-size:0.8rem;color:var(--text-muted);border-top:1px dashed var(--border);padding-top:8px;">' +
      (state.flash.flipped ? "点击卡片翻回正面" : "点击卡片或下方按钮翻转查看答案") +
      '    </div>' +
      '  </div>' +
      '  <div class="flashcard-nav-bar">' +
      '    <div class="glossary-filter-row" style="gap:6px;">' +
      '      <button type="button" class="btn btn-sm" id="flash-prev-btn">← 上一张</button>' +
      '      <button type="button" class="btn btn-sm" id="flash-flip-btn">' + (state.flash.flipped ? "翻回正面" : "翻转揭晓") + '</button>' +
      '      <button type="button" class="btn btn-sm" id="flash-next-btn">下一张 →</button>' +
      '    </div>' +
      '    <div class="glossary-filter-row" style="gap:6px;">' +
      '      <button type="button" class="btn btn-sm btn-primary" id="flash-master-btn">已掌握 ✓</button>' +
      '      <button type="button" class="btn btn-sm" id="flash-review-btn">需复习（下一张）</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';
  }

  /* ========================================================================
     Render Mode 4: Bilingual Quiz Mode (看英文选中文 / 看中文写英文)
     ======================================================================== */
  function buildBilingualQuizRound(filtered) {
    var pool = filtered.slice();
    if (state.quiz.roundSize === "31") {
      var mandOnly = getAllTerms().filter(function (t) { return t.isMandatory; });
      if (mandOnly.length > 0) pool = mandOnly;
    }
    if (pool.length === 0) {
      state.quiz.items = [];
      state.quiz.responses = {};
      state.quiz.started = true;
      return;
    }

    var shuffled = shuffleArray(pool);
    var limit = state.quiz.roundSize === "10" ? Math.min(10, shuffled.length) : shuffled.length;
    var selected = shuffled.slice(0, limit);
    var allTerms = getAllTerms();

    var items = [];
    for (var i = 0; i < selected.length; i++) {
      var term = selected[i];
      var qType = state.quiz.direction === "mixed"
        ? (i % 2 === 0 ? "en2cn" : "cn2en")
        : state.quiz.direction;

      var item = {
        term: term,
        qType: qType,
        options: []
      };

      if (qType === "en2cn") {
        // Pick 3 distractors preferring same region first
        var sameReg = [];
        var otherReg = [];
        for (var j = 0; j < allTerms.length; j++) {
          if (allTerms[j].id === term.id) continue;
          if (allTerms[j].region === term.region) sameReg.push(allTerms[j]);
          else otherReg.push(allTerms[j]);
        }
        var distractors = shuffleArray(sameReg).concat(shuffleArray(otherReg)).slice(0, 3);
        var optTerms = shuffleArray([term].concat(distractors));
        item.options = optTerms.map(function (ot, idx) {
          return {
            key: String.fromCharCode(65 + idx),
            cn: ot.cn,
            id: ot.id,
            isCorrect: ot.id === term.id
          };
        });
      }
      items.push(item);
    }

    state.quiz.items = items;
    state.quiz.responses = {};
    state.quiz.started = true;
  }

  function getEnglishHint(enStr) {
    var words = String(enStr || "").trim().split(/\s+/).filter(Boolean);
    var maskedWords = words.map(function (w) {
      if (w.length <= 2) return w;
      return w.charAt(0) + new Array(w.length).join("_");
    });
    return "共 " + words.length + " 个英文词：" + maskedWords.join(" ");
  }

  function isEnglishMatch(term, userInput) {
    var normInput = normalizeEn(userInput);
    if (!normInput) return false;
    return [term.en].concat(term.enAliases || []).some(function (name) {
      return normalizeEn(name) === normInput;
    });
  }

  function renderBilingualQuiz(container, filtered) {
    if (!state.quiz.started || state.quiz.items.length === 0) {
      buildBilingualQuizRound(filtered);
    }

    var items = state.quiz.items;
    var answeredCount = 0;
    var correctCount = 0;
    for (var r = 0; r < items.length; r++) {
      if (state.quiz.responses[r] && state.quiz.responses[r].graded) {
        answeredCount++;
        if (state.quiz.responses[r].ok) correctCount++;
      }
    }
    var acc = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

    var html =
      '<div class="bilingual-quiz-shell">' +
      '  <div class="bilingual-quiz-setup">' +
      '    <div class="glossary-filter-row" style="gap:6px;">' +
      '      <span style="font-size:0.84rem;font-weight:700;color:var(--navy);">题量：</span>' +
      '      <button type="button" class="filter-chip ' + (state.quiz.roundSize === "10" ? "is-active" : "") + '" data-quiz-size="10">10 题快测</button>' +
      '      <button type="button" class="filter-chip ' + (state.quiz.roundSize === "31" ? "is-active" : "") + '" data-quiz-size="31">31 个原表重点词全测</button>' +
      '      <button type="button" class="filter-chip ' + (state.quiz.roundSize === "all" ? "is-active" : "") + '" data-quiz-size="all">当前筛选全部</button>' +
      '    </div>' +
      '    <div class="glossary-filter-row" style="gap:6px;">' +
      '      <span style="font-size:0.84rem;font-weight:700;color:var(--navy);">题型：</span>' +
      '      <button type="button" class="filter-chip ' + (state.quiz.direction === "mixed" ? "is-active" : "") + '" data-quiz-dir="mixed">中英混合</button>' +
      '      <button type="button" class="filter-chip ' + (state.quiz.direction === "en2cn" ? "is-active" : "") + '" data-quiz-dir="en2cn">看英文选中文</button>' +
      '      <button type="button" class="filter-chip ' + (state.quiz.direction === "cn2en" ? "is-active" : "") + '" data-quiz-dir="cn2en">看中文写英文</button>' +
      '      <button type="button" class="btn btn-sm btn-primary" id="bilingual-new-round-btn">重新出题</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="quiz-toolbar-bar">' +
      '    <span style="font-size:0.88rem;font-weight:700;">本轮成绩：已作答 ' + answeredCount + ' / ' + items.length + ' 题 · 正确 ' + correctCount + ' 题（正确率 ' + acc + '%）</span>' +
      '    <span class="text-muted" style="font-size:0.82rem;">英文拼写不区分大小写与多余空格</span>' +
      '  </div>';

    if (items.length === 0) {
      html += '<div class="card text-muted">当前筛选词数为 0，请调整筛选条件后再开始互测。</div></div>';
      container.innerHTML = html;
      return;
    }

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var term = item.term;
      var resp = state.quiz.responses[i] || {};
      var cardStateClass = resp.graded ? (resp.ok ? "is-correct" : "is-wrong") : "";

      html +=
        '<article class="quiz-card ' + cardStateClass + '" data-bq-idx="' + i + '">' +
        '  <div class="quiz-meta">' +
        '    <span class="badge badge-source">第 ' + (i + 1) + ' 题</span>' +
        '    <span class="badge">' + (item.qType === "en2cn" ? "看英文选中文" : "看中文写英文") + '</span>' +
        (term.isMandatory ? '<span class="badge badge-mandatory">原表重点词 #' + escapeHtml(term.order) + '</span>' : '<span class="badge badge-highyield">拓展词</span>') +
        '  </div>';

      if (item.qType === "en2cn") {
        html +=
          '<div class="quiz-stem">英文术语：<strong>' + escapeHtml(term.en) + '</strong> 对应的中文标准名称是？</div>' +
          '<div class="quiz-options">';
        for (var o = 0; o < item.options.length; o++) {
          var opt = item.options[o];
          var cls = "quiz-option-btn";
          if (resp.graded) {
            if (opt.isCorrect) cls += " is-option-correct";
            else if (resp.userVal === opt.key) cls += " is-option-wrong";
          }
          html +=
            '<button type="button" class="' + cls + '" data-bq-choice="' + i + '" data-opt-key="' + escapeHtml(opt.key) + '" data-opt-correct="' + (opt.isCorrect ? "1" : "0") + '">' +
            escapeHtml(opt.key + ". " + opt.cn) +
            '</button>';
        }
        html += '</div>';
      } else {
        html +=
          '<div class="quiz-stem">请写出中文名词 <strong>' + escapeHtml(term.cn) + '</strong> 的规范英文术语：</div>' +
          '<div class="bilingual-input-row">' +
          '  <input type="text" class="quiz-fill-input bq-en-input" style="margin-bottom:0;" data-bq-input="' + i + '" value="' + escapeHtml(resp.userVal || "") + '" placeholder="输入英文术语（如 femoral triangle）..." />' +
          '  <button type="button" class="btn btn-primary btn-sm" data-bq-submit="' + i + '">核对拼写</button>' +
          '  <button type="button" class="btn btn-sm" data-bq-hint="' + i + '">首字母提示</button>' +
          '</div>';
        if (resp.hintShown) {
          html += '<div style="font-size:0.82rem;color:var(--accent);margin-bottom:6px;">提示：' + escapeHtml(getEnglishHint(term.en)) + '</div>';
        }
        if (resp.emptyWarn) {
          html += '<div class="quiz-status-msg is-bad" style="margin-bottom:6px;">请先输入英文术语</div>';
        }
      }

      if (resp.graded) {
        html +=
          '<div class="quiz-status-msg ' + (resp.ok ? "is-ok" : "is-bad") + '">' +
          (resp.ok ? "✓ 回答正确" : "✗ 有误 — 标准答案：" + escapeHtml(term.cn + " (" + term.en + ")")) +
          '</div>' +
          '<div class="quiz-explanation is-visible print-reveal">' +
          '  <div><strong>精要：</strong>' + escapeHtml(term.shortSummary) + '</div>' +
          '  <div style="margin-top:4px;"><strong>口诀：</strong>' + escapeHtml(term.mnemonic) + '</div>' +
          '</div>';
      }

      html += '</article>';
    }

    html += '</div>';
    container.innerHTML = html;
  }

  /* ========================================================================
     Main Render Dispatcher & Deep-Link Handling
     ======================================================================== */
  function renderStage(resetQuizRound) {
    var stage = doc.getElementById("glossary-stage");
    if (!stage) return;

    updateFilterControlsUI();
    updateMasteryBar();

    var filtered = getFilteredTerms();
    if (state.mode === "list") {
      renderListOrMask(stage, filtered, false);
    } else if (state.mode === "mask") {
      renderListOrMask(stage, filtered, true);
    } else if (state.mode === "flashcard") {
      renderFlashcard(stage, filtered);
    } else if (state.mode === "quiz") {
      if (resetQuizRound) state.quiz.started = false;
      renderBilingualQuiz(stage, filtered);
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

    var byId = (global.RA_DATA && global.RA_DATA.glossaryById) || {};
    if (byId[targetId]) {
      // Reset incompatible filters so the term is guaranteed visible in list mode
      state.mandatoryFilter = "all";
      state.regionFilter = "all";
      state.searchQuery = "";
      state.mode = "list";
      state.highlightedId = targetId;
      renderStage(false);

      var cardEl = doc.getElementById(targetId);
      if (cardEl) {
        var maskedNodes = cardEl.querySelectorAll(".is-masked");
        for (var i = 0; i < maskedNodes.length; i++) {
          maskedNodes[i].classList.remove("is-masked");
        }
        setTimeout(function () {
          cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 50);
      }
    }
  }

  function bindEvents() {
    var toolbar = doc.getElementById("glossary-toolbar");
    if (toolbar) {
      toolbar.addEventListener("click", function (e) {
        var modeBtn = e.target.closest ? e.target.closest(".mode-tab-btn[data-mode]") : null;
        if (modeBtn) {
          state.mode = modeBtn.getAttribute("data-mode");
          state.highlightedId = "";
          renderStage(false);
          return;
        }

        var mandBtn = e.target.closest ? e.target.closest("[data-mandatory-filter]") : null;
        if (mandBtn) {
          state.mandatoryFilter = mandBtn.getAttribute("data-mandatory-filter");
          state.highlightedId = "";
          renderStage(state.mode === "quiz");
          return;
        }

        var regBtn = e.target.closest ? e.target.closest("[data-region-filter]") : null;
        if (regBtn) {
          state.regionFilter = regBtn.getAttribute("data-region-filter");
          state.highlightedId = "";
          renderStage(state.mode === "quiz");
        }
      });
    }

    var searchInput = doc.getElementById("glossary-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.searchQuery = searchInput.value;
        state.highlightedId = "";
        renderStage(false);
      });
    }

    var resetMasteryBtn = doc.getElementById("glossary-reset-mastery");
    if (resetMasteryBtn) {
      resetMasteryBtn.addEventListener("click", function () {
        getStorage().setJson(KEYS.GLOSSARY, { masteredIds: [] });
        try {
          global.dispatchEvent(new CustomEvent("ra:progress-updated"));
        } catch (e) {}
        renderStage(false);
      });
    }

    var stage = doc.getElementById("glossary-stage");
    if (stage) {
      stage.addEventListener("click", function (e) {
        // 1. Mastery button inside list/mask card
        var masterBtn = e.target.closest ? e.target.closest(".glossary-master-btn[data-master-id]") : null;
        if (masterBtn) {
          var tid = masterBtn.getAttribute("data-master-id");
          var nowMastered = toggleTermMastered(tid);
          masterBtn.classList.toggle("is-active", nowMastered);
          masterBtn.textContent = nowMastered ? "✓ 已掌握" : "标为已掌握";
          var card = masterBtn.closest(".glossary-card");
          if (card) card.classList.toggle("is-mastered", nowMastered);
          return;
        }

        // 2. Mask mode controls & individual toggle
        var maskTargetBtn = e.target.closest ? e.target.closest("[data-mask-target]") : null;
        if (maskTargetBtn) {
          state.maskTarget = maskTargetBtn.getAttribute("data-mask-target");
          state.maskRevealedAll = false;
          renderStage(false);
          return;
        }
        if (e.target.closest && e.target.closest("#mask-show-all-btn")) {
          state.maskRevealedAll = true;
          renderStage(false);
          return;
        }
        if (e.target.closest && e.target.closest("#mask-hide-all-btn")) {
          state.maskRevealedAll = false;
          renderStage(false);
          return;
        }
        var maskField = e.target.closest ? e.target.closest(".glossary-mask-field[data-maskable='1']") : null;
        if (maskField) {
          e.stopPropagation();
          maskField.classList.toggle("is-masked");
          return;
        }

        // 3. Flashcard controls
        if (e.target.closest && (e.target.closest("#flashcard-surface") || e.target.closest("#flash-flip-btn"))) {
          state.flash.flipped = !state.flash.flipped;
          renderStage(false);
          return;
        }
        if (e.target.closest && e.target.closest("#flash-prev-btn")) {
          if (state.flash.deck.length > 0) {
            state.flash.index = (state.flash.index - 1 + state.flash.deck.length) % state.flash.deck.length;
            state.flash.flipped = false;
            renderStage(false);
          }
          return;
        }
        if (e.target.closest && e.target.closest("#flash-next-btn")) {
          if (state.flash.deck.length > 0) {
            state.flash.index = (state.flash.index + 1) % state.flash.deck.length;
            state.flash.flipped = false;
            renderStage(false);
          }
          return;
        }
        if (e.target.closest && e.target.closest("#flash-shuffle-btn")) {
          state.flash.deck = shuffleArray(state.flash.deck);
          state.flash.index = 0;
          state.flash.flipped = false;
          renderStage(false);
          return;
        }
        if (e.target.closest && e.target.closest("#flash-toggle-lang")) {
          state.flash.frontLang = state.flash.frontLang === "en" ? "cn" : "en";
          state.flash.flipped = false;
          renderStage(false);
          return;
        }
        if (e.target.closest && e.target.closest("#flash-master-btn")) {
          var curTerm = state.flash.deck[state.flash.index];
          if (curTerm) {
            setTermMastered(curTerm.id, true);
            if (state.flash.deck.length > 1) {
              state.flash.index = (state.flash.index + 1) % state.flash.deck.length;
              state.flash.flipped = false;
            }
            renderStage(false);
          }
          return;
        }
        if (e.target.closest && e.target.closest("#flash-review-btn")) {
          var revTerm = state.flash.deck[state.flash.index];
          if (revTerm) {
            setTermMastered(revTerm.id, false);
            if (state.flash.deck.length > 1) {
              state.flash.index = (state.flash.index + 1) % state.flash.deck.length;
              state.flash.flipped = false;
            }
            renderStage(false);
          }
          return;
        }

        // 4. Bilingual Quiz controls
        var sizeBtn = e.target.closest ? e.target.closest("[data-quiz-size]") : null;
        if (sizeBtn) {
          state.quiz.roundSize = sizeBtn.getAttribute("data-quiz-size");
          renderStage(true);
          return;
        }
        var dirBtn = e.target.closest ? e.target.closest("[data-quiz-dir]") : null;
        if (dirBtn) {
          state.quiz.direction = dirBtn.getAttribute("data-quiz-dir");
          renderStage(true);
          return;
        }
        if (e.target.closest && e.target.closest("#bilingual-new-round-btn")) {
          renderStage(true);
          return;
        }

        var choiceBtn = e.target.closest ? e.target.closest("[data-bq-choice]") : null;
        if (choiceBtn) {
          var qIdx = parseInt(choiceBtn.getAttribute("data-bq-choice"), 10);
          var optKey = choiceBtn.getAttribute("data-opt-key");
          var isOk = choiceBtn.getAttribute("data-opt-correct") === "1";
          state.quiz.responses[qIdx] = {
            graded: true,
            ok: isOk,
            userVal: optKey
          };
          renderStage(false);
          return;
        }

        var hintBtn = e.target.closest ? e.target.closest("[data-bq-hint]") : null;
        if (hintBtn) {
          var hIdx = parseInt(hintBtn.getAttribute("data-bq-hint"), 10);
          var curInp = stage.querySelector('[data-bq-input="' + hIdx + '"]');
          var prev = state.quiz.responses[hIdx] || {};
          prev.hintShown = true;
          prev.emptyWarn = false;
          if (curInp) prev.userVal = curInp.value;
          state.quiz.responses[hIdx] = prev;
          renderStage(false);
          return;
        }

        var submitBtn = e.target.closest ? e.target.closest("[data-bq-submit]") : null;
        if (submitBtn) {
          var sIdx = parseInt(submitBtn.getAttribute("data-bq-submit"), 10);
          var item = state.quiz.items[sIdx];
          var inp = stage.querySelector('[data-bq-input="' + sIdx + '"]');
          var val = inp ? inp.value.trim() : "";
          if (item) {
            var prevResp = state.quiz.responses[sIdx] || {};
            if (!val) {
              state.quiz.responses[sIdx] = {
                graded: Boolean(prevResp.graded),
                ok: Boolean(prevResp.ok),
                userVal: "",
                hintShown: Boolean(prevResp.hintShown),
                emptyWarn: true
              };
              renderStage(false);
              var refocusInp = stage.querySelector('[data-bq-input="' + sIdx + '"]');
              if (refocusInp) refocusInp.focus();
              return;
            }
            var matched = isEnglishMatch(item.term, val);
            state.quiz.responses[sIdx] = {
              graded: true,
              ok: matched,
              userVal: val,
              hintShown: Boolean(prevResp.hintShown),
              emptyWarn: false
            };
            renderStage(false);
          }
        }
      });

      stage.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          if (e.target && e.target.matches && e.target.matches(".bq-en-input")) {
            e.preventDefault();
            var idx = parseInt(e.target.getAttribute("data-bq-input"), 10);
            var btn = stage.querySelector('[data-bq-submit="' + idx + '"]');
            if (btn) btn.click();
          } else if (e.target && e.target.id === "flashcard-surface") {
            e.preventDefault();
            state.flash.flipped = !state.flash.flipped;
            renderStage(false);
          }
        }
      });
    }

    global.addEventListener("hashchange", handleDeepLink);
    global.addEventListener("ra:progress-updated", updateMasteryBar);
  }

  function init() {
    bindEvents();
    renderStage(false);
    handleDeepLink();
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window, document);
