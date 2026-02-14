import { createClient, type Config as LibSqlConfig } from '@libsql/client'
import { randomUUID } from 'crypto'

const config: LibSqlConfig = {
  url: process.env.TURSO_DATABASE_URL || 'file:marvin.db',
  authToken: process.env.TURSO_AUTH_TOKEN,
}

export const db = createClient(config)

export async function initializeDatabase() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      root_path TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS configs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      config_json TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      is_active INTEGER DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      config_id TEXT,
      status TEXT NOT NULL DEFAULT 'queued',
      started_at TEXT,
      finished_at TEXT,
      summary_json TEXT,
      error_message TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (config_id) REFERENCES configs(id)
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS checks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      version TEXT,
      config_ref TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      path TEXT NOT NULL,
      title TEXT,
      last_seen_run_id TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (last_seen_run_id) REFERENCES runs(id),
      UNIQUE(project_id, path)
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      page_id TEXT NOT NULL,
      check_id TEXT NOT NULL,
      rule TEXT NOT NULL,
      severity TEXT NOT NULL,
      message TEXT NOT NULL,
      line INTEGER,
      column INTEGER,
      context TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (run_id) REFERENCES runs(id),
      FOREIGN KEY (page_id) REFERENCES pages(id),
      FOREIGN KEY (check_id) REFERENCES checks(id)
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS metrics (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      metric_type TEXT NOT NULL,
      dimension_id TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (run_id) REFERENCES runs(id)
    )
  `)

  await db.execute(`CREATE INDEX IF NOT EXISTS idx_runs_project ON runs(project_id)`)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_runs_status ON runs(status)`)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_pages_project ON pages(project_id)`)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_findings_run ON findings(run_id)`)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_findings_page ON findings(page_id)`)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_findings_check ON findings(check_id)`)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_metrics_run ON metrics(run_id)`)

  console.log('Database initialized successfully')
}

export function generateId(): string {
  return randomUUID()
}
