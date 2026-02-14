import React, { useState } from 'react'
import { useProjects, useCreateProject, useProject, useRuns, useStartRun, useRun, useFindings, useMetricsOverview, useDeps } from './lib/api'

function formatDate(date: string | null) {
  if (!date) return '-'
  return new Date(date).toLocaleString()
}

function formatRelative(date: string | null) {
  if (!date) return '-'
  const now = new Date()
  const then = new Date(date)
  const diff = now.getTime() - then.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  return `${days}d ago`
}

function Badge({ severity, children }: { severity: string; children: React.ReactNode }) {
  const colors: Record<string, string> = {
    error: 'badge-error',
    warning: 'badge-warning',
    info: 'badge-success',
  }
  return <span className={`badge ${colors[severity] || 'badge-success'}`}>{children}</span>
}

function Spinner() {
  return (
    <svg className="spinner" width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  children: React.ReactNode
}

function Card({ children, className = '', ...props }: CardProps) {
  return (
    <div className={`card ${className}`} {...props}>
      {children}
    </div>
  )
}

function Button({
  children,
  onClick,
  disabled,
  variant = 'primary',
  className = '',
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  variant?: 'primary' | 'secondary' | 'danger'
  className?: string
}) {
  const variants: Record<string, string> = {
    primary: 'btn-primary',
    secondary: 'bg-gray-200 text-gray-800 hover:bg-gray-300',
    danger: 'bg-red-500 text-white hover:bg-red-600',
  }
  return (
    <button className={`btn ${variants[variant]} ${className}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

function Layout({ children, currentPage }: { children: React.ReactNode; currentPage: string }) {
  useProjects()

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">Marvin</h1>
          <nav className="flex gap-4">
            <a
              href="#"
              onClick={() => window.dispatchEvent(new CustomEvent('navigate', { detail: 'projects' }))}
              className={`text-sm ${currentPage === 'projects' ? 'text-blue-600 font-medium' : 'text-gray-600 hover:text-gray-900'}`}
            >
              Projects
            </a>
          </nav>
        </div>
      </header>
      <main className="container mx-auto px-6 py-8">{children}</main>
    </div>
  )
}

function ProjectsPage({ onSelect }: { onSelect: (id: string) => void }) {
  const { data: projects, isLoading } = useProjects()
  const createProject = useCreateProject()
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [rootPath, setRootPath] = useState('')

  if (isLoading) {
    return (
      <Layout currentPage="projects">
        <div className="text-center py-12">
          <Spinner />
        </div>
      </Layout>
    )
  }

  return (
    <Layout currentPage="projects">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Projects</h2>
          <p className="text-gray-600">Manage your documentation projects</p>
        </div>
        <Button onClick={() => setShowCreate(true)}>New Project</Button>
      </div>

      {showCreate && (
        <Card className="mb-6">
          <h3 className="font-medium mb-4">Create Project</h3>
          <div className="grid gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input
                type="text"
                className="w-full border border-gray-300 rounded-md px-3 py-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My Documentation"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Root Path</label>
              <input
                type="text"
                className="w-full border border-gray-300 rounded-md px-3 py-2"
                value={rootPath}
                onChange={(e) => setRootPath(e.target.value)}
                placeholder="/path/to/docs"
              />
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  createProject.mutate(
                    { name, rootPath },
                    {
                      onSuccess: () => {
                        setShowCreate(false)
                        setName('')
                        setRootPath('')
                      },
                    }
                  )
                }}
                disabled={!name || !rootPath}
              >
                Create
              </Button>
              <Button variant="secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4">
        {projects?.map((project) => (
          <Card key={project.id} className="cursor-pointer hover:border-blue-300" onClick={() => onSelect(project.id)}>
            <h3 className="font-medium text-gray-900">{project.name}</h3>
            <p className="text-sm text-gray-500">{project.root_path}</p>
            <p className="text-xs text-gray-400 mt-2">Created {formatRelative(project.created_at)}</p>
          </Card>
        ))}
        {projects?.length === 0 && (
          <div className="text-center py-12 text-gray-500">No projects yet. Create one to get started.</div>
        )}
      </div>
    </Layout>
  )
}

function ProjectDashboard({ projectId, onNavigate }: { projectId: string; onNavigate: (page: string, id?: string) => void }) {
  const { data: project, isLoading: projectLoading } = useProject(projectId)
  const { data: runs } = useRuns(projectId, 10)
  const { data: metrics } = useMetricsOverview(projectId)
  const { data: deps } = useDeps()
  const startRun = useStartRun(projectId)

  if (projectLoading) {
    return (
      <Layout currentPage="project">
        <div className="text-center py-12">
          <Spinner />
        </div>
      </Layout>
    )
  }

  const latestRun = runs?.[0]
  const latestCompletedRun = runs?.find((run) => run.summary)
  const latestSummary = latestCompletedRun?.summary

  return (
    <Layout currentPage="project">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-900">{project?.name}</h2>
        <p className="text-gray-600">{project?.root_path}</p>
      </div>

      <Card className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Run Checks</h3>
          <div className="flex gap-2 text-sm">
            <span className={deps?.vale ? 'text-green-600' : 'text-red-600'}>Vale installed: {deps?.vale ? 'Yes' : 'No'}</span>
            <span className={deps?.markdownlint ? 'text-green-600' : 'text-red-600'}>Markdownlint installed: {deps?.markdownlint ? 'Yes' : 'No'}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => startRun.mutate()} disabled={startRun.isPending}>
            {startRun.isPending ? (
              <>
                <Spinner /> Running...
              </>
            ) : (
              'Run All Checks'
            )}
          </Button>
          <Button onClick={() => startRun.mutate(['vale'])} disabled={startRun.isPending} variant="secondary">
            Run Vale
          </Button>
          <Button onClick={() => startRun.mutate(['markdownlint'])} disabled={startRun.isPending} variant="secondary">
            Run Markdownlint
          </Button>
        </div>
        {latestRun?.status === 'failed' && latestRun.error_message && (
          <p className="text-sm text-red-600 mt-3">Last run failed: {latestRun.error_message}</p>
        )}
      </Card>

      <div className="grid grid-cols-4 gap-4 mb-6">
        <Card>
          <p className="text-sm text-gray-500">Total Issues</p>
          <p className="text-2xl font-bold">{latestSummary?.totalFindings ?? metrics?.totals.issues ?? 0}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Errors</p>
          <p className="text-2xl font-bold text-red-600">{latestSummary?.errors ?? metrics?.totals.errors ?? 0}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Warnings</p>
          <p className="text-2xl font-bold text-yellow-600">{latestSummary?.warnings ?? metrics?.totals.warnings ?? 0}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Info</p>
          <p className="text-2xl font-bold text-blue-600">{latestSummary?.info ?? metrics?.totals.info ?? 0}</p>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Recent Runs</h3>
          <button className="text-sm text-blue-600 hover:text-blue-700" onClick={() => onNavigate('runs')}>
            View all
          </button>
        </div>
        {runs?.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No runs yet</p>
        ) : (
          <div className="space-y-2">
            {runs?.map((run) => (
              <div
                key={run.id}
                className="p-3 border border-gray-200 rounded cursor-pointer hover:bg-gray-50"
                onClick={() => onNavigate('run', run.id)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span
                      className={`text-sm font-medium ${
                        run.status === 'success'
                          ? 'text-green-600'
                          : run.status === 'failed'
                          ? 'text-red-600'
                          : run.status === 'running'
                          ? 'text-blue-600'
                          : 'text-gray-600'
                      }`}
                    >
                      {run.status}
                    </span>
                    <span className="text-sm text-gray-500 ml-2">{formatRelative(run.created_at)}</span>
                  </div>
                  {run.summary && (
                    <div className="flex items-center gap-2">
                      {run.summary.checks && run.summary.checks.length > 0 && (
                        <span className="text-xs text-gray-500">
                          {run.summary.checks.join(', ')}
                        </span>
                      )}
                      {run.summary.errors > 0 && <Badge severity="error">{run.summary.errors}</Badge>}
                      {run.summary.warnings > 0 && <Badge severity="warning">{run.summary.warnings}</Badge>}
                      {run.summary.info > 0 && <Badge severity="info">{run.summary.info}</Badge>}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </Layout>
  )
}

function RunDetail({ runId, onBack }: { runId: string; onBack: () => void }) {
  const { data: run, isLoading } = useRun(runId)
  const { data: findings } = useFindings(runId)

  if (isLoading) {
    return (
      <Layout currentPage="run">
        <div className="text-center py-12">
          <Spinner />
        </div>
      </Layout>
    )
  }

  return (
    <Layout currentPage="run">
      <div className="mb-6">
        <button onClick={onBack} className="text-blue-600 hover:text-blue-700 mb-4">
          &larr; Back
        </button>
        <h2 className="text-2xl font-bold text-gray-900">Run {runId.slice(0, 8)}</h2>
        <p className="text-gray-600">{formatDate(run?.created_at || null)}</p>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-6">
        <Card>
          <p className="text-sm text-gray-500">Status</p>
          <p
            className={`text-lg font-medium ${
              run?.status === 'success'
                ? 'text-green-600'
                : run?.status === 'failed'
                ? 'text-red-600'
                : run?.status === 'running'
                ? 'text-blue-600'
                : 'text-gray-600'
            }`}
          >
            {run?.status}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Total Findings</p>
          <p className="text-2xl font-bold">{run?.summary?.totalFindings || 0}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Errors</p>
          <p className="text-2xl font-bold text-red-600">{run?.summary?.errors || 0}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Warnings</p>
          <p className="text-2xl font-bold text-yellow-600">{run?.summary?.warnings || 0}</p>
        </Card>
      </div>

      <Card className="mb-6">
        <h3 className="font-medium mb-3">Per-check Counts</h3>
        {run?.summary?.perCheck && Object.keys(run.summary.perCheck).length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 px-3">Check</th>
                  <th className="text-left py-2 px-3">Total</th>
                  <th className="text-left py-2 px-3">Errors</th>
                  <th className="text-left py-2 px-3">Warnings</th>
                  <th className="text-left py-2 px-3">Info</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(run.summary.perCheck).map(([check, counts]) => (
                  <tr key={check} className="border-b hover:bg-gray-50">
                    <td className="py-2 px-3 font-mono text-xs">{check}</td>
                    <td className="py-2 px-3">{counts.total}</td>
                    <td className="py-2 px-3 text-red-600">{counts.errors}</td>
                    <td className="py-2 px-3 text-yellow-600">{counts.warnings}</td>
                    <td className="py-2 px-3 text-blue-600">{counts.info}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-gray-500 text-sm">No per-check breakdown available.</p>
        )}
      </Card>

      <Card>
        <h3 className="font-medium mb-4">Findings</h3>
        {findings?.findings.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No findings</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 px-3">File</th>
                  <th className="text-left py-2 px-3">Line</th>
                  <th className="text-left py-2 px-3">Severity</th>
                  <th className="text-left py-2 px-3">Rule</th>
                  <th className="text-left py-2 px-3">Message</th>
                </tr>
              </thead>
              <tbody>
                {findings?.findings.map((finding) => (
                  <tr key={finding.id} className="border-b hover:bg-gray-50">
                    <td className="py-2 px-3 font-mono text-xs">{(finding as any).page_path || finding.page_id}</td>
                    <td className="py-2 px-3">{finding.line}</td>
                    <td className="py-2 px-3">
                      <Badge severity={finding.severity}>{finding.severity}</Badge>
                    </td>
                    <td className="py-2 px-3 font-mono text-xs">{finding.rule}</td>
                    <td className="py-2 px-3">{finding.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Layout>
  )
}

export default function App() {
  const [page, setPage] = useState<'projects' | 'project' | 'runs' | 'run' | 'pages' | 'checks'>('projects')
  const [projectId, setProjectId] = useState<string | null>(null)
  const [runId, setRunId] = useState<string | null>(null)

  React.useEffect(() => {
    const handleNavigate = (e: CustomEvent) => {
      if (e.detail === 'projects') {
        setPage('projects')
        setProjectId(null)
      }
    }
    window.addEventListener('navigate', handleNavigate as EventListener)
    return () => window.removeEventListener('navigate', handleNavigate as EventListener)
  }, [])

  const handleNavigate = (newPage: string, id?: string) => {
    if (newPage === 'projects') {
      setPage('projects')
      setProjectId(null)
    } else if (newPage === 'runs') {
      setPage('runs')
    } else if (newPage === 'run' && id) {
      setRunId(id)
      setPage('run')
    } else if (newPage === 'pages') {
      setPage('pages')
    } else if (newPage === 'checks') {
      setPage('checks')
    }
  }

  if (page === 'projects') {
    return (
      <ProjectsPage
        onSelect={(id) => {
          setProjectId(id)
          setPage('project')
        }}
      />
    )
  }

  if (!projectId) {
    return (
      <ProjectsPage
        onSelect={(id) => {
          setProjectId(id)
          setPage('project')
        }}
      />
    )
  }

  if (page === 'run' && runId) {
    return <RunDetail runId={runId} onBack={() => setPage('runs')} />
  }

  if (page === 'runs') {
    return (
      <RunsPage
        projectId={projectId}
        onBack={() => setPage('project')}
        onSelectRun={(id) => {
          setRunId(id)
          setPage('run')
        }}
      />
    )
  }

  return <ProjectDashboard projectId={projectId} onNavigate={handleNavigate} />
}

function RunsPage({ projectId, onBack, onSelectRun }: { projectId: string; onBack: () => void; onSelectRun: (id: string) => void }) {
  const { data: runs, isLoading } = useRuns(projectId, 100)

  if (isLoading) {
    return (
      <Layout currentPage="runs">
        <div className="text-center py-12">
          <Spinner />
        </div>
      </Layout>
    )
  }

  return (
    <Layout currentPage="runs">
      <div className="mb-6">
        <button onClick={onBack} className="text-blue-600 hover:text-blue-700 mb-4">
          &larr; Back
        </button>
        <h2 className="text-2xl font-bold text-gray-900">All Runs</h2>
      </div>

      <Card>
        {runs?.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No runs yet</p>
        ) : (
          <div className="space-y-2">
            {runs?.map((run) => (
              <div
                key={run.id}
                className="p-3 border border-gray-200 rounded cursor-pointer hover:bg-gray-50"
                onClick={() => onSelectRun(run.id)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span
                      className={`text-sm font-medium ${
                        run.status === 'success'
                          ? 'text-green-600'
                          : run.status === 'failed'
                          ? 'text-red-600'
                          : run.status === 'running'
                          ? 'text-blue-600'
                          : 'text-gray-600'
                      }`}
                    >
                      {run.status}
                    </span>
                    <span className="text-sm text-gray-500 ml-2">{formatRelative(run.created_at)}</span>
                  </div>
                  {run.summary && (
                    <div className="flex items-center gap-2">
                      {run.summary.checks && run.summary.checks.length > 0 && (
                        <span className="text-xs text-gray-500">
                          {run.summary.checks.join(', ')}
                        </span>
                      )}
                      {run.summary.errors > 0 && <Badge severity="error">{run.summary.errors}</Badge>}
                      {run.summary.warnings > 0 && <Badge severity="warning">{run.summary.warnings}</Badge>}
                      {run.summary.info > 0 && <Badge severity="info">{run.summary.info}</Badge>}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </Layout>
  )
}
