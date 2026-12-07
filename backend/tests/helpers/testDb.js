import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// A REAL MongoDB server that lives in memory, only while the tests run.
// Why not Atlas? Tests must be fast, work offline, and never touch real data.
// Why not a fake/mock? We want to test real queries (findOneAndUpdate, $in, atomicity).
//
// The first run downloads a mongod binary (~100 MB) into a cache folder, so it is slow ONCE.

let mongod;

export async function startTestDB() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}

// Wipe every collection so each test starts from an empty database.
// Tests that depend on leftovers from other tests are "flaky": they pass or fail by order.
export async function clearTestDB() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

export async function stopTestDB() {
  await mongoose.disconnect();
  await mongod?.stop();
}
