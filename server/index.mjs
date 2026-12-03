import { createDatabase } from './db.mjs';
import { createApp } from './app.mjs';

const PORT = Number(process.env.PORT) || 4000;
const db = createDatabase();
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`SkillForge AI backend listening on http://localhost:${PORT}`);
});
