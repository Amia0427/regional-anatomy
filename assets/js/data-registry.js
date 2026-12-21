/* ==========================================================================
   Regional Anatomy Study Library - Global Data Registry & Storage Helper
   100% Offline file:// Safe (Zero fetch/XHR/ES Modules)
   ========================================================================== */
(function (global) {
  "use strict";

  // Safe localStorage wrapper with in-memory fallback for restricted file:// contexts
  var memoryStore = Object.create(null);

  function safeGetItem(key) {
    try {
      if (global.localStorage) {
        var val = global.localStorage.getItem(key);
        if (val !== null) {
          memoryStore[key] = val;
          return val;
        }
      }
    } catch (e) {
      // Fallback to in-memory store
    }
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function safeSetItem(key, value) {
    var str = String(value);
    memoryStore[key] = str;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, str);
      }
    } catch (e) {
      // Ignore quota / security errors in restricted file:// contexts
    }
  }

  function safeRemoveItem(key) {
    delete memoryStore[key];
    try {
      if (global.localStorage) {
        global.localStorage.removeItem(key);
      }
    } catch (e) {
      // Ignore errors
    }
  }

  function safeGetJson(key, fallback) {
    var raw = safeGetItem(key);
    if (!raw) return fallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeSetJson(key, obj) {
    try {
      safeSetItem(key, JSON.stringify(obj));
    } catch (e) {
      // Ignore stringify errors
    }
  }

  global.RA_STORAGE = {
    get: safeGetItem,
    set: safeSetItem,
    remove: safeRemoveItem,
    getJson: safeGetJson,
    setJson: safeSetJson
  };

  var REGIONS = [
    { id: "lower-limb", title: "下肢", en: "Lower Limb", file: "lower-limb.html", order: 1, quota: "40-50" },
    { id: "upper-limb", title: "上肢", en: "Upper Limb", file: "upper-limb.html", order: 2, quota: "40-50" },
    { id: "neck", title: "颈部", en: "Neck", file: "neck.html", order: 3, quota: "40-50" },
    { id: "thorax", title: "胸部", en: "Thorax", file: "thorax.html", order: 4, quota: "40-50" },
    { id: "abdomen", title: "腹部", en: "Abdomen", file: "abdomen.html", order: 5, quota: "40-50" },
    { id: "pelvis-perineum", title: "盆部与会阴", en: "Pelvis & Perineum", file: "pelvis-perineum.html", order: 6, quota: "40-50" }
  ];

  var regionTitleMap = {
    intro: "绪论与总览"
  };
  for (var i = 0; i < REGIONS.length; i++) {
    regionTitleMap[REGIONS[i].id] = REGIONS[i].title;
  }

  global.RA_DATA = {
    regions: REGIONS,
    glossary: [],
    glossaryById: {},
    quizzes: {},
    allQuizzes: [],
    searchEntries: []
  };

  var VALID_SECTION_TYPES = {
    content: true,
    glossary: true,
    quiz: true
  };

  global.RA_REGISTER_SEARCH = function (entries) {
    if (!Array.isArray(entries)) return;
    for (var idx = 0; idx < entries.length; idx++) {
      var entry = entries[idx];
      if (!entry || !entry.title) continue;
      var sectionType = VALID_SECTION_TYPES[entry.sectionType] ? entry.sectionType : "content";
      var rId = entry.regionId || "intro";
      global.RA_DATA.searchEntries.push({
        id: entry.id || ("search-" + global.RA_DATA.searchEntries.length),
        title: String(entry.title),
        regionId: rId,
        regionTitle: entry.regionTitle || regionTitleMap[rId] || rId,
        url: entry.url || "index.html",
        anchor: entry.anchor || "",
        sectionType: sectionType,
        keywords: Array.isArray(entry.keywords) ? entry.keywords.join(" ") : String(entry.keywords || ""),
        excerpt: String(entry.excerpt || "")
      });
    }
  };

  global.RA_REGISTER_QUIZ = function (regionId, items) {
    if (!regionId || !Array.isArray(items)) return;
    if (!Array.isArray(global.RA_DATA.quizzes[regionId])) {
      global.RA_DATA.quizzes[regionId] = [];
    }
    var rTitle = regionTitleMap[regionId] || regionId;
    var searchBatch = [];

    for (var idx = 0; idx < items.length; idx++) {
      var item = items[idx];
      if (!item || !item.id) continue;
      item.region = regionId;
      global.RA_DATA.quizzes[regionId].push(item);
      global.RA_DATA.allQuizzes.push(item);

      var optText = Array.isArray(item.options) ? item.options.join(" ") : "";
      var ansText = Array.isArray(item.answer) ? item.answer.join(" ") : String(item.answer || "");
      var ptsText = Array.isArray(item.scoringPoints) ? item.scoringPoints.join(" ") : "";
      searchBatch.push({
        id: "search-quiz-" + item.id,
        title: item.stem ? String(item.stem).slice(0, 90) : item.id,
        regionId: regionId,
        regionTitle: rTitle,
        url: "quiz-bank.html",
        anchor: item.id,
        sectionType: "quiz",
        keywords: [
          item.id,
          item.origin || "",
          item.sourceRef || "",
          item.type || "",
          optText,
          ansText,
          ptsText
        ].join(" "),
        excerpt: item.explanation ? String(item.explanation).slice(0, 140) : String(item.stem || "")
      });
    }

    if (searchBatch.length > 0) {
      global.RA_REGISTER_SEARCH(searchBatch);
    }
  };

  global.RA_REGISTER_GLOSSARY = function (terms) {
    if (!Array.isArray(terms)) return;
    var searchBatch = [];

    for (var idx = 0; idx < terms.length; idx++) {
      var term = terms[idx];
      if (!term || !term.id) continue;
      if (!global.RA_DATA.glossaryById[term.id]) {
        global.RA_DATA.glossary.push(term);
      }
      global.RA_DATA.glossaryById[term.id] = term;

      var rId = term.region || "intro";
      var rTitle = regionTitleMap[rId] || rId;
      searchBatch.push({
        id: "search-glossary-" + term.id,
        title: (term.cn || "") + (term.en ? " (" + term.en + ")" : ""),
        regionId: rId,
        regionTitle: rTitle,
        url: "glossary.html",
        anchor: term.id,
        sectionType: "glossary",
        keywords: [
          term.id,
          term.cn || "",
          term.en || "",
          (term.enAliases || []).join(" "),
          term.position || "",
          term.boundaries || "",
          term.contents || "",
          term.clinical || "",
          term.mnemonic || "",
          term.isMandatory ? "原表重点词 31词" : "拓展词"
        ].join(" "),
        excerpt: term.shortSummary || term.position || term.clinical || ""
      });
    }

    if (searchBatch.length > 0) {
      global.RA_REGISTER_SEARCH(searchBatch);
    }
  };
})(window);
