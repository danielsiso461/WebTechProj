// Connecting must never silently switch authenticated users to demo accounts.
export const localMongoUri = 'mongodb://127.0.0.1:27017/swbot';

export async function connectStorage({ uri = localMongoUri, database } = {}) {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 10 });
  try {
    await client.connect();
    const db = client.db(database || undefined);
    await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await db.collection('sessions').createIndex({ username: 1 });
    return { db, close: () => client.close() };
  } catch (error) {
    await client.close();
    throw error;
  }
}
