// North Kitsap United website: sends the forms to the NKU Tracker, fills in the
// Home page's campaign figures from the Tracker, and filters the FAQ.
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var API = (document.documentElement.getAttribute("data-tracker-api") || "https://nku-tracker.com").replace(/\/$/, "");
  // Set in Admin > Forms. When "0", forms go only to this website (email + log), not the Tracker.
  var SEND_TRACKER = document.documentElement.getAttribute("data-send-tracker") !== "0";
  // Admin > Forms & emails can switch Zeffy off for the Donate page's Donate Now form.
  var ZEFFY_OFF = document.documentElement.getAttribute("data-zeffy") === "off";
  var ZEFFY_OFF_MSG = "Thank you. Your gift details have been sent to the North Kitsap United team, and we’ll contact you about payment.";
  (function () {
    // Remove the parts that don't apply, so hidden buttons can't submit the form.
    document.querySelectorAll(ZEFFY_OFF ? "[data-zeffy-only]" : "[data-zeffy-off]").forEach(function (el) { el.remove(); });
    if (!ZEFFY_OFF) return;
    // Pledge form in an older saved copy of the page: reword the Zeffy payment option.
    document.querySelectorAll('form[data-nku-form="pledge"] input[name="payment"]').forEach(function (box) {
      if (!/zeffy/i.test(box.value)) return;
      var label = box.closest("label");
      box.value = "Cash or bank transfer, monthly or quarterly";
      if (label) { label.textContent = ""; label.appendChild(box); label.appendChild(document.createTextNode(" " + box.value)); }
    });
    // A copy of the page saved in the admin panel before the switch existed has no Send button: add one.
    document.querySelectorAll('form[data-nku-form="zeffy"]').forEach(function (form) {
      if (form.querySelector('button[value="contact"]')) return;
      var zb = form.querySelectorAll('button[type=submit]');
      if (!zb.length) return;
      var row = zb[0].parentNode;
      Array.prototype.forEach.call(zb, function (b) { b.remove(); });
      var send = document.createElement("button");
      send.className = "btn"; send.type = "submit"; send.name = "via"; send.value = "contact"; send.textContent = "Send";
      row.appendChild(send);
      var dlg = form.closest("dialog") || form.parentNode;
      dlg.querySelectorAll("p, h3").forEach(function (el) {
        if (/zeffy/i.test(el.textContent)) el.remove();
      });
      var note = document.createElement("p");
      note.className = "p";
      note.textContent = "Send the form and it goes to the North Kitsap United team. We’ll contact you about payment.";
      form.parentNode.insertBefore(note, form);
    });
  })();

  // ---------------------------------------------------------------- forms ---
  function collect(form, submitter) {
    var out = { page: location.pathname };
    var multi = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled || el.type === "submit" || el.type === "button") return;
      if (el.type === "radio") { if (el.checked) out[el.name] = el.value; return; }
      if (el.type === "checkbox") {
        var group = form.querySelectorAll('input[type=checkbox][name="' + el.name + '"]').length > 1;
        if (group) { multi[el.name] = multi[el.name] || []; if (el.checked) multi[el.name].push(el.value); }
        else if (el.checked) out[el.name] = el.value || "yes";
        return;
      }
      out[el.name] = el.value;
    });
    Object.keys(multi).forEach(function (k) { out[k] = multi[k]; });
    if (submitter && submitter.name) out[submitter.name] = submitter.value;
    return out;
  }

  // Checks the fields marked * (required), plus the format of any email and
  // amount fields, and returns the first one that needs fixing with a message.
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function problemWith(form) {
    var first = null;
    Array.prototype.forEach.call(form.querySelectorAll("input, select, textarea"), function (el) {
      if (!el.name || el.type === "hidden" || el.type === "submit" || el.closest(".hp")) return;
      var v = String(el.value || "").trim();
      var msg = "";
      if (el.required && !v) msg = "Please fill in the fields marked *.";
      else if (v && el.type === "email" && !EMAIL_RE.test(v)) msg = "Please check the email address.";
      else if (v && el.name === "amount" && !/^\$?\s*[0-9][0-9,]*(\.[0-9]{1,2})?$/.test(v)) msg = "Please enter the amount as a number, for example 250.";
      if (msg || el.hasAttribute("aria-invalid")) el.setAttribute("aria-invalid", msg ? "true" : "false");
      if (msg && !first) first = { el: el, msg: msg };
    });
    return first;
  }

  // Clear a field's red outline as soon as it is filled in.
  document.addEventListener("input", function (ev) {
    var el = ev.target;
    if (el && el.getAttribute && el.getAttribute("aria-invalid") === "true" && String(el.value || "").trim()) el.setAttribute("aria-invalid", "false");
  });

  function say(form, text, isError, scroll) {
    var s = form.querySelector(".status");
    if (!s) return;
    s.textContent = text;
    s.classList.toggle("is-error", !!isError);
    if ((isError || scroll) && s.scrollIntoView) s.scrollIntoView({ block: "nearest" });
  }

  // After a form is sent, hide its fields so the thank-you can't be missed
  // (in a popup it used to appear below the fold). "Send another" brings them back.
  function showSent(form, text) {
    form.classList.add("is-sent");
    if (!form.querySelector(".sent-again")) {
      var again = document.createElement("button");
      again.type = "button";
      again.className = "sent-again";
      again.textContent = "Send another";
      again.addEventListener("click", function () { resetSent(form); var f = form.querySelector(".input"); if (f) f.focus(); });
      form.appendChild(again);
    }
    say(form, text, false, true);
  }
  function resetSent(form) {
    if (!form.classList.contains("is-sent")) return;
    form.classList.remove("is-sent");
    say(form, "");
  }
  // Closing a popup (Donate page) gets its form ready for the next visitor.
  document.addEventListener("close", function (ev) {
    var d = ev.target;
    if (d && d.querySelectorAll) d.querySelectorAll("form.is-sent").forEach(resetSent);
  }, true);

  // Pressing Enter in a one-line field used to send the form half filled in, then
  // clear it, with the thank-you out of sight. Now Enter moves to the next field.
  document.addEventListener("keydown", function (ev) {
    var el = ev.target;
    if (ev.key !== "Enter" || ev.isComposing || !el || !el.form || !el.form.hasAttribute("data-nku-form")) return;
    if (el.tagName !== "INPUT" || /^(submit|button|checkbox|radio)$/.test(el.type)) return;
    ev.preventDefault();
    var fields = Array.prototype.filter.call(el.form.elements, function (f) {
      return !f.disabled && f.type !== "hidden" && !f.closest(".hp") && f.offsetParent !== null;
    });
    var next = fields[fields.indexOf(el) + 1];
    if (next) next.focus();
  });

  // Street, city, state and ZIP are separate fields; the Tracker expects one "address".
  function withAddress(data) {
    if (data.street !== undefined || data.city !== undefined) {
      var line2 = [data.city, [data.state, data.zip].filter(Boolean).join(" ")].filter(function (x) { return String(x || "").trim(); }).join(", ");
      data.address = [data.street, line2].filter(function (x) { return String(x || "").trim(); }).join(", ");
    }
    return data;
  }

  // The question or label a field belongs to, for the notification email.
  function labelFor(el) {
    var fs = el.closest("fieldset");
    var legend = fs && fs.querySelector("legend");
    if (legend && (el.type === "radio" || el.type === "checkbox")) return legend.textContent;
    var label = el.closest("label");
    if (!label) return "";
    var text = "";
    Array.prototype.forEach.call(label.childNodes, function (n) { if (n.nodeType === 3) text += n.textContent; });
    return text.replace(/\s+/g, " ").replace(/[:*\s]+$/, "").trim();
  }

  // Also sends the form to this website, which emails it to the people listed
  // under Admin > Form emails. Runs alongside the Tracker and never blocks it.
  function siteData(form, submitter) {
    var data = collect(form, submitter);
    var labels = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name && !labels[el.name]) { var t = labelFor(el); if (t) labels[el.name] = t; }
    });
    data._labels = labels;
    return data;
  }

  function notifyByEmail(kind, form, submitter) {
    try {
      var data = siteData(form, submitter);
      fetch("/api/forms/" + encodeURIComponent(kind), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        keepalive: true,
      }).catch(function () {});
    } catch (e) { /* the email copy is best-effort */ }
  }

  document.addEventListener("submit", function (ev) {
    var form = ev.target;
    var kind = form.getAttribute("data-nku-form");
    if (!kind) return;
    ev.preventDefault();
    var submitter = ev.submitter || form.querySelector("button[type=submit]");
    var bad = problemWith(form);
    if (bad) {
      say(form, bad.msg, true);
      bad.el.focus();
      return;
    }
    var buttons = form.querySelectorAll("button[type=submit]");
    Array.prototype.forEach.call(buttons, function (b) { b.disabled = true; });
    say(form, "Sending…");
    // Give up after 30 seconds rather than leave "Sending…" up forever.
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : null;
    var url, body;
    if (SEND_TRACKER) {
      notifyByEmail(kind, form, submitter);
      url = API + "/api/submit/" + encodeURIComponent(kind);
      body = JSON.stringify(withAddress(collect(form, submitter)));
    } else {
      url = "/api/forms/" + encodeURIComponent(kind);
      body = JSON.stringify(siteData(form, submitter));
    }
    function attempt() {
      return fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        signal: ctl ? ctl.signal : undefined,
      }).then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { j.status = r.status; return j; }); });
    }
    // A hiccup on the server (5xx, nothing saved) or a dropped connection gets one
    // automatic retry before the visitor sees an error.
    function pause(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
    attempt()
      .then(function (j) { return j.ok || j.status < 500 ? j : pause(1500).then(attempt); },
            function (e) { if (e && e.name === "AbortError") throw e; return pause(1500).then(attempt); })
      .then(function (j) {
        if (!j.ok) {
          if (window.console) console.warn("[nku] form " + kind + " was not sent (HTTP " + j.status + ")", j);
          throw new Error(j.error || (j.status === 429
            ? "Too many messages from this connection. Please wait a few minutes and try again."
            : "Sorry, that didn't send (error " + j.status + "). Please try again in a moment, or email nku@rotaryknk.org."));
        }
        var zeffyOff = kind === "zeffy" && ZEFFY_OFF;
        var thanks = zeffyOff ? ZEFFY_OFF_MSG : (j.message || "Thank you. Your message has been sent to the North Kitsap United team, and we’ll get back to you soon.");
        var redirect = zeffyOff ? null : j.redirect;
        if (kind === "zeffy" && !zeffyOff) {
          // Zeffy links set in Admin > Forms & emails take priority.
          var via = (collect(form, submitter).via || "card");
          var html = document.documentElement;
          var card = html.getAttribute("data-zeffy-card"), eft = html.getAttribute("data-zeffy-eft");
          var mine = via === "eft" ? (eft || card) : (card || eft);
          if (mine) redirect = mine;
        }
        var prefill = kind === "zeffy" ? zeffyPrefill(collect(form, submitter)) : null;
        form.reset();
        showSent(form, thanks);
        if (redirect) setTimeout(function () { goToZeffy(redirect, form, prefill); }, 900);
      })
      .catch(function (e) {
        var msg = e && e.name === "AbortError" ? "Sorry, that is taking too long. Please try again in a moment, or email nku@rotaryknk.org."
          : e && e.message && e.message !== "Failed to fetch" && !/NetworkError|Load failed/i.test(e.message) ? e.message
          : "Sorry, that didn't send. Please check your connection and try again.";
        say(form, msg, true);
      })
      .then(function () {
        if (timer) clearTimeout(timer);
        Array.prototype.forEach.call(buttons, function (b) { b.disabled = false; });
      });
  });

  // ------------------------------------------- growing one-line textareas ---
  // <textarea data-autogrow rows="1"> starts one line high and grows with the text.
  function autogrow(t) { t.style.height = "auto"; t.style.height = (t.scrollHeight + (t.offsetHeight - t.clientHeight)) + "px"; }
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.matches && ev.target.matches("textarea[data-autogrow]")) autogrow(ev.target); });
  // Shrink back after a form is sent or reset.
  document.addEventListener("reset", function (ev) {
    var f = ev.target; if (!f || !f.querySelectorAll) return;
    setTimeout(function () { f.querySelectorAll("textarea[data-autogrow]").forEach(function (t) { t.style.height = ""; }); }, 0);
  }, true);

  // ------------------------------------------------------- Zeffy popup ---
  // A Zeffy "embed" link (zeffy.com/embed/...) opens over the Donate page, the way
  // Zeffy's own popup button does, so donors stay on the site. Any other link
  // (an ordinary Zeffy page, or one from the Tracker) opens as its own page.
  var ZEFFY_MSG_ID = "zeffy-iframe";
  function isZeffyEmbed(url) {
    try { var u = new URL(url, location.href); return /(^|\.)zeffy\.com$/.test(u.hostname) && /^\/embed\//.test(u.pathname); }
    catch (e) { return false; }
  }
  // Zeffy's form fills in amount, first name, last name and email from its link,
  // so the donor doesn't type them twice. (How often isn't supported by Zeffy.)
  function zeffyPrefill(d) {
    var out = {};
    var amt = String(d.amount || "").replace(/[$,\s]/g, "");
    if (/^\d+(\.\d{1,2})?$/.test(amt) && Number(amt) > 0) out.amount = amt;
    var parts = String(d.name || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length) { out.firstName = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0]; if (parts.length > 1) out.lastName = parts[parts.length - 1]; }
    if (d.email) out.email = String(d.email).trim();
    return out;
  }
  function goToZeffy(url, form, prefill) {
    if (prefill && /(^|\.)zeffy\.com$/i.test((function () { try { return new URL(url, location.href).hostname; } catch (e) { return ""; } })())) {
      var withData = new URL(url, location.href);
      Object.keys(prefill).forEach(function (k) { withData.searchParams.set(k, prefill[k]); });
      url = withData.toString();
    }
    if (!isZeffyEmbed(url) || typeof HTMLDialogElement !== "function") { location.href = url; return; }
    var from = form && form.closest("dialog");
    if (from && from.open) from.close();
    var d = document.getElementById("zeffy-pay");
    if (!d) {
      d = document.createElement("dialog");
      d.id = "zeffy-pay";
      d.className = "zeffy-pay";
      d.setAttribute("aria-label", "Donate through Zeffy");
      // Our own Close bar above the form: Zeffy's X isn't always shown (it depends on the step and screen size).
      // Escape and a click outside also close it.
      var bar = document.createElement("div");
      bar.className = "zeffy-pay-bar";
      var x = document.createElement("button");
      x.type = "button"; x.className = "zeffy-pay-close"; x.setAttribute("aria-label", "Close the donation form");
      x.innerHTML = '<span>Close</span> <span aria-hidden="true">✕</span>';
      x.addEventListener("click", function () { d.close(); });
      bar.appendChild(x);
      var f = document.createElement("iframe");
      f.title = "Donation form powered and secured by Zeffy";
      f.setAttribute("allow", "payment");
      f.addEventListener("load", function () { try { f.contentWindow.postMessage({ id: ZEFFY_MSG_ID, open: true }, "*"); } catch (e) {} });
      d.appendChild(bar); d.appendChild(f);
      d.addEventListener("click", function (ev) { if (ev.target === d) d.close(); });
      d.addEventListener("close", function () { document.body.classList.remove("modal-open"); });
      document.body.appendChild(d);
      // Zeffy's form asks to be closed (its own X, or when the donor is done).
      window.addEventListener("message", function (ev) {
        if (ev.origin && !/(^|\.)zeffy\.com$/.test(new URL(ev.origin).hostname)) return;
        if (ev.data && ev.data.id === ZEFFY_MSG_ID && ev.data.close && d.open) d.close();
      });
    }
    var frame = d.querySelector("iframe");
    var src = new URL(url, location.href); src.searchParams.set("cachebust", Date.now());
    frame.src = src.toString();
    d.showModal();
    document.body.classList.add("modal-open");
  }

  // Admin > Forms & emails "Zeffy form only": Donate Now opens the Zeffy form
  // straight away instead of NKU's details form.
  if (!ZEFFY_OFF && document.documentElement.getAttribute("data-zeffy-flow") === "direct") {
    var directUrl = document.documentElement.getAttribute("data-zeffy-card") || document.documentElement.getAttribute("data-zeffy-eft");
    if (directUrl) {
      document.addEventListener("click", function (ev) {
        var b = ev.target && ev.target.closest && ev.target.closest('[data-open="zeffy"]');
        if (!b) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        goToZeffy(directUrl);
      }, true);
      if (/^#(zeffy|one-time)$/.test(location.hash)) {
        var openNow = function () { document.querySelectorAll("dialog.modal[open]").forEach(function (x) { x.close(); }); goToZeffy(directUrl); };
        if (document.readyState === "complete") openNow(); else window.addEventListener("load", openNow);
      }
    }
  }

  // ------------------------------------------------------ menu drop-downs ---
  // About ▾ and Partners ▾ open on a tap or click (phones can't hover), close on a
  // second tap, a tap elsewhere or Escape, and are kept inside the screen's edges.
  function fitSub(item) {
    var sub = item.querySelector(".nav-sub");
    if (!sub) return;
    sub.style.left = ""; sub.style.right = "";
    var r = sub.getBoundingClientRect();
    var room = document.documentElement.clientWidth - 8;
    if (r.width && r.right > room) sub.style.left = -Math.min(r.right - room, Math.max(0, r.left - 8)) + "px";
  }
  function closeMenus(except) {
    document.querySelectorAll(".nav-item.is-open").forEach(function (it) {
      if (it === except) return;
      it.classList.remove("is-open");
      var a = it.querySelector(".nav-link"); if (a) a.setAttribute("aria-expanded", "false");
    });
  }
  document.querySelectorAll(".nav-item").forEach(function (item) {
    var link = item.querySelector(".nav-link");
    if (!link || !item.querySelector(".nav-sub")) return;
    link.setAttribute("aria-haspopup", "true");
    link.setAttribute("aria-expanded", "false");
    link.addEventListener("click", function (ev) {
      ev.preventDefault();
      var open = !item.classList.contains("is-open");
      closeMenus(item);
      item.classList.toggle("is-open", open);
      link.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) fitSub(item);
    });
    item.addEventListener("mouseenter", function () { fitSub(item); });
    item.addEventListener("focusout", function (ev) {
      if (!ev.relatedTarget || !item.contains(ev.relatedTarget)) { if (ev.relatedTarget) closeMenus(); }
    });
  });
  document.addEventListener("click", function (ev) {
    if (!ev.target.closest || !ev.target.closest(".nav-item")) closeMenus();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    var open = document.querySelector(".nav-item.is-open");
    if (!open) return;
    closeMenus();
    var a = open.querySelector(".nav-link"); if (a) a.focus();
  });
  window.addEventListener("resize", function () { var o = document.querySelector(".nav-item.is-open"); if (o) fitSub(o); });

  // ------------------------------------------------- campaign (Home page) ---
  function money(v) {
    v = Number(v) || 0;
    if (v >= 1e6) return "$" + (v / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M";
    if (v >= 1e3) return "$" + Math.round(v / 1e3) + "K";
    return "$" + Math.round(v);
  }

  var campaign = document.querySelector("[data-nku-campaign]");
  if (campaign) {
    fetch(API + "/api/public/campaign")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok) throw new Error();
        ["pledged", "received", "estimatedCost"].forEach(function (k) {
          campaign.querySelectorAll('[data-stat="' + k + '"]').forEach(function (el) { el.textContent = money(d[k]); });
        });
        var r = campaign.querySelector('[data-bar="received"]'), p = campaign.querySelector('[data-bar="pledged"]');
        if (r) r.style.width = d.bar.receivedPct + "%";
        if (p) p.style.width = d.bar.pledgedPct + "%";
        var bar = campaign.querySelector("[data-bar-label]");
        if (bar) bar.setAttribute("aria-label", "Campaign progress: received " + money(d.received) + " and pledged " + money(d.pledged) + " of the " + money(d.estimatedCost) + " goal");
        var asOf = campaign.querySelector('[data-stat="asOf"]');
        if (asOf) asOf.textContent = "Live from the NKU Tracker, " + new Date(d.asOf).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) + ".";
      })
      .catch(function () {
        var asOf = campaign.querySelector('[data-stat="asOf"]');
        if (asOf) asOf.textContent = "Campaign figures are unavailable right now. Please check back soon.";
      });
  }

  // ------------------------------------------------------------ FAQ search ---
  var search = document.querySelector("[data-faq-search]");
  if (search) {
    search.addEventListener("input", function () {
      var q = search.value.trim().toLowerCase();
      document.querySelectorAll("details.qa").forEach(function (d) {
        d.hidden = q && d.textContent.toLowerCase().indexOf(q) < 0;
      });
    });
  }
})();
