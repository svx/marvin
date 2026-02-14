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
}

export type Metric = {
  id: string
  run_id: string
  metric_type: string
  dimension_id: string | null
  payload_json: string
  created_at: string
}

export type ProjectConfig = {
  checks: {
    vale?: {
      enabled: boolean
      configFile?: string
      minAlertLevel?: string
      glob?: string
    }
    markdownlint?: {
      enabled: boolean
      configFile?: string
      fix?: boolean
    }
  }
  retention?: {
    maxRuns?: number
    maxDays?: number
  }
}

export type Summary = {
  totalFiles: number
  filesWithIssues: number
  totalIssues: number
  errorCount: number
  warningCount: number
  infoCount: number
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
  duration?: number
}
