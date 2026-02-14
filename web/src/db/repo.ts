import { db, generateId, initializeDatabase } from './client'
import type { Project, Config, Run, Check, Page, Finding, Metric } from './schema'

export { db, generateId, initializeDatabase }

export async function createProject(name: string, rootPath: string): Promise<Project> {
  const id = generateId()
  const now = new Date().toISOString()
  await db.execute({
    sql: 'INSERT INTO projects (id, name, root_path, created_at) VALUES (?, ?, ?, ?)',
    args: [id, name, rootPath, now],
  })
  return { id, name, root_path: rootPath, created_at: now }
}

export async function listProjects(): Promise<Project[]> {
  const result = await db.execute('SELECT * FROM projects ORDER BY created_at DESC')
  return result.rows as Project[]
}

export async function getProject(id: string): Promise<Project | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM projects WHERE id = ?',
    args: [id],
  })
  return (result.rows[0] as Project) || null
}

export async function createConfig(
  projectId: string,
  configJson: string,
  version: number
): Promise<Config> {
  const id = generateId()
  const now = new Date().toISOString()
  await db.execute({
    sql: 'INSERT INTO configs (id, project_id, version, config_json, created_at, is_active) VALUES (?, ?, ?, ?, ?, 0)',
    args: [id, projectId, version, configJson, now],
  })
  return { id, project_id: projectId, version, config_json: configJson, created_at: now, is_active: false }
}

export async function listConfigs(projectId: string): Promise<Config[]> {
  const result = await db.execute({
    sql: 'SELECT * FROM configs WHERE project_id = ? ORDER BY version DESC',
    args: [projectId],
  })
  return result.rows.map(row => ({
    ...row,
    is_active: Boolean(row.is_active),
  })) as Config[]
}

export async function getActiveConfig(projectId: string): Promise<Config | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM configs WHERE project_id = ? AND is_active = 1 LIMIT 1',
    args: [projectId],
  })
  if (result.rows.length === 0) return null
  return { ...result.rows[0], is_active: true } as Config
}

export async function activateConfig(projectId: string, configId: string): Promise<void> {
  await db.batch([
    {
      sql: 'UPDATE configs SET is_active = 0 WHERE project_id = ?',
      args: [projectId],
    },
    {
      sql: 'UPDATE configs SET is_active = 1 WHERE id = ?',
      args: [configId],
    },
  ])
}

export async function createRun(
  projectId: string,
  configId: string | null
): Promise<Run> {
  const id = generateId()
  const now = new Date().toISOString()
  await db.execute({
    sql: 'INSERT INTO runs (id, project_id, config_id, status, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [id, projectId, configId, 'queued', now],
  })
  return {
    id,
    project_id: projectId,
    config_id: configId,
    status: 'queued',
    started_at: null,
    finished_at: null,
    summary_json: null,
    error_message: null,
    created_at: now,
  }
}

export async function updateRunStatus(
  runId: string,
  status: Run['status'],
  summary?: string,
  error?: string
): Promise<void> {
  const now = new Date().toISOString()
  const updates: string[] = ['status = ?']
  const args: (string | null)[] = [status]

  if (status === 'running' ) {
    updates.push('started_at = ?')
    args.push(now)
  }

  if (status === 'success' || status === 'failed') {
    updates.push('finished_at = ?')
    args.push(now)
    if (summary) {
      updates.push('summary_json = ?')
      args.push(summary)
    }
    if (error) {
      updates.push('error_message = ?')
      args.push(error)
    }
  }

  args.push(runId)
  await db.execute({
    sql: `UPDATE runs SET ${updates.join(', ')} WHERE id = ?`,
    args,
  })
}

export async function getRun(id: string): Promise<Run | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM runs WHERE id = ?',
    args: [id],
  })
  return (result.rows[0] as Run) || null
}

export async function listRuns(projectId: string, limit = 50): Promise<Run[]> {
  const result = await db.execute({
    sql: 'SELECT * FROM runs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    args: [projectId, limit],
  })
  return result.rows as Run[]
}

export async function createCheck(
  projectId: string,
  name: string,
  version?: string,
  configRef?: string
): Promise<Check> {
  const id = generateId()
  const now = new Date().toISOString()
  await db.execute({
    sql: 'INSERT INTO checks (id, project_id, name, version, config_ref, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [id, projectId, name, version || null, configRef || null, now],
  })
  return {
    id,
    project_id: projectId,
    name,
    version: version || null,
    config_ref: configRef || null,
    created_at: now,
  }
}

export async function getCheckByProjectAndName(projectId: string, name: string): Promise<Check | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM checks WHERE project_id = ? AND name = ? LIMIT 1',
    args: [projectId, name],
  })
  return (result.rows[0] as Check) || null
}

export async function listChecks(projectId: string): Promise<Check[]> {
  const result = await db.execute({
    sql: 'SELECT * FROM checks WHERE project_id = ? ORDER BY name',
    args: [projectId],
  })
  return result.rows as Check[]
}

export async function upsertPage(
  projectId: string,
  path: string,
  title?: string,
  lastSeenRunId?: string
): Promise<Page> {
  const existing = await db.execute({
    sql: 'SELECT * FROM pages WHERE project_id = ? AND path = ?',
    args: [projectId, path],
  })

  if (existing.rows.length > 0) {
    const page = existing.rows[0] as Page
    if (lastSeenRunId) {
      await db.execute({
        sql: 'UPDATE pages SET last_seen_run_id = ?, title = ? WHERE id = ?',
        args: [lastSeenRunId, title || null, page.id],
      })
      page.last_seen_run_id = lastSeenRunId
      page.title = title || null
    }
    return page
  }

  const id = generateId()
  const now = new Date().toISOString()
  await db.execute({
    sql: 'INSERT INTO pages (id, project_id, path, title, last_seen_run_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [id, projectId, path, title || null, lastSeenRunId || null, now],
  })
  return {
    id,
    project_id: projectId,
    path,
    title: title || null,
    last_seen_run_id: lastSeenRunId || null,
    created_at: now,
  }
}

export async function getPage(projectId: string, path: string): Promise<Page | null> {
  const result = await db.execute({
    sql: 'SELECT * FROM pages WHERE project_id = ? AND path = ?',
    args: [projectId, path],
  })
  return (result.rows[0] as Page) || null
}

export async function listPages(projectId: string): Promise<Page[]> {
  const result = await db.execute({
    sql: 'SELECT * FROM pages WHERE project_id = ? ORDER BY path',
    args: [projectId],
  })
  return result.rows as Page[]
}

export async function insertFindings(findings: Omit<Finding, 'id' | 'created_at'>[]): Promise<void> {
  const now = new Date().toISOString()
  for (const finding of findings) {
    const id = generateId()
    await db.execute({
      sql: `INSERT INTO findings (id, run_id, page_id, check_id, rule, severity, message, line, column, context, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        finding.run_id,
        finding.page_id,
        finding.check_id,
        finding.rule,
        finding.severity,
        finding.message,
        finding.line,
        finding.column,
        finding.context,
        now,
      ],
    })
  }
}

export async function getFindingsByRun(runId: string): Promise<Finding[]> {
  const result = await db.execute({
    sql: `SELECT f.*, p.path as page_path, c.name as check_name
          FROM findings f
          JOIN pages p ON f.page_id = p.id
          JOIN checks c ON f.check_id = c.id
          WHERE f.run_id = ?
          ORDER BY f.severity, p.path, f.line`,
    args: [runId],
  })
  return result.rows as Finding[]
}

export async function getFindingsByPage(pageId: string, runId?: string): Promise<Finding[]> {
  let sql = `SELECT f.*, c.name as check_name
               FROM findings f
               JOIN checks c ON f.check_id = c.id
               WHERE f.page_id = ?`
  const args: string[] = [pageId]

  if (runId) {
    sql += ' AND f.run_id = ?'
    args.push(runId)
  }

  sql += ' ORDER BY f.run_id DESC, f.severity, f.line'

  const result = await db.execute({ sql, args })
  return result.rows as Finding[]
}

export async function insertMetrics(metrics: Omit<Metric, 'id' | 'created_at'>[]): Promise<void> {
  const now = new Date().toISOString()
  for (const metric of metrics) {
    const id = generateId()
    await db.execute({
      sql: 'INSERT INTO metrics (id, run_id, metric_type, dimension_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      args: [id, metric.run_id, metric.metric_type, metric.dimension_id || null, metric.payload_json, now],
    })
  }
}

export async function getMetricsOverview(projectId: string): Promise<{ totals: any; trend: any[] }> {
  const runs = await db.execute({
    sql: `SELECT id, summary_json, finished_at FROM runs
          WHERE project_id = ? AND status = 'success' AND summary_json IS NOT NULL
          ORDER BY finished_at DESC LIMIT 30`,
    args: [projectId],
  })

  const totals = { issues: 0, errors: 0, warnings: 0, info: 0 }
  const trend: any[] = []

  for (const run of runs.rows) {
    const summary = JSON.parse((run as any).summary_json || '{}')
    totals.issues += summary.totalFindings || 0
    totals.errors += summary.errors || 0
    totals.warnings += summary.warnings || 0
    totals.info += summary.info || 0
    trend.push({
      runId: run.id,
      finishedAt: (run as any).finished_at,
      ...summary,
    })
  }

  return { totals, trend }
}

export async function getMetricsPerCheck(projectId: string): Promise<any[]> {
  const result = await db.execute({
    sql: `SELECT c.name as check_name, COUNT(f.id) as issue_count,
             SUM(CASE WHEN f.severity = 'error' THEN 1 ELSE 0 END) as error_count,
             SUM(CASE WHEN f.severity = 'warning' THEN 1 ELSE 0 END) as warning_count,
             SUM(CASE WHEN f.severity = 'info' THEN 1 ELSE 0 END) as info_count
          FROM checks c
          LEFT JOIN findings f ON f.check_id = c.id
          WHERE c.project_id = ?
          GROUP BY c.id, c.name
          ORDER BY issue_count DESC`,
    args: [projectId],
  })
  return result.rows.map(row => ({
    check: (row as any).check_name,
    issues: (row as any).issue_count || 0,
    errors: (row as any).error_count || 0,
    warnings: (row as any).warning_count || 0,
    info: (row as any).info_count || 0,
  }))
}

export async function getMetricsPerPage(projectId: string, limit = 20): Promise<any[]> {
  const result = await db.execute({
    sql: `SELECT p.id as page_id, p.path, p.title, COUNT(f.id) as issue_count
          FROM pages p
          LEFT JOIN findings f ON f.page_id = p.id
          WHERE p.project_id = ?
          GROUP BY p.id
          HAVING issue_count > 0
          ORDER BY issue_count DESC
          LIMIT ?`,
    args: [projectId, limit],
  })
  return result.rows.map(row => ({
    pageId: (row as any).page_id,
    path: (row as any).path,
    title: (row as any).title,
    issues: (row as any).issue_count,
  }))
}
