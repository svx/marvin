import { spawn } from 'node:child_process'
import type { Summary } from '../../db/schema'

export type MarkdownlintIssue = {
  fileName: string
  lineNumber: number
  ruleNames: string[]
  ruleDescription: string
  ruleInformation: string
  errorDetail: string | null
  errorContext: string | null
  errorRange: number[]
  severity: string
}

export type MarkdownlintOutput = MarkdownlintIssue[]

export type MarkdownlintOptions = {
  configFile?: string
  fix?: boolean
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

export async function runMarkdownlint(
  targetPath: string,
  options: MarkdownlintOptions = {}
): Promise<{ issues: NormalizedIssue[]; summary: Summary }> {
  const args: string[] = []

  if (options.configFile) {
    args.push('--config', options.configFile)
  }

  if (options.fix) {
    args.push('--fix')
  }

  args.push(targetPath)
  args.push('--json')

  return new Promise((resolve, reject) => {
    const proc = spawn('markdownlint', args)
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
        const output = stderr || stdout
        if (!output || output.trim() === '' || !output.trim().startsWith('[')) {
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

        const markdownlintOutput: MarkdownlintOutput = JSON.parse(output)
        const result = transformMarkdownlintOutput(markdownlintOutput, targetPath)
        resolve(result)
      } catch (err) {
        reject(err)
      }
    })

    proc.on('error', (err) => {
      reject(new Error(`Failed to run markdownlint: ${err.message}`))
    })
  })
}

function transformMarkdownlintOutput(
  markdownlintOutput: MarkdownlintOutput,
  basePath: string
): { issues: NormalizedIssue[]; summary: Summary } {
  const issues: NormalizedIssue[] = []
  const filesWithIssues = new Set<string>()
  const filesProcessed = new Set<string>()
  let errorCount = 0
  let warningCount = 0

  for (const issue of markdownlintOutput) {
    filesProcessed.add(issue.fileName)
    filesWithIssues.add(issue.fileName)

    const ruleName = issue.ruleNames?.[0] || 'unknown'
    let message = issue.ruleDescription
    if (issue.errorDetail) {
      message = `${message}: ${issue.errorDetail}`
    }

    const severity: 'error' | 'warning' = issue.severity === 'error' ? 'error' : 'warning'
    if (severity === 'error') {
      errorCount++
    } else {
      warningCount++
    }

    issues.push({
      file: issue.fileName,
      line: issue.lineNumber,
      column: issue.errorRange?.[0] || 0,
      severity,
      message,
      rule: ruleName,
      context: issue.errorContext || undefined,
    })
  }

  return {
    issues,
    summary: {
      totalFiles: filesProcessed.size,
      filesWithIssues: filesWithIssues.size,
      totalIssues: issues.length,
      errorCount,
      warningCount,
      infoCount: 0,
    },
  }
}

export async function checkMarkdownlintAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('markdownlint', ['--version'])
    proc.on('close', (code) => resolve(code === 0))
    proc.on('error', () => resolve(false))
  })
}
