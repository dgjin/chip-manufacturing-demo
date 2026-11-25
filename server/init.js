import { closeDatabase, initializeDatabase } from './db.js';

await initializeDatabase();
console.log(`Database ${process.env.DB_NAME || 'zhixu_learning'} is ready.`);
await closeDatabase();
