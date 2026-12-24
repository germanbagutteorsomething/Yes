/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-4ae8b2d7'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "afcc5e216080f85fbaea35d8c3fabfd6"
  }, {
    "url": "pwa-512x512.png",
    "revision": "9c53d12fe164e3842991cce4786a6916"
  }, {
    "url": "pwa-192x192.png",
    "revision": "eaec0909e841fa824764d512f17490e6"
  }, {
    "url": "icon.svg",
    "revision": "ea3a64be2c7cde15431a51da3b0cf2c9"
  }, {
    "url": "favicon.ico",
    "revision": "c023a879d6c7f42c089c5ef489c58e61"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ac481823069794f393bb345357d66a84"
  }, {
    "url": "stockfish/stockfish-19-lite-single.wasm",
    "revision": "c56761eebb1beb83d680f58428ed6286"
  }, {
    "url": "stockfish/stockfish-19-lite-single.js",
    "revision": "81cc4511ffb3f02a40da47fcb1413cc5"
  }, {
    "url": "assets/vendor-three-Cg6B5a-Q.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-BY44IY4C.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-Dnh7VtAc.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-xYzNyCdO.js",
    "revision": null
  }, {
    "url": "assets/vendor-chess-R-n8SL-c.js",
    "revision": null
  }, {
    "url": "assets/variants-B2C63nDX.js",
    "revision": null
  }, {
    "url": "assets/useLiveArcadeReporter-CXsh9ln_.js",
    "revision": null
  }, {
    "url": "assets/storage-BzCOvWyn.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-XKyaHtl9.js",
    "revision": null
  }, {
    "url": "assets/pixelpfadLevels-Pz4wab4M.js",
    "revision": null
  }, {
    "url": "assets/mobilePerf-Bb8-d87G.js",
    "revision": null
  }, {
    "url": "assets/index-yVERJUY2.css",
    "revision": null
  }, {
    "url": "assets/index-HvpuX5c1.js",
    "revision": null
  }, {
    "url": "assets/chess-Cx3mBFj0.js",
    "revision": null
  }, {
    "url": "assets/brawlData-i8KjJQ57.js",
    "revision": null
  }, {
    "url": "assets/appUrl-DHTRca6-.js",
    "revision": null
  }, {
    "url": "assets/adminService-Bsjqh-zO.js",
    "revision": null
  }, {
    "url": "assets/StrikerGameWorkspace-Dk5An-k0.js",
    "revision": null
  }, {
    "url": "assets/SkiGameWorkspace-CK12yrz7.js",
    "revision": null
  }, {
    "url": "assets/SketchGameWorkspace-BwhFzonG.js",
    "revision": null
  }, {
    "url": "assets/SketchCanvasBoard-CqWw5Web.js",
    "revision": null
  }, {
    "url": "assets/RefereeGameWorkspace-CvATRtBQ.js",
    "revision": null
  }, {
    "url": "assets/PuzzlesWorkspace-BwzP1nVz.js",
    "revision": null
  }, {
    "url": "assets/PoolGameWorkspace-BPTIOT_j.js",
    "revision": null
  }, {
    "url": "assets/PlayerReportModal-B9XOOZBl.js",
    "revision": null
  }, {
    "url": "assets/PlayerPmModal-BEMmvIDO.js",
    "revision": null
  }, {
    "url": "assets/PixelpfadGameWorkspace-CY8A2PI0.js",
    "revision": null
  }, {
    "url": "assets/MetroDashGameWorkspace-DRDB9dNO.js",
    "revision": null
  }, {
    "url": "assets/LearnWorkspace-B07h1tck.js",
    "revision": null
  }, {
    "url": "assets/LeaderboardWorkspace-BMgO8rPC.js",
    "revision": null
  }, {
    "url": "assets/HookshotGameWorkspace-DrX_RkOh.js",
    "revision": null
  }, {
    "url": "assets/HeistGameWorkspace-DyG8e3uJ.js",
    "revision": null
  }, {
    "url": "assets/EndgamesWorkspace-Da9gXIKN.js",
    "revision": null
  }, {
    "url": "assets/DriftGameWorkspace-b0gdRNHe.js",
    "revision": null
  }, {
    "url": "assets/DinoRunnerGameWorkspace-CjSuSP2i.js",
    "revision": null
  }, {
    "url": "assets/CrownClashGameWorkspace-D2Z1HlvO.js",
    "revision": null
  }, {
    "url": "assets/ChessBugFixesWorkspace-oZyIIZ7I.js",
    "revision": null
  }, {
    "url": "assets/CasinoGameWorkspace-Bpf6SdAK.js",
    "revision": null
  }, {
    "url": "assets/BrickBlitzGameWorkspace-CikL8MfF.js",
    "revision": null
  }, {
    "url": "assets/BrawlGameWorkspace-BPXaO_f3.js",
    "revision": null
  }, {
    "url": "assets/BlockBlastGameWorkspace-CmUJm-6X.js",
    "revision": null
  }, {
    "url": "assets/BatCaveGameWorkspace-Bg-He-I7.js",
    "revision": null
  }, {
    "url": "assets/AutobahnGameWorkspace-CGogNVNI.js",
    "revision": null
  }, {
    "url": "assets/ArchiveWorkspace-C0cnany-.js",
    "revision": null
  }, {
    "url": "assets/AdminPanelModal-G0fiZEvx.js",
    "revision": null
  }, {
    "url": "assets/AdminEditStatsModal-CXyK5dKg.js",
    "revision": null
  }, {
    "url": "assets/aistudio/image_460ee75b.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1591_fc652424.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1564_19fcae5e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1563_2e946920.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1562_c18918b3.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1505_ee4b110d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1504_6e38f117.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1503_a3f9aa95.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_1502_01f3fd00.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_0578_ea8f82ea.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_0577_2e9be8e4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_0419_13bd9c2e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_0418_425d51bf.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ac481823069794f393bb345357d66a84"
  }, {
    "url": "favicon.ico",
    "revision": "c023a879d6c7f42c089c5ef489c58e61"
  }, {
    "url": "icon.svg",
    "revision": "ea3a64be2c7cde15431a51da3b0cf2c9"
  }, {
    "url": "pwa-192x192.png",
    "revision": "eaec0909e841fa824764d512f17490e6"
  }, {
    "url": "pwa-512x512.png",
    "revision": "9c53d12fe164e3842991cce4786a6916"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "afcc5e216080f85fbaea35d8c3fabfd6"
  }, {
    "url": "stockfish/stockfish-19-lite-single.js",
    "revision": "81cc4511ffb3f02a40da47fcb1413cc5"
  }, {
    "url": "stockfish/stockfish-19-lite-single.wasm",
    "revision": "c56761eebb1beb83d680f58428ed6286"
  }, {
    "url": "manifest.webmanifest",
    "revision": "bbc5f77adabb04b4624b4abf90a19dd0"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(({
    request
  }) => request.mode === "navigate", new workbox.NetworkFirst({
    "cacheName": "html-navigation-cache",
    "networkTimeoutSeconds": 3,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 5,
      maxAgeSeconds: 604800
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
