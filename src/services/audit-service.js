import { n8nClient } from '../n8n-client.js';
import { workflowService } from './workflow-service.js';
import { executionService } from './execution-service.js';
import { credentialService } from './credential-service.js';
import { variableService } from './variable-service.js';
import { dataTableService } from './data-table-service.js';
import { webhookService } from './webhook-service.js';
import { createLogger } from '../logger.js';
import { getConfig } from '../config.js';
import fs from 'fs/promises';
import path from 'path';

const logger = createLogger('audit-service');

/**
 * Audit Service - Comprehensive environment audits and reports
 */
class AuditService {
  /**
   * Generate a comprehensive audit report
   */
  async generateAuditReport(options = {}) {
    logger.info('Generating audit report', 'generateAuditReport');

    const config = getConfig();
    const report = {
      generatedAt: new Date().toISOString(),
      environment: config.environment,
      n8nUrl: config.n8n.url,
      sections: {},
      issues: [],
      recommendations: [],
    };

    // Connection test
    const connectionTest = await n8nClient.testConnection();
    report.connectionStatus = connectionTest;

    if (!connectionTest.connected) {
      report.issues.push({
        severity: 'critical',
        category: 'connection',
        message: `Cannot connect to n8n: ${connectionTest.error}`,
      });
      return report;
    }

    // Gather data from all services
    try {
      // Workflows
      const workflows = await workflowService.listWorkflows();
      const activeWorkflows = workflows.filter(w => w.active);
      const inactiveWorkflows = workflows.filter(w => !w.active);

      report.sections.workflows = {
        total: workflows.length,
        active: activeWorkflows.length,
        inactive: inactiveWorkflows.length,
        withRecentErrors: workflows.filter(w => w.recentErrorCount > 0).length,
        list: workflows.map(w => ({
          id: w.id,
          name: w.name,
          active: w.active,
          lastExecution: w.lastExecution,
          recentErrorCount: w.recentErrorCount,
        })),
      };

      // Find stale workflows (no execution in last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const staleWorkflows = workflows.filter(w => {
        if (!w.lastExecution) return true;
        return new Date(w.lastExecution) < thirtyDaysAgo;
      });

      if (staleWorkflows.length > 0) {
        report.issues.push({
          severity: 'info',
          category: 'workflows',
          message: `${staleWorkflows.length} workflow(s) have not executed in the last 30 days`,
          details: staleWorkflows.map(w => ({ id: w.id, name: w.name })),
        });
      }
    } catch (error) {
      report.sections.workflows = { error: error.message };
    }

    // Credentials
    try {
      const credentials = await credentialService.listCredentials();
      const unusedCredentials = await credentialService.findUnusedCredentials();

      report.sections.credentials = {
        total: credentials.length,
        unused: unusedCredentials.length,
        list: credentials.map(c => ({
          id: c.id,
          name: c.name,
          type: c.type,
        })),
      };

      if (unusedCredentials.length > 0) {
        report.issues.push({
          severity: 'warning',
          category: 'credentials',
          message: `${unusedCredentials.length} credential(s) are not used in any workflow`,
          details: unusedCredentials.map(c => ({ id: c.id, name: c.name, type: c.type })),
        });

        report.recommendations.push({
          category: 'credentials',
          message: 'Consider removing unused credentials to reduce security exposure',
        });
      }
    } catch (error) {
      report.sections.credentials = { error: error.message };
    }

    // Variables
    try {
      const variables = await variableService.listVariables();

      report.sections.variables = {
        total: variables.length,
        list: variables.map(v => ({
          id: v.id,
          key: v.key,
          updatedAt: v.updatedAt,
        })),
      };
    } catch (error) {
      report.sections.variables = { error: error.message };
    }

    // Data Tables
    try {
      const tables = await dataTableService.listTables();

      report.sections.dataTables = {
        total: tables.length,
        totalRows: tables.reduce((sum, t) => sum + (t.rowCount || 0), 0),
        list: tables.map(t => ({
          id: t.id,
          name: t.name,
          rowCount: t.rowCount,
        })),
      };

      // Warn about large tables
      const largeTables = tables.filter(t => (t.rowCount || 0) > 10000);
      if (largeTables.length > 0) {
        report.issues.push({
          severity: 'info',
          category: 'dataTables',
          message: `${largeTables.length} table(s) have more than 10,000 rows`,
          details: largeTables.map(t => ({ id: t.id, name: t.name, rowCount: t.rowCount })),
        });
      }
    } catch (error) {
      report.sections.dataTables = { error: error.message, available: false };
    }

    // Webhooks
    try {
      const webhookSummary = await webhookService.getWebhookSummary();

      report.sections.webhooks = {
        total: webhookSummary.total,
        activeWorkflows: webhookSummary.activeWorkflows,
        byMethod: webhookSummary.byMethod,
      };
    } catch (error) {
      report.sections.webhooks = { error: error.message };
    }

    // Executions (last 7 days summary)
    try {
      const executionsResult = await n8nClient.listExecutions({ limit: 250 });
      const executions = executionsResult.data || [];

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const recentExecutions = executions.filter(
        e => new Date(e.startedAt) >= sevenDaysAgo
      );

      const successCount = recentExecutions.filter(
        e => e.status === 'success' || e.finished === true
      ).length;
      const errorCount = recentExecutions.filter(
        e => e.status === 'error' || e.finished === false
      ).length;

      report.sections.executions = {
        last7Days: {
          total: recentExecutions.length,
          success: successCount,
          error: errorCount,
          successRate: recentExecutions.length > 0
            ? Math.round((successCount / recentExecutions.length) * 100)
            : 0,
        },
      };

      // Find failing workflows
      const failingWorkflows = await executionService.findFailingWorkflows(20);
      if (failingWorkflows.length > 0) {
        report.issues.push({
          severity: 'warning',
          category: 'executions',
          message: `${failingWorkflows.length} workflow(s) have error rates above 20%`,
          details: failingWorkflows.slice(0, 5).map(w => ({
            id: w.workflowId,
            name: w.workflowName,
            errorRate: w.errorRate,
          })),
        });

        report.recommendations.push({
          category: 'executions',
          message: 'Investigate and fix workflows with high error rates',
        });
      }
    } catch (error) {
      report.sections.executions = { error: error.message };
    }

    // Summary
    report.summary = {
      totalWorkflows: report.sections.workflows?.total || 0,
      activeWorkflows: report.sections.workflows?.active || 0,
      totalCredentials: report.sections.credentials?.total || 0,
      totalVariables: report.sections.variables?.total || 0,
      totalDataTables: report.sections.dataTables?.total || 0,
      totalWebhooks: report.sections.webhooks?.total || 0,
      issueCount: report.issues.length,
      criticalIssues: report.issues.filter(i => i.severity === 'critical').length,
      warningIssues: report.issues.filter(i => i.severity === 'warning').length,
    };

    // Export report
    if (options.export !== false) {
      const filename = `audit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const filepath = path.join(config.paths.exports, filename);
      await fs.writeFile(filepath, JSON.stringify(report, null, 2));
      report.exportedTo = filename;
    }

    logger.info(`Audit complete: ${report.issues.length} issues found`, 'generateAuditReport');

    return report;
  }

  /**
   * Generate a human-readable audit summary
   */
  async generateReadableSummary() {
    const report = await this.generateAuditReport({ export: false });

    const lines = [
      '═══════════════════════════════════════════════════════════════',
      '                    n8n ENVIRONMENT AUDIT REPORT',
      '═══════════════════════════════════════════════════════════════',
      '',
      `Generated: ${new Date().toLocaleString()}`,
      `Environment: ${report.environment}`,
      `n8n URL: ${report.n8nUrl}`,
      '',
      '───────────────────────────────────────────────────────────────',
      '                         SUMMARY',
      '───────────────────────────────────────────────────────────────',
      '',
      `  Workflows:     ${report.summary.totalWorkflows} total (${report.summary.activeWorkflows} active)`,
      `  Credentials:   ${report.summary.totalCredentials}`,
      `  Variables:     ${report.summary.totalVariables}`,
      `  Data Tables:   ${report.summary.totalDataTables}`,
      `  Webhooks:      ${report.summary.totalWebhooks}`,
      '',
    ];

    // Execution stats
    if (report.sections.executions?.last7Days) {
      const exec = report.sections.executions.last7Days;
      lines.push(
        '───────────────────────────────────────────────────────────────',
        '                    EXECUTIONS (Last 7 Days)',
        '───────────────────────────────────────────────────────────────',
        '',
        `  Total:         ${exec.total}`,
        `  Success:       ${exec.success} (${exec.successRate}%)`,
        `  Errors:        ${exec.error}`,
        ''
      );
    }

    // Issues
    if (report.issues.length > 0) {
      lines.push(
        '───────────────────────────────────────────────────────────────',
        '                         ISSUES',
        '───────────────────────────────────────────────────────────────',
        ''
      );

      for (const issue of report.issues) {
        const icon = issue.severity === 'critical' ? '❌' :
          issue.severity === 'warning' ? '⚠️' : 'ℹ️';
        lines.push(`  ${icon} [${issue.severity.toUpperCase()}] ${issue.message}`);
      }
      lines.push('');
    }

    // Recommendations
    if (report.recommendations.length > 0) {
      lines.push(
        '───────────────────────────────────────────────────────────────',
        '                     RECOMMENDATIONS',
        '───────────────────────────────────────────────────────────────',
        ''
      );

      for (const rec of report.recommendations) {
        lines.push(`  → ${rec.message}`);
      }
      lines.push('');
    }

    lines.push(
      '═══════════════════════════════════════════════════════════════',
      ''
    );

    return lines.join('\n');
  }

  /**
   * Quick health check
   */
  async healthCheck() {
    logger.info('Running health check', 'healthCheck');

    const results = {
      timestamp: new Date().toISOString(),
      checks: [],
      healthy: true,
    };

    // Check connection
    const connection = await n8nClient.testConnection();
    results.checks.push({
      name: 'API Connection',
      passed: connection.connected,
      message: connection.connected ? 'Connected' : connection.error,
    });
    if (!connection.connected) results.healthy = false;

    // Check for active workflows
    try {
      const workflows = await n8nClient.listWorkflows({ limit: 5, active: true });
      const count = (workflows.data || []).length;
      results.checks.push({
        name: 'Active Workflows',
        passed: true,
        message: `${count} active workflow(s) found`,
      });
    } catch (error) {
      results.checks.push({
        name: 'Active Workflows',
        passed: false,
        message: error.message,
      });
      results.healthy = false;
    }

    // Check for recent executions
    try {
      const executions = await n8nClient.listExecutions({ limit: 5 });
      const count = (executions.data || []).length;
      results.checks.push({
        name: 'Executions',
        passed: true,
        message: `${count} recent execution(s) found`,
      });
    } catch (error) {
      results.checks.push({
        name: 'Executions',
        passed: false,
        message: error.message,
      });
    }

    return results;
  }

  /**
   * Export complete environment configuration
   */
  async exportConfig() {
    logger.info('Exporting environment configuration', 'exportConfig');

    const config = getConfig();

    const exportData = {
      exportedAt: new Date().toISOString(),
      environment: config.environment,
      n8nUrl: config.n8n.url,
      workflows: [],
      credentials: [],
      variables: [],
    };

    // Export workflows
    try {
      const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
      for (const wf of workflowsResult.data || []) {
        const full = await n8nClient.getWorkflow(wf.id);
        exportData.workflows.push(full);
      }
    } catch (error) {
      exportData.workflowsError = error.message;
    }

    // Export credentials (metadata only)
    try {
      const credentials = await credentialService.listCredentials();
      exportData.credentials = credentials;
    } catch (error) {
      exportData.credentialsError = error.message;
    }

    // Export variables
    try {
      const variables = await variableService.listVariables();
      exportData.variables = variables;
    } catch (error) {
      exportData.variablesError = error.message;
    }

    // Save to file
    const filename = `config-export-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const filepath = path.join(config.paths.exports, filename);
    await fs.writeFile(filepath, JSON.stringify(exportData, null, 2));

    return {
      filename,
      filepath,
      workflowCount: exportData.workflows.length,
      credentialCount: exportData.credentials.length,
      variableCount: exportData.variables.length,
    };
  }
}

export const auditService = new AuditService();
export default auditService;
