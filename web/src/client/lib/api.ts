import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

const API_BASE = '/api'

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }))
    throw new Error(error.error || `HTTP ${response.status}`)
  }

  return response.json()
}

export type Project = {
  id: string
  name: string
  root_path: string
  created_at: string
}

export type Config = {
  id: string
  project_id: string
  version: number
  config_json: string
  created_at: string
  is_active: boolean
}

export type Run = {
  id: string
  project_id: string
  config_id: string | null
  status: 'queued' | 'running' | 'success' | 'failed'
  started_at: string | null
  finished_at: string | null
  summary_json: string | null
  error_message: string | null
  created_at: string
  summary?: RunSummary
}

export type RunSummary = {
  totalFindings: number
  errors: number
  warnings: number
  info: number
  checks?: string[]
  perCheck?: Record<
    string,
    {
      total: number
      errors: number
      warnings: number
      info: number
    }
  >
}

export type Check = {
  id: string
  project_id: string
  name: string
  version: string | null
  config_ref: string | null
  created_at: string
}

export type Page = {
  id: string
  project_id: string
  path: string
  title: string | null
  last_seen_run_id: string | null
  created_at: string
}

export type Finding = {
  id: string
  run_id: string
  page_id: string
  check_id: string
  rule: string
  severity: string
  message: string
  line: number | null
  column: number | null
  context: string | null
  created_at: string
  page_path?: string
  check_name?: string
}

export type MetricsOverview = {
  projectId: string
  totals: {
    issues: number
    errors: number
    warnings: number
    info: number
  }
  trend: Array<{
    runId: string
    finishedAt: string
    totalFindings: number
    errors: number
    warnings: number
    info: number
  }>
}

export type MetricsPerCheck = {
  projectId: string
  checks: Array<{
    check: string
    issues: number
    errors: number
    warnings: number
    info: number
  }>
}

export type MetricsPerPage = {
  projectId: string
  pages: Array<{
    pageId: string
    path: string
    title: string | null
    issues: number
  }>
}

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchApi<Project[]>('/projects'),
  })
}

export function useProject(id: string) {
  return useQuery({
    queryKey: ['projects', id],
    queryFn: () => fetchApi<Project>(`/projects/${id}`),
    enabled: !!id,
  })
}

export function useCreateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; rootPath: string }) =>
      fetchApi<Project>('/projects', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })
}

export function useConfigs(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'configs'],
    queryFn: () => fetchApi<Config[]>(`/projects/${projectId}/configs`),
    enabled: !!projectId,
  })
}

export function useActiveConfig(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'config', 'active'],
    queryFn: () => fetchApi<Config>(`/projects/${projectId}/config/active`),
    enabled: !!projectId,
  })
}

export function useCreateConfig(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (configJson: string) =>
      fetchApi<Config>(`/projects/${projectId}/configs`, {
        method: 'POST',
        body: JSON.stringify({ configJson }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'configs'] })
    },
  })
}

export function useActivateConfig(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (configId: string) =>
      fetchApi<{ success: boolean }>(`/projects/${projectId}/configs/${configId}/activate`, {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'configs'] })
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'config', 'active'] })
    },
  })
}

export function useRuns(projectId: string, limit = 50) {
  return useQuery({
    queryKey: ['projects', projectId, 'runs', { limit }],
    queryFn: () => fetchApi<Run[]>(`/projects/${projectId}/runs?limit=${limit}`),
    enabled: !!projectId,
    refetchInterval: 3000,
  })
}

export function useRun(runId: string) {
  return useQuery({
    queryKey: ['runs', runId],
    queryFn: () => fetchApi<Run>(`/runs/${runId}`),
    enabled: !!runId,
  })
}

export function useFindings(runId: string) {
  return useQuery({
    queryKey: ['runs', runId, 'findings'],
    queryFn: () => fetchApi<{ runId: string; findings: Finding[] }>(`/runs/${runId}/findings`),
    enabled: !!runId,
  })
}

export function useStartRun(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (checks?: string[]) =>
      fetchApi<{ runId: string; status: string }>(`/projects/${projectId}/runs`, {
        method: 'POST',
        body: checks ? JSON.stringify({ checks }) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'runs'] })
    },
  })
}

export function useChecks(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'checks'],
    queryFn: () => fetchApi<Check[]>(`/projects/${projectId}/checks`),
    enabled: !!projectId,
  })
}

export function usePages(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'pages'],
    queryFn: () => fetchApi<Page[]>(`/projects/${projectId}/pages`),
    enabled: !!projectId,
  })
}

export function usePageFindings(pageId: string, runId?: string) {
  const params = runId ? `?runId=${runId}` : ''
  return useQuery({
    queryKey: ['pages', pageId, 'findings', { runId }],
    queryFn: () => fetchApi<{ pageId: string; findings: Finding[] }>(`/pages/${pageId}/findings${params}`),
    enabled: !!pageId,
  })
}

export function useMetricsOverview(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'metrics', 'overview'],
    queryFn: () => fetchApi<MetricsOverview>(`/projects/${projectId}/metrics/overview`),
    enabled: !!projectId,
  })
}

export function useMetricsPerCheck(projectId: string) {
  return useQuery({
    queryKey: ['projects', projectId, 'metrics', 'per-check'],
    queryFn: () => fetchApi<MetricsPerCheck>(`/projects/${projectId}/metrics/per-check`),
    enabled: !!projectId,
  })
}

export function useMetricsPerPage(projectId: string, limit = 20) {
  return useQuery({
    queryKey: ['projects', projectId, 'metrics', 'per-page', { limit }],
    queryFn: () => fetchApi<MetricsPerPage>(`/projects/${projectId}/metrics/per-page?limit=${limit}`),
    enabled: !!projectId,
  })
}

export function useDeps() {
  return useQuery({
    queryKey: ['system', 'deps'],
    queryFn: () => fetchApi<Record<string, boolean>>('/system/deps'),
  })
}
