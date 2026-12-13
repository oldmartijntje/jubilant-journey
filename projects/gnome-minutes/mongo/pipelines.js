// mongosh --quiet --file pipelines.js
// Runs every aggregation pipeline in pipelines/ against the gnome_minutes database (filed by load.js)
// and compares each result with expected/<name>.json. Field order is MongoDB's business, so both sides
// are compared with their keys sorted; the order of the documents themselves must match exactly.
// Exits 1 on any difference. CI only (the gnome-minutes workflow).
const fs = require('fs');
const path = require('path');
const DIR = process.env.GNOMES_DIR || '/gnomes';
const gdb = db.getSiblingDB('gnome_minutes');

function readJSON(...parts) {
  return JSON.parse(fs.readFileSync(path.join(DIR, ...parts), 'utf8'));
}

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortKeys(v[k]);
    return out;
  }
  return v;
}

// Plain JSON (relaxed Extended JSON turns Int32, Int64 and Double into ordinary numbers).
function plain(docs) {
  return JSON.parse(EJSON.stringify(docs, { relaxed: true }));
}

const index = readJSON('pipelines', 'index.json');
let differences = 0;
for (const [name, collection] of Object.entries(index)) {
  const pipeline = readJSON('pipelines', name + '.json');
  const got = plain(gdb.getCollection(collection).aggregate(pipeline).toArray());
  const want = readJSON('expected', name + '.json');
  const same = JSON.stringify(sortKeys(got)) === JSON.stringify(sortKeys(want));
  print('== ' + name + ' (' + collection + ', ' + pipeline.length + ' stages): ' + (same ? 'agrees with expected' : 'DIFFERS'));
  print(JSON.stringify(got, null, 2));
  if (!same) {
    differences += 1;
    print('-- expected/' + name + '.json says:');
    print(JSON.stringify(want, null, 2));
  }
}

if (differences) {
  print(differences + ' pipeline(s) differ. The Secretary is not satisfied.');
  quit(1);
}
print('All ' + Object.keys(index).length + ' pipelines agree with expected/. The meeting was perfectly still.');
