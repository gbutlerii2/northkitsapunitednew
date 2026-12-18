/* Admin panel page behaviour. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };

  // ---- log in ----
  var login = $('#login-form');
  if (login) {
    login.addEventListener('submit', async function (e) {
      e.preventDefault();
      var err = $('#login-error');
      err.classList.add('hidden');
      var btn = login.querySelector('button');
      btn.disabled = true;
      try {
        var r = await nkuApi('/api/admin/login', 'POST', { email: $('#email').value, password: $('#password').value });
        location.href = r.mustChangePassword ? '/admin-panel/users' : login.dataset.next || '/admin-panel';
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('hidden');
        btn.disabled = false;
      }
    });
  }

  // ---- log out ----
  $$('#nku-logout, #nku-logout-m').forEach(function (b) {
    b.addEventListener('click', async function () {
      await nkuApi('/api/admin/logout', 'POST', {}).catch(function () {});
      location.href = '/admin-panel';
    });
  });

  // ---- pages: reset ----
  $$('[data-reset-path]').forEach(function (b) {
    b.addEventListener('click', async function () {
      if (!confirm('Put ' + b.dataset.resetPath + ' back to its original text? Your edits are kept in History, so this can be undone.')) return;
      try {
        for (var id of b.dataset.resetIds.split(',')) {
          await nkuApi('/api/admin/region', 'POST', { action: 'reset', path: b.dataset.resetPath, id: id });
        }
        location.reload();
      } catch (ex) { nkuToast(ex.message, 'error'); }
    });
  });

  // ---- news list: delete ----
  $$('[data-delete-news]').forEach(function (b) {
    b.addEventListener('click', async function () {
      if (!confirm('Delete "' + b.dataset.title + '"? This cannot be undone.')) return;
      try {
        await nkuApi('/api/admin/news', 'DELETE', { id: b.dataset.deleteNews });
        location.reload();
      } catch (ex) { nkuToast(ex.message, 'error'); }
    });
  });

  // ---- news edit ----
  var form = $('#news-form');
  if (form) {
    var rte = window.nkuRte($('#body-editor'));
    var cover = $('#cover-drop');
    var setCover = function (url) {
      $('#image').value = url || '';
      $('#cover-preview').src = url || '';
      $('#cover-preview').classList.toggle('hidden', !url);
      $('#cover-hint').classList.toggle('hidden', !!url);
    };
    var uploadCover = async function (file) {
      if (!file) return;
      cover.classList.add('busy');
      try {
        var r = await nkuUpload(file);
        setCover(r.url);
        if (r.alt && !$('#imageAlt').value.trim()) $('#imageAlt').value = r.alt;
        dirty = true;
      } catch (ex) { nkuToast(ex.message, 'error'); }
      cover.classList.remove('busy');
    };
    cover.addEventListener('click', async function () { uploadCover((await nkuPickFile())[0]); });
    cover.addEventListener('keydown', async function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); uploadCover((await nkuPickFile())[0]); } });
    cover.addEventListener('dragover', function (e) { e.preventDefault(); cover.classList.add('over'); });
    cover.addEventListener('dragleave', function () { cover.classList.remove('over'); });
    cover.addEventListener('drop', function (e) { e.preventDefault(); cover.classList.remove('over'); uploadCover(nkuImageFiles(e.dataTransfer)[0]); });
    $('#cover-remove').addEventListener('click', function () { setCover(''); dirty = true; });

    var dirty = false;
    form.addEventListener('input', function () { dirty = true; });
    $('#body-editor').addEventListener('input', function () { dirty = true; });
    window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        var r = await nkuApi('/api/admin/news', 'POST', {
          id: form.dataset.id || undefined,
          title: $('#title').value,
          date: $('#date').value,
          slug: $('#slug').value,
          summary: $('#summary').value,
          image: $('#image').value,
          imageAlt: $('#imageAlt').value,
          body: rte.getHtml(),
          published: $('#published').checked,
        });
        dirty = false;
        nkuToast(r.post.published ? 'Saved. The post is live.' : 'Saved as a draft.');
        if (!form.dataset.id) location.replace('/admin-panel/news/edit?id=' + r.post.id);
        else $('#slug').value = r.post.slug;
      } catch (ex) { nkuToast(ex.message, 'error'); }
      btn.disabled = false;
    });
  }

  // ---- images: every picture on the site, with its description (alt) and title ----
  var grid = $('#media-grid');
  if (grid) {
    var drop = $('#media-drop');
    var pages = JSON.parse(grid.dataset.pages || '[]');
    var showMissingOnly = $('#media-missing');
    var summary = $('#media-summary');
    var pageCache = null;

    // A picture's address as the server stores it: /path for this site, the full address for others.
    var srcKey = function (src) {
      if (!src || /^(data|blob):/i.test(src)) return '';
      try {
        var u = new URL(src, location.origin);
        if (!/^https?:$/.test(u.protocol)) return '';
        return u.origin === location.origin ? decodeURI(u.pathname) : u.origin + decodeURI(u.pathname);
      } catch (e) { return ''; }
    };
    var isDecorative = function (img) {
      return img.getAttribute('alt') === '' && (img.getAttribute('aria-hidden') === 'true' || img.getAttribute('role') === 'presentation' || /pointer-events-none/.test(img.className));
    };

    // Reads each public page and lists the pictures it shows.
    var scanPages = async function () {
      var found = {};
      await Promise.all(pages.map(async function (p) {
        try {
          var res = await fetch(p.path, { credentials: 'same-origin' });
          if (!res.ok) return;
          var doc = new DOMParser().parseFromString(await res.text(), 'text/html');
          doc.querySelectorAll('img').forEach(function (img) {
            if (img.closest('script,template,noscript')) return;
            var key = srcKey(img.getAttribute('src'));
            if (!key) return;
            var it = found[key] || (found[key] = { key: key, url: key, alt: img.getAttribute('alt'), title: img.getAttribute('title') || '', decorative: isDecorative(img), pages: [] });
            if (it.pages.indexOf(p.label) < 0) it.pages.push(p.label);
          });
        } catch (e) { /* skip a page that can't be read */ }
      }));
      return found;
    };

    var fileName = function (key) { return decodeURIComponent(key.split('/').pop() || key); };

    var row = function (it, maxAlt, maxTitle) {
      var el = document.createElement('div');
      el.className = 'nku-media-row';
      el.innerHTML = '<a target="_blank" rel="noopener" title="Open full size"><img loading="lazy" alt=""></a>' +
        '<div class="nku-media-body"><div class="nku-media-name"></div><div class="nku-media-where"></div>' +
        '<label>Description (alt text)</label><textarea class="nku-input" data-f="alt"></textarea>' +
        '<label>Title <span style="font-weight:400;color:#666">(optional)</span></label><input class="nku-input" data-f="title">' +
        '<div class="nku-media-actions"><button type="button" class="nku-btn nku-btn-sm" data-a="save" disabled>Save</button><span class="nku-media-status" aria-live="polite"></span></div></div>';
      var link = el.querySelector('a');
      link.href = it.url;
      el.querySelector('img').src = it.url;
      var name = el.querySelector('.nku-media-name');
      name.textContent = it.upload ? it.upload.name : fileName(it.key);
      var tag = function (text, warn) { var s = document.createElement('span'); s.className = 'nku-media-tag' + (warn ? ' warn' : ''); s.textContent = text; name.appendChild(s); };
      if (it.upload) tag('Uploaded');
      if (it.decorative && !it.alt) tag('Decorative');
      else if (!it.alt) tag('No description', true);
      var where = el.querySelector('.nku-media-where');
      where.textContent = it.pages.length ? 'On: ' + it.pages.join(', ') : 'Not on any page yet';
      if (it.upload) where.textContent += ' · ' + (it.upload.size / 1024).toFixed(0) + ' KB · uploaded ' + (it.upload.uploadedAt || '').slice(0, 10);
      if (it.decorative && !it.alt) where.textContent += ' · a decorative shape, usually left without a description';

      var altBox = el.querySelector('[data-f=alt]');
      var titleBox = el.querySelector('[data-f=title]');
      var id = 'm' + Math.random().toString(36).slice(2, 9);
      altBox.id = id + 'a'; titleBox.id = id + 't';
      el.querySelectorAll('label')[0].htmlFor = altBox.id;
      el.querySelectorAll('label')[1].htmlFor = titleBox.id;
      altBox.maxLength = maxAlt; titleBox.maxLength = maxTitle;
      altBox.value = it.alt || '';
      titleBox.value = it.title || '';
      var saved = { alt: altBox.value.trim(), title: titleBox.value.trim() };
      var save = el.querySelector('[data-a=save]');
      var status = el.querySelector('.nku-media-status');
      var changed = function () {
        save.disabled = altBox.value.trim() === saved.alt && titleBox.value.trim() === saved.title;
        if (!save.disabled) status.textContent = '';
      };
      altBox.addEventListener('input', changed);
      titleBox.addEventListener('input', changed);
      save.addEventListener('click', async function () {
        save.disabled = true;
        try {
          var r = await nkuApi('/api/admin/image-info', 'POST', { src: it.key, alt: altBox.value, title: titleBox.value });
          saved = { alt: altBox.value.trim(), title: titleBox.value.trim() };
          altBox.value = saved.alt; titleBox.value = saved.title;
          status.textContent = r.info ? 'Saved' : 'Cleared: the page\u2019s own text is used';
          it.alt = saved.alt;
          var warn = name.querySelector('.warn');
          if (warn && saved.alt) warn.remove();
          if (r.info === null) pageCache = null; // the page's own text shows again on the next load
          updateSummary();
        } catch (ex) { nkuToast(ex.message, 'error'); save.disabled = false; }
      });

      if (it.upload) {
        var acts = el.querySelector('.nku-media-actions');
        var copy = document.createElement('button');
        copy.type = 'button'; copy.className = 'nku-btn nku-btn-sm nku-btn-ghost'; copy.textContent = 'Copy link';
        copy.onclick = function () { navigator.clipboard.writeText(location.origin + it.url).then(function () { nkuToast('Link copied'); }); };
        var del = document.createElement('button');
        del.type = 'button'; del.className = 'nku-btn nku-btn-sm nku-btn-danger'; del.textContent = 'Delete';
        del.onclick = async function () {
          var msg = it.pages.length ? 'This picture is used on: ' + it.pages.join(', ') + '. Those pages will show a broken image. Delete it anyway?' : 'Delete this image?';
          if (!confirm(msg)) return;
          try { await nkuApi('/api/admin/media', 'DELETE', { key: it.upload.key }); render(); } catch (ex) { nkuToast(ex.message, 'error'); }
        };
        acts.insertBefore(copy, save.nextSibling);
        acts.insertBefore(del, copy.nextSibling);
      }
      el.dataset.missing = !it.alt && !it.decorative ? '1' : '';
      return el;
    };

    var items = [];
    var updateSummary = function () {
      var missing = items.filter(function (it) { return !it.alt && !it.decorative; }).length;
      summary.textContent = items.length + ' picture' + (items.length === 1 ? '' : 's') + (missing ? ', ' + missing + ' with no description' : ', all described');
    };
    var applyFilter = function () {
      $$('.nku-media-row', grid).forEach(function (r) { r.hidden = showMissingOnly.checked && !r.dataset.missing; });
    };
    showMissingOnly.addEventListener('change', applyFilter);

    var render = async function () {
      try {
        var results = await Promise.all([nkuApi('/api/admin/media'), nkuApi('/api/admin/image-info'), pageCache || scanPages()]);
        pageCache = results[2];
        var info = results[1].info || {};
        var byKey = {};
        Object.keys(pageCache).forEach(function (k) { var p = pageCache[k]; byKey[k] = Object.assign({}, p, { pages: p.pages.slice() }); });
        results[0].items.forEach(function (u) {
          var it = byKey[u.url] || (byKey[u.url] = { key: u.url, url: u.url, alt: '', title: '', decorative: false, pages: [] });
          it.upload = u;
        });
        Object.keys(info).forEach(function (k) {
          if (!byKey[k]) return; // a picture no longer on any page or in the library
          byKey[k].alt = info[k].alt || byKey[k].alt;
          byKey[k].title = info[k].title || byKey[k].title;
        });
        items = Object.keys(byKey).map(function (k) { return byKey[k]; });
        // Newest uploads first, then pictures on pages in page order.
        items.sort(function (a, b) {
          if (a.upload && b.upload) return (b.upload.uploadedAt || '').localeCompare(a.upload.uploadedAt || '');
          if (a.upload || b.upload) return a.upload ? -1 : 1;
          return pageOrder(a) - pageOrder(b) || (a.decorative - b.decorative) || a.key.localeCompare(b.key);
        });
        grid.innerHTML = '';
        if (!items.length) { grid.innerHTML = '<p class="text-sm text-nku-gray-light">No pictures found.</p>'; summary.textContent = ''; return; }
        var maxAlt = Number(grid.dataset.maxAlt) || 300, maxTitle = Number(grid.dataset.maxTitle) || 200;
        items.forEach(function (it) { grid.appendChild(row(it, maxAlt, maxTitle)); });
        updateSummary();
        applyFilter();
      } catch (ex) { nkuToast(ex.message, 'error'); }
    };
    var pageOrder = function (it) {
      for (var i = 0; i < pages.length; i++) if (it.pages.indexOf(pages[i].label) >= 0) return i;
      return pages.length;
    };

    var uploadMany = async function (files) {
      if (!files.length) return;
      drop.classList.add('busy');
      var ok = 0;
      for (var f of files) {
        try { await nkuUpload(f); ok++; } catch (ex) { if (!ex.cancelled) nkuToast(f.name + ': ' + ex.message, 'error'); }
      }
      drop.classList.remove('busy');
      if (ok) nkuToast(ok + ' image' + (ok > 1 ? 's' : '') + ' uploaded');
      render();
    };
    drop.addEventListener('click', async function () { uploadMany(await nkuPickFile(true)); });
    drop.addEventListener('keydown', async function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); uploadMany(await nkuPickFile(true)); } });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); uploadMany(nkuImageFiles(e.dataTransfer)); });
    render();
  }

  // ---- sending account (the password is never sent back) ----
  var ma = $('#mail-account');
  if (ma) {
    var saveAccount = async function (payload, done) {
      try {
        await nkuApi('/api/admin/form-emails', 'POST', Object.assign({ action: 'account' }, payload));
        $('#mailPass').value = '';
        nkuToast(done);
        setTimeout(function () { location.reload(); }, 900);
      } catch (ex) { nkuToast(ex.message, 'error'); }
    };
    ma.addEventListener('submit', function (e) {
      e.preventDefault();
      saveAccount({ user: $('#mailUser').value, password: $('#mailPass').value, from: $('#mailFrom').value, host: $('#mailHost').value, port: $('#mailPort').value }, 'Sending account saved. Send a test email to check it.');
    });
    var clr = $('#mailClear');
    if (clr) clr.addEventListener('click', function () { saveAccount({ clear: true }, 'Sending account removed.'); });
  }

  // ---- form emails ----
  var fe = $('#form-emails');
  if (fe) {
    fe.addEventListener('submit', async function (e) {
      e.preventDefault();
      var perForm = {};
      $$('[data-kind]', fe).forEach(function (i) { perForm[i.dataset.kind] = i.value; });
      try {
        var r = await nkuApi('/api/admin/form-emails', 'POST', { action: 'save', defaultTo: $('#defaultTo').value, perForm: perForm, sendToTracker: $('#sendToTracker').checked, zeffyCardUrl: $('#zeffyCardUrl').value, zeffyEftUrl: $('#zeffyEftUrl').value, zeffyEnabled: $('#zeffyEnabled').checked, zeffyFlow: ($('input[name="zeffyFlow"]:checked') || {}).value });
        $('#defaultTo').value = r.settings.defaultTo;
        $$('[data-kind]', fe).forEach(function (i) { i.value = r.settings.perForm[i.dataset.kind] || ''; });
        nkuToast((r.settings.sendToTracker ? 'Saved. Forms go to the Tracker and email.' : 'Saved. Forms go to email only (Tracker off).') + (r.settings.zeffyEnabled ? '' : ' Zeffy is off: Donate Now shows a Send button.'));
      } catch (ex) { nkuToast(ex.message, 'error'); }
    });
    $('#form-emails-test').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await nkuApi('/api/admin/form-emails', 'POST', { action: 'test', to: $('#testTo').value });
        nkuToast('Test email sent. Check your inbox (and spam folder).');
      } catch (ex) { nkuToast(ex.message, 'error'); }
    });
  }

  // ---- users ----
  var pw = $('#pw-form');
  if (pw) {
    pw.addEventListener('submit', async function (e) {
      e.preventDefault();
      if ($('#newPassword').value !== $('#newPassword2').value) { nkuToast('The two new passwords do not match.', 'error'); return; }
      try {
        await nkuApi('/api/admin/users', 'POST', { action: 'password', currentPassword: $('#currentPassword').value, password: $('#newPassword').value });
        pw.reset();
        nkuToast('Password changed.');
      } catch (ex) { nkuToast(ex.message, 'error'); }
    });
  }
  var add = $('#add-user-form');
  if (add) {
    add.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await nkuApi('/api/admin/users', 'POST', { action: 'add', email: $('#newEmail').value, name: $('#newName').value, password: $('#newUserPassword').value });
        location.reload();
      } catch (ex) { nkuToast(ex.message, 'error'); }
    });
  }
  $$('[data-remove-user]').forEach(function (b) {
    b.addEventListener('click', async function () {
      if (!confirm('Remove ' + b.dataset.removeUser + '? They will no longer be able to log in.')) return;
      try { await nkuApi('/api/admin/users', 'POST', { action: 'remove', email: b.dataset.removeUser }); location.reload(); } catch (ex) { nkuToast(ex.message, 'error'); }
    });
  });

  // ---- header scripts ----
  var hs = $('#head-scripts');
  if (hs) {
    var hsList = $('#hs-list');
    var hsTemplate = $('[data-template]', hsList);
    hsTemplate.parentNode.removeChild(hsTemplate);
    var hsSeq = 0;
    var hsWire = function (item) {
      var n = 'hs-place-' + (hsSeq++);
      $$('.hs-place', item).forEach(function (r) { r.name = n; });
      $('.hs-remove', item).addEventListener('click', function () {
        var name = $('.hs-name', item).value.trim() || 'this script';
        if (!confirm('Remove ' + name + '? It comes off the site when you click Save scripts.')) return;
        item.parentNode.removeChild(item);
      });
    };
    $$('.hs-item', hsList).forEach(hsWire);
    $('#hs-add').addEventListener('click', function () {
      var empty = $('#hs-empty');
      if (empty) empty.parentNode.removeChild(empty);
      var item = hsTemplate.cloneNode(true);
      item.classList.remove('hidden');
      item.removeAttribute('data-template');
      hsList.appendChild(item);
      hsWire(item);
      $('.hs-name', item).focus();
    });
    hs.addEventListener('submit', async function (e) {
      e.preventDefault();
      var max = Number(hs.dataset.max) || 20000;
      var scripts = $$('.hs-item', hsList).map(function (item) {
        return {
          id: item.dataset.id || '',
          name: $('.hs-name', item).value,
          enabled: $('.hs-enabled', item).checked,
          placement: ($('.hs-place:checked', item) || {}).value || 'head',
          pages: $('.hs-pages', item).value,
          code: $('.hs-code', item).value,
        };
      }).filter(function (s) { return s.code.trim() || s.name.trim(); });
      for (var s of scripts) {
        if (s.code.length > max) return nkuToast('"' + (s.name || 'A script') + '" is too long.', 'error');
        if (s.code.trim() && !/<\w/.test(s.code)) return nkuToast('"' + (s.name || 'A script') + '" needs its <script> tags. Paste the snippet exactly as the tool gives it.', 'error');
      }
      var btn = hs.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await nkuApi('/api/admin/head-scripts', 'POST', { scripts: scripts });
        nkuToast('Saved. The site is updated.');
        setTimeout(function () { location.reload(); }, 800);
      } catch (ex) {
        nkuToast(ex.message, 'error');
        btn.disabled = false;
      }
    });
  }
})();
