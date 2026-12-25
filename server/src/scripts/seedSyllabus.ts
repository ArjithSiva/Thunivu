import mongoose from 'mongoose';
import { SEEDED_PROMPTS, SEEDED_SUBJECTS } from '@thunivu/shared';
import { env } from '../config/env.js';
import { PromptModel, SubjectModel } from '../models/syllabus.js';

async function seedSyllabus() {
  if (!env.MONGODB_URI) {
    console.log('MONGODB_URI is not set. Skipping database seed (in-memory mock store is used).');
    return;
  }

  await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGO_DB_NAME });

  for (const subject of SEEDED_SUBJECTS) {
    await SubjectModel.updateOne(
      { code: subject.code },
      { $set: subject },
      { upsert: true },
    );
  }

  for (const prompt of SEEDED_PROMPTS) {
    await PromptModel.updateOne(
      { id: prompt.id },
      { $set: prompt },
      { upsert: true },
    );
  }

  console.log(
    `Seeded ${SEEDED_SUBJECTS.length} subjects and ${SEEDED_PROMPTS.length} prompts into "${env.MONGO_DB_NAME}".`,
  );
  await mongoose.disconnect();
}

seedSyllabus().catch((error) => {
  console.error('Seed failed:', error instanceof Error ? error.message : 'Unknown error');
  process.exit(1);
});
