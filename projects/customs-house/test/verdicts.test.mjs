#!/usr/bin/env node
// The Rulebook Examination: the Customs Officer's verdicts as plain functions. No browser, no devices.
//   node projects/customs-house/test/verdicts.test.mjs
import {createRequire} from 'node:module';
const C = createRequire(import.meta.url)('../customs.js');

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  STAMPED' : '  SMUDGED'} ${name}${detail ? `  (${detail})` : ''}`);
};

// A fake USBDevice, shaped like the real one, built from a compact spec.
const ep = (n, direction = 'in', type = 'bulk') => ({endpointNumber: n, direction, type, packetSize: 64});
const usb = ({vendorId = 0x1234, productId = 0x5678, manufacturerName = 'Acme', productName = 'Widget', serialNumber = 'SECRET-123',
              deviceClass = 0, interfaces = [[0xff, 0, 0, [ep(1), ep(2, 'out')]]], configs = 1} = {}) => ({
  vendorId, productId, manufacturerName, productName, serialNumber, deviceClass, deviceSubclass: 0, deviceProtocol: 0,
  usbVersionMajor: 2, usbVersionMinor: 0, deviceVersionMajor: 1, deviceVersionMinor: 2,
  configurations: Array.from({length: configs}, (_, k) => ({configurationValue: k + 1, configurationName: '',
    interfaces: interfaces.map(([cls, sub, proto, endpoints], i) => ({interfaceNumber: i,
      alternates: [{alternateSetting: 0, interfaceClass: cls, interfaceSubclass: sub, interfaceProtocol: proto, interfaceName: '', endpoints}]}))})),
});
const judge = spec => C.judgeUsb(C.declareUsb(usb(spec)));

console.log('\nThe Rulebook Examination\n\nI. Papers and their declaration');
check('hex4 pads vendor ids', C.hex4(0x46d) === '0x046d' && C.hex4(0x1209) === '0x1209');
check('hex2 pads class codes', C.hex2(3) === '0x03' && C.hex2(0xff) === '0xff');
const papers = C.declareUsb(usb());
check('the serial number is never copied, only its existence', papers.hasSerial === true && !JSON.stringify(papers).includes('SECRET'));
check('no serial means hasSerial is false', C.declareUsb(usb({serialNumber: ''})).hasSerial === false);
check('versions are declared', papers.usbVersion === '2.0' && papers.deviceVersion === '1.2');
check('configurations and interfaces are copied', papers.configurations.length === 1 && papers.configurations[0].interfaces[0].alternates[0].endpoints.length === 2);
check('class names are known', C.className(0x08) === 'Mass Storage' && C.className(0x42) === 'Unknown to the Ministry');
check('a Bluetooth id is never copied', JSON.stringify(C.declareBluetooth({id: 'opaque-token', name: 'Lamp'})) === '{"name":"Lamp"}');

console.log('\nII. USB verdicts');
const kb = judge({productName: 'Board', interfaces: [[0x03, 1, 1, [ep(1, 'in', 'interrupt')]]]});
check('a boot keyboard is refused, keyboards off limits', kb.kind === 'refused' && /keyboards are off limits/.test(kb.reason), kb.reason);
check('so is anything calling itself a keyboard', judge({productName: 'Clicky Keyboard'}).kind === 'refused');
const mouse = judge({interfaces: [[0x03, 1, 2, [ep(1, 'in', 'interrupt')]]]});
check('a mouse is refused, and the cat informed', mouse.kind === 'refused' && /cat/.test(mouse.reason));
const stick = judge({interfaces: [[0x08, 6, 0x50, [ep(1), ep(2, 'out')]]]});
check('mass storage is a protected class', stick.kind === 'refused' && /Mass Storage/.test(stick.reason), stick.reason);
check('a device-level protected class is refused too', judge({deviceClass: 0x0e}).kind === 'refused');
const tiny = judge({interfaces: [[0xff, 0, 0, []]]});
check('no endpoints: quarantined, suspiciously small', tiny.kind === 'quarantined' && /Suspiciously small/.test(tiny.reason));
check('no configurations at all: also suspiciously small', judge({configs: 0}).kind === 'quarantined');
check('no maker and no name: unsigned papers', /Unsigned/.test(judge({manufacturerName: '', productName: ''}).reason));
check('pid.codes open hardware gets a cheer', /cheer/.test(judge({vendorId: 0x1209}).reason));
check('vendor-specific is admitted under observation', /observation/.test(judge().reason) && judge().kind === 'admitted');
const cdc = judge({interfaces: [[0x02, 2, 1, [ep(3, 'in', 'interrupt')]], [0x0a, 0, 0, [ep(1), ep(2, 'out')]]]});
check('an ordinary serial adapter is simply admitted', cdc.kind === 'admitted' && /in order/.test(cdc.reason));
check('protection outranks smallness (keyboard with no endpoints)', judge({interfaces: [[0x03, 1, 1, []]]}).kind === 'refused');

console.log('\nIII. Bluetooth verdicts');
const bt = name => C.judgeBluetooth(C.declareBluetooth({name}));
check('no name: quarantined', bt(undefined).kind === 'quarantined' && bt('   ').kind === 'quarantined');
check('Gerald is sent to the Goose Ministry', bt("Gerald's Honker").kind === 'refused' && /Ministry/.test(bt('Gerald').reason));
check('a Bluetooth keyboard is refused', bt('MX Keys').kind === 'refused');
check('a lamp is admitted with honours', /God save the lamp/.test(bt('Hallway Bulb').reason));
check('headphones admitted on condition of silence', /silence/.test(bt('Galaxy Buds2').reason));
check('pompous names are quarantined', bt('The Most Honourable Toaster Of Kent and Surrey').kind === 'quarantined');
check('a plain name is admitted', bt('Thermometer').kind === 'admitted');

console.log('\nIV. The Royal Cartographer');
const nyc = C.haversineKm({lat: 40.7128, lon: -74.006}, C.PORCH_LIGHT);
check('Greenwich to New York is about 5,570 km', Math.abs(nyc - 5570) < 20, `${nyc.toFixed(0)} km`);
check('compass points wrap correctly', C.compass(0) === 'N' && C.compass(359) === 'N' && C.compass(90) === 'E' && C.compass(202.5) === 'SSW');
check('from New York, the Porch Light lies to the NE', C.compass(C.bearingDeg({lat: 40.7128, lon: -74.006}, C.PORCH_LIGHT)) === 'NE');
check('coordinates are rounded to whole degrees', C.coarse(52.3731, 4.8922) === 'about 52°N, 5°E' && C.coarse(-33.86, 151.21) === 'about 34°S, 151°E');
const r = C.cartographerReport(40.7128, -74.006);
check('the report gives leagues from the Porch Light', r.ok && r.leagues === Math.round(nyc / 5.556) && /1,00\d leagues from the Porch Light/.test(r.text), r.text);
check('and never prints precise coordinates', !/40\.7|74\.0/.test(r.text));
check('under the Porch Light: mind your wings', /Mind your wings/.test(C.cartographerReport(51.4769, -0.0005).text));
check('the antipodes earn praise for dedication', /dedication/.test(C.cartographerReport(-51.4769, 179.9995).text));
check('nonsense coordinates are declined', C.cartographerReport(91, 0).ok === false && C.cartographerReport(NaN, 0).ok === false);

console.log(`\n${pass} stamped, ${fail} smudged. ${fail ? 'The Officer requires fresh ink.' : 'The rulebook is in order.'}`);
process.exit(fail ? 1 : 0);
