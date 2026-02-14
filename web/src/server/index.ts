import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import { cors } from 'hono/cors'
import * as repo from '../db/repo'
import { initializeDatabase } from '../db/client'
import { runChecks, checkDependencies } from '../runner'
import type { ProjectConfig, RunSummary } from '../db/schema'

const app = new Hono()

app.use('*', cors())

app.use('/static/*', serveStatic({ root: './dist/client' }))
app.use('*', serveStatic({ path: './dist/client/index.html' }))

app.get('/api/health', (c) => {
  return c.json({ status: 'ok' })
})

app.get('/api/system/deps', async (c) => {
  const deps = await checkDependencies()
  return c.json(deps)
})

app.get('/api/projects', async (c) => {
  const projects = await repo.listProjects()
  return c.json(projects)
})

app.post('/api/projects', async (c) => {
  const body = await c.req.json()
  const { name, rootPath } = body

  if (!name || !rootPath) {
    return c.json({ error: 'name and rootPath are required' }, 400)
  }

  const project = await repo.createProject(name, rootPath)

  const defaultConfig: ProjectConfig = {
    checks: {
      vale: { enabled: true },
      markdownlint: { enabled: true },
    },
    retention: { maxRuns: 100 },
  }
  await repo.createConfig(project.id, JSON.stringify(defaultConfig), 1)
  await repo.activateConfig(project.id, (await repo.listConfigs(project.id))[0].id)

  return c.json(project, 201)
})

app.get('/api/projects/:id', async (c) => {
  const id = c.req.param('id')
  const project = await repo.getProject(id)
  if (!project) {
    return c.json({ error: 'Project not found' }, 404)
  }
  return c.json(project)
})

app.get('/api/projects/:id/configs', async (c) => {
  const projectId = c.req.param('id')
  const configs = await repo.listConfigs(projectId)
  return c.json(configs)
})

app.post('/api/projects/:id/configs', async (c) => {
  const projectId = c.req.param('id')
  const body = await c.req.json()
  const { configJson } = body

  const configs = await repo.listConfigs(projectId)
  const version = configs.length > 0 ? Math.max(...configs.map(c => c.version)) + 1 : 1

  const config = await repo.createConfig(projectId, configJson, version)
  return c.json(config, 201)
})

app.post('/api/projects/:id/configs/:configId/activate', async (c) => {
  const projectId = c.req.param('id')
  const configId = c.req.param('configId')

  await repo.activateConfig(projectId, configId)
  return c.json({ success: true })
})

app.get('/api/projects/:id/config/active', async (c) => {
  const projectId = c.req.param('id')
  const config = await repo.getActiveConfig(projectId)
  if (!config) {
    return c.json({ error: 'No active config found' }, 404)
  }
  return c.json(config)
})

app.post('/api/projects/:id/runs', async (c) => {
  const projectId = c.req.param('id')
  const project = await repo.getProject(projectId)

  if (!project) {
    return c.json({ error: 'Project not found' }, 404)
  }

  const activeConfig = await repo.getActiveConfig(projectId)
  if (!activeConfig) {
    return c.json({ error: 'No active config found' }, 400)
  }

  const body = await c.req.json().catch(() => ({}))
  const selectedChecks = Array.isArray(body.checks) ? body.checks : undefined

  const run = await repo.createRun(projectId, activeConfig.id)

  runChecksInBackground(projectId, run.id, project.root_path, JSON.parse(activeConfig.config_json), selectedChecks)

  return c.json({ runId: run.id, status: 'queued' }, 201)
})

async function runChecksInBackground(
  projectId: string,
  runId: string,
  rootPath: string,
  config: ProjectConfig,
  selectedChecks?: string[]
) {
  try {
    await repo.updateRunStatus(runId, 'running')
    const summary = await runChecks(projectId, runId, rootPath, config, selectedChecks)
    const finalStatus = summary.errors > 0 ? 'failed' : 'success'
    await repo.updateRunStatus(runId, finalStatus, JSON.stringify(summary))
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    await repo.updateRunStatus(runId, 'failed', undefined, errorMessage)
  }
}

app.get('/api/projects/:id/runs', async (c) => {
  const projectId = c.req.param('id')
  const limit = parseInt(c.req.query('limit') || '50')
  const runs = await repo.listRuns(projectId, limit)
  const response = runs.map((run) => ({
    ...run,
    summary: run.summary_json ? JSON.parse(run.summary_json) : null,
  }))
  return c.json(response)
})

app.get('/api/runs/:runId', async (c) => {
  const runId = c.req.param('runId')
  const run = await repo.getRun(runId)

  if (!run) {
    return c.json({ error: 'Run not found' }, 404)
  }

  const response = {
    ...run,
    summary: run.summary_json ? JSON.parse(run.summary_json) : null,
  }

  return c.json(response)
})

app.get('/api/runs/:runId/findings', async (c) => {
  const runId = c.req.param('runId')
  const findings = await repo.getFindingsByRun(runId)
  return c.json({ runId, findings })
})

app.get('/api/projects/:id/checks', async (c) => {
  const projectId = c.req.param('id')
  const checks = await repo.listChecks(projectId)
  return c.json(checks)
})

app.get('/api/checks/:id', async (c) => {
  const id = c.req.param('id')
  const checks = await db.execute({
    sql: 'SELECT * FROM checks WHERE id = ?',
    args: [id],
  })

  if (checks.rows.length === 0) {
    return c.json({ error: 'Check not found' }, 404)
  }

  return c.json(checks.rows[0])
})

app.get('/api/projects/:id/pages', async (c) => {
  const projectId = c.req.param('id')
  const pages = await repo.listPages(projectId)
  return c.json(pages)
})

app.get('/api/pages/:id', async (c) => {
  const id = c.req.param('id')
  const result = await db.execute({
    sql: 'SELECT * FROM pages WHERE id = ?',
    args: [id],
  })

  if (result.rows.length === 0) {
    return c.json({ error: 'Page not found' }, 404)
  }

  return c.json(result.rows[0])
})

app.get('/api/pages/:id/findings', async (c) => {
  const pageId = c.req.param('id')
  const runId = c.req.query('runId')
  const findings = await repo.getFindingsByPage(pageId, runId)
  return c.json({ pageId, findings })
})

app.get('/api/projects/:id/metrics/overview', async (c) => {
  const projectId = c.req.param('id')
  const metrics = await repo.getMetricsOverview(projectId)
  return c.json({ projectId, ...metrics })
})

app.get('/api/projects/:id/metrics/per-check', async (c) => {
  const projectId = c.req.param('id')
  const metrics = await repo.getMetricsPerCheck(projectId)
  return c.json({ projectId, checks: metrics })
})

app.get('/api/projects/:id/metrics/per-page', async (c) => {
  const projectId = c.req.param('id')
  const limit = parseInt(c.req.query('limit') || '20')
  const metrics = await repo.getMetricsPerPage(projectId, limit)
  return c.json({ projectId, pages: metrics })
})

const port = process.env.PORT ? parseInt(process.env.PORT) : 3000

async function start() {
  await initializeDatabase()
  console.log(`Server starting on port ${port}`)

  Bun.serve({
    port,
    fetch: app.fetch,
  })
}

start()

import { db } from '../db/client'
