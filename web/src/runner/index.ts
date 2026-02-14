import { runVale, checkValeAvailable, type NormalizedIssue as ValeIssue } from './adapters/vale'
import { runMarkdownlint, checkMarkdownlintAvailable, type NormalizedIssue as MarkdownlintIssue } from './adapters/markdownlint'
import * as repo from '../db/repo'
import type { ProjectConfig, RunSummary } from '../db/schema'

export type NormalizedIssue = ValeIssue | MarkdownlintIssue

export type CheckResult = {
  checker: string
  issues: NormalizedIssue[]
  summary: {
    totalFiles: number
    filesWithIssues: number
    totalIssues: number
    errorCount: number
    warningCount: number
    infoCount: number
  }
}

export async function checkDependencies(): Promise<Record<string, boolean>> {
  const [vale, markdownlint] = await Promise.all([
    checkValeAvailable(),
    checkMarkdownlintAvailable(),
  ])
  return { vale, markdownlint }
}

export async function runChecks(
  projectId: string,
  runId: string,
  rootPath: string,
  config: ProjectConfig,
  selectedChecks?: string[]
): Promise<RunSummary> {
  const results: CheckResult[] = []
  const allIssues: Array<{ issue: NormalizedIssue; checker: string }> = []
  const perCheck: Record<string, { total: number; errors: number; warnings: number; info: number }> = {}

  const checkPromises: Promise<CheckResult>[] = []

  if (config.checks.vale?.enabled && isSelected('vale', selectedChecks)) {
    checkPromises.push(
      runVale(rootPath, {
        configFile: config.checks.vale.configFile,
        minAlertLevel: config.checks.vale.minAlertLevel,
        glob: config.checks.vale.glob,
      }).then(result => ({ checker: 'vale', ...result }))
    )
  }

  if (config.checks.markdownlint?.enabled && isSelected('markdownlint', selectedChecks)) {
    checkPromises.push(
      runMarkdownlint(rootPath, {
        configFile: config.checks.markdownlint.configFile,
        fix: config.checks.markdownlint.fix,
      }).then(result => ({ checker: 'markdownlint', ...result }))
    )
  }

  const checkResults = await Promise.allSettled(checkPromises)

  for (const result of checkResults) {
    if (result.status === 'fulfilled') {
      results.push(result.value)
      if (!perCheck[result.value.checker]) {
        perCheck[result.value.checker] = { total: 0, errors: 0, warnings: 0, info: 0 }
      }
      for (const issue of result.value.issues) {
        allIssues.push({ issue, checker: result.value.checker })
        perCheck[result.value.checker].total += 1
        if (issue.severity === 'error') perCheck[result.value.checker].errors += 1
        if (issue.severity === 'warning') perCheck[result.value.checker].warnings += 1
        if (issue.severity === 'info') perCheck[result.value.checker].info += 1
      }
    } else {
      console.error('Check failed:', result.reason)
    }
  }

  await storeResults(projectId, runId, results)

  const summary: RunSummary = {
    totalFindings: allIssues.length,
    errors: allIssues.filter(i => i.issue.severity === 'error').length,
    warnings: allIssues.filter(i => i.issue.severity === 'warning').length,
    info: allIssues.filter(i => i.issue.severity === 'info').length,
    checks: results.map(result => result.checker),
    perCheck,
  }

  return summary
}

function isSelected(checker: string, selected?: string[]) {
  if (!selected || selected.length === 0) return true
  return selected.includes(checker)
}

async function storeResults(
  projectId: string,
  runId: string,
  results: CheckResult[]
): Promise<void> {
  for (const result of results) {
    let check = await repo.getCheckByProjectAndName(projectId, result.checker)
    if (!check) {
      check = await repo.createCheck(projectId, result.checker)
    }

    for (const issue of result.issues) {
      const page = await repo.upsertPage(projectId, issue.file, undefined, runId)

      await repo.insertFindings([
        {
          run_id: runId,
          page_id: page.id,
          check_id: check.id,
          rule: issue.rule,
          severity: issue.severity,
          message: issue.message,
          line: issue.line,
          column: issue.column,
          context: issue.context,
        },
      ])
    }
  }
}

export { runVale, runMarkdownlint }
