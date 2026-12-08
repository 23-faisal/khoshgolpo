import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

import { connectDB, resetDBConnectionCache } from "@/lib/db";

let mongod: MongoMemoryServer | null = null;

export async function startTestDB(): Promise<void> {
  process.env.MONGOMS_VERSION ??= "8.2.6";
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri("khoshgolpo_test");

  resetDBConnectionCache();
  await connectDB();
}

export async function stopTestDB(): Promise<void> {
  await mongoose.disconnect();
  resetDBConnectionCache();

  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

export async function clearTestDB(): Promise<void> {
  if (!mongoose.connection.db) return;

  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}
