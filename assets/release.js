/* ===========================================================================
   Artemis Biolabs — release stamp and site footer.

   One fact, one format. The stamp reads as change control (project ·
   revision · date), never as a wall-clock "last edited" time, and every
   place that shows the date — engagement bar, topbar, analyst popover,
   Scope document control, every footer, the figure tour — is injected from
   the constant below. Loaded by index.html and figure-tour.html alike.
   =========================================================================== */
(function () {
  "use strict";

  var RELEASE = {
    project: "Project 1",
    revision: "r5",
    date: "2026-11-18",
    label: "Project 1 · rev 5 · 18 Nov 2026",
    dateLong: "18 November 2026",
    model: "DESeq2 ~0 + group"
  };

  var FOOTER_HTML =
    '<div class="sf-cols">' +
      '<div class="sf-identity">' +
        '<img class="sf-mark" src="assets/artemis_mark.svg" alt="" aria-hidden="true">' +
        '<div>' +
          '<div class="sf-name">Artemis Biolabs</div>' +
          '<div class="sf-role">Computational genomics</div>' +
        '</div>' +
      '</div>' +
      '<p class="sf-terms">Confidential. Prepared for the Kusminski / Scherer Laboratory, ' +
        'UT Southwestern Medical Center, under the terms of our engagement. Access is ' +
        'controlled by this link — please do not forward it outside the collaborating lab. ' +
        'Not for redistribution or publication without written agreement.</p>' +
      '<div class="sf-contact">' +
        '<div class="sf-label">Point of contact</div>' +
        '<div class="sf-person">Logan Beharry</div>' +
        '<div class="sf-line">Analyst of record</div>' +
        '<div class="sf-line"><a href="mailto:loganbeharry@gmail.com">loganbeharry@gmail.com</a></div>' +
        '<div class="sf-line">Replies within one business day</div>' +
      '</div>' +
    '</div>' +
    '<div class="sf-bottom"><span>' + RELEASE.label.toUpperCase() +
      '</span><span>© 2026 Artemis Biolabs</span></div>';

  function each(sel, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(sel), fn);
  }

  function render() {
    each("[data-release]", function (el) {
      switch (el.getAttribute("data-release")) {
        case "caps":     el.textContent = RELEASE.label.toUpperCase(); break;
        case "sentence": el.textContent = "Maintained · " + RELEASE.label; break;
        case "date":     el.textContent = RELEASE.dateLong; break;
        case "model":    el.textContent = RELEASE.model; break;
        default:         el.textContent = RELEASE.label;
      }
    });
    each("[data-site-footer]", function (f) { f.innerHTML = FOOTER_HTML; });
  }

  window.ArtemisStamp = { RELEASE: RELEASE, render: render };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", render);
  } else {
    render();
  }
})();
