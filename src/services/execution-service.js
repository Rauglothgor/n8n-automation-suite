import { n8nClient } from '../n8n-client.js';
import { createLogger } from '../logger.js';
import { getConfig } from '../config.js';
import fs from 'fs/promises';
import path from 'path';

const logger = createLogger('execution-service');

/**
 * Execution Service - High-level operations for execution management
 */
class ExecutionService {
  /**
   * List executions with filtering options
   */
  async listExecutions(options = {}) {
    logger.info('Listing executions', 'listExecutions');

    const result = await n8nClient.listExecutions({
      limit: options.limit || 50,
      status: options.status,
      workflowId: options.workflowId,
      includeData: options.includeData || false,
    });

    const executions = result.data || [];

    // Enhance with duration calculations
    return executions.map(exec => {
      let duration = null;
      if (exec.startedAt && exec.stoppedAt) {
        duration = new Date(exec.stoppedAt) - new Date(exec.startedAt);
      }

      return {
        id: exec.id,
        workflowId: exec.workflowId,
        workflowName: exec.workflowData?.name || 'Unknown',
        status: exec.status || (exec.finished ? 'success' : 'running'),
        startedAt: exec.startedAt,
        stoppedAt: exec.stoppedAt,
        duration,
        durationFormatted: duration ? this.formatDuration(duration) : null,
        mode: exec.mode,
        retryOf: exec.retryOf,
        retrySuccessId: exec.retrySuccessId,
      };
    });
  }

  /**
   * Get detailed execution info
   */
  async getExecutionDetails(id) {
    logger.info(`Getting execution details: ${id}`, 'getExecutionDetails');

    const execution = await n8nClient.getExecution(id);

    let duration = null;
    if (execution.startedAt && execution.stoppedAt) {
      duration = new Date(execution.stoppedAt) - new Date(execution.startedAt);
    }

    // Extract node execution data
    const nodeExecutions = [];
    if (execution.data?.resultData?.runData) {
      for (const [nodeName, runs] of Object.entries(execution.data.resultData.runData)) {
        for (const run of runs) {
          nodeExecutions.push({
            nodeName,
            executionTime: run.executionTime,
            startTime: run.startTime,
            error: run.error?.message || null,
            outputItems: run.data?.main?.[0]?.length || 0,
          });
        }
      }
    }

    return {
      id: execution.id,
      workflowId: execution.workflowId,
      workflowName: execution.workflowData?.name || 'Unknown',
      status: execution.status || (execution.finished ? 'success' : 'running'),
      startedAt: execution.startedAt,
      stoppedAt: execution.stoppedAt,
      duration,
      durationFormatted: duration ? this.formatDuration(duration) : null,
      mode: execution.mode,
      nodeExecutions,
      inputData: execution.data?.startData || null,
      error: execution.data?.resultData?.error || null,
    };
  }

  /**
   * List executions for a specific workflow
   */
  async getWorkflowExecutions(workflowId, options = {}) {
    return this.listExecutions({
      ...options,
      workflowId,
    });
  }

  /**
   * Delete an execution
   */
  async deleteExecution(id) {
    logger.info(`Deleting execution: ${id}`, 'deleteExecution');
    return await n8nClient.deleteExecution(id);
  }

  /**
   * Get execution statistics for a workflow
   */
  async getWorkflowStats(workflowId, limit = 100) {
    logger.info(`Getting stats for workflow: ${workflowId}`, 'getWorkflowStats');

    const result = await n8nClient.listExecutions({
      workflowId,
      limit,
    });

    const executions = result.data || [];

    if (executions.length === 0) {
      return {
        totalExecutions: 0,
        successCount: 0,
        errorCount: 0,
        successRate: 0,
        avgDuration: 0,
        minDuration: 0,
        maxDuration: 0,
      };
    }

    const durations = [];
    let successCount = 0;
    let errorCount = 0;

    for (const exec of executions) {
      if (exec.status === 'success' || exec.finished === true) {
        successCount++;
      } else if (exec.status === 'error' || exec.finished === false) {
        errorCount++;
      }

      if (exec.startedAt && exec.stoppedAt) {
        durations.push(new Date(exec.stoppedAt) - new Date(exec.startedAt));
      }
    }

    const avgDuration = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0;

    return {
      totalExecutions: executions.length,
      successCount,
      errorCount,
      successRate: executions.length > 0 ? (successCount / executions.length) * 100 : 0,
      avgDuration: Math.round(avgDuration),
      avgDurationFormatted: this.formatDuration(avgDuration),
      minDuration: durations.length > 0 ? Math.min(...durations) : 0,
      maxDuration: durations.length > 0 ? Math.max(...durations) : 0,
    };
  }

  /**
   * Find slow workflows (above average duration)
   */
  async findSlowWorkflows(threshold = null) {
    logger.info('Finding slow workflows', 'findSlowWorkflows');

    // Get all workflows
    const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = workflowsResult.data || [];

    const stats = [];

    for (const wf of workflows) {
      const wfStats = await this.getWorkflowStats(wf.id, 50);
      if (wfStats.totalExecutions > 0) {
        stats.push({
          workflowId: wf.id,
          workflowName: wf.name,
          active: wf.active,
          ...wfStats,
        });
      }
    }

    // Sort by average duration descending
    stats.sort((a, b) => b.avgDuration - a.avgDuration);

    // If threshold provided, filter
    if (threshold) {
      return stats.filter(s => s.avgDuration > threshold);
    }

    return stats;
  }

  /**
   * Find frequently failing workflows
   */
  async findFailingWorkflows(minErrorRate = 10) {
    logger.info('Finding failing workflows', 'findFailingWorkflows');

    const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = workflowsResult.data || [];

    const failing = [];

    for (const wf of workflows) {
      const stats = await this.getWorkflowStats(wf.id, 50);
      const errorRate = stats.totalExecutions > 0
        ? (stats.errorCount / stats.totalExecutions) * 100
        : 0;

      if (errorRate >= minErrorRate && stats.totalExecutions > 0) {
        failing.push({
          workflowId: wf.id,
          workflowName: wf.name,
          active: wf.active,
          errorRate: Math.round(errorRate * 100) / 100,
          errorCount: stats.errorCount,
          totalExecutions: stats.totalExecutions,
        });
      }
    }

    // Sort by error rate descending
    failing.sort((a, b) => b.errorRate - a.errorRate);

    return failing;
  }

  /**
   * Generate execution report
   */
  async generateReport(options = {}) {
    logger.info('Generating execution report', 'generateReport');

    const limit = options.limit || 100;
    const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = workflowsResult.data || [];

    const report = {
      generatedAt: new Date().toISOString(),
      totalWorkflows: workflows.length,
      activeWorkflows: workflows.filter(w => w.active).length,
      workflowStats: [],
      topSlowWorkflows: [],
      topFailingWorkflows: [],
      summary: {
        totalExecutions: 0,
        totalSuccess: 0,
        totalErrors: 0,
        overallSuccessRate: 0,
      },
    };

    // Gather stats for each workflow
    for (const wf of workflows) {
      const stats = await this.getWorkflowStats(wf.id, limit);
      report.workflowStats.push({
        workflowId: wf.id,
        workflowName: wf.name,
        active: wf.active,
        ...stats,
      });

      report.summary.totalExecutions += stats.totalExecutions;
      report.summary.totalSuccess += stats.successCount;
      report.summary.totalErrors += stats.errorCount;
    }

    // Calculate overall success rate
    if (report.summary.totalExecutions > 0) {
      report.summary.overallSuccessRate =
        Math.round((report.summary.totalSuccess / report.summary.totalExecutions) * 10000) / 100;
    }

    // Top 5 slow workflows
    report.topSlowWorkflows = [...report.workflowStats]
      .filter(s => s.totalExecutions > 0)
      .sort((a, b) => b.avgDuration - a.avgDuration)
      .slice(0, 5);

    // Top 5 failing workflows
    report.topFailingWorkflows = [...report.workflowStats]
      .filter(s => s.errorCount > 0)
      .sort((a, b) => b.errorCount - a.errorCount)
      .slice(0, 5);

    // Export report
    if (options.export) {
      const config = getConfig();
      const filename = `execution-report-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const filepath = path.join(config.paths.exports, filename);
      await fs.writeFile(filepath, JSON.stringify(report, null, 2));
      report.exportedTo = filename;
    }

    return report;
  }

  /**
   * Format duration in milliseconds to human-readable string
   */
  formatDuration(ms) {
    if (ms < 1000) return `${Math.round(ms)}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
    if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
    return `${Math.floor(ms / 3600000)}h ${Math.round((ms % 3600000) / 60000)}m`;
  }
}

export const executionService = new ExecutionService();
export default executionService;
