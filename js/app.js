/* ==========================================================================
   js/app.js — atlas: Minimalist Spinning 3D Earth Travel Tracker
   MapLibre GL JS v5 native globe projection on pure white studio canvas.
   ========================================================================== */

(() => {
  const Geo = window.AtlasGeo;
  const Store = window.AtlasStorage;

  const INITIAL_CENTER = [-22, 22];
  const INITIAL_ZOOM = window.innerWidth <= 820 ? 1.32 : 2.08;

  const SAMPLE_ROUTE = [
    {
      title: 'San Francisco, California, United States',
      country: 'United States',
      lat: 37.7749,
      lng: -122.4194,
      date: '2025-05-12',
      time: '08:30',
      blurb: 'Early morning fog rolling through the Golden Gate before catching the flight west across the Pacific.',
      color: '#d94f30',
    },
    {
      title: 'Kyoto, Japan',
      country: 'Japan',
      lat: 35.0116,
      lng: 135.7681,
      date: '2025-05-15',
      time: '17:45',
      blurb: 'Quiet cedar alleys in Higashiyama just after a spring rain, lanterns flickering on along the stone steps.',
      color: '#d94f30',
    },
    {
      title: 'Reykjavik, Iceland',
      country: 'Iceland',
      lat: 64.1466,
      lng: -21.9426,
      date: '2025-08-03',
      time: '22:15',
      blurb: 'Golden sunset light stretching past ten at night over Faxaflói Bay, crisp ocean wind and warm geothermal pools.',
      color: '#1d5bd6',
    },
    {
      title: 'Amalfi, Italy',
      country: 'Italy',
      lat: 40.6340,
      lng: 14.6027,
      date: '2025-08-11',
      time: '14:20',
      blurb: 'Lemon groves terraced down to the Tyrrhenian Sea and cliffside lanes winding up into the hillside towns.',
      color: '#1c7c54',
    },
  ];

  // State
  let map = null;
  let mapReady = false;
  let styleReady = false;
  let pins = Store.loadPins();
  let prefs = Store.loadPrefs();
  let markers = new Map();
  let draftMarker = null;
  let searchPreviewMarker = null;
  let activePinId = null;
  let editingPinId = null;
  let draftCoords = null;
  let draftCountry = '';
  let draftColor = '#d94f30';
  let draftPhotos = []; // [{ id, thumb, full, isNew }]
  let removedPhotoIds = [];
  let dropArmed = false;
  let isInteracting = false;
  let isProgrammaticSpin = false;
  let lastSpinUiKey = '';
  let isTracing = false;
  let traceAbort = null;
  let searchAbort = null;
  let reverseAbort = null;
  let searchResults = [];
  let searchActiveIdx = -1;
  let searchedPlace = null;
  let lightboxPhotos = [];
  let lightboxIdx = 0;
  let toastTimer = null;
  let pendingUndo = null; // { pin, photos, timer }
  let cachedMapStyleJson = null;

  // DOM Elements
  const el = {
    stage: document.getElementById('globe-stage'),
    brandResetBtn: document.getElementById('brand-reset-btn'),
    journeyToggleBtn: document.getElementById('journey-toggle-btn'),
    journeySummary: document.getElementById('journey-summary'),
    searchInput: document.getElementById('place-search'),
    searchClearBtn: document.getElementById('search-clear-btn'),
    searchKbd: document.getElementById('search-kbd'),
    searchDropdown: document.getElementById('search-dropdown'),
    dropPinBtn: document.getElementById('drop-pin-btn'),
    dropPinLabel: document.getElementById('drop-pin-label'),
    styleToggle: document.getElementById('style-toggle'),
    spinToggleBtn: document.getElementById('spin-toggle-btn'),
    moreMenuBtn: document.getElementById('more-menu-btn'),
    moreMenu: document.getElementById('more-menu'),
    menuLineToggle: document.getElementById('menu-line-toggle'),
    menuLineState: document.getElementById('menu-line-state'),
    menuUnitsToggle: document.getElementById('menu-units-toggle'),
    menuUnitsState: document.getElementById('menu-units-state'),
    menuExportBtn: document.getElementById('menu-export-btn'),
    menuImportBtn: document.getElementById('menu-import-btn'),
    importFileInput: document.getElementById('import-file-input'),
    menuSampleBtn: document.getElementById('menu-sample-btn'),
    menuClearBtn: document.getElementById('menu-clear-btn'),

    journeyDrawer: document.getElementById('journey-drawer'),
    drawerStats: document.getElementById('drawer-stats'),
    drawerPlayBtn: document.getElementById('drawer-play-btn'),
    drawerCloseBtn: document.getElementById('drawer-close-btn'),
    journeyList: document.getElementById('journey-list'),
    drawerFitBtn: document.getElementById('drawer-fit-btn'),
    drawerAddBtn: document.getElementById('drawer-add-btn'),

    pinSheet: document.getElementById('pin-sheet'),
    pinViewPanel: document.getElementById('pin-view-panel'),
    viewStopDot: document.getElementById('view-stop-dot'),
    viewStopNum: document.getElementById('view-stop-num'),
    viewZoomBtn: document.getElementById('view-zoom-btn'),
    viewEditBtn: document.getElementById('view-edit-btn'),
    viewCloseBtn: document.getElementById('view-close-btn'),
    viewGallery: document.getElementById('view-gallery'),
    viewTitle: document.getElementById('view-title'),
    viewMeta: document.getElementById('view-meta'),
    viewCoords: document.getElementById('view-coords'),
    viewBlurb: document.getElementById('view-blurb'),
    viewLeg: document.getElementById('view-leg'),
    viewPrevBtn: document.getElementById('view-prev-btn'),
    viewNextBtn: document.getElementById('view-next-btn'),
    viewDeleteBtn: document.getElementById('view-delete-btn'),

    pinForm: document.getElementById('pin-form'),
    formStopDot: document.getElementById('form-stop-dot'),
    formHeading: document.getElementById('form-heading'),
    formCloseBtn: document.getElementById('form-close-btn'),
    formCoords: document.getElementById('form-coords'),
    formGeoStatus: document.getElementById('form-geo-status'),
    inputTitle: document.getElementById('input-title'),
    inputDate: document.getElementById('input-date'),
    inputTime: document.getElementById('input-time'),
    inputBlurb: document.getElementById('input-blurb'),
    photoDropzone: document.getElementById('photo-dropzone'),
    inputPhotos: document.getElementById('input-photos'),
    photoCountHint: document.getElementById('photo-count-hint'),
    photoPreviews: document.getElementById('photo-previews'),
    colorSwatches: document.getElementById('color-swatches'),
    formDeleteBtn: document.getElementById('form-delete-btn'),
    formCancelBtn: document.getElementById('form-cancel-btn'),
    formSaveBtn: document.getElementById('form-save-btn'),

    armedBanner: document.getElementById('armed-banner'),
    armedCancelBtn: document.getElementById('armed-cancel-btn'),
    searchPinBanner: document.getElementById('search-pin-banner'),
    searchPinName: document.getElementById('search-pin-name'),
    searchPinConfirmBtn: document.getElementById('search-pin-confirm-btn'),
    searchPinDismissBtn: document.getElementById('search-pin-dismiss-btn'),
    routePill: document.getElementById('route-pill'),
    routePrevBtn: document.getElementById('route-prev-btn'),
    routeNextBtn: document.getElementById('route-next-btn'),
    routeCurrentBtn: document.getElementById('route-current-btn'),
    routeIdx: document.getElementById('route-idx'),
    routeName: document.getElementById('route-name'),
    routeTraceBtn: document.getElementById('route-trace-btn'),
    traceIcoPlay: document.getElementById('trace-ico-play'),
    traceIcoStop: document.getElementById('trace-ico-stop'),
    routeTraceLabel: document.getElementById('route-trace-label'),
    quietHint: document.getElementById('quiet-hint'),

    zoomInBtn: document.getElementById('zoom-in-btn'),
    zoomOutBtn: document.getElementById('zoom-out-btn'),
    zoomResetBtn: document.getElementById('zoom-reset-btn'),

    lightbox: document.getElementById('lightbox'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxCaption: document.getElementById('lightbox-caption'),
    lightboxCloseBtn: document.getElementById('lightbox-close-btn'),
    lightboxPrevBtn: document.getElementById('lightbox-prev-btn'),
    lightboxNextBtn: document.getElementById('lightbox-next-btn'),
    toast: document.getElementById('toast'),
    toastMsg: document.getElementById('toast-msg'),
    toastUndoBtn: document.getElementById('toast-undo-btn'),
  };

  /* ========================================================================
     MapLibre GL v5 3D Globe Styles (Pure White Studio Backdrop)
     ======================================================================== */

  const PURE_WHITE_SKY = {
    'sky-color': '#ffffff',
    'horizon-color': '#ffffff',
    'fog-color': '#ffffff',
    'sky-horizon-blend': 0.5,
    'horizon-fog-blend': 0.5,
    'fog-ground-blend': 0,
    'atmosphere-blend': 0,
  };

  function buildEarthStyle() {
    const NAME_EXPR = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
    return {
      version: 8,
      projection: { type: 'globe' },
      sky: PURE_WHITE_SKY,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {
        'esri-imagery': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
          attribution: 'Imagery &copy; Esri · Map &copy; OpenFreeMap',
        },
        openmaptiles: {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
          minzoom: 3,
        },
      },
      layers: [
        {
          id: 'globe-ocean-base',
          type: 'background',
          paint: {
            'background-color': '#0e3354',
          },
        },
        {
          id: 'esri-imagery-layer',
          type: 'raster',
          source: 'esri-imagery',
          paint: {
            'raster-fade-duration': 80,
          },
        },
        {
          id: 'earth-waterway-lines',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'waterway',
          minzoom: 9,
          paint: {
            'line-color': 'rgba(142, 206, 255, 0.36)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.7, 14, 1.8],
          },
        },
        {
          id: 'earth-roads-minor',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          minzoom: 12.2,
          filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'tertiary', 'street']]],
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.24)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 12.2, 0.5, 16, 2.2],
          },
        },
        {
          id: 'earth-roads-major',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          minzoom: 8.5,
          filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': [
              'match',
              ['get', 'class'],
              'motorway', 'rgba(255, 232, 178, 0.52)',
              'trunk', 'rgba(255, 240, 202, 0.44)',
              'rgba(255, 255, 255, 0.34)',
            ],
            'line-width': ['interpolate', ['linear'], ['zoom'], 8.5, 0.7, 13, 1.9, 16, 3.6],
          },
        },
        {
          id: 'earth-border-country',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'boundary',
          minzoom: 3,
          filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.45)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 8, 1.3],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.15, 4, 0.88],
          },
        },
        {
          id: 'earth-border-state',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'boundary',
          minzoom: 4.5,
          filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.3)',
            'line-width': 0.8,
            'line-dasharray': [3, 2],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0, 6, 0.78],
          },
        },
        {
          id: 'earth-label-roads',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'transportation_name',
          minzoom: 13,
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 380,
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 16, 12.5],
            'text-max-angle': 30,
          },
          paint: {
            'text-color': 'rgba(255, 255, 255, 0.94)',
            'text-halo-color': 'rgba(10, 16, 24, 0.84)',
            'text-halo-width': 1.4,
          },
        },
        {
          id: 'earth-label-water',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'water_name',
          minzoom: 4,
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Italic'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 12, 13],
            'text-letter-spacing': 0.08,
          },
          paint: {
            'text-color': 'rgba(222, 238, 255, 0.85)',
            'text-halo-color': 'rgba(8, 20, 38, 0.68)',
            'text-halo-width': 1.2,
          },
        },
        {
          id: 'earth-label-poi',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'poi',
          minzoom: 13.5,
          filter: ['<=', ['coalesce', ['get', 'rank'], 99], 10],
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Italic'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 10, 16, 12],
            'text-max-width': 9,
          },
          paint: {
            'text-color': 'rgba(244, 248, 255, 0.9)',
            'text-halo-color': 'rgba(10, 16, 24, 0.82)',
            'text-halo-width': 1.3,
          },
        },
        {
          id: 'earth-label-airport',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'aerodrome_label',
          minzoom: 9.5,
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Regular'],
            'text-size': 10.5,
            'text-max-width': 9,
          },
          paint: {
            'text-color': 'rgba(232, 242, 255, 0.92)',
            'text-halo-color': 'rgba(10, 16, 24, 0.82)',
            'text-halo-width': 1.4,
          },
        },
        {
          id: 'earth-label-neighborhood',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'place',
          minzoom: 10,
          filter: ['in', ['get', 'class'], ['literal', ['suburb', 'quarter', 'neighbourhood', 'hamlet']]],
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10.5, 15, 13],
            'text-max-width': 8,
          },
          paint: {
            'text-color': 'rgba(255, 255, 255, 0.92)',
            'text-halo-color': 'rgba(10, 16, 24, 0.84)',
            'text-halo-width': 1.5,
          },
        },
        {
          id: 'earth-label-village',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'place',
          minzoom: 7.8,
          filter: ['==', ['get', 'class'], 'village'],
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 7.8, 10.5, 13, 13],
            'text-max-width': 8,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': 'rgba(10, 16, 24, 0.86)',
            'text-halo-width': 1.6,
          },
        },
        {
          id: 'earth-label-town',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'place',
          minzoom: 5.2,
          filter: ['==', ['get', 'class'], 'town'],
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 5.2, 11, 12, 14.5],
            'text-max-width': 9,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': 'rgba(10, 16, 24, 0.88)',
            'text-halo-width': 1.7,
          },
        },
        {
          id: 'earth-label-city',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'place',
          minzoom: 3,
          filter: ['==', ['get', 'class'], 'city'],
          layout: {
            'text-field': NAME_EXPR,
            'text-font': ['Noto Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10.5, 8, 14, 13, 17],
            'text-max-width': 9,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': 'rgba(10, 16, 24, 0.9)',
            'text-halo-width': 1.8,
            'text-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0, 3.8, 1],
          },
        },
        {
          id: 'earth-label-state',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'place',
          minzoom: 4.2,
          maxzoom: 9.5,
          filter: ['==', ['get', 'class'], 'state'],
          layout: {
            'text-field': ['upcase', NAME_EXPR],
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4.2, 9.5, 8, 12],
            'text-letter-spacing': 0.12,
          },
          paint: {
            'text-color': 'rgba(255, 255, 255, 0.8)',
            'text-halo-color': 'rgba(10, 16, 24, 0.78)',
            'text-halo-width': 1.5,
          },
        },
        {
          id: 'earth-label-country',
          type: 'symbol',
          source: 'openmaptiles',
          'source-layer': 'place',
          minzoom: 3,
          maxzoom: 8,
          filter: ['==', ['get', 'class'], 'country'],
          layout: {
            'text-field': ['upcase', NAME_EXPR],
            'text-font': ['Noto Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10.5, 6, 13.5],
            'text-letter-spacing': 0.14,
            'text-max-width': 8,
          },
          paint: {
            'text-color': 'rgba(255, 255, 255, 0.94)',
            'text-halo-color': 'rgba(10, 16, 24, 0.86)',
            'text-halo-width': 1.8,
            'text-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.15, 3.6, 0.96],
          },
        },
      ],
    };
  }

  async function buildVectorMapStyle() {
    if (!cachedMapStyleJson) {
      const resp = await fetch('https://tiles.openfreemap.org/styles/liberty');
      if (!resp.ok) throw new Error('Could not load vector map style');
      cachedMapStyleJson = await resp.json();
    }
    const clone = JSON.parse(JSON.stringify(cachedMapStyleJson));
    clone.projection = { type: 'globe' };
    clone.sky = PURE_WHITE_SKY;
    return clone;
  }

  function prefetchGlobeTiles() {
    // Warm z=2 (16 tiles) in browser HTTP cache so 360° globe rotation never pops in
    const hosts = [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile',
      'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile',
    ];
    let idx = 0;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const img = new Image();
        img.decoding = 'async';
        img.src = `${hosts[idx++ & 1]}/2/${y}/${x}`;
      }
    }
    // Also prefetch vector Map style JSON quietly so Earth <-> Map switches instantly
    buildVectorMapStyle().catch(() => {});
  }

  function ensureRouteLayers() {
    if (!map || !styleReady) return;

    try {
      map.setProjection({ type: 'globe' });
      map.setSky(PURE_WHITE_SKY);
    } catch (_) {}

    const sorted = getSortedPins();
    const geojson = Geo.buildRouteGeoJSON(sorted);
    const vis = prefs.showLine ? 'visible' : 'none';

    if (map.getSource('travel-route')) {
      map.getSource('travel-route').setData(geojson);
      if (map.getLayer('travel-route-casing')) {
        map.setLayoutProperty('travel-route-casing', 'visibility', vis);
      }
      if (map.getLayer('travel-route-line')) {
        map.setLayoutProperty('travel-route-line', 'visibility', vis);
      }
      return;
    }

    map.addSource('travel-route', {
      type: 'geojson',
      data: geojson,
    });

    map.addLayer({
      id: 'travel-route-casing',
      type: 'line',
      source: 'travel-route',
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
        visibility: vis,
      },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 4.2, 8, 5.2],
        'line-opacity': 0.85,
      },
    });

    map.addLayer({
      id: 'travel-route-line',
      type: 'line',
      source: 'travel-route',
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
        visibility: vis,
      },
      paint: {
        'line-color': '#d94f30',
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 2.2, 8, 2.8],
        'line-opacity': 0.94,
      },
    });
  }

  async function applyBasemapStyle(styleName, isInit = false) {
    prefs.style = styleName === 'map' ? 'map' : 'earth';
    Store.savePrefs(prefs);
    updateStyleButtons();

    if (!map) return;
    if (isInit) return;

    try {
      styleReady = false;
      if (prefs.style === 'map') {
        const vec = await buildVectorMapStyle();
        map.setStyle(vec);
      } else {
        map.setStyle(buildEarthStyle());
      }
    } catch (_) {
      showToast('Could not switch map style right now');
    }
  }

  /* ========================================================================
     Map Initialization & Smooth Auto-Spin Engine
     ======================================================================== */

  async function initMap() {
    if (typeof maplibregl.setMaxParallelImageRequests === 'function') {
      maplibregl.setMaxParallelImageRequests(32);
    }

    let initialStyle = buildEarthStyle();
    if (prefs.style === 'map') {
      try {
        initialStyle = await buildVectorMapStyle();
      } catch (_) {
        prefs.style = 'earth';
      }
    }

    map = new maplibregl.Map({
      container: 'map',
      style: initialStyle,
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      minZoom: 0.7,
      maxZoom: 18,
      pitch: 0,
      bearing: 0,
      attributionControl: false,
      antialias: false,
      fadeDuration: 80,
      maxTileCacheSize: 500,
      refreshExpiredTiles: false,
      collectResourceTiming: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    map.on('style.load', () => {
      styleReady = true;
      ensureRouteLayers();
    });

    map.on('load', () => {
      mapReady = true;
      styleReady = true;
      ensureRouteLayers();
      syncAllUI();
      startSpinLoop();
      setTimeout(prefetchGlobeTiles, 900);
    });

    // Pause spinning smoothly whenever user touches/zooms the globe
    const pauseEvents = ['mousedown', 'touchstart', 'wheel', 'dragstart', 'zoomstart', 'rotatestart', 'pitchstart'];
    for (const ev of pauseEvents) {
      map.on(ev, () => {
        if (isProgrammaticSpin) return;
        isInteracting = true;
        if (isTracing) stopRouteTrace();
      });
    }
    map.on('moveend', () => {
      if (isProgrammaticSpin) return;
      isInteracting = false;
      updateSpinButtonUI();
    });

    // Click to drop a pin when armed
    map.on('click', (e) => {
      closeMenus();
      if (!dropArmed) return;
      const { lng, lat } = e.lngLat;
      setDropArmed(false);
      openComposerAt(lng, lat);
    });

    // Right-click anywhere on Earth to immediately drop a pin there
    map.on('contextmenu', (e) => {
      e.preventDefault();
      closeMenus();
      const { lng, lat } = e.lngLat;
      setDropArmed(false);
      openComposerAt(lng, lat);
    });
  }

  function isSpinningNow() {
    if (!map || !prefs.autoSpin) return false;
    if (isInteracting || dropArmed || isTracing) return false;
    if (!el.pinForm.hidden) return false;
    if (map.getZoom() > 2.95) return false;
    return true;
  }

  function startSpinLoop() {
    let lastTs = performance.now();
    const DEG_PER_SEC = 4.6;

    function frame(now) {
      const dt = Math.min(0.18, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (isSpinningNow() && !document.hidden) {
        const c = map.getCenter();
        let nextLng = c.lng + DEG_PER_SEC * dt;
        if (nextLng > 180) nextLng -= 360;
        isProgrammaticSpin = true;
        map.jumpTo({ center: [nextLng, c.lat] });
        isProgrammaticSpin = false;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    updateSpinButtonUI();
  }

  /* ========================================================================
     Helpers & Derived Data
     ======================================================================== */

  function getSortedPins() {
    return Geo.sortPinsChronologically(pins);
  }

  function getPinById(id) {
    return pins.find((p) => p.id === id) || null;
  }

  function desktopCameraOffset() {
    if (window.innerWidth <= 820) return [0, -70];
    if (!el.pinSheet.hidden) return [-175, 0];
    if (!el.journeyDrawer.hidden) return [150, 0];
    return [0, 0];
  }

  function flyToCoords(lng, lat, zoom = 11.5, duration = 950) {
    if (!map) return;
    map.flyTo({
      center: [lng, lat],
      zoom,
      offset: desktopCameraOffset(),
      duration,
      curve: 1.32,
      essential: true,
    });
  }

  function showToast(message, { undoable = false, duration = 2600 } = {}) {
    el.toastMsg.textContent = message;
    el.toastUndoBtn.hidden = !undoable;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
      el.toastUndoBtn.hidden = true;
    }, duration);
  }

  function closeMenus() {
    el.moreMenu.hidden = true;
    el.moreMenuBtn.setAttribute('aria-expanded', 'false');
    el.searchDropdown.hidden = true;
  }

  function clearSearchPreview() {
    if (searchPreviewMarker) {
      searchPreviewMarker.remove();
      searchPreviewMarker = null;
    }
    searchedPlace = null;
    el.searchPinBanner.hidden = true;
    updateBottomControls();
  }

  /* ========================================================================
     Sync Globe Route Line, Numbered Pushpin Markers & HUD
     ======================================================================== */

  function syncAllUI() {
    const sorted = getSortedPins();

    // 1. Update connecting geodesic line
    ensureRouteLayers();

    // 2. Rebuild numbered pin markers cleanly
    for (const m of markers.values()) m.remove();
    markers.clear();

    if (map) {
      sorted.forEach((pin, idx) => {
        const wrap = document.createElement('div');
        wrap.className = 'atlas-pin-wrap' + (pin.id === activePinId ? ' is-active' : '');

        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'atlas-pin' + (pin.id === activePinId ? ' active' : '');
        node.style.setProperty('--pin-color', pin.color || '#d94f30');
        node.setAttribute('aria-label', `Stop ${idx + 1}: ${pin.title}`);
        node.dataset.pinId = pin.id;

        const numSpan = document.createElement('span');
        numSpan.textContent = String(idx + 1);
        node.appendChild(numSpan);

        const tip = document.createElement('div');
        tip.className = 'atlas-pin-tip';
        if (pin.thumbUrl) {
          const img = document.createElement('img');
          img.className = 'atlas-pin-thumb';
          img.src = pin.thumbUrl;
          img.alt = '';
          tip.appendChild(img);
        }
        const tipText = document.createElement('div');
        tipText.className = 'atlas-pin-tip-text';
        const tipName = document.createElement('span');
        tipName.className = 'atlas-pin-tip-name';
        tipName.textContent = pin.title;
        tipText.appendChild(tipName);
        if (pin.date) {
          const tipDate = document.createElement('span');
          tipDate.className = 'atlas-pin-tip-date';
          tipDate.textContent = Geo.formatDateTime(pin.date, pin.time);
          tipText.appendChild(tipDate);
        }
        tip.appendChild(tipText);
        node.appendChild(tip);

        node.addEventListener('click', (e) => {
          e.stopPropagation();
          if (dropArmed) setDropArmed(false);
          openPinView(pin.id, { fly: true });
        });

        wrap.appendChild(node);
        const marker = new maplibregl.Marker({ element: wrap, anchor: 'center', opacityWhenCovered: '0' })
          .setLngLat([pin.lng, pin.lat])
          .addTo(map);
        markers.set(pin.id, marker);
      });
    }

    // 3. Top-left journey summary pill
    const totalKm = Geo.totalRouteKm(sorted);
    if (sorted.length === 0) {
      el.journeySummary.textContent = '0 places';
    } else if (sorted.length === 1) {
      el.journeySummary.textContent = '1 place';
    } else {
      el.journeySummary.textContent = `${sorted.length} places · ${Geo.formatDistance(totalKm, prefs.units)}`;
    }

    // 4. Menu states
    el.menuLineState.textContent = prefs.showLine ? 'On' : 'Off';
    el.menuUnitsState.textContent = prefs.units;
    el.menuClearBtn.hidden = sorted.length === 0;

    // 5. Journey Drawer & Bottom Bar
    renderJourneyDrawer(sorted, totalKm);
    updateBottomControls(sorted);
    updateSpinButtonUI();
  }

  function updateStyleButtons() {
    el.styleToggle.querySelectorAll('.seg-btn').forEach((btn) => {
      const isActive = btn.dataset.style === prefs.style;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  function updateSpinButtonUI() {
    const active = prefs.autoSpin;
    const spinning = isSpinningNow();
    const key = `${active ? 1 : 0}:${spinning ? 1 : 0}`;
    if (key === lastSpinUiKey) return;
    lastSpinUiKey = key;
    el.spinToggleBtn.classList.toggle('active', active);
    el.spinToggleBtn.classList.toggle('spinning', spinning);
    el.spinToggleBtn.setAttribute('aria-pressed', String(active));
    el.spinToggleBtn.title = active ? 'Pause globe rotation' : 'Resume globe rotation';
  }

  function updateBottomControls(sortedArg) {
    const sorted = sortedArg || getSortedPins();

    el.armedBanner.hidden = !dropArmed;

    const showSearchPin = !dropArmed && !!searchedPlace && el.pinForm.hidden;
    el.searchPinBanner.hidden = !showSearchPin;

    const showRoutePill = !dropArmed && !showSearchPin && sorted.length > 0;
    el.routePill.hidden = !showRoutePill;

    if (showRoutePill) {
      let curIdx = sorted.findIndex((p) => p.id === activePinId);
      if (curIdx < 0) curIdx = sorted.length - 1;
      const cur = sorted[curIdx];
      const pad = (n) => String(n).padStart(2, '0');
      el.routeIdx.textContent = `${pad(curIdx + 1)} / ${pad(sorted.length)}`;
      el.routeName.textContent = cur.title;
      el.routePrevBtn.disabled = sorted.length < 2;
      el.routeNextBtn.disabled = sorted.length < 2;
      el.routeTraceBtn.hidden = sorted.length < 2;
      el.routeTraceBtn.classList.toggle('playing', isTracing);
      el.traceIcoPlay.hidden = isTracing;
      el.traceIcoStop.hidden = !isTracing;
      el.routeTraceLabel.textContent = isTracing ? 'Stop' : 'Trace';
    }

    el.quietHint.hidden = dropArmed || showSearchPin || sorted.length > 0 || !el.pinSheet.hidden;
  }

  /* ========================================================================
     Journey Log Drawer (Left Slide-Over)
     ======================================================================== */

  function renderJourneyDrawer(sorted, totalKm) {
    const countries = new Set(sorted.map((p) => p.country).filter(Boolean));
    if (sorted.length === 0) {
      el.drawerStats.textContent = 'No places marked yet';
      el.drawerPlayBtn.hidden = true;
      el.drawerFitBtn.hidden = true;
      el.journeyList.innerHTML = '';

      const empty = document.createElement('div');
      empty.className = 'drawer-empty';
      empty.innerHTML = `
        <p>Spin the Earth, zoom down into any town, and drop pins with your photos, dates, times, and notes. A connecting line automatically traces your path.</p>
      `;
      const sampleBtn = document.createElement('button');
      sampleBtn.type = 'button';
      sampleBtn.className = 'drawer-sample-link';
      sampleBtn.textContent = 'Preview with a sample 4-stop route';
      sampleBtn.addEventListener('click', loadSampleRoute);
      empty.appendChild(sampleBtn);
      el.journeyList.appendChild(empty);
      return;
    }

    const parts = [`${sorted.length} ${sorted.length === 1 ? 'stop' : 'stops'}`];
    if (countries.size > 0) parts.push(`${countries.size} ${countries.size === 1 ? 'country' : 'countries'}`);
    if (sorted.length > 1) parts.push(Geo.formatDistance(totalKm, prefs.units));
    el.drawerStats.textContent = parts.join(' · ');

    el.drawerPlayBtn.hidden = sorted.length < 2;
    el.drawerFitBtn.hidden = sorted.length < 2;

    el.journeyList.innerHTML = '';
    sorted.forEach((pin, idx) => {
      if (idx > 0) {
        const legKm = Geo.haversineKm(sorted[idx - 1], pin);
        const legRow = document.createElement('div');
        legRow.className = 'journey-leg-row';
        legRow.innerHTML = `<span class="journey-leg-line" aria-hidden="true"></span><span>${Geo.formatDistance(legKm, prefs.units)}</span>`;
        el.journeyList.appendChild(legRow);
      }

      const rowWrap = document.createElement('div');
      rowWrap.className = 'journey-row-wrap' + (pin.id === activePinId ? ' active' : '');
      rowWrap.dataset.pinId = pin.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'journey-item';
      btn.style.setProperty('--item-color', pin.color || '#d94f30');

      const rail = document.createElement('div');
      rail.className = 'journey-rail';
      rail.innerHTML = `<span class="journey-num">${idx + 1}</span>`;
      btn.appendChild(rail);

      const info = document.createElement('div');
      info.className = 'journey-info';
      const name = document.createElement('div');
      name.className = 'journey-name';
      name.textContent = pin.title;
      info.appendChild(name);

      if (pin.date) {
        const dt = document.createElement('div');
        dt.className = 'journey-date';
        dt.textContent = Geo.formatDateTime(pin.date, pin.time);
        info.appendChild(dt);
      }
      if (pin.blurb) {
        const snip = document.createElement('div');
        snip.className = 'journey-snippet';
        snip.textContent = pin.blurb;
        info.appendChild(snip);
      }
      btn.appendChild(info);

      if (pin.thumbUrl) {
        const img = document.createElement('img');
        img.className = 'journey-thumb';
        img.src = pin.thumbUrl;
        img.alt = '';
        btn.appendChild(img);
      }

      btn.addEventListener('click', () => {
        if (window.innerWidth <= 820) toggleJourneyDrawer(false);
        openPinView(pin.id, { fly: true });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'journey-del-btn';
      delBtn.title = `Delete ${pin.title}`;
      delBtn.setAttribute('aria-label', `Delete ${pin.title}`);
      delBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" width="13" height="13" aria-hidden="true"><path d="M2.5 4.2h11M6 4.2V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M4.2 4.2l.6 8.8a1 1 0 0 0 1 .9h4.4a1 1 0 0 0 1-.9l.6-8.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deletePinById(pin.id);
      });

      rowWrap.appendChild(btn);
      rowWrap.appendChild(delBtn);
      el.journeyList.appendChild(rowWrap);
    });
  }

  function toggleJourneyDrawer(force) {
    const open = typeof force === 'boolean' ? force : el.journeyDrawer.hidden;
    el.journeyDrawer.hidden = !open;
    el.journeyToggleBtn.setAttribute('aria-expanded', String(open));
    if (open && window.innerWidth <= 820) {
      closePinSheet();
    }
  }

  /* ========================================================================
     Drop-Pin Mode & Composer Sheet
     ======================================================================== */

  function setDropArmed(armed) {
    dropArmed = Boolean(armed);
    el.dropPinBtn.classList.toggle('armed', dropArmed);
    el.dropPinBtn.setAttribute('aria-pressed', String(dropArmed));
    el.dropPinLabel.textContent = dropArmed ? 'Click Globe…' : 'Drop Pin';
    el.stage.classList.toggle('armed-cursor', dropArmed);
    if (dropArmed) {
      if (isTracing) stopRouteTrace();
      clearSearchPreview();
      if (!el.pinSheet.hidden) closePinSheet();
      if (window.innerWidth <= 820) toggleJourneyDrawer(false);
    }
    updateBottomControls();
    updateSpinButtonUI();
  }

  function removeDraftMarker() {
    if (draftMarker) {
      draftMarker.remove();
      draftMarker = null;
    }
  }

  function setDraftMarkerAt(lng, lat, color) {
    removeDraftMarker();
    if (!map) return;
    const node = document.createElement('div');
    node.className = 'atlas-draft-pin';
    node.style.setProperty('--pin-color', color || '#d94f30');
    draftMarker = new maplibregl.Marker({ element: node, anchor: 'center', opacityWhenCovered: '0' })
      .setLngLat([lng, lat])
      .addTo(map);
  }

  function setFormColor(color) {
    draftColor = color || '#d94f30';
    el.formStopDot.style.background = draftColor;
    el.colorSwatches.querySelectorAll('.swatch').forEach((sw) => {
      const match = sw.dataset.color === draftColor;
      sw.classList.toggle('active', match);
      sw.setAttribute('aria-checked', String(match));
    });
    if (draftMarker) {
      draftMarker.getElement().style.setProperty('--pin-color', draftColor);
    }
  }

  function renderDraftPhotoPreviews() {
    el.photoPreviews.innerHTML = '';
    el.photoPreviews.hidden = draftPhotos.length === 0;
    el.photoCountHint.textContent = draftPhotos.length
      ? `${draftPhotos.length} ${draftPhotos.length === 1 ? 'photo' : 'photos'} attached`
      : 'Optional · stored locally';

    draftPhotos.forEach((ph, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'photo-thumb-wrap';
      const img = document.createElement('img');
      img.src = ph.thumb || ph.full;
      img.alt = ph.name || 'Attached photo';
      wrap.appendChild(img);

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'photo-remove-btn';
      rm.setAttribute('aria-label', 'Remove photo');
      rm.innerHTML = '&times;';
      rm.addEventListener('click', () => {
        const [removed] = draftPhotos.splice(idx, 1);
        if (removed && !removed.isNew) {
          removedPhotoIds.push(removed.id);
        }
        renderDraftPhotoPreviews();
      });
      wrap.appendChild(rm);
      el.photoPreviews.appendChild(wrap);
    });
  }

  async function handlePhotoFiles(fileList) {
    const files = Array.from(fileList || []).filter(
      (f) => (f.type && f.type.startsWith('image/')) || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name || '')
    );
    if (!files.length) return;
    el.photoCountHint.textContent = 'Processing photos…';
    for (const file of files) {
      try {
        const rec = await Store.compressImageFile(file);
        draftPhotos.push({ ...rec, isNew: true });
      } catch (_) {
        showToast(`Could not attach ${file.name}`);
      }
    }
    renderDraftPhotoPreviews();
  }

  function openComposerAt(lng, lat, prefill = {}) {
    if (isTracing) stopRouteTrace();
    clearSearchPreview();

    editingPinId = null;
    draftCoords = { lng, lat };
    draftCountry = prefill.country || '';
    draftPhotos = [];
    removedPhotoIds = [];

    el.formHeading.textContent = 'New Pin';
    el.formSaveBtn.textContent = 'Save Pin';
    el.formDeleteBtn.hidden = true;
    el.formCoords.textContent = Geo.formatCoords(lng, lat);
    el.formGeoStatus.textContent = prefill.title ? 'Located' : 'Looking up town…';

    el.inputTitle.value = prefill.title || '';
    el.inputDate.value = prefill.date || Geo.todayDateInput();
    el.inputTime.value = prefill.time || Geo.nowTimeInput();
    el.inputBlurb.value = prefill.blurb || '';
    setFormColor(prefill.color || '#d94f30');
    renderDraftPhotoPreviews();

    el.pinViewPanel.hidden = true;
    el.pinForm.hidden = false;
    el.pinSheet.hidden = false;
    if (window.innerWidth <= 820) toggleJourneyDrawer(false);

    setDraftMarkerAt(lng, lat, draftColor);

    const targetZoom = Math.max(map ? map.getZoom() : 4, prefill.zoom || 6.5);
    flyToCoords(lng, lat, Math.min(13.5, targetZoom), 850);

    updateBottomControls();
    updateSpinButtonUI();

    if (!prefill.title) {
      if (reverseAbort) reverseAbort.abort();
      reverseAbort = new AbortController();
      Geo.reverseGeocode(lng, lat, reverseAbort.signal).then((info) => {
        if (!draftCoords || editingPinId) return;
        if (info && info.title) {
          if (!el.inputTitle.value.trim()) {
            el.inputTitle.value = info.title;
          }
          draftCountry = info.country || '';
          el.formGeoStatus.textContent = info.shortName || 'Located';
        } else {
          el.formGeoStatus.textContent = 'Custom spot';
        }
      });
    }

    setTimeout(() => el.inputTitle.focus(), 120);
  }

  async function openEditPin(pinId) {
    const pin = getPinById(pinId);
    if (!pin) return;

    editingPinId = pin.id;
    draftCoords = { lng: pin.lng, lat: pin.lat };
    draftCountry = pin.country || '';
    removedPhotoIds = [];

    const existingPhotos = await Store.getPhotosByIds(pin.photoIds || []);
    draftPhotos = existingPhotos.map((ph) => ({ ...ph, isNew: false }));

    el.formHeading.textContent = 'Edit Pin';
    el.formSaveBtn.textContent = 'Update Pin';
    el.formDeleteBtn.hidden = false;
    el.formCoords.textContent = Geo.formatCoords(pin.lng, pin.lat);
    el.formGeoStatus.textContent = pin.country || 'Saved spot';

    el.inputTitle.value = pin.title;
    el.inputDate.value = pin.date || Geo.todayDateInput();
    el.inputTime.value = pin.time || '';
    el.inputBlurb.value = pin.blurb || '';
    setFormColor(pin.color || '#d94f30');
    renderDraftPhotoPreviews();

    el.pinViewPanel.hidden = true;
    el.pinForm.hidden = false;
    el.pinSheet.hidden = false;
    updateSpinButtonUI();
    setTimeout(() => el.inputTitle.focus(), 80);
  }

  async function saveComposerForm(e) {
    e.preventDefault();
    if (!draftCoords) return;

    const title = el.inputTitle.value.trim() || Geo.formatCoords(draftCoords.lng, draftCoords.lat);
    const date = el.inputDate.value || Geo.todayDateInput();
    const time = el.inputTime.value || '';
    const blurb = el.inputBlurb.value.trim();

    // Save newly attached photos to IndexedDB
    const photoIds = [];
    for (const ph of draftPhotos) {
      if (ph.isNew) {
        await Store.putPhoto({
          id: ph.id,
          name: ph.name,
          full: ph.full,
          thumb: ph.thumb,
          createdAt: ph.createdAt,
        });
      }
      photoIds.push(ph.id);
    }
    if (removedPhotoIds.length) {
      await Store.deletePhotosByIds(removedPhotoIds);
      removedPhotoIds = [];
    }

    const thumbUrl = draftPhotos.length ? (draftPhotos[0].thumb || '') : '';
    let savedId = editingPinId;

    if (editingPinId) {
      pins = pins.map((p) =>
        p.id === editingPinId
          ? {
              ...p,
              title,
              country: draftCountry || p.country,
              date,
              time,
              blurb,
              color: draftColor,
              photoIds,
              thumbUrl,
            }
          : p
      );
      showToast(`Updated ${title}`);
    } else {
      savedId = Store.uid('pin');
      pins.push({
        id: savedId,
        title,
        country: draftCountry,
        lat: draftCoords.lat,
        lng: draftCoords.lng,
        date,
        time,
        blurb,
        color: draftColor,
        photoIds,
        thumbUrl,
        createdAt: Date.now(),
      });
      showToast(`Pinned ${title}`);
    }

    Store.savePins(pins);
    removeDraftMarker();
    editingPinId = null;
    draftCoords = null;
    activePinId = savedId;

    syncAllUI();
    await openPinView(savedId, { fly: false });
  }

  /* ========================================================================
     Pin View Sheet & Photo Lightbox
     ======================================================================== */

  async function openPinView(pinId, { fly = true, zoom = null } = {}) {
    const sorted = getSortedPins();
    const idx = sorted.findIndex((p) => p.id === pinId);
    if (idx < 0) return;

    const pin = sorted[idx];
    activePinId = pin.id;
    removeDraftMarker();

    const pad = (n) => String(n).padStart(2, '0');
    el.viewStopDot.style.background = pin.color || '#d94f30';
    el.viewStopNum.textContent = `Stop ${pad(idx + 1)} of ${pad(sorted.length)}`;
    el.viewTitle.textContent = pin.title;

    const metaParts = [];
    if (pin.date) metaParts.push(Geo.formatDateTime(pin.date, pin.time));
    el.viewMeta.textContent = metaParts.join(' · ');
    el.viewCoords.textContent = Geo.formatCoords(pin.lng, pin.lat);

    if (pin.blurb) {
      el.viewBlurb.textContent = pin.blurb;
      el.viewBlurb.classList.remove('empty');
    } else {
      el.viewBlurb.textContent = 'No note added yet — click Edit to write a little blurb about this place.';
      el.viewBlurb.classList.add('empty');
    }

    // Distance from previous stop along the connecting line
    if (idx > 0) {
      const prev = sorted[idx - 1];
      const legKm = Geo.haversineKm(prev, pin);
      el.viewLeg.hidden = false;
      el.viewLeg.innerHTML = `
        <span>Connected from <strong>${escapeHtml(prev.title)}</strong></span>
        <span class="view-leg-dist">+${Geo.formatDistance(legKm, prefs.units)}</span>
      `;
    } else if (sorted.length > 1) {
      el.viewLeg.hidden = false;
      el.viewLeg.innerHTML = `<span>Starting point of your ${sorted.length}-stop route</span><span class="view-leg-dist">Start</span>`;
    } else {
      el.viewLeg.hidden = true;
    }

    el.viewPrevBtn.disabled = idx <= 0;
    el.viewNextBtn.disabled = idx >= sorted.length - 1;

    // Load photos asynchronously from IndexedDB
    el.viewGallery.innerHTML = '';
    el.viewGallery.hidden = true;
    const photos = await Store.getPhotosByIds(pin.photoIds || []);
    if (activePinId === pin.id && photos.length > 0) {
      el.viewGallery.className =
        'view-gallery ' +
        (photos.length === 1 ? 'count-1' : photos.length === 2 ? 'count-2' : 'count-many');
      photos.forEach((ph, pIdx) => {
        const shot = document.createElement('button');
        shot.type = 'button';
        shot.className = 'gallery-shot';
        shot.setAttribute('aria-label', `Open photo ${pIdx + 1} of ${photos.length}`);
        const img = document.createElement('img');
        img.src = ph.full || ph.thumb;
        img.alt = `${pin.title} — photo ${pIdx + 1}`;
        shot.appendChild(img);
        shot.addEventListener('click', () => openLightbox(photos, pIdx, pin.title));
        el.viewGallery.appendChild(shot);
      });
      el.viewGallery.hidden = false;
    }

    el.pinForm.hidden = true;
    el.pinViewPanel.hidden = false;
    el.pinSheet.hidden = false;

    syncActivePinHighlights(sorted);
    updateBottomControls(sorted);

    if (fly && map) {
      const targetZ = zoom != null ? zoom : Math.max(map.getZoom(), 6.8);
      flyToCoords(pin.lng, pin.lat, Math.min(13.5, targetZ), 1300);
    }
  }

  function syncActivePinHighlights(sorted) {
    for (const [id, marker] of markers.entries()) {
      const isAct = id === activePinId;
      const wrap = marker.getElement();
      wrap.classList.toggle('is-active', isAct);
      const btn = wrap.querySelector('.atlas-pin');
      if (btn) btn.classList.toggle('active', isAct);
    }
    el.journeyList.querySelectorAll('.journey-row-wrap').forEach((row) => {
      row.classList.toggle('active', row.dataset.pinId === activePinId);
    });
  }

  function closePinSheet() {
    el.pinSheet.hidden = true;
    el.pinForm.hidden = true;
    el.pinViewPanel.hidden = true;
    removeDraftMarker();
    editingPinId = null;
    draftCoords = null;
    removedPhotoIds = [];
    updateBottomControls();
    updateSpinButtonUI();
  }

  async function commitPendingUndo() {
    if (!pendingUndo) return;
    const old = pendingUndo;
    pendingUndo = null;
    clearTimeout(old.timer);
    if (old.pin.photoIds && old.pin.photoIds.length) {
      await Store.deletePhotosByIds(old.pin.photoIds);
    }
  }

  async function deletePinById(pinId) {
    const pin = getPinById(pinId);
    if (!pin) return;
    await commitPendingUndo();

    const photos = await Store.getPhotosByIds(pin.photoIds || []);
    const label = pin.title;

    pins = pins.filter((p) => p.id !== pin.id);
    Store.savePins(pins);

    if (activePinId === pin.id || editingPinId === pin.id) {
      activePinId = null;
      closePinSheet();
    }
    syncAllUI();

    const timer = setTimeout(() => {
      commitPendingUndo();
    }, 6200);
    pendingUndo = { pin, photos, timer };
    showToast(`Removed ${label}`, { undoable: true, duration: 6000 });
  }

  async function undoLastDelete() {
    if (!pendingUndo) return;
    const { pin, photos, timer } = pendingUndo;
    pendingUndo = null;
    clearTimeout(timer);

    for (const ph of photos || []) {
      await Store.putPhoto(ph);
    }
    if (!getPinById(pin.id)) {
      pins.push(pin);
      Store.savePins(pins);
    }
    activePinId = pin.id;
    syncAllUI();
    await openPinView(pin.id, { fly: false });
    showToast(`Restored ${pin.title}`);
  }

  function deleteActivePin() {
    if (activePinId) return deletePinById(activePinId);
  }

  function openLightbox(photos, index, title) {
    lightboxPhotos = photos;
    lightboxIdx = index;
    renderLightbox(title);
    el.lightbox.hidden = false;
  }

  function renderLightbox(title = '') {
    const ph = lightboxPhotos[lightboxIdx];
    if (!ph) return;
    el.lightboxImg.src = ph.full || ph.thumb;
    el.lightboxImg.alt = title || ph.name || '';
    el.lightboxCaption.textContent =
      lightboxPhotos.length > 1
        ? `${title ? `${title} · ` : ''}${lightboxIdx + 1} / ${lightboxPhotos.length}`
        : title;
    el.lightboxPrevBtn.hidden = lightboxPhotos.length <= 1;
    el.lightboxNextBtn.hidden = lightboxPhotos.length <= 1;
  }

  function closeLightbox() {
    el.lightbox.hidden = true;
    el.lightboxImg.src = '';
  }

  /* ========================================================================
     Animated Route Trace & Framing
     ======================================================================== */

  function stopRouteTrace() {
    isTracing = false;
    if (traceAbort) {
      traceAbort.cancelled = true;
      traceAbort = null;
    }
    updateBottomControls();
    updateSpinButtonUI();
  }

  async function startRouteTrace() {
    const sorted = getSortedPins();
    if (sorted.length < 2) return;
    if (isTracing) {
      stopRouteTrace();
      return;
    }

    if (dropArmed) setDropArmed(false);
    isTracing = true;
    const token = { cancelled: false };
    traceAbort = token;
    updateBottomControls(sorted);

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    for (let i = 0; i < sorted.length; i++) {
      if (token.cancelled) break;
      const pin = sorted[i];
      await openPinView(pin.id, { fly: false });
      if (token.cancelled) break;
      flyToCoords(pin.lng, pin.lat, 5.4, i === 0 ? 1400 : 1850);
      await wait(i === 0 ? 2200 : 2800);
    }

    if (!token.cancelled) {
      isTracing = false;
      traceAbort = null;
      updateBottomControls(sorted);
    }
  }

  function frameFullRoute() {
    const sorted = getSortedPins();
    if (!map || !sorted.length) return;
    if (sorted.length === 1) {
      flyToCoords(sorted[0].lng, sorted[0].lat, 8, 1200);
      return;
    }
    // Check longitude span — if global (>140°), pull back to spinning Earth overview!
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const p of sorted) {
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
    }
    if (maxLng - minLng > 130) {
      const midLat = (minLat + maxLat) / 2;
      const midLng = sorted[Math.floor(sorted.length / 2)].lng;
      map.flyTo({ center: [midLng, midLat * 0.7], zoom: INITIAL_ZOOM + 0.15, duration: 1400 });
      return;
    }
    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      { padding: { top: 96, bottom: 96, left: 96, right: 96 }, maxZoom: 11, duration: 1300 }
    );
  }

  /* ========================================================================
     Search (Towns, Cities, Countries via Photon)
     ======================================================================== */

  let searchDebounce = null;

  function renderSearchDropdown(items, loading = false) {
    el.searchDropdown.innerHTML = '';
    if (loading) {
      el.searchDropdown.innerHTML = '<div class="search-empty">Searching Earth…</div>';
      el.searchDropdown.hidden = false;
      return;
    }
    if (!items.length) {
      el.searchDropdown.innerHTML = '<div class="search-empty">No towns or places found</div>';
      el.searchDropdown.hidden = false;
      return;
    }
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-item' + (idx === searchActiveIdx ? ' active' : '');
      btn.setAttribute('role', 'option');
      const t = document.createElement('span');
      t.className = 'search-item-title';
      t.textContent = item.name;
      btn.appendChild(t);
      if (item.subtitle) {
        const s = document.createElement('span');
        s.className = 'search-item-sub';
        s.textContent = item.subtitle;
        btn.appendChild(s);
      }
      btn.addEventListener('click', () => selectSearchResult(item));
      el.searchDropdown.appendChild(btn);
    });
    el.searchDropdown.hidden = false;
  }

  function selectSearchResult(item) {
    el.searchDropdown.hidden = true;
    el.searchInput.value = item.name;
    el.searchClearBtn.hidden = false;
    el.searchKbd.hidden = true;
    el.searchInput.blur();

    if (isTracing) stopRouteTrace();
    clearSearchPreview();

    searchedPlace = item;
    if (map) {
      const dot = document.createElement('div');
      dot.className = 'atlas-draft-pin';
      dot.style.setProperty('--pin-color', '#111111');
      searchPreviewMarker = new maplibregl.Marker({ element: dot, anchor: 'center', opacityWhenCovered: '0' })
        .setLngLat([item.lng, item.lat])
        .addTo(map);
      flyToCoords(item.lng, item.lat, item.zoom || 12, 1450);
    }

    el.searchPinName.textContent = item.shortTitle || item.title;
    updateBottomControls();
  }

  /* ========================================================================
     Sample Route & Backup Export/Import
     ======================================================================== */

  function loadSampleRoute() {
    closeMenus();
    const baseTime = Date.now();
    const added = SAMPLE_ROUTE.map((s, i) => ({
      id: Store.uid('pin'),
      ...s,
      photoIds: [],
      thumbUrl: '',
      createdAt: baseTime + i,
    }));
    pins = [...pins, ...added];
    Store.savePins(pins);
    activePinId = added[0].id;
    syncAllUI();
    frameFullRoute();
    showToast('Loaded 4-stop sample journey');
  }

  async function clearAllPins() {
    closeMenus();
    if (!pins.length) return;
    if (!window.confirm(`Remove all ${pins.length} pins and their locally stored photos?`)) return;
    await Store.clearAllPhotos();
    pins = [];
    Store.savePins(pins);
    activePinId = null;
    closePinSheet();
    syncAllUI();
    showToast('Cleared all pins');
  }

  async function handleExportBackup() {
    closeMenus();
    const data = await Store.exportBackup(pins, prefs);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atlas-journey-${Geo.todayDateInput()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${pins.length} ${pins.length === 1 ? 'pin' : 'pins'}`);
  }

  async function handleImportFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = await Store.importBackup(parsed);
      pins = imported;
      activePinId = pins.length ? getSortedPins()[0].id : null;
      closePinSheet();
      syncAllUI();
      frameFullRoute();
      showToast(`Imported ${pins.length} ${pins.length === 1 ? 'pin' : 'pins'}`);
    } catch (_) {
      showToast('Could not read that backup file');
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     Event Listeners
     ======================================================================== */

  function bindEvents() {
    // Brand reset -> fly back to peaceful spinning globe
    el.brandResetBtn.addEventListener('click', () => {
      if (isTracing) stopRouteTrace();
      clearSearchPreview();
      closePinSheet();
      toggleJourneyDrawer(false);
      if (map) {
        map.flyTo({ center: INITIAL_CENTER, zoom: INITIAL_ZOOM, pitch: 0, bearing: 0, duration: 1200 });
      }
    });

    el.journeyToggleBtn.addEventListener('click', () => toggleJourneyDrawer());
    el.drawerCloseBtn.addEventListener('click', () => toggleJourneyDrawer(false));
    el.drawerAddBtn.addEventListener('click', () => {
      toggleJourneyDrawer(false);
      setDropArmed(true);
    });
    el.drawerFitBtn.addEventListener('click', () => frameFullRoute());
    el.drawerPlayBtn.addEventListener('click', () => {
      if (window.innerWidth <= 820) toggleJourneyDrawer(false);
      startRouteTrace();
    });

    // Drop Pin button
    el.dropPinBtn.addEventListener('click', () => setDropArmed(!dropArmed));
    el.armedCancelBtn.addEventListener('click', () => setDropArmed(false));

    // Search-pin quick banner
    el.searchPinConfirmBtn.addEventListener('click', () => {
      if (!searchedPlace) return;
      const p = searchedPlace;
      clearSearchPreview();
      openComposerAt(p.lng, p.lat, {
        title: p.shortTitle || p.title,
        country: p.country || '',
        zoom: p.zoom || 12,
      });
    });
    el.searchPinDismissBtn.addEventListener('click', clearSearchPreview);

    // Basemap Style toggle
    el.styleToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.dataset.style === prefs.style) return;
      applyBasemapStyle(btn.dataset.style);
    });

    // Spin toggle
    el.spinToggleBtn.addEventListener('click', () => {
      prefs.autoSpin = !prefs.autoSpin;
      Store.savePrefs(prefs);
      if (prefs.autoSpin && map && map.getZoom() > 2.95) {
        map.flyTo({ zoom: INITIAL_ZOOM, pitch: 0, bearing: 0, duration: 1000 });
      }
      updateSpinButtonUI();
    });

    // Overflow Menu
    el.moreMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = el.moreMenu.hidden;
      el.moreMenu.hidden = !willOpen;
      el.moreMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    el.menuLineToggle.addEventListener('click', () => {
      prefs.showLine = !prefs.showLine;
      Store.savePrefs(prefs);
      syncAllUI();
    });

    el.menuUnitsToggle.addEventListener('click', () => {
      prefs.units = prefs.units === 'mi' ? 'km' : 'mi';
      Store.savePrefs(prefs);
      syncAllUI();
      if (activePinId && !el.pinViewPanel.hidden) {
        openPinView(activePinId, { fly: false });
      }
    });

    el.menuExportBtn.addEventListener('click', handleExportBackup);
    el.menuImportBtn.addEventListener('click', () => {
      closeMenus();
      el.importFileInput.value = '';
      el.importFileInput.click();
    });
    el.importFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handleImportFile(e.target.files[0]);
    });
    el.menuSampleBtn.addEventListener('click', loadSampleRoute);
    el.menuClearBtn.addEventListener('click', clearAllPins);

    // Search input
    el.searchInput.addEventListener('input', () => {
      const q = el.searchInput.value.trim();
      el.searchClearBtn.hidden = !q;
      el.searchKbd.hidden = Boolean(q);
      clearTimeout(searchDebounce);
      if (q.length < 2) {
        el.searchDropdown.hidden = true;
        searchResults = [];
        return;
      }
      searchDebounce = setTimeout(async () => {
        if (searchAbort) searchAbort.abort();
        searchAbort = new AbortController();
        searchActiveIdx = -1;
        renderSearchDropdown([], true);
        try {
          searchResults = await Geo.searchPlaces(q, searchAbort.signal);
          renderSearchDropdown(searchResults, false);
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          el.searchDropdown.innerHTML = '<div class="search-empty">Search unavailable offline</div>';
          el.searchDropdown.hidden = false;
        }
      }, 240);
    });

    el.searchInput.addEventListener('keydown', (e) => {
      if (el.searchDropdown.hidden || !searchResults.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        searchActiveIdx = (searchActiveIdx + 1) % searchResults.length;
        renderSearchDropdown(searchResults, false);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        searchActiveIdx = (searchActiveIdx - 1 + searchResults.length) % searchResults.length;
        renderSearchDropdown(searchResults, false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectSearchResult(searchResults[Math.max(0, searchActiveIdx)]);
      } else if (e.key === 'Escape') {
        el.searchDropdown.hidden = true;
      }
    });

    el.searchClearBtn.addEventListener('click', () => {
      el.searchInput.value = '';
      el.searchClearBtn.hidden = true;
      el.searchKbd.hidden = false;
      el.searchDropdown.hidden = true;
      clearSearchPreview();
      el.searchInput.focus();
    });

    // Pin View actions
    el.viewCloseBtn.addEventListener('click', closePinSheet);
    el.viewEditBtn.addEventListener('click', () => {
      if (activePinId) openEditPin(activePinId);
    });
    el.viewZoomBtn.addEventListener('click', () => {
      const pin = getPinById(activePinId);
      if (pin) flyToCoords(pin.lng, pin.lat, 13.4, 1250);
    });
    el.viewDeleteBtn.addEventListener('click', deleteActivePin);

    const stepPin = (delta) => {
      const sorted = getSortedPins();
      if (!sorted.length) return;
      let idx = sorted.findIndex((p) => p.id === activePinId);
      if (idx < 0) idx = 0;
      const nextIdx = (idx + delta + sorted.length) % sorted.length;
      openPinView(sorted[nextIdx].id, { fly: true });
    };

    el.viewPrevBtn.addEventListener('click', () => stepPin(-1));
    el.viewNextBtn.addEventListener('click', () => stepPin(1));

    // Bottom Route Navigator
    el.routePrevBtn.addEventListener('click', () => stepPin(-1));
    el.routeNextBtn.addEventListener('click', () => stepPin(1));
    el.routeCurrentBtn.addEventListener('click', () => {
      const sorted = getSortedPins();
      if (!sorted.length) return;
      const targetId = activePinId && getPinById(activePinId) ? activePinId : sorted[sorted.length - 1].id;
      openPinView(targetId, { fly: true });
    });
    el.routeTraceBtn.addEventListener('click', startRouteTrace);

    // Composer Form
    el.pinForm.addEventListener('submit', saveComposerForm);
    el.formCloseBtn.addEventListener('click', closePinSheet);
    el.formDeleteBtn.addEventListener('click', () => {
      if (editingPinId) deletePinById(editingPinId);
    });
    el.formCancelBtn.addEventListener('click', () => {
      if (editingPinId) {
        openPinView(editingPinId, { fly: false });
      } else {
        closePinSheet();
      }
    });

    el.toastUndoBtn.addEventListener('click', undoLastDelete);

    el.colorSwatches.addEventListener('click', (e) => {
      const sw = e.target.closest('.swatch');
      if (!sw) return;
      setFormColor(sw.dataset.color);
    });

    // Photo Dropzone (click, keyboard & drag-drop)
    el.photoDropzone.addEventListener('click', () => el.inputPhotos.click());
    el.photoDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.inputPhotos.click();
      }
    });
    el.inputPhotos.addEventListener('change', (e) => {
      const picked = Array.from(e.target.files || []);
      el.inputPhotos.value = '';
      handlePhotoFiles(picked);
    });
    el.photoDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.photoDropzone.classList.add('dragover');
    });
    el.photoDropzone.addEventListener('dragleave', () => {
      el.photoDropzone.classList.remove('dragover');
    });
    el.photoDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      el.photoDropzone.classList.remove('dragover');
      handlePhotoFiles(e.dataTransfer.files);
    });

    // Zoom controls bottom-right
    el.zoomInBtn.addEventListener('click', () => map && map.zoomIn({ duration: 300 }));
    el.zoomOutBtn.addEventListener('click', () => map && map.zoomOut({ duration: 300 }));
    el.zoomResetBtn.addEventListener('click', () => {
      if (isTracing) stopRouteTrace();
      if (map) {
        map.flyTo({ center: [map.getCenter().lng, 20], zoom: INITIAL_ZOOM, pitch: 0, bearing: 0, duration: 900 });
      }
    });

    // Lightbox controls
    el.lightboxCloseBtn.addEventListener('click', closeLightbox);
    el.lightbox.addEventListener('click', (e) => {
      if (e.target === el.lightbox) closeLightbox();
    });
    el.lightboxPrevBtn.addEventListener('click', () => {
      lightboxIdx = (lightboxIdx - 1 + lightboxPhotos.length) % lightboxPhotos.length;
      renderLightbox();
    });
    el.lightboxNextBtn.addEventListener('click', () => {
      lightboxIdx = (lightboxIdx + 1) % lightboxPhotos.length;
      renderLightbox();
    });

    // Global clicks & keyboard shortcuts
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-wrap')) {
        el.moreMenu.hidden = true;
        el.moreMenuBtn.setAttribute('aria-expanded', 'false');
      }
      if (!e.target.closest('#search-wrap')) {
        el.searchDropdown.hidden = true;
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!el.lightbox.hidden) {
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft' && lightboxPhotos.length > 1) {
          lightboxIdx = (lightboxIdx - 1 + lightboxPhotos.length) % lightboxPhotos.length;
          renderLightbox();
        } else if (e.key === 'ArrowRight' && lightboxPhotos.length > 1) {
          lightboxIdx = (lightboxIdx + 1) % lightboxPhotos.length;
          renderLightbox();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (dropArmed) setDropArmed(false);
        else if (isTracing) stopRouteTrace();
        else if (!el.pinSheet.hidden) closePinSheet();
        else if (!el.journeyDrawer.hidden) toggleJourneyDrawer(false);
        closeMenus();
        return;
      }
      const inField = ['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName);
      if (e.key === '/' && !inField) {
        e.preventDefault();
        el.searchInput.focus();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !inField && activePinId && !el.pinViewPanel.hidden) {
        e.preventDefault();
        deletePinById(activePinId);
      }
    });
  }

  // Expose clean debug/test bridge
  window.__atlas = {
    isReady: () => mapReady,
    getMap: () => map,
    getPins: () => getSortedPins(),
    getPrefs: () => ({ ...prefs }),
    openComposerAt: (lng, lat, prefill) => openComposerAt(lng, lat, prefill),
    openPinView: (id, opts) => openPinView(id, opts),
    setStyle: (s) => applyBasemapStyle(s),
    loadSampleRoute,
    getRouteFeatureCount: () => {
      const sorted = getSortedPins();
      return Geo.buildRouteGeoJSON(sorted).features.length;
    },
  };

  // Boot
  updateStyleButtons();
  bindEvents();
  initMap();
})();
