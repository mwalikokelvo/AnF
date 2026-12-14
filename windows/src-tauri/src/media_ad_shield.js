// AnF media ad shield. Injected into every frame of the workspace window
// (lib.rs, initialization_script_for_all_frames) and does nothing outside the
// YouTube player frames that the Music Hub embeds. Inside them it keeps ads
// from playing in three layers: it strips the ad schedule from the player's
// data before the player reads it, refuses the player's ad and ad-measurement
// requests, and hides any ad overlay that still renders. If an ad starts
// anyway, it is muted and skipped as soon as the player marks it.
// Original AnF code; the layering follows the idea of Brave Shields
// (network rules, cosmetic rules, page-script rules), no Brave code or lists.
(function (win) {
  'use strict';
  var host = String((win.location && win.location.hostname) || '').toLowerCase();
  var PLAYER_HOSTS = ['youtube.com', 'youtube-nocookie.com'];
  function onHost(name, list) {
    for (var i = 0; i < list.length; i++) {
      if (name === list[i] || name.slice(-(list[i].length + 1)) === '.' + list[i]) return true;
    }
    return false;
  }
  if (!onHost(host, PLAYER_HOSTS) || win.__anfAdShield) return;
  try { Object.defineProperty(win, '__anfAdShield', { value: true }); } catch (e) { return; }

  // Player-data keys that carry the ad schedule (pre-roll, mid-roll, overlays).
  var AD_KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];
  var AD_HOSTS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'imasdk.googleapis.com'];
  var AD_PATHS = ['/pagead/', '/api/stats/ads', '/get_midroll_info', '/ptracking', '/pcs/activeview'];

  function isAdRequest(raw) {
    var url;
    try { url = new win.URL(String(raw), win.location.href); } catch (e) { return false; }
    var h = url.hostname.toLowerCase();
    if (onHost(h, AD_HOSTS)) return true;
    if (!onHost(h, PLAYER_HOSTS) && !onHost(h, ['google.com'])) return false;
    for (var i = 0; i < AD_PATHS.length; i++) if (url.pathname.indexOf(AD_PATHS[i]) === 0) return true;
    return false;
  }

  function prune(value, depth) {
    if (!value || typeof value !== 'object' || depth > 6) return value;
    for (var i = 0; i < AD_KEYS.length; i++) {
      if (Object.prototype.hasOwnProperty.call(value, AD_KEYS[i])) delete value[AD_KEYS[i]];
    }
    var keys = Object.keys(value);
    for (var k = 0; k < keys.length; k++) {
      var child = value[keys[k]];
      if (child && typeof child === 'object') prune(child, depth + 1);
    }
    return value;
  }
  function pruneTop(value) { return prune(value, 0); }

  // Page-script layer: clean the player data wherever it is decoded.
  var parse = win.JSON.parse;
  win.JSON.parse = function () { return pruneTop(parse.apply(this, arguments)); };
  if (win.Response && win.Response.prototype && win.Response.prototype.json) {
    var json = win.Response.prototype.json;
    win.Response.prototype.json = function () { return json.apply(this, arguments).then(pruneTop); };
  }
  ['ytInitialPlayerResponse', 'ytInitialData'].forEach(function (name) {
    var held = pruneTop(win[name]);
    try {
      Object.defineProperty(win, name, {
        configurable: true,
        get: function () { return held; },
        set: function (next) { held = pruneTop(next); }
      });
    } catch (e) { /* the page locked it first: the JSON.parse layer still applies */ }
  });

  // Network layer: ad and ad-measurement requests get an empty answer instead
  // of reaching the network, so the player carries on as if there were no ad.
  if (typeof win.fetch === 'function') {
    var fetch = win.fetch;
    win.fetch = function (input) {
      var target = input && typeof input === 'object' && 'url' in input ? input.url : input;
      if (isAdRequest(target)) return Promise.resolve(new win.Response(null, { status: 204 }));
      return fetch.apply(this, arguments);
    };
  }
  if (win.XMLHttpRequest && win.XMLHttpRequest.prototype) {
    var proto = win.XMLHttpRequest.prototype;
    var open = proto.open, send = proto.send;
    proto.open = function (method, url) {
      this.__anfAdBlocked = isAdRequest(url);
      return open.apply(this, arguments);
    };
    proto.send = function () {
      if (this.__anfAdBlocked) { try { this.abort(); } catch (e) { /* already closed */ } return; }
      return send.apply(this, arguments);
    };
  }
  if (win.navigator && typeof win.navigator.sendBeacon === 'function') {
    var beacon = win.navigator.sendBeacon;
    win.navigator.sendBeacon = function (url) {
      if (isAdRequest(url)) return true;
      return beacon.apply(this, arguments);
    };
  }

  // Cosmetic layer: hide ad overlays, banners and the ad countdown.
  var doc = win.document;
  if (!doc) return;
  var HIDE = '.video-ads,.ytp-ad-module,.ytp-ad-overlay-container,.ytp-ad-image-overlay,' +
    '.ytp-ad-text-overlay,.ytp-ad-player-overlay,.ytp-ad-player-overlay-layout,' +
    '.ytp-paid-content-overlay,#player-ads,ytd-ad-slot-renderer,ytd-promoted-sparkles-web-renderer' +
    '{display:none!important}';
  function addStyle() {
    var root = doc.head || doc.documentElement;
    if (!root || doc.getElementById('anf-ad-shield')) return;
    var style = doc.createElement('style');
    style.id = 'anf-ad-shield';
    style.textContent = HIDE;
    root.appendChild(style);
  }

  // Last resort, driven by the player's own class changes (no polling): when
  // the player flags an ad as showing, mute it, run it to its end and press
  // Skip if the button exists.
  function skipAd() {
    var player = doc.querySelector('.html5-video-player.ad-showing');
    if (!player) return;
    var video = player.querySelector('video');
    if (video) {
      video.muted = true;
      if (isFinite(video.duration) && video.duration > 0) video.currentTime = video.duration;
    }
    var skip = player.querySelector('.ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button');
    if (skip && typeof skip.click === 'function') skip.click();
  }
  function start() {
    addStyle();
    if (typeof win.MutationObserver !== 'function' || !doc.documentElement) return;
    new win.MutationObserver(skipAd).observe(doc.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class']
    });
    skipAd();
  }
  if (doc.documentElement) start();
  else doc.addEventListener('DOMContentLoaded', start, { once: true });
})(window);
