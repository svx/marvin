import { spawn } from 'node:child_process'
import type { Summary } from '../../db/schema'

export type ValeAlert = {
  Check: string
  Description: string
  Line: number
  Link: string
  Message: string
  Severity: string
  Span: number[]
  Match: string
}

export type ValeOutput = Record<string, ValeAlert[]>

export type ValeOptions = {
  configFile?: string
  minAlertLevel?: string
  glob?: string
}

export type NormalizedIssue = {
  file: string
  line: number
  column: number
  severity: 'error' | 'warning' | 'info'
  message: string
  rule: string
  context?: string
}

export async function runVale(
  targetPath: string,
  options: ValeOptions = {}
): Promise<{ issues: NormalizedIssue[]; summary: Summary }> {
  const args = ['--output=JSON']

  if (options.configFile) {
    args.push(`--config=${options.configFile}`)
  }

  if (options.minAlertLevel) {
    args.push(`--minAlertLevel=${options.minAlertLevel}`)
  }

  if (options.glob) {
    args.push(`--glob=${options.glob}`)
  }

  args.push(targetPath)

  return new Promise((resolve, reject) => {
    const proc = spawn('vale', args)
    let stdout = ''
    let stderr = ''

    proc.stdout.on('data', (data) => {
      stdout += data.toString()
    })

    proc.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    proc.on('close', (code) => {
      try {
        const output = stdout || stderr
        if (!output || output.trim() === '') {
          resolve({
            issues: [],
            summary: {
              totalFiles: 0,
              filesWithIssues: 0,
              totalIssues: 0,
              errorCount: 0,
              warningCount: 0,
              infoCount: 0,
            },
          })
          return
        }

        const valeOutput: ValeOutput = JSON.parse(output)
        const result = transformValeOutput(valeOutput, targetPath)
        resolve(result)
      } catch (err) {
        reject(err)
      }
    })

    proc.on('error', (err) => {
      reject(new Error(`Failed to run vale: ${err.message}`))
    })
  })
}

function transformValeOutput(
  valeOutput: ValeOutput,
  basePath: string
): { issues: NormalizedIssue[]; summary: Summary } {
  const issues: NormalizedIssue[] = []
  const filesWithIssues = new Set<string>()
  let totalFiles = 0
  let errorCount = 0
  let warningCount = 0
  let infoCount = 0

  for (const [file, alerts] of Object.entries(valeOutput)) {
    totalFiles++

    if (alerts.length > 0) {
      filesWithIssues.add(file)
    }

    for (const alert of alerts) {
      let severity: 'error' | 'warning' | 'info' = 'info'
      switch (alert.Severity) {
        case 'error':
          severity = 'error'
          errorCount++
          break
        case 'warning':
          severity = 'warning'
          warningCount++
          break
        default:
          severity = 'info'
          infoCount++
      }

      issues.push({
        file,
        line: alert.Line,
        column: alert.Span?.[0] || 0,
        severity,
        message: alert.Message,
        rule: alert.Check,
        context: alert.Match,
      })
    }
  }

  return {
    issues,
    summary: {
      totalFiles,
      filesWithIssues: filesWithIssues.size,
      totalIssues: issues.length,
      errorCount,
      warningCount,
      infoCount,
    },
  }
}

export async function checkValeAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('vale', ['--version'])
    proc.on('close', (code) => resolve(code === 0))
    proc.on('error', () => resolve(false))
  })
}
