var VER = "treino-v2-14";
var APP = VER + "-app";
var TILES = "treino-tiles-2";
var MAX_TILES = 500;
var CORE = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];
var LIB = [
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(APP).then(function (c) {
      var all = CORE.concat(LIB).map(function (u) {
        return fetch(u).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
      });
      return Promise.all(all);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== APP && k !== TILES; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function tileKey(url) { return url.replace(/^https:\/\/[abcd]\.basemaps\.cartocdn\.com/, "https://a.basemaps.cartocdn.com"); }

function trim(c) {
  c.keys().then(function (ks) {
    if (ks.length > MAX_TILES) { for (var i = 0; i < ks.length - MAX_TILES; i++) c.delete(ks[i]); }
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var u = new URL(req.url);

  if (u.hostname === "cdnjs.cloudflare.com") {
    e.respondWith(caches.match(req.url).then(function (hit) {
      return hit || fetch(req).then(function (r) {
        var cp = r.clone(); caches.open(APP).then(function (c) { c.put(req.url, cp); }); return r;
      });
    }));
    return;
  }

  if (/(^|\.)basemaps\.cartocdn\.com$/.test(u.hostname) || u.hostname === "server.arcgisonline.com") {
    var key = tileKey(req.url);
    e.respondWith(caches.open(TILES).then(function (c) {
      return c.match(key).then(function (hit) {
        if (hit) return hit;
        return fetch(req.url, { mode: "cors" }).then(function (r) {
          if (r && r.ok) { c.put(key, r.clone()); trim(c); }
          return r;
        }).catch(function () {
          return fetch(req).catch(function () { return new Response("", { status: 504 }); });
        });
      });
    }));
    return;
  }

  if (u.origin === self.location.origin) {
    e.respondWith(
      Promise.race([
        fetch(req),
        new Promise(function (_, no) { setTimeout(no, 4000); })
      ]).then(function (r) {
        if (r && r.ok) { var cp = r.clone(); caches.open(APP).then(function (c) { c.put(req, cp); }); }
        return r;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || (req.mode === "navigate" ? caches.match("./index.html") : Response.error());
        });
      })
    );
  }
});
