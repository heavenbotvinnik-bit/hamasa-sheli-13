/* MasaLock v2: the lock mechanism, shared by the notebook (customers) and the management tool (admin).
 *
 * How it works (in short):
 *  - Every product has a random 256-bit content key (K). It exists only in the admin's encrypted vault.
 *  - The book content is encrypted with K (AES-GCM). Without K the published file is unreadable.
 *  - Every customer gets a personal link (a "ticket") and a 12-digit code.
 *    The ticket holds K wrapped by a key derived from: code + child's name + product id,
 *    using Argon2id (slow and memory-hard, so guessing codes is very expensive).
 *  - The ticket also holds a "name proof" encrypted with K, so the name can't be changed after opening.
 *  - On the device, K is kept as a non-extractable WebCrypto key (decrypt only) in IndexedDB.
 */
(function () {
  'use strict';
  var enc = new TextEncoder(), dec = new TextDecoder();
  var subtle = (window.crypto && window.crypto.subtle) || null;

  function b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function toUrl(s) { return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function fromUrl(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return s; }
  function normName(n) { return String(n || '').normalize('NFC').replace(/\s+/g, ' ').trim(); }
  function normCode(c) { return String(c || '').replace(/\D/g, ''); }
  function fmtCode(c) { c = normCode(c); return c.replace(/(\d{4})(?=\d)/g, '$1-'); }
  function rnd(n) { return crypto.getRandomValues(new Uint8Array(n)); }

  /* Argon2id parameters: 64 MiB / 3 passes (about 1-2 seconds on a phone). */
  var KID_KDF = { m: 65536, t: 3, p: 1 };
  var CODE_LEN = 4;          // new codes: 4 digits (owner's choice). Older links carry their own length (12).

  function argon(secret, salt, prm) {
    if (!window.hashwasm || !window.hashwasm.argon2id) return Promise.reject(new Error('argon2 missing'));
    return window.hashwasm.argon2id({
      password: secret, salt: salt, parallelism: prm.p, iterations: prm.t, memorySize: prm.m,
      hashLength: 32, outputType: 'binary'
    });
  }
  /* AES-256-GCM. Normally the browser's own WebCrypto. When a page is opened as a local file on a phone,
     the browser hides WebCrypto ("not a secure page"); the admin tool then uses an identical
     pure-JavaScript implementation (window.nobleGcm). Output is byte-for-byte the same. */
  var soft = !subtle && typeof window.nobleGcm === 'function';
  function aesKey(raw, usages, extractable) {
    if (subtle) return subtle.importKey('raw', raw, { name: 'AES-GCM' }, !!extractable, usages);
    return Promise.resolve({ soft: new Uint8Array(raw) });
  }
  function kekFrom(secret, salt, prm) { return argon(secret, salt, prm).then(function (h) { return aesKey(h, ['encrypt', 'decrypt']); }); }

  function aesEnc(key, data, aad) {
    var iv = rnd(12), ad = aad ? enc.encode(aad) : undefined;
    if (key && key.soft) return Promise.resolve({ i: b64(iv), c: b64(window.nobleGcm(key.soft, iv, ad).encrypt(new Uint8Array(data))) });
    var p = { name: 'AES-GCM', iv: iv };
    if (ad) p.additionalData = ad;
    return subtle.encrypt(p, key, data).then(function (ct) { return { i: b64(iv), c: b64(ct) }; });
  }
  function aesDec(key, box, aad) {
    var ad = aad ? enc.encode(aad) : undefined;
    if (key && key.soft) {
      try { var r = window.nobleGcm(key.soft, unb64(box.i), ad).decrypt(unb64(box.c)); return Promise.resolve(r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength)); }
      catch (e) { return Promise.reject(e); }
    }
    var p = { name: 'AES-GCM', iv: unb64(box.i) };
    if (ad) p.additionalData = ad;
    return subtle.decrypt(p, key, unb64(box.c));
  }

  function decryptContent(cryptoKey, productId, payload) {
    var o = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (o.p !== productId) return Promise.reject(new Error('wrong product'));
    return aesDec(cryptoKey, o, 'content|' + productId).then(function (pt) { return JSON.parse(dec.decode(pt)); });
  }

  /* ---------- tickets (personal links) ---------- */
  function kidSecret(code, name, productId) { return normCode(code) + '|' + normName(name) + '|' + productId; }
  function readTicket(t) {
    try {
      var o = JSON.parse(dec.decode(unb64(fromUrl(String(t).trim()))));
      if (o && o.v === 2 && o.p && (o.n || o.o === 1) && o.id && o.w && o.pf && o.s && o.k) { if (o.o === 1) o.n = ''; return o; }
    } catch (e) {}
    return null;
  }
  /* Returns a NON-extractable decrypt-only CryptoKey for the content, plus verified identity. */
  function openTicket(ticket, code) {
    return kekFrom(kidSecret(code, ticket.n, ticket.p), unb64(ticket.s), ticket.k).then(function (kek) {
      return aesDec(kek, ticket.w, 'wrap|' + ticket.p + '|' + ticket.id);
    }).then(function (raw) {
      return aesKey(new Uint8Array(raw), ['decrypt'], false);
    }).then(function (key) {
      return verifyProof(key, ticket).then(function (who) { return { key: key, who: who }; });
    });
  }
  function verifyProof(key, ticket) {
    return aesDec(key, ticket.pf, 'proof|' + ticket.p).then(function (pt) {
      var who = JSON.parse(dec.decode(pt));
      if (who.n !== ticket.n || who.id !== ticket.id || who.p !== ticket.p) throw new Error('proof mismatch');
      return who;
    });
  }

  /* ---------- device key store (IndexedDB) ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open('masa-keys', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('keys'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function storeKey(productId, value) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('keys', 'readwrite'); tx.objectStore('keys').put(value, productId);
        tx.oncomplete = function () { res(); }; tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function loadKey(productId) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var r = db.transaction('keys', 'readonly').objectStore('keys').get(productId);
        r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { rej(r.error); };
      });
    });
  }

  window.MasaLock = {
    ready: !!subtle || soft, secure: !!subtle, b64: b64, unb64: unb64, normName: normName, normCode: normCode, fmtCode: fmtCode, CODE_LEN: CODE_LEN,
    decryptContent: decryptContent, readTicket: readTicket, openTicket: openTicket, verifyProof: verifyProof,
    storeKey: storeKey, loadKey: loadKey,
    /* building blocks, used by the private admin tool (admin/lock-admin.js) */
    _: { enc: enc, dec: dec, rnd: rnd, toUrl: toUrl, aesKey: aesKey, aesEnc: aesEnc, aesDec: aesDec, kekFrom: kekFrom, kidSecret: kidSecret, KID_KDF: KID_KDF }
  };
})();
