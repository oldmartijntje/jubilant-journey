/* His Mothship's Customs House: the rulebook.
 * Plain functions with no DOM and no devices, so Node can examine them too.
 * Loaded as a classic script (so the page still opens by file://); in Node, require() it.
 *
 * Privacy, by construction: declareUsb() and declareBluetooth() copy only the fields the
 * Officer is allowed to see. A serial number is reduced to "has one: yes/no" and never copied;
 * a Bluetooth device id is never copied at all. Coordinates are used once, then rounded. */
(function (root) {
  'use strict';

  const hex4 = n => '0x' + (Number(n) & 0xffff).toString(16).padStart(4, '0');
  const hex2 = n => '0x' + (Number(n) & 0xff).toString(16).padStart(2, '0');

  // USB class codes, per usb.org, with the Officer's commentary.
  const USB_CLASSES = {
    0x00: 'Declared per interface',
    0x01: 'Audio',
    0x02: 'Communications (CDC)',
    0x03: 'Human Interface Device',
    0x05: 'Physical',
    0x06: 'Still Imaging',
    0x07: 'Printer',
    0x08: 'Mass Storage',
    0x09: 'Hub',
    0x0a: 'CDC Data',
    0x0b: 'Smart Card',
    0x0d: 'Content Security',
    0x0e: 'Video',
    0x0f: 'Personal Healthcare',
    0x10: 'Audio/Video',
    0x11: 'Billboard',
    0x12: 'USB Type-C Bridge',
    0xdc: 'Diagnostic',
    0xe0: 'Wireless Controller',
    0xef: 'Miscellaneous',
    0xfe: 'Application Specific',
    0xff: 'Vendor Specific',
  };
  // The classes WebUSB itself will not let a page claim (Chromium's protected list).
  const PROTECTED = new Set([0x01, 0x03, 0x08, 0x0b, 0x0e, 0x10, 0xe0]);

  const className = c => USB_CLASSES[c] ?? 'Unknown to the Ministry';

  /** Copy a USBDevice's papers into a plain object. Reads descriptors only; opens nothing. */
  function declareUsb(d) {
    return {
      vendorId: d.vendorId, productId: d.productId,
      manufacturerName: d.manufacturerName || null,
      productName: d.productName || null,
      hasSerial: !!d.serialNumber,                      // the number itself is never copied
      usbVersion: `${d.usbVersionMajor ?? '?'}.${d.usbVersionMinor ?? '?'}`,
      deviceVersion: `${d.deviceVersionMajor ?? '?'}.${d.deviceVersionMinor ?? '?'}`,
      deviceClass: d.deviceClass ?? 0, deviceSubclass: d.deviceSubclass ?? 0, deviceProtocol: d.deviceProtocol ?? 0,
      configurations: [...(d.configurations ?? [])].map(c => ({
        value: c.configurationValue, name: c.configurationName || null,
        interfaces: [...(c.interfaces ?? [])].map(i => ({
          number: i.interfaceNumber,
          alternates: [...(i.alternates ?? [])].map(a => ({
            setting: a.alternateSetting ?? 0,
            cls: a.interfaceClass, subclass: a.interfaceSubclass, protocol: a.interfaceProtocol,
            name: a.interfaceName || null,
            endpoints: [...(a.endpoints ?? [])].map(e => ({number: e.endpointNumber, direction: e.direction, type: e.type, packetSize: e.packetSize})),
          })),
        })),
      })),
    };
  }

  const allAlternates = p => p.configurations.flatMap(c => c.interfaces.flatMap(i => i.alternates));

  /** The Officer's verdict on a declared USB gadget: {kind, stamp, reason}. */
  function judgeUsb(p) {
    const alts = allAlternates(p);
    const classes = [p.deviceClass, ...alts.map(a => a.cls)].filter(c => c !== 0);
    const hid = alts.filter(a => a.cls === 0x03);
    if (hid.some(a => a.protocol === 1) || /keyboard/i.test(p.productName ?? ''))
      return {kind: 'refused', stamp: 'Refused', reason: "Protected class: His Mothship's keyboards are off limits."};
    if (hid.some(a => a.protocol === 2) || /\bmouse\b/i.test(p.productName ?? ''))
      return {kind: 'refused', stamp: 'Refused', reason: 'Protected class: a mouse. The palace cat has been informed.'};
    const prot = classes.find(c => PROTECTED.has(c));
    if (prot !== undefined)
      return {kind: 'refused', stamp: 'Refused', reason: `Protected class: ${className(prot)}. The browser itself keeps these behind the velvet rope.`};
    const endpoints = alts.reduce((n, a) => n + a.endpoints.length, 0);
    if (p.configurations.length === 0 || endpoints === 0)
      return {kind: 'quarantined', stamp: 'Quarantined', reason: 'Suspiciously small: it declares no endpoints whatsoever. What is it hiding, and where?'};
    if (!p.productName && !p.manufacturerName)
      return {kind: 'quarantined', stamp: 'Quarantined', reason: 'Unsigned papers: neither a maker nor a name. Most irregular.'};
    if (p.vendorId === 0x1209)
      return {kind: 'admitted', stamp: 'Admitted', reason: 'Open-source papers (pid.codes). Admitted with a small cheer.'};
    if (classes.includes(0xff))
      return {kind: 'admitted', stamp: 'Admitted', reason: 'Vendor-specific papers, written in a language only the vendor speaks. Admitted under observation.'};
    return {kind: 'admitted', stamp: 'Admitted', reason: 'Papers in order. Welcome to the palace; please wipe your pins.'};
  }

  /** Copy a BluetoothDevice's papers. Only the name; the opaque id is deliberately left behind. */
  function declareBluetooth(d) {
    const name = typeof d?.name === 'string' ? d.name.trim() : '';
    return {name: name || null};
  }

  function judgeBluetooth({name}) {
    if (!name) return {kind: 'quarantined', stamp: 'Quarantined', reason: 'Refuses to give its name. The Officer has seen this before.'};
    if (/goose|gerald|honk/i.test(name)) return {kind: 'refused', stamp: 'Refused', reason: 'Geese are handled by a separate Ministry. Please queue there, and stop honking.'};
    if (/keyboard|keys\b|mouse|mice/i.test(name)) return {kind: 'refused', stamp: 'Refused', reason: "Protected class: His Mothship's keyboards (and mice) are off limits."};
    if (/lamp|light|bulb|lantern/i.test(name)) return {kind: 'admitted', stamp: 'Admitted', reason: 'A fellow luminary! Admitted with full honours. God save the lamp.'};
    if (/head ?phones?|buds|airpods|speaker|soundbar/i.test(name)) return {kind: 'admitted', stamp: 'Admitted', reason: 'Admitted on condition of silence. The museum is muted.'};
    if (name.length > 24) return {kind: 'quarantined', stamp: 'Quarantined', reason: 'A name of more than 24 letters. Pompous. (The Officer would know.)'};
    return {kind: 'admitted', stamp: 'Admitted', reason: 'Name declared, nothing to declare. Admitted.'};
  }

  /* --------------------------------------------------------------- the Royal Cartographer */
  // By royal decree the Porch Light hangs over the Prime Meridian at Greenwich, so that
  // every distance in the realm is measured from it. (It does not. It is a decree.)
  const PORCH_LIGHT = {lat: 51.4769, lon: -0.0005};
  const KM_PER_LEAGUE = 5.556;        // the nautical league: three nautical miles
  const MOTH_KMH = 1.6;               // a dignified moth's cruising pace, unhurried

  const rad = d => d * Math.PI / 180;
  function haversineKm(a, b) {
    const R = 6371.0088;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function bearingDeg(from, to) {
    const y = Math.sin(rad(to.lon - from.lon)) * Math.cos(rad(to.lat));
    const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(rad(to.lon - from.lon));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const compass = deg => POINTS[Math.round(deg / 22.5) % 16];

  /** Whole degrees only: enough to name a region, not a street. */
  function coarse(lat, lon) {
    const la = Math.round(lat), lo = Math.round(lon);
    return `about ${Math.abs(la)}°${la < 0 ? 'S' : 'N'}, ${Math.abs(lo)}°${lo < 0 ? 'W' : 'E'}`;
  }
  const grand = n => Math.round(n).toLocaleString('en-GB');

  /** Everything the Cartographer says, from one pair of coordinates. Nothing is kept. */
  function cartographerReport(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      return {ok: false, text: 'The Cartographer cannot read these papers: the ink has run off the edge of the world.'};
    const here = {lat, lon};
    const km = haversineKm(here, PORCH_LIGHT);
    // The Porch Light's bearing *as seen from the visitor*: which way to fly home.
    const heading = compass(bearingDeg(here, PORCH_LIGHT));
    const leagues = km / KM_PER_LEAGUE;
    const days = km / MOTH_KMH / 24;
    const issued = coarse(lat, lon);
    let quip;
    if (km < 1) quip = 'You are practically standing under it. Mind your wings.';
    else if (km < 50) quip = 'Close enough to see it flicker. The Cartographer is jealous.';
    else if (km > 19000) quip = 'You are nearly on the far side of the world from it, which takes real dedication.';
    else quip = `At a dignified moth's pace you would arrive in ${grand(Math.max(1, days))} day${Math.round(days) === 1 ? '' : 's'}, by which time it will surely be curfew.`;
    const distance = km < 1 ? 'less than a league' : `${grand(Math.max(1, leagues))} league${Math.round(leagues) === 1 ? '' : 's'}`;
    return {ok: true, issued, leagues: Math.round(leagues), heading,
            text: `Papers issued ${issued}. You are ${distance} from the Porch Light; fly ${heading} to reach it. ${quip}`};
  }

  const api = {hex2, hex4, USB_CLASSES, PROTECTED, className, declareUsb, judgeUsb, declareBluetooth, judgeBluetooth,
               PORCH_LIGHT, KM_PER_LEAGUE, haversineKm, bearingDeg, compass, coarse, cartographerReport};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Customs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
