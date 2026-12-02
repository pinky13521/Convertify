/**
 * Convertify - Service Worker pro ochranu před výpadky a offline provoz.
 * Umožňuje používat aplikaci a převádět soubory, i když je Lenovo server vypnutý.
 */

const CACHE_NAME = 'convertify-cache-v4';
const SHARE_DB_NAME = 'ConvertifyShareDB';
const SHARE_STORE_NAME = 'sharedFiles';

function saveSharedFilesToDB(files) {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(SHARE_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
                db.createObjectStore(SHARE_STORE_NAME, { autoIncrement: true });
            }
        };
        req.onsuccess = (e) => {
            const db = e.target.result;
            const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
            const store = tx.objectStore(SHARE_STORE_NAME);
            store.clear();
            files.forEach(file => store.add(file));
            tx.oncomplete = () => {
                db.close();
                resolve();
            };
            tx.onerror = () => {
                db.close();
                reject(tx.error);
            };
        };
        req.onerror = () => reject(req.error);
    });
}
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './manifest.webmanifest',
    './icons/icon.svg',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './libs/fonts/outfit.css',
    './libs/fonts/outfit-latin.woff2',
    './libs/fonts/outfit-latinext.woff2',
    './libs/fonts/Roboto-Regular.ttf',
    './libs/pdf.min.js',
    './libs/pdf.worker.min.js',
    './libs/pdf-lib.min.js',
    './libs/jspdf.umd.min.js',
    './libs/jszip.min.js',
    './libs/xlsx.full.min.js',
    './libs/mammoth.browser.min.js',
    './libs/heic2any.min.js'
];

// Instalace a uložení všech souborů do mezipaměti
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS_TO_CACHE);
        }).then(() => self.skipWaiting())
    );
});

// Aktivace a vyčištění starých verzí mezipaměti
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

// Strategie Network-First s okamžitým přepnutím na Cache při nedostupnosti serveru
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Web Share Target API: příjem sdílených souborů přímo do aplikace (100% lokálně)
    if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
        event.respondWith((async () => {
            try {
                const formData = await event.request.formData();
                const files = formData.getAll('files').filter(f => f instanceof File && f.size > 0);
                if (files.length > 0) {
                    await saveSharedFilesToDB(files);
                }
            } catch (err) {
                console.error('Chyba při příjmu sdílených souborů:', err);
            }
            return Response.redirect('./index.html?shared=1', 303);
        })());
        return;
    }

    // Ignorujeme požadavky na health check nebo non-GET požadavky
    if (event.request.url.includes('/health') || event.request.method !== 'GET') {
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then((response) => {
                // Pokud server odpověděl, aktualizujeme mezipaměť na pozadí
                if (response && response.status === 200 && response.type === 'basic') {
                    const responseToCache = response.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, responseToCache);
                    });
                }
                return response;
            })
            .catch(() => {
                // Server je vypnutý nebo nedostupný -> servírujeme přímo z mezipaměti prohlížeče
                return caches.match(event.request).then((cachedResponse) => {
                    if (cachedResponse) {
                        return cachedResponse;
                    }
                    if (event.request.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                    return new Response('Offline', { status: 503, statusText: 'Offline' });
                });
            })
    );
});
