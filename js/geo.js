/* ==========================================================================
   js/geo.js — Geodesic Great-Circle Math, Formatting & Photon Geocoding
   ========================================================================== */

window.AtlasGeo = (() => {
  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;
  const EARTH_RADIUS_KM = 6371.0088;

  function toVec3(lng, lat) {
    const lam = lng * DEG;
    const phi = lat * DEG;
    const cp = Math.cos(phi);
    return [cp * Math.cos(lam), cp * Math.sin(lam), Math.sin(phi)];
  }

  function fromVec3(x, y, z) {
    const lat = Math.asin(Math.max(-1, Math.min(1, z))) * RAD;
    const lng = Math.atan2(y, x) * RAD;
    return [lng, lat];
  }

  /**
   * Haversine great-circle distance in kilometers.
   */
  function haversineKm(a, b) {
    const dLat = (b.lat - a.lat) * DEG;
    const dLng = (b.lng - a.lng) * DEG;
    const la1 = a.lat * DEG;
    const la2 = b.lat * DEG;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  function formatDistance(km, units = 'mi') {
    if (!Number.isFinite(km) || km < 0.05) return units === 'mi' ? '0 mi' : '0 km';
    const val = units === 'mi' ? km * 0.621371 : km;
    const unitLabel = units === 'mi' ? 'mi' : 'km';
    if (val < 10) return `${val.toFixed(1)} ${unitLabel}`;
    return `${Math.round(val).toLocaleString('en-US')} ${unitLabel}`;
  }

  function formatCoords(lng, lat) {
    const ns = lat >= 0 ? 'N' : 'S';
    const ew = lng >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lng).toFixed(4)}° ${ew}`;
  }

  /**
   * Generate smooth great-circle (SLERP) coordinate segments between two points,
   * cleanly split across the antimeridian (±180°) so trans-Pacific lines wrap
   * naturally around the 3D globe without horizontal clipping artifacts.
   */
  function greatCircleSegments(a, b) {
    const v1 = toVec3(a.lng, a.lat);
    const v2 = toVec3(b.lng, b.lat);
    const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
    const omega = Math.acos(dot);

    if (omega < 1e-5) {
      return [[[a.lng, a.lat], [b.lng, b.lat]]];
    }

    const sinOmega = Math.sin(omega);
    const steps = Math.max(24, Math.min(96, Math.ceil(omega * 48)));
    const pts = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w1 = Math.sin((1 - t) * omega) / sinOmega;
      const w2 = Math.sin(t * omega) / sinOmega;
      const x = w1 * v1[0] + w2 * v2[0];
      const y = w1 * v1[1] + w2 * v2[1];
      const z = w1 * v1[2] + w2 * v2[2];
      const len = Math.hypot(x, y, z) || 1;
      pts.push(fromVec3(x / len, y / len, z / len));
    }

    // Split cleanly across ±180° antimeridian crossings
    const segments = [];
    let current = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const diff = curr[0] - prev[0];
      if (Math.abs(diff) > 180) {
        const edgePrev = prev[0] >= 0 ? 180 : -180;
        const edgeCurr = -edgePrev;
        const span = diff > 0 ? (360 - diff) : (360 + diff);
        const frac = span > 0 ? Math.abs(edgePrev - prev[0]) / span : 0.5;
        const midLat = prev[1] + (curr[1] - prev[1]) * frac;
        current.push([edgePrev, midLat]);
        segments.push(current);
        current = [[edgeCurr, midLat], curr];
      } else {
        current.push(curr);
      }
    }
    if (current.length > 1) segments.push(current);
    return segments;
  }

  /**
   * Build GeoJSON FeatureCollection for all sequential great-circle route legs.
   */
  function buildRouteGeoJSON(sortedPins) {
    const features = [];
    for (let i = 0; i < sortedPins.length - 1; i++) {
      const from = sortedPins[i];
      const to = sortedPins[i + 1];
      const segs = greatCircleSegments(from, to);
      const km = haversineKm(from, to);
      for (const coords of segs) {
        features.push({
          type: 'Feature',
          properties: {
            legIndex: i,
            fromId: from.id,
            toId: to.id,
            km,
          },
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
        });
      }
    }
    return { type: 'FeatureCollection', features };
  }

  function totalRouteKm(sortedPins) {
    let sum = 0;
    for (let i = 0; i < sortedPins.length - 1; i++) {
      sum += haversineKm(sortedPins[i], sortedPins[i + 1]);
    }
    return sum;
  }

  function zoomHintForFeature(props) {
    const t = String(props.type || props.osm_value || '').toLowerCase();
    if (t === 'country') return 4.6;
    if (t === 'state' || t === 'region' || t === 'province') return 6.2;
    if (t === 'county') return 8.8;
    if (t === 'city') return 10.6;
    if (t === 'town' || t === 'district' || t === 'borough') return 12.2;
    if (t === 'village' || t === 'hamlet' || t === 'suburb' || t === 'locality') return 13.4;
    return 12.6;
  }

  function buildPlaceLabel(props) {
    const primary =
      props.city ||
      props.town ||
      props.village ||
      props.hamlet ||
      props.municipality ||
      props.locality ||
      props.name ||
      props.county ||
      props.state ||
      props.country ||
      '';
    const state = props.state && props.state !== primary ? props.state : '';
    const country = props.country && props.country !== primary ? props.country : '';

    // Include state for large countries like US/CA/AU/BR when town/city is shown
    const useState = state && ['US', 'CA', 'AU', 'BR', 'IN'].includes(String(props.countrycode || '').toUpperCase());
    const parts = [primary];
    if (useState) parts.push(state);
    if (country) parts.push(country);
    const title = parts.filter(Boolean).join(', ');

    const subParts = [props.district, state && !useState ? state : '', country]
      .filter((x) => x && x !== primary && x !== title);
    return {
      title: title || 'Pinned Place',
      shortName: primary || country || 'Pinned Place',
      subtitle: subParts.join(', '),
      country: country || primary || '',
    };
  }

  /**
   * Forward place search (towns, cities, landmarks, countries) via Photon OSM.
   */
  async function searchPlaces(query, signal) {
    const q = String(query || '').trim();
    if (q.length < 2) return [];
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=en&limit=7`;
    const resp = await fetch(url, { signal });
    if (!resp.ok) throw new Error(`Search failed (${resp.status})`);
    const data = await resp.json();
    const seen = new Set();
    const results = [];

    for (const f of data.features || []) {
      const coords = f.geometry && f.geometry.coordinates;
      if (!coords || coords.length < 2) continue;
      const props = f.properties || {};
      const name = props.name || props.city || props.country || '';
      if (!name) continue;
      const metaParts = [];
      if (props.city && props.city !== name) metaParts.push(props.city);
      if (props.state && props.state !== name && props.state !== props.city) metaParts.push(props.state);
      if (props.country && props.country !== name) metaParts.push(props.country);

      const subtitle = metaParts.join(', ');
      const dedupeKey = `${name.toLowerCase()}|${subtitle.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const labelInfo = buildPlaceLabel(props);
      results.push({
        name,
        title: subtitle ? `${name}, ${subtitle}` : name,
        shortTitle: labelInfo.title,
        subtitle,
        country: props.country || (props.type === 'country' ? name : ''),
        lng: Number(coords[0]),
        lat: Number(coords[1]),
        zoom: zoomHintForFeature(props),
      });
      if (results.length >= 6) break;
    }
    return results;
  }

  /**
   * Reverse geocode a clicked point on Earth into a human-friendly town/city name.
   */
  async function reverseGeocode(lng, lat, signal) {
    try {
      const url = `https://photon.komoot.io/reverse?lon=${encodeURIComponent(lng.toFixed(5))}&lat=${encodeURIComponent(lat.toFixed(5))}&lang=en`;
      const resp = await fetch(url, { signal });
      if (!resp.ok) return null;
      const data = await resp.json();
      const f = (data.features || [])[0];
      if (!f || !f.properties) return null;
      return buildPlaceLabel(f.properties);
    } catch (_) {
      return null;
    }
  }

  /**
   * Chronological comparator for pins (date + time, then createdAt fallback).
   */
  function sortPinsChronologically(pins) {
    return [...pins].sort((a, b) => {
      const ka = `${a.date || '9999-99-99'}T${a.time || '00:00'}`;
      const kb = `${b.date || '9999-99-99'}T${b.time || '00:00'}`;
      if (ka !== kb) return ka < kb ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  function formatDateTime(dateStr, timeStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const dateFmt = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    if (!timeStr) return dateFmt;
    const [hh, mm] = timeStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return dateFmt;
    const t = new Date(2000, 0, 1, hh, mm);
    const timeFmt = t.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${dateFmt} · ${timeFmt}`;
  }

  function todayDateInput() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function nowTimeInput() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  return {
    haversineKm,
    formatDistance,
    formatCoords,
    greatCircleSegments,
    buildRouteGeoJSON,
    totalRouteKm,
    searchPlaces,
    reverseGeocode,
    sortPinsChronologically,
    formatDateTime,
    todayDateInput,
    nowTimeInput,
  };
})();
