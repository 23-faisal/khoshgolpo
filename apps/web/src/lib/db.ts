import mongoose from "mongoose";
import { User } from "@khoshgolpo/shared/server";

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const globalForMongoose = globalThis as typeof globalThis & {
  mongooseCache?: MongooseCache;
};

const cache: MongooseCache = globalForMongoose.mongooseCache ?? {
  conn: null,
  promise: null,
};

globalForMongoose.mongooseCache = cache;

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. Copy apps/web/.env.example to apps/web/.env.local.");
  }

  if (!cache.promise) {
    cache.promise = mongoose.connect(uri);
  }

  try {
    cache.conn = await cache.promise;
    await dropLegacyGuestTtlIndex();
    return cache.conn;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}

// Phase 1 created a TTL index that deleted guests before their data could be cascaded.
async function dropLegacyGuestTtlIndex(): Promise<void> {
  try {
    await User.collection.dropIndex("guest_ttl");
  } catch {
    // The index was already removed or never existed.
  }
}

export function resetDBConnectionCache(): void {
  cache.conn = null;
  cache.promise = null;
}
