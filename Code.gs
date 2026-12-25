/**
 * THE EYE Citation Verifier for Google Docs
 * Verifies every DOI in the active Google Document against Crossref and OpenAlex.
 * MIT License - https://github.com/lewis-hue/google-docs-verify-citations
 */

var CROSSREF_API_URL = "https://api.crossref.org/works/";
var OPENALEX_API_URL = "https://api.openalex.org/works/https://doi.org/";
var FULL_AUDIT_URL = "https://app.anagumai.com/free-tools/citation-verifier";
var POLITE_MAILTO = "research@anagumai.com";
var CACHE_TTL_SECONDS = 3600;

function onInstall(e) {
  onOpen(e);
}

function onOpen(e) {
  DocumentApp.getUi()
    .createMenu("THE EYE Citation Verifier")
    .addItem("Verify DOIs in document", "showSidebar")
    .addSeparator()
    .addItem("About full manuscript audit", "showAboutDialog")
    .addToUi();
}

function showSidebar() {
  var html = HtmlService.createHtmlOutputFromFile("Sidebar")
    .setTitle("THE EYE Citation Verifier");
  DocumentApp.getUi().showSidebar(html);
}

function showAboutDialog() {
  var html = HtmlService.createHtmlOutput(
    '<div style="font-family: Arial, sans-serif; font-size: 13px; line-height: 1.5; padding: 8px;">' +
    '<p>This add-on checks DOIs directly against the public Crossref and OpenAlex APIs with zero tracking and zero API keys.</p>' +
    '<p>For full manuscript audits, author/year mismatch checks, and PDF page-level receipts, visit:</p>' +
    '<p><a href="' + FULL_AUDIT_URL + '" target="_blank" rel="noopener noreferrer">' + FULL_AUDIT_URL + '</a></p>' +
    '</div>'
  )
    .setWidth(380)
    .setHeight(180);
  DocumentApp.getUi().showModalDialog(html, "THE EYE Citation Verifier");
}

function cleanDoi_(raw) {
  var doi = String(raw || "").trim();
  doi = doi.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");

  var changed = true;
  while (changed && doi.length > 0) {
    changed = false;
    var last = doi.charAt(doi.length - 1);
    if (/[.,;:!?'"\]}>]/.test(last)) {
      doi = doi.slice(0, -1);
      changed = true;
    } else if (last === ")") {
      var openCount = (doi.match(/\(/g) || []).length;
      var closeCount = (doi.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        doi = doi.slice(0, -1);
        changed = true;
      }
    }
  }
  return doi;
}

function extractDoisFromText_(text) {
  var regex = /\b10\.\d{4,9}\/[^\s"'<>\\{}|^`]+/gi;
  var matches = String(text || "").match(regex) || [];
  var seen = {};
  var out = [];

  for (var i = 0; i < matches.length; i++) {
    var cleaned = cleanDoi_(matches[i]);
    if (!cleaned || !/^10\.\d{4,9}\/\S+$/.test(cleaned)) {
      continue;
    }
    var key = cleaned.toLowerCase();
    if (!seen[key]) {
      seen[key] = true;
      out.push(cleaned);
    }
  }
  return out;
}

function formatCrossrefAuthors_(authors) {
  if (!Array.isArray(authors) || authors.length === 0) {
    return "Unknown authors";
  }
  var names = [];
  var limit = Math.min(authors.length, 3);
  for (var i = 0; i < limit; i++) {
    var a = authors[i];
    if (a.family && a.given) {
      names.push(a.family + ", " + a.given);
    } else {
      names.push(a.family || a.name || "Unknown");
    }
  }
  return authors.length > 3 ? names.join("; ") + " et al." : names.join("; ");
}

function extractCrossrefYear_(msg) {
  var fields = [msg.published, msg["published-print"], msg["published-online"], msg.issued, msg.created];
  for (var i = 0; i < fields.length; i++) {
    var field = fields[i];
    var parts = field && field["date-parts"];
    if (Array.isArray(parts) && Array.isArray(parts[0]) && parts[0][0]) {
      return String(parts[0][0]);
    }
  }
  return "n.d.";
}

function isCrossrefRetracted_(msg) {
  var updates = Array.isArray(msg["update-to"]) ? msg["update-to"] : [];
  for (var i = 0; i < updates.length; i++) {
    var kind = String(updates[i].type || updates[i].label || "").toLowerCase();
    if (kind.indexOf("retract") !== -1) {
      return true;
    }
  }
  var relations = msg.relation || {};
  return Array.isArray(relations["is-retracted-by"]) && relations["is-retracted-by"].length > 0;
}

function verifySingleDoi_(doi, cache) {
  var cacheKey = "doi:" + doi.toLowerCase();
  if (cache) {
    var cached = cache.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (_err) {
        // Ignore corrupt cache entries.
      }
    }
  }

  var encoded = encodeURIComponent(doi);
  var mailto = encodeURIComponent(POLITE_MAILTO);
  var fetchOpts = {
    method: "get",
    muteHttpExceptions: true,
    headers: {
      Accept: "application/json"
    }
  };

  var result = null;
  var crCode = 0;
  var oaCode = 0;

  try {
    var crRes = UrlFetchApp.fetch(CROSSREF_API_URL + encoded + "?mailto=" + mailto, fetchOpts);
    crCode = crRes.getResponseCode();
    if (crCode === 200) {
      var crData = JSON.parse(crRes.getContentText());
      var msg = crData && crData.message;
      if (msg) {
        var title = Array.isArray(msg.title) && msg.title.length > 0
          ? String(msg.title[0]).replace(/\s+/g, " ").trim()
          : "Untitled record";
        var venue = Array.isArray(msg["container-title"]) && msg["container-title"].length > 0
          ? String(msg["container-title"][0]).trim()
          : (msg.publisher || "Unknown venue");
        var retracted = isCrossrefRetracted_(msg);
        result = {
          doi: doi,
          status: retracted ? "retracted" : "verified",
          source: "Crossref",
          title: title,
          authors: formatCrossrefAuthors_(msg.author),
          year: extractCrossrefYear_(msg),
          venue: venue,
          url: "https://doi.org/" + encodeURI(doi)
        };
      }
    }
  } catch (_err) {
    crCode = 0;
  }

  if (!result) {
    try {
      var oaRes = UrlFetchApp.fetch(OPENALEX_API_URL + encoded + "?mailto=" + mailto, fetchOpts);
      oaCode = oaRes.getResponseCode();
      if (oaCode === 200) {
        var work = JSON.parse(oaRes.getContentText());
        if (work && work.id) {
          var authorships = Array.isArray(work.authorships) ? work.authorships : [];
          var authorNames = [];
          var limit = Math.min(authorships.length, 3);
          for (var j = 0; j < limit; j++) {
            authorNames.push((authorships[j].author && authorships[j].author.display_name) || "Unknown");
          }
          var authors = authorships.length === 0
            ? "Unknown authors"
            : (authorships.length > 3 ? authorNames.join("; ") + " et al." : authorNames.join("; "));
          var venueName = (work.primary_location && work.primary_location.source && work.primary_location.source.display_name)
            || "Unknown venue";
          result = {
            doi: doi,
            status: work.is_retracted ? "retracted" : "verified",
            source: "OpenAlex",
            title: work.display_name || work.title || "Untitled record",
            authors: authors,
            year: work.publication_year ? String(work.publication_year) : "n.d.",
            venue: venueName,
            url: "https://doi.org/" + encodeURI(doi)
          };
        }
      }
    } catch (_err) {
      oaCode = 0;
    }
  }

  if (!result) {
    if (crCode === 404 && oaCode === 404) {
      result = {
        doi: doi,
        status: "not_found",
        source: "Crossref + OpenAlex",
        title: "DOI not found in Crossref or OpenAlex",
        authors: "",
        year: "",
        venue: "Check spelling or verify whether this reference was fabricated.",
        url: "https://doi.org/" + encodeURI(doi)
      };
    } else {
      result = {
        doi: doi,
        status: "error",
        source: "Network",
        title: "Verification request failed",
        authors: "",
        year: "",
        venue: "HTTP " + crCode + " / " + oaCode,
        url: "https://doi.org/" + encodeURI(doi)
      };
    }
  }

  if (cache && result.status !== "error") {
    try {
      cache.put(cacheKey, JSON.stringify(result), CACHE_TTL_SECONDS);
    } catch (_err) {
      // Ignore cache size errors.
    }
  }

  return result;
}

function verifyDocumentDois() {
  var doc = DocumentApp.getActiveDocument();
  var textParts = [doc.getBody().getText()];

  var footnotes = doc.getFootnotes();
  for (var i = 0; i < footnotes.length; i++) {
    var fnContents = footnotes[i].getFootnoteContents();
    if (fnContents) {
      textParts.push(fnContents.getText());
    }
  }

  var dois = extractDoisFromText_(textParts.join("\n"));
  if (dois.length === 0) {
    return {
      documentTitle: doc.getName(),
      total: 0,
      results: []
    };
  }

  var cache = CacheService.getDocumentCache();
  var results = [];
  for (var j = 0; j < dois.length; j++) {
    results.push(verifySingleDoi_(dois[j], cache));
  }

  return {
    documentTitle: doc.getName(),
    total: results.length,
    results: results
  };
}

function escapeRegex_(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightUnverifiedDois(dois) {
  if (!Array.isArray(dois) || dois.length === 0) {
    return 0;
  }
  var body = DocumentApp.getActiveDocument().getBody();
  var count = 0;

  for (var i = 0; i < dois.length; i++) {
    var pattern = escapeRegex_(dois[i]);
    var found = body.findText(pattern);
    while (found) {
      var el = found.getElement();
      if (el && el.editAsText) {
        el.editAsText().setBackgroundColor(
          found.getStartOffset(),
          found.getEndOffsetInclusive(),
          "#fde2e1"
        );
        count += 1;
      }
      found = body.findText(pattern, found);
    }
  }

  return count;
}
