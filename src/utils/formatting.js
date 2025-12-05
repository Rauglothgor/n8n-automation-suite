import chalk from 'chalk';
import Table from 'cli-table3';

/**
 * Format a workflow for display
 * @param {object} workflow - Workflow object
 * @param {boolean} detailed - Show detailed info
 * @returns {string} Formatted output
 */
export function formatWorkflow(workflow, detailed = false) {
  const lines = [];

  const status = workflow.active
    ? chalk.green('● Active')
    : chalk.gray('○ Inactive');

  lines.push(chalk.bold(`${workflow.name}`) + ` ${status}`);
  lines.push(chalk.gray(`  ID: ${workflow.id}`));

  if (workflow.tags && workflow.tags.length > 0) {
    lines.push(chalk.gray(`  Tags: ${workflow.tags.map(t => t.name || t).join(', ')}`));
  }

  if (detailed) {
    if (workflow.nodeCount !== undefined) {
      lines.push(chalk.gray(`  Nodes: ${workflow.nodeCount}`));
    }
    if (workflow.connectionCount !== undefined) {
      lines.push(chalk.gray(`  Connections: ${workflow.connectionCount}`));
    }
    if (workflow.lastExecution) {
      lines.push(chalk.gray(`  Last Execution: ${formatDate(workflow.lastExecution)}`));
    }
    if (workflow.recentErrorCount !== undefined && workflow.recentErrorCount > 0) {
      lines.push(chalk.red(`  Recent Errors: ${workflow.recentErrorCount}`));
    }
    if (workflow.webhooks && workflow.webhooks.length > 0) {
      lines.push(chalk.gray(`  Webhooks: ${workflow.webhooks.length}`));
      for (const wh of workflow.webhooks) {
        lines.push(chalk.gray(`    - ${wh.httpMethod} ${wh.path}`));
      }
    }
  }

  return lines.join('\n');
}

/**
 * Format a list of workflows as a table
 * @param {object[]} workflows - Array of workflows
 * @returns {string} Formatted table
 */
export function formatWorkflowTable(workflows) {
  const table = new Table({
    head: [
      chalk.bold('ID'),
      chalk.bold('Name'),
      chalk.bold('Status'),
      chalk.bold('Last Execution'),
      chalk.bold('Errors'),
    ],
    colWidths: [12, 40, 10, 22, 8],
  });

  for (const wf of workflows) {
    const status = wf.active
      ? chalk.green('Active')
      : chalk.gray('Inactive');

    const errors = wf.recentErrorCount > 0
      ? chalk.red(String(wf.recentErrorCount))
      : chalk.gray('0');

    table.push([
      wf.id,
      truncate(wf.name, 38),
      status,
      wf.lastExecution ? formatDate(wf.lastExecution) : chalk.gray('Never'),
      errors,
    ]);
  }

  return table.toString();
}

/**
 * Format an execution for display
 * @param {object} execution - Execution object
 * @param {boolean} detailed - Show detailed info
 * @returns {string} Formatted output
 */
export function formatExecution(execution, detailed = false) {
  const lines = [];

  const statusIcon = execution.status === 'success' || execution.status === 'finished'
    ? chalk.green('✓')
    : execution.status === 'error'
      ? chalk.red('✗')
      : chalk.yellow('⋯');

  lines.push(`${statusIcon} Execution ${chalk.bold(execution.id)}`);
  lines.push(chalk.gray(`  Workflow: ${execution.workflowName} (${execution.workflowId})`));
  lines.push(chalk.gray(`  Status: ${execution.status}`));
  lines.push(chalk.gray(`  Started: ${formatDate(execution.startedAt)}`));

  if (execution.duration || execution.durationFormatted) {
    lines.push(chalk.gray(`  Duration: ${execution.durationFormatted || formatDuration(execution.duration)}`));
  }

  if (detailed) {
    if (execution.mode) {
      lines.push(chalk.gray(`  Mode: ${execution.mode}`));
    }
    if (execution.error) {
      lines.push(chalk.red(`  Error: ${execution.error.message || execution.error}`));
    }
    if (execution.nodeExecutions && execution.nodeExecutions.length > 0) {
      lines.push(chalk.gray('  Nodes:'));
      for (const node of execution.nodeExecutions) {
        const nodeStatus = node.error ? chalk.red('✗') : chalk.green('✓');
        lines.push(chalk.gray(`    ${nodeStatus} ${node.nodeName} (${node.executionTime}ms)`));
      }
    }
  }

  return lines.join('\n');
}

/**
 * Format a list of executions as a table
 * @param {object[]} executions - Array of executions
 * @returns {string} Formatted table
 */
export function formatExecutionTable(executions) {
  const table = new Table({
    head: [
      chalk.bold('ID'),
      chalk.bold('Workflow'),
      chalk.bold('Status'),
      chalk.bold('Started'),
      chalk.bold('Duration'),
    ],
    colWidths: [12, 30, 10, 22, 12],
  });

  for (const exec of executions) {
    const status = exec.status === 'success' || exec.finished === true
      ? chalk.green('Success')
      : exec.status === 'error' || exec.finished === false
        ? chalk.red('Error')
        : chalk.yellow(exec.status || 'Running');

    table.push([
      exec.id,
      truncate(exec.workflowName || 'Unknown', 28),
      status,
      formatDate(exec.startedAt),
      exec.durationFormatted || (exec.duration ? formatDuration(exec.duration) : '-'),
    ]);
  }

  return table.toString();
}

/**
 * Format a credential for display
 * @param {object} credential - Credential object
 * @returns {string} Formatted output
 */
export function formatCredential(credential) {
  const lines = [];

  lines.push(chalk.bold(credential.name));
  lines.push(chalk.gray(`  ID: ${credential.id}`));
  lines.push(chalk.gray(`  Type: ${credential.type}`));

  if (credential.usageCount !== undefined) {
    const usage = credential.usageCount > 0
      ? chalk.green(`Used in ${credential.usageCount} workflow(s)`)
      : chalk.yellow('Not used in any workflow');
    lines.push(`  Usage: ${usage}`);
  }

  return lines.join('\n');
}

/**
 * Format a list of credentials as a table
 * @param {object[]} credentials - Array of credentials
 * @returns {string} Formatted table
 */
export function formatCredentialTable(credentials) {
  const table = new Table({
    head: [
      chalk.bold('ID'),
      chalk.bold('Name'),
      chalk.bold('Type'),
      chalk.bold('Updated'),
    ],
    colWidths: [12, 30, 25, 22],
  });

  for (const cred of credentials) {
    table.push([
      cred.id,
      truncate(cred.name, 28),
      truncate(cred.type, 23),
      cred.updatedAt ? formatDate(cred.updatedAt) : '-',
    ]);
  }

  return table.toString();
}

/**
 * Format a variable for display
 * @param {object} variable - Variable object
 * @returns {string} Formatted output
 */
export function formatVariable(variable) {
  const lines = [];

  lines.push(chalk.bold(variable.key));
  lines.push(chalk.gray(`  ID: ${variable.id}`));
  lines.push(chalk.gray(`  Value: ${truncate(variable.value, 50)}`));

  if (variable.updatedAt) {
    lines.push(chalk.gray(`  Updated: ${formatDate(variable.updatedAt)}`));
  }

  return lines.join('\n');
}

/**
 * Format a list of variables as a table
 * @param {object[]} variables - Array of variables
 * @returns {string} Formatted table
 */
export function formatVariableTable(variables) {
  const table = new Table({
    head: [
      chalk.bold('ID'),
      chalk.bold('Key'),
      chalk.bold('Value'),
      chalk.bold('Updated'),
    ],
    colWidths: [12, 25, 30, 22],
  });

  for (const v of variables) {
    table.push([
      v.id,
      truncate(v.key, 23),
      truncate(v.value, 28),
      v.updatedAt ? formatDate(v.updatedAt) : '-',
    ]);
  }

  return table.toString();
}

/**
 * Format a webhook for display
 * @param {object} webhook - Webhook object
 * @returns {string} Formatted output
 */
export function formatWebhook(webhook) {
  const lines = [];

  const status = webhook.workflowActive
    ? chalk.green('Active')
    : chalk.gray('Inactive');

  lines.push(chalk.bold(`${webhook.httpMethod} /${webhook.path}`) + ` ${status}`);
  lines.push(chalk.gray(`  Node: ${webhook.nodeName}`));
  lines.push(chalk.gray(`  Workflow: ${webhook.workflowName}`));
  lines.push(chalk.cyan(`  Test: ${webhook.testUrl}`));
  lines.push(chalk.green(`  Prod: ${webhook.productionUrl}`));

  return lines.join('\n');
}

/**
 * Format a date for display
 * @param {string|Date} date - Date to format
 * @returns {string} Formatted date
 */
export function formatDate(date) {
  if (!date) return '-';

  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';

  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format a duration in milliseconds
 * @param {number} ms - Duration in milliseconds
 * @returns {string} Formatted duration
 */
export function formatDuration(ms) {
  if (ms === null || ms === undefined) return '-';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.round((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.round((ms % 3600000) / 60000);
  return `${hours}h ${minutes}m`;
}

/**
 * Truncate a string to a maximum length
 * @param {string} str - String to truncate
 * @param {number} maxLen - Maximum length
 * @returns {string} Truncated string
 */
export function truncate(str, maxLen) {
  if (!str) return '';
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + '...';
}

/**
 * Format a success message
 * @param {string} message - Message text
 * @returns {string} Formatted message
 */
export function success(message) {
  return chalk.green('✓') + ' ' + message;
}

/**
 * Format an error message
 * @param {string} message - Message text
 * @returns {string} Formatted message
 */
export function error(message) {
  return chalk.red('✗') + ' ' + message;
}

/**
 * Format a warning message
 * @param {string} message - Message text
 * @returns {string} Formatted message
 */
export function warning(message) {
  return chalk.yellow('⚠') + ' ' + message;
}

/**
 * Format an info message
 * @param {string} message - Message text
 * @returns {string} Formatted message
 */
export function info(message) {
  return chalk.blue('ℹ') + ' ' + message;
}

/**
 * Format a section header
 * @param {string} title - Section title
 * @returns {string} Formatted header
 */
export function header(title) {
  const line = '─'.repeat(60);
  return `\n${chalk.bold(title)}\n${chalk.gray(line)}`;
}

export default {
  formatWorkflow,
  formatWorkflowTable,
  formatExecution,
  formatExecutionTable,
  formatCredential,
  formatCredentialTable,
  formatVariable,
  formatVariableTable,
  formatWebhook,
  formatDate,
  formatDuration,
  truncate,
  success,
  error,
  warning,
  info,
  header,
};
