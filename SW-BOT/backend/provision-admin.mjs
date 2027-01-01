import { connectStorage } from './mongo-store.mjs';
import { normalizeUsername } from './accounts.mjs';

// Local operator command only. Never accept a database URI, password or role via argv.
const username = normalizeUsername(process.argv[2]);
if (!username || process.argv.length !== 3) {
  console.error('Usage: node backend/provision-admin.mjs <registered-username>');
  process.exitCode = 1;
} else {
  let storage;
  try {
    storage = await connectStorage({ database: process.env.SWBOT_MONGODB_DATABASE });
    const result = await storage.db.collection('accounts').updateOne(
      { _id: username, role: 'student' },
      { $set: { role: 'admin' } },
    );
    if (!result.modifiedCount) throw new Error('No matching student');
    // The server also checks that the session role still matches the account.
    await storage.db.collection('sessions').deleteMany({ username });
    console.log('Local administrator provisioned. Sign in again.');
  } catch {
    console.error('Cannot promote account. Check local MongoDB and the registered username.');
    process.exitCode = 1;
  } finally {
    await storage?.close();
  }
}
