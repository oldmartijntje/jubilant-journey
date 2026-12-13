// mongosh --quiet --file load.js
// Loads the Allotment Gnomes' Association's records into MongoDB and builds the indexes.
// Only ever run in CI (the gnome-minutes workflow), inside the official mongo:7 container,
// with this folder copied in at $GNOMES_DIR (default /gnomes). There is no MongoDB in the museum.
const fs = require('fs');
const path = require('path');
const DIR = process.env.GNOMES_DIR || '/gnomes';
const COLLECTIONS = ['gnomes', 'meeting', 'attendance', 'speeches', 'movements', 'motions', 'minutes'];

const gdb = db.getSiblingDB('gnome_minutes');
gdb.dropDatabase();

for (const name of COLLECTIONS) {
  const docs = JSON.parse(fs.readFileSync(path.join(DIR, 'fixtures', name + '.json'), 'utf8'));
  const result = gdb.getCollection(name).insertMany(docs);
  const n = Object.keys(result.insertedIds).length;
  if (n !== docs.length) throw new Error(name + ': inserted ' + n + ' of ' + docs.length);
  print('  filed ' + String(n).padStart(2) + ' document(s) in ' + name);
}

// The indexes. One attendance record per gnome; one gnome per name.
gdb.attendance.createIndex({ gnome: 1 }, { unique: true, name: 'one_record_per_gnome' });
gdb.gnomes.createIndex({ name: 1 }, { unique: true, name: 'one_gnome_per_name' });
gdb.speeches.createIndex({ gnome: 1, item: 1 }, { name: 'who_spoke_when' });
gdb.movements.createIndex({ to: 1 }, { name: 'where_they_went' });
gdb.motions.createIndex({ proposer: 1 }, { name: 'who_proposed_it' });

// The unique index is not decoration: a second record for Nettle (present, this time) must be refused.
let refused = false;
try {
  gdb.attendance.insertOne({ _id: 99, gnome: 'nettle', status: 'present', laps_of_the_pond: 0 });
} catch (e) {
  // mongosh reports a duplicate key as code 11000 (on the error, or on its first write error).
  const code = e.code ?? (e.writeErrors && e.writeErrors[0] && e.writeErrors[0].code);
  if (code !== 11000 && !/E11000/.test(String(e.message))) throw e;
  refused = true;
}
if (!refused) {
  print('PROBLEM: the attendance index let Nettle in twice');
  quit(1);
}
print('  a second attendance record for Nettle Briarfoot was refused (E11000), as it should be');

// The query planner uses the index to find who went to the refreshment table.
const plan = gdb.movements.find({ to: 'the refreshment table' }).explain('queryPlanner');
const stage = JSON.stringify(plan.queryPlanner.winningPlan);
if (!stage.includes('where_they_went')) {
  print('PROBLEM: the refreshment table query did not use its index: ' + stage);
  quit(1);
}
print('  the way to the refreshment table is indexed (where_they_went)');
print('The records are filed.');
