/* ==========================================================================
   Regional Anatomy Study Library — Core UI, Interactive Widgets & Quiz Engine
   100% Offline file:// Safe
   ========================================================================== */
(function (global, doc) {
  "use strict";

  // Fallback storage in case data-registry.js was not loaded first
  var fallbackStore = Object.create(null);
  var Storage = global.RA_STORAGE || {
    get: function (k) {
      try { return global.localStorage ? global.localStorage.getItem(k) : null; } catch (e) { return fallbackStore[k] || null; }
    },
    set: function (k, v) {
      fallbackStore[k] = String(v);
      try { if (global.localStorage) global.localStorage.setItem(k, String(v)); } catch (e) {}
    },
    getJson: function (k, fb) {
      var raw = this.get(k);
      if (!raw) return fb;
      try { var p = JSON.parse(raw); return p && typeof p === "object" ? p : fb; } catch (e) { return fb; }
    },
    setJson: function (k, obj) {
      try { this.set(k, JSON.stringify(obj)); } catch (e) {}
    }
  };

  var KEYS = {
    THEME: "ra_theme",
    QUIZ: "ra_quiz_progress",
    GLOSSARY: "ra_glossary_mastery",
    CHAPTER: "ra_chapter_read"
  };

  function getData() {
    return global.RA_DATA || {
      regions: [],
      glossary: [],
      glossaryById: {},
      quizzes: {},
      allQuizzes: [],
      searchEntries: []
    };
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeText(str) {
    var s = String(str == null ? "" : str);
    // Convert full-width ASCII variants to half-width
    s = s.replace(/[\uFF01-\uFF5E]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    });
    return s
      .trim()
      .toLowerCase()
      .replace(/[\s,，.。;；:：、()（）\[\]【】'"“”‘’\-_\\·`~!@#$%^&*+=?？!！<>《》]+/g, "");
  }

  function hashSeed(str) {
    var h = 2166136261;
    var s = String(str || "seed");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffleDeterministic(arr, seedStr) {
    var copy = arr.slice();
    if (copy.length <= 1) return copy;
    var state = hashSeed(seedStr) || 123456789;
    function nextRand() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(nextRand() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    // Avoid leaving exact identical order when length >= 2
    var same = true;
    for (var k = 0; k < copy.length; k++) {
      if (copy[k] !== arr[k]) {
        same = false;
        break;
      }
    }
    if (same) {
      var first = copy.shift();
      copy.push(first);
    }
    return copy;
  }

  function getCurrentFileName() {
    var path = (global.location && global.location.pathname) || "";
    var seg = path.split("/").pop() || "index.html";
    return seg || "index.html";
  }

  function dispatchProgressUpdate() {
    try {
      global.dispatchEvent(new CustomEvent("ra:progress-updated"));
    } catch (e) {
      // Older engine fallback not needed in modern browsers
    }
  }

  /* ========================================================================
     1. Theme Management
     ======================================================================== */
  function applyTheme(theme) {
    var t = theme === "dark" ? "dark" : "light";
    doc.documentElement.setAttribute("data-theme", t);
    var btns = doc.querySelectorAll(".theme-toggle");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
      b.setAttribute("title", t === "dark" ? "切换为浅色主题" : "切换为深色主题");
      b.innerHTML = t === "dark"
        ? '<span aria-hidden="true">☀</span><span class="btn-label-hide-sm">浅色</span>'
        : '<span aria-hidden="true">☾</span><span class="btn-label-hide-sm">深色</span>';
    }
  }

  function initTheme() {
    var saved = Storage.get(KEYS.THEME);
    if (saved !== "dark" && saved !== "light") {
      saved = "light";
    }
    applyTheme(saved);

    doc.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".theme-toggle") : null;
      if (!btn) return;
      var cur = doc.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      var next = cur === "dark" ? "light" : "dark";
      Storage.set(KEYS.THEME, next);
      applyTheme(next);
    });
  }

  /* ========================================================================
     2. Shared Overlays & Mobile Drawers Auto-Injection
     ======================================================================== */
  var drawerBackdrop = null;
  var termPopover = null;
  var searchModal = null;
  var lightboxModal = null;

  function ensureSharedDOM() {
    // Inject mobile TOC drawer button if .sidebar-toc exists and button is missing
    var toc = doc.querySelector(".sidebar-toc");
    var headerActions = doc.querySelector(".site-header .header-actions");
    if (toc && headerActions && !headerActions.querySelector(".toc-drawer-btn")) {
      var tocBtn = doc.createElement("button");
      tocBtn.type = "button";
      tocBtn.className = "icon-btn toc-drawer-btn";
      tocBtn.setAttribute("aria-label", "打开本页目录");
      tocBtn.setAttribute("aria-expanded", "false");
      tocBtn.innerHTML = '<span aria-hidden="true">☰</span><span>目录</span>';
      headerActions.insertBefore(tocBtn, headerActions.firstChild);
    }

    drawerBackdrop = doc.querySelector(".drawer-backdrop");
    if (!drawerBackdrop) {
      drawerBackdrop = doc.createElement("div");
      drawerBackdrop.className = "drawer-backdrop";
      drawerBackdrop.setAttribute("aria-hidden", "true");
      doc.body.appendChild(drawerBackdrop);
    }

    termPopover = doc.querySelector(".term-popover");
    if (!termPopover) {
      termPopover = doc.createElement("div");
      termPopover.className = "term-popover";
      termPopover.setAttribute("role", "dialog");
      termPopover.setAttribute("aria-modal", "false");
      termPopover.setAttribute("aria-hidden", "true");
      doc.body.appendChild(termPopover);
    }

    searchModal = doc.querySelector(".search-modal");
    if (!searchModal) {
      searchModal = doc.createElement("div");
      searchModal.className = "modal-overlay search-modal";
      searchModal.setAttribute("role", "dialog");
      searchModal.setAttribute("aria-modal", "true");
      searchModal.setAttribute("aria-label", "全库离线检索");
      searchModal.setAttribute("aria-hidden", "true");
      searchModal.innerHTML =
        '<div class="search-dialog">' +
        '  <div class="search-head">' +
        '    <span aria-hidden="true">🔍</span>' +
        '    <input type="search" class="search-input" placeholder="输入关键词搜索全库考点、原表重点词、病例与题目（支持多词空格分隔）..." aria-label="搜索关键词" />' +
        '    <button type="button" class="btn btn-sm search-close-btn">关闭 Esc</button>' +
        '  </div>' +
        '  <div class="search-filters" role="tablist" aria-label="检索范围筛选">' +
        '    <button type="button" class="filter-chip is-active" data-search-type="all">全部</button>' +
        '    <button type="button" class="filter-chip" data-search-type="content">正文考点</button>' +
        '    <button type="button" class="filter-chip" data-search-type="glossary">名词解释</button>' +
        '    <button type="button" class="filter-chip" data-search-type="quiz">实战题库</button>' +
        '  </div>' +
        '  <div class="search-results"></div>' +
        '</div>';
      doc.body.appendChild(searchModal);
    }

    lightboxModal = doc.querySelector(".lightbox-modal");
    if (!lightboxModal) {
      lightboxModal = doc.createElement("div");
      lightboxModal.className = "modal-overlay lightbox-modal";
      lightboxModal.setAttribute("role", "dialog");
      lightboxModal.setAttribute("aria-modal", "true");
      lightboxModal.setAttribute("aria-label", "图片大图预览");
      lightboxModal.setAttribute("aria-hidden", "true");
      lightboxModal.innerHTML =
        '<div class="lightbox-dialog">' +
        '  <div class="lightbox-head">' +
        '    <h3 class="lightbox-title">图谱预览</h3>' +
        '    <button type="button" class="btn btn-sm lightbox-close-btn">关闭 Esc</button>' +
        '  </div>' +
        '  <div class="lightbox-body">' +
        '    <img class="lightbox-img" src="" alt="" />' +
        '  </div>' +
        '  <p class="lightbox-caption"></p>' +
        '</div>';
      doc.body.appendChild(lightboxModal);
    }
  }

  function closeDrawers() {
    var nav = doc.querySelector(".site-nav");
    var toc = doc.querySelector(".sidebar-toc");
    var navBtn = doc.querySelector(".nav-drawer-btn");
    var tocBtn = doc.querySelector(".toc-drawer-btn");
    if (nav) nav.classList.remove("is-open");
    if (toc) toc.classList.remove("is-open");
    if (navBtn) navBtn.setAttribute("aria-expanded", "false");
    if (tocBtn) tocBtn.setAttribute("aria-expanded", "false");
    if (drawerBackdrop) drawerBackdrop.classList.remove("is-open");
  }

  function initDrawers() {
    doc.addEventListener("click", function (e) {
      var navBtn = e.target.closest ? e.target.closest(".nav-drawer-btn") : null;
      if (navBtn) {
        var nav = doc.querySelector(".site-nav");
        if (!nav) return;
        var willOpen = !nav.classList.contains("is-open");
        closeDrawers();
        if (willOpen) {
          nav.classList.add("is-open");
          navBtn.setAttribute("aria-expanded", "true");
          if (drawerBackdrop) drawerBackdrop.classList.add("is-open");
        }
        return;
      }

      var tocBtn = e.target.closest ? e.target.closest(".toc-drawer-btn") : null;
      if (tocBtn) {
        var toc = doc.querySelector(".sidebar-toc");
        if (!toc) return;
        var tocOpen = !toc.classList.contains("is-open");
        closeDrawers();
        if (tocOpen) {
          toc.classList.add("is-open");
          tocBtn.setAttribute("aria-expanded", "true");
          if (drawerBackdrop) drawerBackdrop.classList.add("is-open");
        }
        return;
      }

      if (e.target === drawerBackdrop || (e.target.closest && e.target.closest(".toc-close-btn"))) {
        closeDrawers();
        return;
      }

      if (e.target.closest && (e.target.closest(".site-nav .nav-link") || e.target.closest(".sidebar-toc .toc-link"))) {
        closeDrawers();
      }
    });
  }

  /* ========================================================================
     3. Multi-Level Sidebar TOC & Chapter Read Tracking
     ======================================================================== */
  function markSectionRead(regionId, sectionId) {
    if (!regionId || !sectionId) return;
    var readMap = Storage.getJson(KEYS.CHAPTER, {});
    if (!Array.isArray(readMap[regionId])) {
      readMap[regionId] = [];
    }
    if (readMap[regionId].indexOf(sectionId) === -1) {
      readMap[regionId].push(sectionId);
      Storage.setJson(KEYS.CHAPTER, readMap);
      dispatchProgressUpdate();
    }
  }

  function initSidebarTOC() {
    var tocContainer = doc.querySelector(".sidebar-toc");
    var mainEl = doc.querySelector("main.main-content") || doc.querySelector("main");
    if (!tocContainer || !mainEl) return;

    var headings = mainEl.querySelectorAll("h2[id], h3[id]");
    if (!headings.length) {
      tocContainer.innerHTML =
        '<div class="toc-header"><span>本页目录</span><button type="button" class="toc-close-btn">关闭</button></div>' +
        '<p class="text-muted" style="font-size:0.82rem;padding:4px 6px;margin:0;">暂无章节小节索引</p>';
      return;
    }

    var tree = [];
    var currentH2 = null;
    for (var i = 0; i < headings.length; i++) {
      var h = headings[i];
      var node = {
        id: h.id,
        text: h.textContent.replace(/\s+/g, " ").trim(),
        el: h,
        children: []
      };
      if (h.tagName.toLowerCase() === "h2") {
        currentH2 = node;
        tree.push(node);
      } else if (currentH2) {
        currentH2.children.push(node);
      } else {
        tree.push(node);
      }
    }

    var html = '<div class="toc-header"><span>本页目录</span><button type="button" class="toc-close-btn">关闭</button></div>';
    html += '<ul class="toc-list">';
    for (var t = 0; t < tree.length; t++) {
      var item = tree[t];
      var hasKids = item.children.length > 0;
      html += '<li class="toc-item" data-toc-id="' + escapeHtml(item.id) + '">';
      html += '<div class="toc-row">';
      if (hasKids) {
        html += '<button type="button" class="toc-chevron" aria-expanded="true" aria-label="展开或折叠子目录">▾</button>';
      } else {
        html += '<span class="toc-spacer" aria-hidden="true"></span>';
      }
      html += '<a class="toc-link" href="#' + escapeHtml(item.id) + '">' + escapeHtml(item.text) + '</a>';
      html += '</div>';
      if (hasKids) {
        html += '<ul class="toc-sublist">';
        for (var c = 0; c < item.children.length; c++) {
          var sub = item.children[c];
          html += '<li class="toc-item"><a class="toc-link" href="#' + escapeHtml(sub.id) + '">' + escapeHtml(sub.text) + '</a></li>';
        }
        html += '</ul>';
      }
      html += '</li>';
    }
    html += '</ul>';
    tocContainer.innerHTML = html;

    tocContainer.addEventListener("click", function (e) {
      var chev = e.target.closest ? e.target.closest(".toc-chevron") : null;
      if (chev) {
        var li = chev.closest(".toc-item");
        if (li) {
          var collapsed = li.classList.toggle("is-collapsed");
          chev.setAttribute("aria-expanded", collapsed ? "false" : "true");
        }
        return;
      }
      var link = e.target.closest ? e.target.closest(".toc-link") : null;
      if (link) {
        setActiveTocLink(link.getAttribute("href").slice(1));
      }
    });

    var pageRegion = doc.body.getAttribute("data-region") || mainEl.getAttribute("data-region") || "";
    var linksById = Object.create(null);
    var allLinks = tocContainer.querySelectorAll(".toc-link");
    for (var l = 0; l < allLinks.length; l++) {
      var href = allLinks[l].getAttribute("href") || "";
      if (href.charAt(0) === "#") {
        linksById[href.slice(1)] = allLinks[l];
      }
    }

    function setActiveTocLink(id) {
      for (var k in linksById) {
        if (Object.prototype.hasOwnProperty.call(linksById, k)) {
          linksById[k].classList.toggle("is-active", k === id);
        }
      }
      if (pageRegion && id) {
        markSectionRead(pageRegion, id);
      }
    }

    if (headings.length > 0 && headings[0].id) {
      setActiveTocLink(headings[0].id);
    }

    if ("IntersectionObserver" in global) {
      var observer = new IntersectionObserver(function (entries) {
        for (var idx = 0; idx < entries.length; idx++) {
          if (entries[idx].isIntersecting && entries[idx].target.id) {
            setActiveTocLink(entries[idx].target.id);
            break;
          }
        }
      }, {
        rootMargin: "-80px 0px -65% 0px",
        threshold: 0
      });

      for (var hIdx = 0; hIdx < headings.length; hIdx++) {
        observer.observe(headings[hIdx]);
      }
    }
  }

  /* ========================================================================
     4. Anatomical Layer Controls & Self-Test Masking
     ======================================================================== */
  function getTargetLayers(controlBtn) {
    var section = controlBtn.closest(".content-section, section");
    if (section) {
      var scoped = section.querySelectorAll("details.layer-item");
      if (scoped.length > 0) return scoped;
    }
    return doc.querySelectorAll("details.layer-item");
  }

  function initLayerControls() {
    doc.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-layer-action]") : null;
      if (btn) {
        var action = btn.getAttribute("data-layer-action");
        var layers = getTargetLayers(btn);
        if (action === "expand") {
          for (var i = 0; i < layers.length; i++) {
            layers[i].open = true;
          }
        } else if (action === "collapse") {
          for (var j = 0; j < layers.length; j++) {
            layers[j].open = false;
          }
        } else if (action === "mask") {
          var willMask = !btn.classList.contains("is-active");
          btn.classList.toggle("is-active", willMask);
          for (var k = 0; k < layers.length; k++) {
            var body = layers[k].querySelector(".layer-body");
            if (body) {
              body.classList.toggle("is-masked", willMask);
            }
          }
        }
        return;
      }

      var masked = e.target.closest ? e.target.closest(".is-masked") : null;
      if (masked && !e.target.closest("a, button")) {
        masked.classList.remove("is-masked");
      }
    });
  }

  /* ========================================================================
     5. Hover / Click Term Popover (.term-ref)
     ======================================================================== */
  var hoverOpenTimer = null;
  var hoverCloseTimer = null;
  var activeTermTrigger = null;

  function hideTermPopover() {
    if (!termPopover) return;
    termPopover.classList.remove("is-open");
    termPopover.setAttribute("aria-hidden", "true");
    activeTermTrigger = null;
  }

  function positionTermPopover(triggerEl) {
    if (!termPopover || !triggerEl) return;
    var rect = triggerEl.getBoundingClientRect();
    var popRect = termPopover.getBoundingClientRect();
    var vw = global.innerWidth || doc.documentElement.clientWidth;
    var vh = global.innerHeight || doc.documentElement.clientHeight;
    var margin = 12;

    var left = rect.left;
    if (left + popRect.width > vw - margin) {
      left = vw - popRect.width - margin;
    }
    if (left < margin) left = margin;

    var top = rect.bottom + 8;
    if (top + popRect.height > vh - margin) {
      var above = rect.top - popRect.height - 8;
      if (above >= margin) {
        top = above;
      } else {
        top = Math.max(margin, vh - popRect.height - margin);
      }
    }

    termPopover.style.left = Math.round(left) + "px";
    termPopover.style.top = Math.round(top) + "px";
  }

  function showTermPopover(triggerEl) {
    if (!termPopover || !triggerEl) return;
    var termId = triggerEl.getAttribute("data-term");
    if (!termId) return;

    var data = getData();
    var term = data.glossaryById ? data.glossaryById[termId] : null;
    activeTermTrigger = triggerEl;

    if (!term) {
      termPopover.innerHTML =
        '<div class="term-popover-head">' +
        '  <div><h4 class="term-popover-title">' + escapeHtml(triggerEl.textContent || termId) + '</h4></div>' +
        '  <button type="button" class="term-popover-close" aria-label="关闭弹窗">✕</button>' +
        '</div>' +
        '<div class="term-popover-body"><p>该词条（<code>' + escapeHtml(termId) + '</code>）详细解析将在名词解释库中查看。</p></div>' +
        '<div class="term-popover-foot"><span>局部解剖学词条</span><a href="glossary.html#' + encodeURIComponent(termId) + '">前往名词解释库 →</a></div>';
    } else {
      var badgeHtml = term.isMandatory
        ? '<span class="badge badge-mandatory">原表重点词·中英双语</span>'
        : '<span class="badge badge-highyield">拓展词</span>';
      var bodyParts = "";
      if (term.shortSummary) {
        bodyParts += "<p><strong>核心精要：</strong>" + escapeHtml(term.shortSummary) + "</p>";
      }
      if (term.boundaries) {
        bodyParts += "<p><strong>境界：</strong>" + escapeHtml(term.boundaries) + "</p>";
      } else if (term.position) {
        bodyParts += "<p><strong>位置：</strong>" + escapeHtml(term.position) + "</p>";
      }
      if (term.contents) {
        bodyParts += "<p><strong>内容：</strong>" + escapeHtml(term.contents) + "</p>";
      }
      if (term.clinical) {
        bodyParts += "<p><strong>临床：</strong>" + escapeHtml(term.clinical) + "</p>";
      }
      termPopover.innerHTML =
        '<div class="term-popover-head">' +
        '  <div>' +
        '    <h4 class="term-popover-title">' + escapeHtml(term.cn) + '</h4>' +
        '    <div class="term-popover-en">' + escapeHtml(term.en) + '</div>' +
        '  </div>' +
        '  <button type="button" class="term-popover-close" aria-label="关闭弹窗">✕</button>' +
        '</div>' +
        '<div style="margin-bottom:8px;">' + badgeHtml + '</div>' +
        '<div class="term-popover-body">' + bodyParts + '</div>' +
        '<div class="term-popover-foot">' +
        '  <span class="text-muted">' + escapeHtml(term.mnemonic ? "含记忆口诀" : "点击查看详情") + '</span>' +
        '  <a href="glossary.html#' + encodeURIComponent(term.id) + '" class="term-popover-link">完整词条 →</a>' +
        '</div>';
    }

    termPopover.classList.add("is-open");
    termPopover.setAttribute("aria-hidden", "false");
    positionTermPopover(triggerEl);
  }

  function initTermPopovers() {
    doc.addEventListener("click", function (e) {
      var closeBtn = e.target.closest ? e.target.closest(".term-popover-close") : null;
      if (closeBtn) {
        hideTermPopover();
        return;
      }

      var termLink = e.target.closest ? e.target.closest(".term-popover-link") : null;
      if (termLink) {
        hideTermPopover();
        return;
      }

      var ref = e.target.closest ? e.target.closest(".term-ref[data-term]") : null;
      if (ref) {
        e.preventDefault();
        if (activeTermTrigger === ref && termPopover.classList.contains("is-open")) {
          hideTermPopover();
        } else {
          showTermPopover(ref);
        }
        return;
      }

      if (termPopover && termPopover.classList.contains("is-open") && !termPopover.contains(e.target)) {
        hideTermPopover();
      }
    });

    doc.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        var ref = doc.activeElement && doc.activeElement.classList && doc.activeElement.classList.contains("term-ref")
          ? doc.activeElement
          : null;
        if (ref) {
          e.preventDefault();
          showTermPopover(ref);
        }
      }
    });

    doc.addEventListener("mouseover", function (e) {
      var ref = e.target.closest ? e.target.closest(".term-ref[data-term]") : null;
      if (ref) {
        clearTimeout(hoverCloseTimer);
        clearTimeout(hoverOpenTimer);
        hoverOpenTimer = setTimeout(function () {
          showTermPopover(ref);
        }, 220);
        return;
      }
      if (termPopover && termPopover.contains(e.target)) {
        clearTimeout(hoverCloseTimer);
      }
    });

    doc.addEventListener("mouseout", function (e) {
      var ref = e.target.closest ? e.target.closest(".term-ref[data-term]") : null;
      if (ref || (termPopover && termPopover.contains(e.target))) {
        clearTimeout(hoverOpenTimer);
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = setTimeout(function () {
          hideTermPopover();
        }, 220);
      }
    });

    global.addEventListener("resize", function () {
      if (activeTermTrigger && termPopover && termPopover.classList.contains("is-open")) {
        positionTermPopover(activeTermTrigger);
      }
    });
  }

  /* ========================================================================
     6. Image Lightbox (.atlas-fig img)
     ======================================================================== */
  function openLightbox(imgEl) {
    if (!lightboxModal || !imgEl) return;
    var fig = imgEl.closest(".atlas-fig");
    var captionEl = fig ? fig.querySelector("figcaption") : null;
    var titleText = imgEl.getAttribute("data-title") || imgEl.getAttribute("alt") || "解剖图谱大图预览";
    var captionText = imgEl.getAttribute("data-caption") || (captionEl ? captionEl.textContent.trim() : "");
    var sourceText = imgEl.getAttribute("data-source");
    if (sourceText && captionText.indexOf(sourceText) === -1) {
      captionText = captionText ? (captionText + " [" + sourceText + "]") : sourceText;
    }

    var lbTitle = lightboxModal.querySelector(".lightbox-title");
    var lbImg = lightboxModal.querySelector(".lightbox-img");
    var lbCap = lightboxModal.querySelector(".lightbox-caption");

    if (lbTitle) lbTitle.textContent = titleText;
    if (lbImg) {
      lbImg.src = imgEl.src;
      lbImg.alt = imgEl.alt || titleText;
    }
    if (lbCap) lbCap.textContent = captionText;

    lightboxModal.classList.add("is-open");
    lightboxModal.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    if (!lightboxModal) return;
    lightboxModal.classList.remove("is-open");
    lightboxModal.setAttribute("aria-hidden", "true");
  }

  function initLightbox() {
    doc.addEventListener("click", function (e) {
      var img = e.target.closest ? e.target.closest(".atlas-fig img") : null;
      if (img && img.getAttribute("data-no-lightbox") !== "true") {
        openLightbox(img);
        return;
      }
      if (e.target === lightboxModal || (e.target.closest && e.target.closest(".lightbox-close-btn"))) {
        closeLightbox();
      }
    });
  }

  /* ========================================================================
     7. Full-Library Offline Keyword Search
     ======================================================================== */
  var currentSearchFilter = "all";

  var TYPE_LABELS = {
    content: "正文考点",
    glossary: "名词解释",
    quiz: "实战题库"
  };

  function renderSearchResults(query) {
    if (!searchModal) return;
    var resultsBox = searchModal.querySelector(".search-results");
    if (!resultsBox) return;

    var entries = getData().searchEntries || [];
    var trimmed = (query || "").trim();
    var tokens = trimmed ? trimmed.toLowerCase().split(/\s+/).filter(Boolean) : [];

    var filtered = [];
    for (var i = 0; i < entries.length; i++) {
      var item = entries[i];
      if (currentSearchFilter !== "all" && item.sectionType !== currentSearchFilter) {
        continue;
      }
      if (tokens.length > 0) {
        var haystack = (
          item.title + " " +
          item.regionTitle + " " +
          item.keywords + " " +
          item.excerpt
        ).toLowerCase();
        var allMatched = true;
        for (var t = 0; t < tokens.length; t++) {
          if (haystack.indexOf(tokens[t]) === -1) {
            allMatched = false;
            break;
          }
        }
        if (!allMatched) continue;
      }
      filtered.push(item);
      if (filtered.length >= 60) break;
    }

    if (!tokens.length && entries.length > 0) {
      var hintHeader =
        '<div style="padding:6px 10px 10px;font-size:0.82rem;color:var(--text-muted);">' +
        '已索引全库 <strong>' + entries.length + '</strong> 条条目。推荐检索：<code>股三角</code>、<code>腕管</code>、<code>斜角肌间隙</code>、<code>动脉导管三角</code>、<code>胆囊三角</code>、<code>盆膈</code>。' +
        '</div>';
      resultsBox.innerHTML = hintHeader + buildSearchResultHTML(filtered.slice(0, 12));
      return;
    }

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="search-empty">未找到匹配结果，请尝试更简短的关键词或切换上方筛选分类。</div>';
      return;
    }

    resultsBox.innerHTML = buildSearchResultHTML(filtered);
  }

  function buildSearchResultHTML(items) {
    var out = "";
    var curFile = getCurrentFileName();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var href = it.url + (it.anchor ? "#" + it.anchor : "");
      var typeLabel = TYPE_LABELS[it.sectionType] || "正文考点";
      var samePage = it.url === curFile;
      out +=
        '<a class="search-result-item" href="' + escapeHtml(href) + '" data-same-page="' + (samePage ? "1" : "0") + '" data-anchor="' + escapeHtml(it.anchor || "") + '">' +
        '  <div class="search-result-meta">' +
        '    <span class="badge badge-source">' + escapeHtml(typeLabel) + '</span>' +
        '    <span>' + escapeHtml(it.regionTitle || "") + '</span>' +
        '    <span>· ' + escapeHtml(it.url) + '</span>' +
        '  </div>' +
        '  <div class="search-result-title">' + escapeHtml(it.title) + '</div>' +
        (it.excerpt ? '  <div class="search-result-excerpt">' + escapeHtml(it.excerpt) + '</div>' : '') +
        '</a>';
    }
    return out;
  }

  function openSearchModal() {
    if (!searchModal) return;
    searchModal.classList.add("is-open");
    searchModal.setAttribute("aria-hidden", "false");
    var input = searchModal.querySelector(".search-input");
    renderSearchResults(input ? input.value : "");
    if (input) {
      setTimeout(function () { input.focus(); }, 20);
    }
  }

  function closeSearchModal() {
    if (!searchModal) return;
    searchModal.classList.remove("is-open");
    searchModal.setAttribute("aria-hidden", "true");
  }

  function scrollToAnchorElement(anchorId) {
    if (!anchorId) return;
    var target = doc.getElementById(anchorId);
    if (!target) return;
    // Open ancestor <details> if collapsed
    var p = target.parentElement;
    while (p) {
      if (p.tagName && p.tagName.toLowerCase() === "details") {
        p.open = true;
      }
      p = p.parentElement;
    }
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function initSearch() {
    doc.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest(".search-trigger")) {
        openSearchModal();
        return;
      }
      if (e.target === searchModal || (e.target.closest && e.target.closest(".search-close-btn"))) {
        closeSearchModal();
        return;
      }
      var chip = e.target.closest ? e.target.closest(".search-filters .filter-chip") : null;
      if (chip) {
        currentSearchFilter = chip.getAttribute("data-search-type") || "all";
        var allChips = searchModal.querySelectorAll(".search-filters .filter-chip");
        for (var i = 0; i < allChips.length; i++) {
          allChips[i].classList.toggle("is-active", allChips[i] === chip);
        }
        var input = searchModal.querySelector(".search-input");
        renderSearchResults(input ? input.value : "");
        return;
      }
      var resLink = e.target.closest ? e.target.closest(".search-result-item") : null;
      if (resLink) {
        var samePage = resLink.getAttribute("data-same-page") === "1";
        var anchor = resLink.getAttribute("data-anchor");
        closeSearchModal();
        if (samePage && anchor) {
          e.preventDefault();
          var targetHash = "#" + encodeURIComponent(anchor);
          if (global.location.hash === targetHash || global.location.hash === "#" + anchor) {
            try {
              global.dispatchEvent(new HashChangeEvent("hashchange"));
            } catch (err) {
              try {
                global.dispatchEvent(new Event("hashchange"));
              } catch (err2) {}
            }
          } else {
            global.location.hash = anchor;
          }
          setTimeout(function () {
            scrollToAnchorElement(anchor);
          }, 60);
        }
      }
    });

    if (searchModal) {
      var input = searchModal.querySelector(".search-input");
      if (input) {
        input.addEventListener("input", function () {
          renderSearchResults(input.value);
        });
      }
    }

    doc.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        openSearchModal();
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var tag = doc.activeElement ? doc.activeElement.tagName.toLowerCase() : "";
        var isEditable = tag === "input" || tag === "textarea" || tag === "select" || (doc.activeElement && doc.activeElement.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          openSearchModal();
        }
        return;
      }
      if (e.key === "Escape") {
        if (searchModal && searchModal.classList.contains("is-open")) closeSearchModal();
        if (lightboxModal && lightboxModal.classList.contains("is-open")) closeLightbox();
        if (termPopover && termPopover.classList.contains("is-open")) hideTermPopover();
        closeDrawers();
      }
    });
  }

  /* ========================================================================
     8. Print / PDF One-Click Expand & Print
     ======================================================================== */
  function expandAllForPrint() {
    var allDetails = doc.querySelectorAll("details");
    for (var i = 0; i < allDetails.length; i++) {
      allDetails[i].open = true;
    }
    doc.documentElement.setAttribute("data-print-expanded", "true");
  }

  function initPrint() {
    doc.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".print-btn") : null;
      if (!btn) return;
      expandAllForPrint();
      if (typeof global.print === "function") {
        setTimeout(function () {
          global.print();
        }, 40);
      }
    });

    global.addEventListener("beforeprint", expandAllForPrint);
    global.addEventListener("afterprint", function () {
      doc.documentElement.removeAttribute("data-print-expanded");
    });
  }

  /* ========================================================================
     9. Shared Quiz Engine (window.RA_QUIZ_ENGINE)
     ======================================================================== */
  var QUIZ_EDITION = "2026-12-20";

  function isCurrentEditionAnswer(ans) {
    return Boolean(ans && ans.edition === QUIZ_EDITION);
  }

  function getQuizProgress() {
    var prog = Storage.getJson(KEYS.QUIZ, null);
    if (!prog || typeof prog !== "object") {
      return { answers: {}, wrongIds: [] };
    }
    if (!prog.answers || typeof prog.answers !== "object") prog.answers = {};
    if (!Array.isArray(prog.wrongIds)) prog.wrongIds = [];
    return prog;
  }

  function saveQuizProgress(prog) {
    Storage.setJson(KEYS.QUIZ, prog);
    dispatchProgressUpdate();
  }

  function recordQuizResult(qId, userAnswer, isCorrect, selfScore) {
    var prog = getQuizProgress();
    prog.answers[qId] = {
      edition: QUIZ_EDITION,
      userAnswer: userAnswer,
      isCorrect: Boolean(isCorrect),
      selfScore: selfScore || (isCorrect ? "correct" : "wrong"),
      updatedAt: Date.now()
    };
    var idx = prog.wrongIds.indexOf(qId);
    if (isCorrect) {
      if (idx !== -1) prog.wrongIds.splice(idx, 1);
    } else {
      if (idx === -1) prog.wrongIds.push(qId);
    }
    saveQuizProgress(prog);
    return prog;
  }

  function removeWrongId(qId) {
    var prog = getQuizProgress();
    var idx = prog.wrongIds.indexOf(qId);
    if (idx !== -1) {
      prog.wrongIds.splice(idx, 1);
      saveQuizProgress(prog);
    }
    return prog;
  }

  function resetQuizProgress() {
    var empty = { answers: {}, wrongIds: [] };
    saveQuizProgress(empty);
    return empty;
  }

  function getRegionLabel(regionId) {
    var regions = getData().regions || [];
    for (var i = 0; i < regions.length; i++) {
      if (regions[i].id === regionId) return regions[i].title;
    }
    return regionId || "";
  }

  function getTypeLabel(q) {
    if (q.type === "choice") return q.multiple ? "多选题" : "单选题";
    if (q.type === "fill_order") return q.subtype === "order" ? "排序题" : "填空题";
    if (q.type === "short") return "简答论述";
    if (q.type === "case") return "病例分析";
    return "自测题";
  }

  function extractOptionKey(optStr, idx) {
    var m = String(optStr || "").trim().match(/^([A-Za-z])[\.\、\s]/);
    if (m) return m[1].toUpperCase();
    return String.fromCharCode(65 + idx);
  }

  function renderQuestionCard(q, options) {
    options = options || {};
    var idPrefix = options.idPrefix != null ? String(options.idPrefix) : "";
    var prog = getQuizProgress();
    var saved = prog.answers[q.id] || null;
    var previousEdition = saved && saved.edition !== QUIZ_EDITION;
    var isInWrong = prog.wrongIds.indexOf(q.id) !== -1;

    var card = doc.createElement("article");
    card.className = "quiz-card";
    if (idPrefix + q.id) {
      card.id = idPrefix + q.id;
    }
    card.setAttribute("data-quiz-id", q.id);

    if (saved && !previousEdition) {
      card.classList.add(saved.isCorrect ? "is-correct" : "is-wrong");
    }

    var originBadgeClass = q.origin === "课件原题/原病例"
      ? "badge-origin-source"
      : (q.origin === "据课件改编" ? "badge-origin-adapted" : "badge-origin-ext");
    var metaHtml =
      '<div class="quiz-meta">' +
      '  <span class="badge badge-source">' + escapeHtml(getRegionLabel(q.region)) + '</span>' +
      '  <span class="badge">' + escapeHtml(getTypeLabel(q)) + '</span>' +
      '  <span class="badge ' + originBadgeClass + '">' + escapeHtml(q.origin || "考点拓展") + '</span>' +
      (q.sourceRef ? '  <span class="text-muted">[' + escapeHtml(q.sourceRef) + ']</span>' : '') +
      '</div>';

    var stemHtml = '<div class="quiz-stem">' + escapeHtml(q.stem || "") + '</div>';
    var bodyContainer = doc.createElement("div");

    card.innerHTML = metaHtml + stemHtml;
    card.appendChild(bodyContainer);

    var actionsEl = doc.createElement("div");
    actionsEl.className = "quiz-actions";
    card.appendChild(actionsEl);

    var explanationEl = doc.createElement("div");
    explanationEl.className = "quiz-explanation print-reveal";
    if (saved && !previousEdition) explanationEl.classList.add("is-visible");

    var scoringHtml = "";
    if (Array.isArray(q.scoringPoints) && q.scoringPoints.length > 0) {
      scoringHtml += '<div style="margin-top:6px;"><strong>踩分要点：</strong><ul class="quiz-scoring-list">';
      for (var s = 0; s < q.scoringPoints.length; s++) {
        scoringHtml += "<li>" + escapeHtml(q.scoringPoints[s]) + "</li>";
      }
      scoringHtml += "</ul></div>";
    }

    var stdAnsText = Array.isArray(q.answer) ? q.answer.join(q.subtype === "order" ? " → " : " 或 ") : String(q.answer || "");
    explanationEl.innerHTML =
      '<div><strong>参考答案：</strong>' + escapeHtml(stdAnsText) + '</div>' +
      scoringHtml +
      (q.explanation ? '<div style="margin-top:6px;"><strong>解析：</strong>' + escapeHtml(q.explanation) + '</div>' : '');
    card.appendChild(explanationEl);

    function showPreviousResult(status) {
      var result = saved.isCorrect ? "正确" : "有误";
      if (q.type === "short" || q.type === "case") result = saved.isCorrect ? "自评掌握" : "自评未掌握";
      if (q.type === "choice") result += "（选 " + saved.userAnswer + "）";
      status.textContent = "旧版记录：" + result + "，本版尚未重新作答";
    }

    function notifyChange() {
      if (typeof options.onUpdate === "function") {
        options.onUpdate(q.id);
      }
    }

    function appendRemoveWrongBtn() {
      if (!options.showRemoveWrong) return;
      var curProg = getQuizProgress();
      var existing = actionsEl.querySelector(".btn-remove-wrong");
      if (curProg.wrongIds.indexOf(q.id) === -1) {
        if (existing) existing.remove();
        return;
      }
      if (existing) return;
      var rmBtn = doc.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "btn btn-sm btn-remove-wrong";
      rmBtn.textContent = "从错题本移除";
      rmBtn.addEventListener("click", function () {
        removeWrongId(q.id);
        rmBtn.remove();
        notifyChange();
      });
      actionsEl.appendChild(rmBtn);
    }

    // ---- Type 1: choice ----
    if (q.type === "choice") {
      var isMulti = Boolean(q.multiple);
      var opts = Array.isArray(q.options) ? q.options : [];
      var selectedKeys = [];
      if (saved && !previousEdition && saved.userAnswer) {
        selectedKeys = String(saved.userAnswer).toUpperCase().split("").filter(Boolean);
      }
      var correctSet = String(q.answer || "").toUpperCase().replace(/[^A-Z]/g, "").split("").filter(Boolean);

      var optListEl = doc.createElement("div");
      optListEl.className = "quiz-options";

      function refreshOptionStyles(graded) {
        var btns = optListEl.querySelectorAll(".quiz-option-btn");
        for (var b = 0; b < btns.length; b++) {
          var key = btns[b].getAttribute("data-opt-key");
          var isSel = selectedKeys.indexOf(key) !== -1;
          btns[b].classList.toggle("is-selected", isSel);
          btns[b].classList.remove("is-option-correct", "is-option-wrong");
          if (graded) {
            if (correctSet.indexOf(key) !== -1) {
              btns[b].classList.add("is-option-correct");
            } else if (isSel) {
              btns[b].classList.add("is-option-wrong");
            }
          }
        }
      }

      for (var o = 0; o < opts.length; o++) {
        (function (optStr, idx) {
          var key = extractOptionKey(optStr, idx);
          var btn = doc.createElement("button");
          btn.type = "button";
          btn.className = "quiz-option-btn";
          btn.setAttribute("data-opt-key", key);
          btn.textContent = optStr;
          btn.addEventListener("click", function () {
            if (isMulti) {
              var pos = selectedKeys.indexOf(key);
              if (pos === -1) selectedKeys.push(key);
              else selectedKeys.splice(pos, 1);
            } else {
              selectedKeys = [key];
            }
            refreshOptionStyles(false);
          });
          optListEl.appendChild(btn);
        })(opts[o], o);
      }

      bodyContainer.appendChild(optListEl);

      var submitBtn = doc.createElement("button");
      submitBtn.type = "button";
      submitBtn.className = "btn btn-primary btn-sm";
      submitBtn.textContent = "提交判分";

      var statusSpan = doc.createElement("span");
      statusSpan.className = "quiz-status-msg";

      if (previousEdition) {
        showPreviousResult(statusSpan);
      } else if (saved) {
        refreshOptionStyles(true);
        statusSpan.textContent = saved.isCorrect ? "✓ 回答正确" : "✗ 回答有误（已记入错题本）";
        statusSpan.classList.add(saved.isCorrect ? "is-ok" : "is-bad");
      }

      submitBtn.addEventListener("click", function () {
        if (selectedKeys.length === 0) {
          statusSpan.textContent = "请先选择答案";
          statusSpan.className = "quiz-status-msg is-bad";
          return;
        }
        var sortedUser = selectedKeys.slice().sort().join("");
        var sortedAns = correctSet.slice().sort().join("");
        var isOk = sortedUser === sortedAns && sortedAns.length > 0;
        refreshOptionStyles(true);
        card.classList.toggle("is-correct", isOk);
        card.classList.toggle("is-wrong", !isOk);
        explanationEl.classList.add("is-visible");
        statusSpan.textContent = isOk ? "✓ 回答正确" : "✗ 回答有误（已记入错题本）";
        statusSpan.className = "quiz-status-msg " + (isOk ? "is-ok" : "is-bad");
        recordQuizResult(q.id, sortedUser, isOk, isOk ? "correct" : "wrong");
        appendRemoveWrongBtn();
        notifyChange();
      });

      actionsEl.appendChild(submitBtn);
      actionsEl.appendChild(statusSpan);
      if (isInWrong) appendRemoveWrongBtn();
      return card;
    }

    // ---- Type 2A: fill_order + fill ----
    if (q.type === "fill_order" && q.subtype !== "order") {
      var input = doc.createElement("input");
      input.type = "text";
      input.className = "quiz-fill-input";
      input.placeholder = "请输入填空答案...";
      if (saved && saved.userAnswer) input.value = saved.userAnswer;
      bodyContainer.appendChild(input);

      var fillBtn = doc.createElement("button");
      fillBtn.type = "button";
      fillBtn.className = "btn btn-primary btn-sm";
      fillBtn.textContent = "提交判分";

      var fillStatus = doc.createElement("span");
      fillStatus.className = "quiz-status-msg";

      if (previousEdition) {
        showPreviousResult(fillStatus);
      } else if (saved) {
        fillStatus.textContent = saved.isCorrect ? "✓ 回答正确" : "✗ 与标准答案不符（已记入错题本）";
        fillStatus.classList.add(saved.isCorrect ? "is-ok" : "is-bad");
      }

      fillBtn.addEventListener("click", function () {
        var val = input.value.trim();
        if (!val) {
          fillStatus.textContent = "请先填写答案";
          fillStatus.className = "quiz-status-msg is-bad";
          return;
        }
        var normInput = normalizeText(val);
        var accepted = Array.isArray(q.answer) ? q.answer : [String(q.answer || "")];
        var isOk = false;
        for (var a = 0; a < accepted.length; a++) {
          if (normalizeText(accepted[a]) === normInput && normInput.length > 0) {
            isOk = true;
            break;
          }
        }
        card.classList.toggle("is-correct", isOk);
        card.classList.toggle("is-wrong", !isOk);
        explanationEl.classList.add("is-visible");
        fillStatus.textContent = isOk ? "✓ 回答正确" : "✗ 与标准答案不符（已记入错题本）";
        fillStatus.className = "quiz-status-msg " + (isOk ? "is-ok" : "is-bad");
        recordQuizResult(q.id, val, isOk, isOk ? "correct" : "wrong");
        appendRemoveWrongBtn();
        notifyChange();
      });

      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          fillBtn.click();
        }
      });

      actionsEl.appendChild(fillBtn);
      actionsEl.appendChild(fillStatus);
      if (isInWrong) appendRemoveWrongBtn();
      return card;
    }

    // ---- Type 2B: fill_order + order ----
    if (q.type === "fill_order" && q.subtype === "order") {
      var canonical = Array.isArray(q.answer) && q.answer.length > 0
        ? q.answer.slice()
        : (Array.isArray(q.orderItems) ? q.orderItems.slice() : []);
      var poolItems = Array.isArray(q.orderItems) && q.orderItems.length > 0
        ? q.orderItems.slice()
        : canonical.slice();
      var shuffled = shuffleDeterministic(poolItems, q.id);

      var pickedIndices = [];
      if (saved && !previousEdition && Array.isArray(saved.userAnswer)) {
        // Restore picked indices matching saved order tokens
        var used = Object.create(null);
        for (var sa = 0; sa < saved.userAnswer.length; sa++) {
          for (var si = 0; si < shuffled.length; si++) {
            if (!used[si] && shuffled[si] === saved.userAnswer[sa]) {
              used[si] = true;
              pickedIndices.push(si);
              break;
            }
          }
        }
      }

      var selectedBox = doc.createElement("div");
      selectedBox.className = "quiz-order-selected";
      var poolBox = doc.createElement("div");
      poolBox.className = "quiz-order-pool";

      function renderOrderBoxes() {
        selectedBox.innerHTML = "";
        if (pickedIndices.length === 0) {
          var hint = doc.createElement("span");
          hint.className = "text-muted";
          hint.style.fontSize = "0.82rem";
          hint.textContent = "请按正确解剖层次/排列顺序依次点击下方标签：";
          selectedBox.appendChild(hint);
        } else {
          for (var p = 0; p < pickedIndices.length; p++) {
            (function (pos, shufIdx) {
              var chip = doc.createElement("button");
              chip.type = "button";
              chip.className = "quiz-order-chip is-picked";
              chip.textContent = (pos + 1) + ". " + shuffled[shufIdx];
              chip.title = "点击移除";
              chip.addEventListener("click", function () {
                pickedIndices.splice(pos, 1);
                renderOrderBoxes();
              });
              selectedBox.appendChild(chip);
            })(p, pickedIndices[p]);
          }
        }

        poolBox.innerHTML = "";
        for (var i = 0; i < shuffled.length; i++) {
          (function (shufIdx) {
            var already = pickedIndices.indexOf(shufIdx) !== -1;
            var chip = doc.createElement("button");
            chip.type = "button";
            chip.className = "quiz-order-chip";
            chip.textContent = shuffled[shufIdx];
            chip.disabled = already;
            if (already) chip.style.opacity = "0.42";
            chip.addEventListener("click", function () {
              if (pickedIndices.indexOf(shufIdx) === -1) {
                pickedIndices.push(shufIdx);
                renderOrderBoxes();
              }
            });
            poolBox.appendChild(chip);
          })(i);
        }
      }

      renderOrderBoxes();
      bodyContainer.appendChild(selectedBox);
      bodyContainer.appendChild(poolBox);

      var orderSubmit = doc.createElement("button");
      orderSubmit.type = "button";
      orderSubmit.className = "btn btn-primary btn-sm";
      orderSubmit.textContent = "提交排序";

      var orderReset = doc.createElement("button");
      orderReset.type = "button";
      orderReset.className = "btn btn-sm";
      orderReset.textContent = "清空重排";

      var orderStatus = doc.createElement("span");
      orderStatus.className = "quiz-status-msg";

      if (previousEdition) {
        showPreviousResult(orderStatus);
      } else if (saved) {
        orderStatus.textContent = saved.isCorrect ? "✓ 排列顺序完全正确" : "✗ 顺序有误（已记入错题本）";
        orderStatus.classList.add(saved.isCorrect ? "is-ok" : "is-bad");
      }

      orderReset.addEventListener("click", function () {
        pickedIndices = [];
        renderOrderBoxes();
      });

      orderSubmit.addEventListener("click", function () {
        if (pickedIndices.length < canonical.length) {
          orderStatus.textContent = "请选完所有 " + canonical.length + " 项后再提交";
          orderStatus.className = "quiz-status-msg is-bad";
          return;
        }
        var userSeq = [];
        for (var u = 0; u < pickedIndices.length; u++) {
          userSeq.push(shuffled[pickedIndices[u]]);
        }
        var isOk = userSeq.length === canonical.length;
        if (isOk) {
          for (var c = 0; c < canonical.length; c++) {
            if (normalizeText(userSeq[c]) !== normalizeText(canonical[c])) {
              isOk = false;
              break;
            }
          }
        }
        card.classList.toggle("is-correct", isOk);
        card.classList.toggle("is-wrong", !isOk);
        explanationEl.classList.add("is-visible");
        orderStatus.textContent = isOk ? "✓ 排列顺序完全正确" : "✗ 顺序有误（已记入错题本）";
        orderStatus.className = "quiz-status-msg " + (isOk ? "is-ok" : "is-bad");
        recordQuizResult(q.id, userSeq, isOk, isOk ? "correct" : "wrong");
        appendRemoveWrongBtn();
        notifyChange();
      });

      actionsEl.appendChild(orderSubmit);
      actionsEl.appendChild(orderReset);
      actionsEl.appendChild(orderStatus);
      if (isInWrong) appendRemoveWrongBtn();
      return card;
    }

    // ---- Type 3 & 4: short / case ----
    var scratchpad = doc.createElement("textarea");
    scratchpad.className = "quiz-scratchpad";
    scratchpad.placeholder = "可在此默写核心踩分点或推理步骤（自评参考用）...";
    if (saved && typeof saved.userAnswer === "string") {
      scratchpad.value = saved.userAnswer;
    }
    bodyContainer.appendChild(scratchpad);

    var revealBtn = doc.createElement("button");
    revealBtn.type = "button";
    revealBtn.className = "btn btn-sm";
    revealBtn.textContent = "显示标准答案与踩分点";

    var masteredBtn = doc.createElement("button");
    masteredBtn.type = "button";
    masteredBtn.className = "btn btn-sm";
    masteredBtn.textContent = "掌握 ✓";

    var wrongBtn = doc.createElement("button");
    wrongBtn.type = "button";
    wrongBtn.className = "btn btn-sm";
    wrongBtn.textContent = "记入错题本 ✗";

    var selfStatus = doc.createElement("span");
    selfStatus.className = "quiz-status-msg";

    if (previousEdition) {
      showPreviousResult(selfStatus);
    } else if (saved) {
      selfStatus.textContent = saved.isCorrect ? "✓ 已自评掌握" : "✗ 已记入错题本";
      selfStatus.classList.add(saved.isCorrect ? "is-ok" : "is-bad");
    }

    revealBtn.addEventListener("click", function () {
      var vis = explanationEl.classList.toggle("is-visible");
      revealBtn.textContent = vis ? "收起参考答案" : "显示标准答案与踩分点";
    });

    masteredBtn.addEventListener("click", function () {
      explanationEl.classList.add("is-visible");
      card.classList.add("is-correct");
      card.classList.remove("is-wrong");
      selfStatus.textContent = "✓ 已自评掌握";
      selfStatus.className = "quiz-status-msg is-ok";
      recordQuizResult(q.id, scratchpad.value.trim(), true, "mastered");
      appendRemoveWrongBtn();
      notifyChange();
    });

    wrongBtn.addEventListener("click", function () {
      explanationEl.classList.add("is-visible");
      card.classList.add("is-wrong");
      card.classList.remove("is-correct");
      selfStatus.textContent = "✗ 已记入错题本";
      selfStatus.className = "quiz-status-msg is-bad";
      recordQuizResult(q.id, scratchpad.value.trim(), false, "wrong");
      appendRemoveWrongBtn();
      notifyChange();
    });

    actionsEl.appendChild(revealBtn);
    actionsEl.appendChild(masteredBtn);
    actionsEl.appendChild(wrongBtn);
    actionsEl.appendChild(selfStatus);
    if (isInWrong) appendRemoveWrongBtn();
    return card;
  }

  function renderQuestionList(container, questions, options) {
    if (!container) return;
    container.innerHTML = "";
    if (!Array.isArray(questions) || questions.length === 0) {
      container.innerHTML = '<div class="card text-muted">暂无符合条件的试题。</div>';
      return;
    }
    var frag = doc.createDocumentFragment();
    for (var i = 0; i < questions.length; i++) {
      frag.appendChild(renderQuestionCard(questions[i], options));
    }
    container.appendChild(frag);
  }

  global.RA_QUIZ_ENGINE = {
    edition: QUIZ_EDITION,
    isCurrentEditionAnswer: isCurrentEditionAnswer,
    getProgress: getQuizProgress,
    saveProgress: saveQuizProgress,
    recordResult: recordQuizResult,
    removeWrong: removeWrongId,
    resetProgress: resetQuizProgress,
    normalizeText: normalizeText,
    renderQuestionCard: renderQuestionCard,
    renderQuestionList: renderQuestionList
  };

  /* ========================================================================
     10. Auto-Mount Chapter Inline Glossary & Chapter Quiz Widgets
     ======================================================================== */
  function getMasterySet() {
    var data = Storage.getJson(KEYS.GLOSSARY, { masteredIds: [] });
    return Array.isArray(data.masteredIds) ? data.masteredIds : [];
  }

  function toggleMastery(termId) {
    var ids = getMasterySet();
    var idx = ids.indexOf(termId);
    if (idx === -1) ids.push(termId);
    else ids.splice(idx, 1);
    Storage.setJson(KEYS.GLOSSARY, { masteredIds: ids });
    dispatchProgressUpdate();
    return idx === -1;
  }

  function mountChapterGlossaries() {
    var grids = doc.querySelectorAll(".chapter-glossary-grid[data-region-glossary]");
    if (!grids.length) return;
    var allTerms = getData().glossary || [];

    for (var i = 0; i < grids.length; i++) {
      (function (grid) {
        var regionId = grid.getAttribute("data-region-glossary");
        var matched = allTerms.filter(function (t) {
          return t.region === regionId;
        });
        matched.sort(function (a, b) {
          if (Boolean(a.isMandatory) !== Boolean(b.isMandatory)) {
            return a.isMandatory ? -1 : 1;
          }
          return (a.order || 999) - (b.order || 999);
        });

        if (matched.length === 0) {
          grid.innerHTML =
            '<div class="card text-muted" style="grid-column:1/-1;">' +
            '本章重点名词数据将在名词库加载后自动呈现，您也可以直接前往 <a href="glossary.html">重点名词解释库 →</a>。' +
            '</div>';
          return;
        }

        var masteredIds = getMasterySet();
        var html = "";
        for (var m = 0; m < matched.length; m++) {
          var term = matched[m];
          var isMastered = masteredIds.indexOf(term.id) !== -1;
          var badge = term.isMandatory
            ? '<span class="badge badge-mandatory">原表重点词·中英双语</span>'
            : '<span class="badge badge-highyield">拓展词</span>';
          html +=
            '<article class="glossary-mini-card" data-term-card="' + escapeHtml(term.id) + '">' +
            '  <div class="glossary-mini-head">' +
            '    <div>' +
            '      <div class="glossary-mini-cn">' + escapeHtml(term.cn) + '</div>' +
            '      <div class="glossary-mini-en">' + escapeHtml(term.en) + '</div>' +
            '    </div>' +
            '    ' + badge +
            '  </div>' +
            '  <p style="margin:4px 0;font-size:0.86rem;">' + escapeHtml(term.shortSummary || term.position || "") + '</p>' +
            (term.clinical ? '  <p style="margin:2px 0;font-size:0.82rem;color:var(--text-muted);"><strong>临床：</strong>' + escapeHtml(term.clinical) + '</p>' : '') +
            '  <div class="glossary-mini-foot">' +
            '    <button type="button" class="btn btn-sm chapter-term-master-btn ' + (isMastered ? 'is-active' : '') + '" data-term-id="' + escapeHtml(term.id) + '">' + (isMastered ? '✓ 已掌握' : '标为已掌握') + '</button>' +
            '    <a href="glossary.html#' + encodeURIComponent(term.id) + '">详解与口诀 →</a>' +
            '  </div>' +
            '</article>';
        }
        grid.innerHTML = html;

        grid.addEventListener("click", function (e) {
          var btn = e.target.closest ? e.target.closest(".chapter-term-master-btn") : null;
          if (!btn) return;
          var id = btn.getAttribute("data-term-id");
          var nowMastered = toggleMastery(id);
          btn.classList.toggle("is-active", nowMastered);
          btn.textContent = nowMastered ? "✓ 已掌握" : "标为已掌握";
        });
      })(grids[i]);
    }
  }

  function selectCuratedChapterQuestions(regionQuestions, limit) {
    if (!Array.isArray(regionQuestions) || regionQuestions.length === 0) return [];
    if (regionQuestions.length <= limit) return regionQuestions.slice();

    var byType = { choice: [], fill_order: [], short: [], case: [] };
    for (var i = 0; i < regionQuestions.length; i++) {
      var q = regionQuestions[i];
      if (byType[q.type]) byType[q.type].push(q);
      else byType.choice.push(q);
    }

    // Ensure coverage across all 4 types in chapter self-test (e.g. 5 choice + 2 fill_order + 2 short + 1-2 case)
    var picked = [];
    var pickedIds = Object.create(null);
    function takeFrom(arr, count) {
      for (var k = 0; k < arr.length && count > 0 && picked.length < limit; k++) {
        if (!pickedIds[arr[k].id]) {
          pickedIds[arr[k].id] = true;
          picked.push(arr[k]);
          count--;
        }
      }
    }

    var choiceQuota = Math.max(4, limit - 5);
    takeFrom(byType.choice, choiceQuota);
    takeFrom(byType.fill_order, 2);
    takeFrom(byType.short, 2);
    takeFrom(byType.case, 2);

    for (var r = 0; r < regionQuestions.length && picked.length < limit; r++) {
      if (!pickedIds[regionQuestions[r].id]) {
        pickedIds[regionQuestions[r].id] = true;
        picked.push(regionQuestions[r]);
      }
    }
    return picked;
  }

  function mountChapterQuizzes() {
    var widgets = doc.querySelectorAll(".chapter-quiz-widget[data-region-quiz]");
    if (!widgets.length) return;
    var quizzesByRegion = getData().quizzes || {};

    for (var i = 0; i < widgets.length; i++) {
      (function (widget) {
        var regionId = widget.getAttribute("data-region-quiz");
        var limit = parseInt(widget.getAttribute("data-limit") || "10", 10);
        if (isNaN(limit) || limit < 1) limit = 10;

        var list = quizzesByRegion[regionId] || [];
        if (list.length === 0) {
          widget.innerHTML =
            '<div class="card text-muted">' +
            '本章自测题库数据加载后将在此自动挂载，也可直接访问 <a href="quiz-bank.html?region=' + encodeURIComponent(regionId) + '">全题型实战题库 →</a>。' +
            '</div>';
          return;
        }

        var subset = selectCuratedChapterQuestions(list, limit);
        widget.innerHTML =
          '<div class="quiz-toolbar-bar">' +
          '  <span class="chapter-quiz-summary" style="font-size:0.88rem;font-weight:600;"></span>' +
          '  <a class="btn btn-primary btn-sm" href="quiz-bank.html?region=' + encodeURIComponent(regionId) + '">进入本科全题库（共 ' + list.length + ' 题）→</a>' +
          '</div>' +
          '<div class="chapter-quiz-list"></div>';

        var summaryEl = widget.querySelector(".chapter-quiz-summary");
        var listEl = widget.querySelector(".chapter-quiz-list");

        function updateSummary() {
          var prog = getQuizProgress();
          var done = 0;
          var correct = 0;
          for (var j = 0; j < subset.length; j++) {
            var ans = prog.answers[subset[j].id];
            if (isCurrentEditionAnswer(ans)) {
              done++;
              if (ans.isCorrect) correct++;
            }
          }
          summaryEl.textContent = "本章精选自测（覆盖 4 大题型）：已作答 " + done + " / " + subset.length + " 题 · 正确 " + correct + " 题";
        }

        updateSummary();
        renderQuestionList(listEl, subset, {
          idPrefix: "ch-quiz-",
          onUpdate: updateSummary
        });
      })(widgets[i]);
    }
  }

  /* ========================================================================
     11. Index Portal Live Dashboard Updater
     ======================================================================== */
  function updateDashboardStats() {
    var data = getData();
    var readMap = Storage.getJson(KEYS.CHAPTER, {});
    var mastery = Storage.getJson(KEYS.GLOSSARY, { masteredIds: [] });
    var quizProg = getQuizProgress();

    var regionsStarted = 0;
    var regions = data.regions || [];
    for (var i = 0; i < regions.length; i++) {
      var r = regions[i];
      var secArr = Array.isArray(readMap[r.id]) ? readMap[r.id] : [];
      if (secArr.length > 0) regionsStarted++;

      var regStatEl = doc.querySelector('[data-region-stat="' + r.id + '"]');
      if (regStatEl) {
        var rQuizzes = (data.quizzes && data.quizzes[r.id]) ? data.quizzes[r.id].length : 0;
        regStatEl.textContent = "已阅 " + secArr.length + " 节 · 题库 " + (rQuizzes > 0 ? rQuizzes + " 题" : r.quota + " 题");
      }
    }

    var elChapters = doc.querySelector('[data-stat="chapters-read"]');
    if (elChapters) {
      elChapters.textContent = regionsStarted + " / " + regions.length;
    }

    var masteredCount = Array.isArray(mastery.masteredIds) ? mastery.masteredIds.length : 0;
    var totalGlossary = (data.glossary && data.glossary.length) ? data.glossary.length : 31;
    var elGlossary = doc.querySelector('[data-stat="glossary-mastered"]');
    if (elGlossary) {
      elGlossary.textContent = masteredCount + " / " + totalGlossary;
    }

    var answersObj = quizProg.answers || {};
    var allQuizzes = Array.isArray(data.allQuizzes) ? data.allQuizzes : [];
    var answeredCount = 0;
    for (var qIdx = 0; qIdx < allQuizzes.length; qIdx++) {
      if (isCurrentEditionAnswer(answersObj[allQuizzes[qIdx].id])) {
        answeredCount++;
      }
    }
    var totalQuizzes = allQuizzes.length;
    var elQuiz = doc.querySelector('[data-stat="quiz-answered"]');
    if (elQuiz) {
      elQuiz.textContent = totalQuizzes > 0 ? (answeredCount + " / " + totalQuizzes) : String(answeredCount);
    }

    var elWrong = doc.querySelector('[data-stat="quiz-wrong"]');
    if (elWrong) {
      elWrong.textContent = String((quizProg.wrongIds || []).length);
    }
  }

  /* ========================================================================
     12. Bootstrap on DOM Ready
     ======================================================================== */
  function boot() {
    initTheme();
    ensureSharedDOM();
    initDrawers();
    initSidebarTOC();
    initLayerControls();
    initTermPopovers();
    initLightbox();
    initSearch();
    initPrint();
    mountChapterGlossaries();
    mountChapterQuizzes();
    updateDashboardStats();

    global.addEventListener("ra:progress-updated", updateDashboardStats);

    if (global.location && global.location.hash) {
      var hashId = global.location.hash.slice(1);
      if (hashId) {
        setTimeout(function () {
          scrollToAnchorElement(decodeURIComponent(hashId));
        }, 60);
      }
    }
  }

  global.RA_APP = {
    storage: Storage,
    KEYS: KEYS,
    escapeHtml: escapeHtml,
    openSearch: openSearchModal,
    closeSearch: closeSearchModal,
    openLightbox: openLightbox,
    closeLightbox: closeLightbox,
    expandAllForPrint: expandAllForPrint,
    updateDashboardStats: updateDashboardStats,
    toggleGlossaryMastery: toggleMastery,
    getGlossaryMastery: getMasterySet
  };

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window, document);
