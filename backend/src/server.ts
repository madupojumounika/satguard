import mongoose from 'mongoose';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { FileUserStore, MongoUserStore, type IUserStore } from './models/User.js';

async function startServer() {
  let userStore: IUserStore;

  if (env.mongodbUri) {
    await mongoose.connect(env.mongodbUri);
    userStore = new MongoUserStore();
    console.log('[SatGuard Backend] Connected to MongoDB.');
  } else {
    userStore = new FileUserStore();
    console.log(
      '[SatGuard Backend] Using local file user store (.data/users.json). Set MONGODB_URI in backend/.env for MongoDB.'
    );
  }

  const app = createApp(userStore);
  app.listen(env.port, () => {
    console.log(`[SatGuard Backend] Listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[SatGuard Backend] Failed to start:', err);
  process.exit(1);
});
