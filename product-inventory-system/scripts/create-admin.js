const fs = require('fs');
const path = require('path');
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function promptQuestion(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function main() {
  loadDotEnv();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Error: DATABASE_URL is not set. Set it in .env or environment variables.');
    process.exit(1);
  }

  let username = (process.env.ADMIN_USERNAME || '').trim();
  let password = process.env.ADMIN_PASSWORD || '';
  let fullName = (process.env.ADMIN_FULL_NAME || '').trim();

  if (!username || !password || !fullName) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!username) username = (await promptQuestion(rl, 'Admin username [admin]: ')).trim() || 'admin';
      if (!fullName) fullName = (await promptQuestion(rl, 'Admin full name [Raza Ahmad]: ')).trim() || 'Raza Ahmad';
      if (!password) password = await promptQuestion(rl, 'Admin password (min 8 chars): ');
    } finally {
      rl.close();
    }
  }

  if (!/^[A-Za-z0-9_.-]{3,80}$/.test(username)) {
    console.error('Error: Username must be 3-80 characters (letters, numbers, _, ., -).');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('Error: Password must be at least 8 characters long.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);
  const isLocal =
    databaseUrl.includes('localhost') ||
    databaseUrl.includes('127.0.0.1') ||
    databaseUrl.includes('sslmode=disable');

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (username)
       DO UPDATE SET password_hash = EXCLUDED.password_hash, full_name = EXCLUDED.full_name`,
      [username, hash, fullName]
    );
    console.log(`Admin account '${username}' created/updated successfully.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Failed to create admin account:', err.message);
  process.exit(1);
});
