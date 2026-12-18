/* Shared helpers for the NKU admin: API calls, toasts, image upload with resizing. */
(function () {
  'use strict';
  var MAX_SIDE = 2000;

  window.nkuApi = async function (url, method, body) {
    var res = await fetch(url, {
      method: method || 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    var data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) {
      var err = new Error(data.error || 'Something went wrong (' + res.status + ').');
      err.status = res.status;
      throw err;
    }
    return data;
  };

  window.nkuToast = function (msg, kind) {
    if (!msg) return; // a cancelled upload: nothing to say
    var el = document.getElementById('nku-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'nku-toast';
      el.className = 'nku-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.dataset.kind = kind || 'ok';
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, kind === 'error' ? 6000 : 3000);
  };

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read that image.')); };
      img.src = url;
    });
  }

  // Shrinks big photos in the browser before upload, so pages stay fast.
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    var img = await loadImage(file);
    var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    var type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    var blob = await new Promise(function (r) { canvas.toBlob(r, type, 0.85); });
    if (!blob || blob.size >= file.size) return file;
    var name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/png' ? '.png' : '.jpg');
    return new File([blob], name, { type: type });
  }

  // ---- "Describe this picture" box shown before each upload ----
  var CSS = '.nku-ii-back{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#333}' +
    '.nku-ii{background:#fff;border-radius:12px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.3)}' +
    '.nku-ii h2{font-size:18px;font-weight:700;color:#2d5016;margin:0 0 10px}' +
    '.nku-ii img{display:block;max-width:100%;max-height:180px;margin:0 auto 12px;border-radius:8px}' +
    '.nku-ii label{display:block;font-weight:600;margin:12px 0 4px}' +
    '.nku-ii .nku-ii-help{display:block;font-size:13px;color:#666;font-weight:400;margin-top:2px}' +
    '.nku-ii input,.nku-ii textarea{display:block;width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:inherit}' +
    '.nku-ii textarea{min-height:64px;resize:vertical}' +
    '.nku-ii .nku-ii-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}' +
    '.nku-ii button{border-radius:8px;padding:8px 16px;font:inherit;font-weight:600;cursor:pointer;border:1px solid #4a7c28}' +
    '.nku-ii .nku-ii-ok{background:#4a7c28;color:#fff}.nku-ii .nku-ii-cancel{background:#fff;color:#2d5016;border-color:#cfd8c6}';

  function guessAlt(name) {
    var base = String(name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    // Camera names like "IMG 2041" or "DSC0012" say nothing about the picture.
    return /^(img|dsc|dscn|pxl|photo|image|screenshot)?\s*[\d\s]*$/i.test(base) ? '' : base;
  }

  // Asks for a picture's description (alt text) and title. Resolves to { alt, title }, or null if cancelled.
  window.nkuAskImageInfo = function (opts) {
    opts = opts || {};
    if (!document.getElementById('nku-ii-css')) {
      var st = document.createElement('style');
      st.id = 'nku-ii-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    return new Promise(function (resolve) {
      var back = document.createElement('div');
      back.className = 'nku-ii-back nku-ed-ui';
      back.innerHTML = '<div class="nku-ii" role="dialog" aria-modal="true" aria-labelledby="nku-ii-h">' +
        '<h2 id="nku-ii-h"></h2><img alt="" hidden>' +
        '<label for="nku-ii-alt">Description (alt text)<span class="nku-ii-help">What the picture shows, in a sentence. Search engines like Google read this, and so do screen readers for people who can\'t see the picture.</span></label>' +
        '<textarea id="nku-ii-alt" maxlength="300"></textarea>' +
        '<label for="nku-ii-title">Title (optional)<span class="nku-ii-help">A short name for the picture. Shows when a visitor rests the mouse on it.</span></label>' +
        '<input id="nku-ii-title" maxlength="200">' +
        '<div class="nku-ii-btns"><button type="button" class="nku-ii-cancel">Cancel</button><button type="button" class="nku-ii-ok"></button></div></div>';
      back.querySelector('h2').textContent = opts.heading || 'Describe this picture';
      back.querySelector('.nku-ii-ok').textContent = opts.okLabel || 'Upload';
      var alt = back.querySelector('#nku-ii-alt');
      var title = back.querySelector('#nku-ii-title');
      alt.value = opts.alt != null ? opts.alt : guessAlt(opts.file && opts.file.name);
      title.value = opts.title || '';
      var pic = back.querySelector('img');
      var objUrl = null;
      if (opts.file) { objUrl = URL.createObjectURL(opts.file); pic.src = objUrl; pic.hidden = false; }
      else if (opts.src) { pic.src = opts.src; pic.hidden = false; }
      var prevFocus = document.activeElement;
      function done(val) {
        if (objUrl) URL.revokeObjectURL(objUrl);
        back.remove();
        document.removeEventListener('keydown', onKey, true);
        if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* ignore */ }
        resolve(val);
      }
      function ok() { done({ alt: alt.value.trim(), title: title.value.trim() }); }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
        else if (e.key === 'Enter' && e.target === title) { e.preventDefault(); ok(); }
        else if (e.key === 'Tab') {
          var f = Array.from(back.querySelectorAll('textarea,input,button'));
          var i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
        }
      }
      back.querySelector('.nku-ii-ok').addEventListener('click', ok);
      back.querySelector('.nku-ii-cancel').addEventListener('click', function () { done(null); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(back);
      alt.focus();
    });
  };

  // Error thrown when the person cancels the upload box. Its message is empty, so no error toast shows.
  function cancelled() { var e = new Error(''); e.cancelled = true; return e; }

  // Uploads a picture. Unless `info` ({ alt, title }) is given, first asks for its description and title.
  // Resolves to { url, key, name, ..., alt, title }.
  window.nkuUpload = async function (file, info) {
    if (!file || !/^image\//.test(file.type)) throw new Error('Please choose an image file.');
    if (file.type === 'image/svg+xml') throw new Error('SVG images are not allowed. Please use JPG or PNG.');
    if (!info) {
      info = await window.nkuAskImageInfo({ file: file });
      if (!info) throw cancelled();
    }
    var small = await shrink(file);
    var fd = new FormData();
    fd.append('file', small, small.name);
    fd.append('alt', info.alt || '');
    fd.append('title', info.title || '');
    var res = await fetch('/api/admin/upload', { method: 'POST', body: fd, credentials: 'same-origin' });
    var data = {};
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) throw new Error(data.error || 'Upload failed.');
    return data;
  };

  window.nkuPickFile = function (multiple) {
    return new Promise(function (resolve) {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/gif,image/webp,image/avif';
      input.multiple = !!multiple;
      input.onchange = function () { resolve(Array.from(input.files || [])); };
      input.click();
    });
  };

  window.nkuImageFiles = function (dataTransfer) {
    return Array.from((dataTransfer && dataTransfer.files) || []).filter(function (f) { return /^image\//.test(f.type); });
  };
})();
