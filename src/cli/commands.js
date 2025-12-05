#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { getConfig, getConfigUnsafe } from '../config.js';
import { n8nClient } from '../n8n-client.js';
import { workflowService } from '../services/workflow-service.js';
import { executionService } from '../services/execution-service.js';
import { credentialService } from '../services/credential-service.js';
import { variableService } from '../services/variable-service.js';
import { dataTableService } from '../services/data-table-service.js';
import { webhookService } from '../services/webhook-service.js';
import { auditService } from '../services/audit-service.js';
import * as fmt from '../utils/formatting.js';
import fs from 'fs/promises';
import path from 'path';

const program = new Command();

program
  .name('n8n-suite')
  .description('n8n Automation Suite CLI')
  .version('1.0.0');

// ==================== Status Command ====================

program
  .command('status')
  .description('Show n8n connection status and environment info')
  .action(async () => {
    try {
      const config = getConfigUnsafe();

      console.log(chalk.bold('\nn8n Automation Suite Status\n'));
      console.log(chalk.gray('─'.repeat(50)));

      console.log(`Environment: ${chalk.cyan(config.environment)}`);
      console.log(`n8n URL:     ${chalk.cyan(config.n8n.url)}`);
      console.log(`Log Level:   ${chalk.cyan(config.logLevel)}`);
      console.log();

      // Test connection
      console.log('Testing connection...');
      n8nClient.init();
      const result = await n8nClient.testConnection();

      if (result.connected) {
        console.log(fmt.success('Connected to n8n successfully\n'));

        // Get quick stats
        const workflows = await n8nClient.listWorkflows({ limit: 250 });
        const workflowCount = (workflows.data || []).length;
        const activeCount = (workflows.data || []).filter(w => w.active).length;

        console.log(chalk.gray('Quick Stats:'));
        console.log(`  Workflows: ${workflowCount} (${activeCount} active)`);

        try {
          const creds = await n8nClient.listCredentials();
          console.log(`  Credentials: ${(creds.data || []).length}`);
        } catch {
          // Credentials API may not be available
        }

        try {
          const vars = await n8nClient.listVariables();
          console.log(`  Variables: ${(vars.data || []).length}`);
        } catch {
          // Variables API may not be available
        }
      } else {
        console.log(fmt.error(`Connection failed: ${result.error}`));
        if (result.status === 401) {
          console.log(fmt.warning('Check your N8N_API_KEY in .env'));
        }
      }

      console.log();
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

// ==================== List Commands ====================

const listCmd = program
  .command('list')
  .description('List resources');

listCmd
  .command('workflows')
  .description('List all workflows')
  .option('-a, --active', 'Show only active workflows')
  .option('-i, --inactive', 'Show only inactive workflows')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      const workflows = await workflowService.listWorkflows();

      let filtered = workflows;
      if (options.active) {
        filtered = workflows.filter(w => w.active);
      } else if (options.inactive) {
        filtered = workflows.filter(w => !w.active);
      }

      if (options.json) {
        console.log(JSON.stringify(filtered, null, 2));
      } else {
        console.log(fmt.header('Workflows'));
        console.log(fmt.formatWorkflowTable(filtered));
        console.log(chalk.gray(`\nTotal: ${filtered.length} workflow(s)\n`));
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

listCmd
  .command('credentials')
  .description('List all credentials')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      const credentials = await credentialService.listCredentials();

      if (options.json) {
        console.log(JSON.stringify(credentials, null, 2));
      } else {
        console.log(fmt.header('Credentials'));
        console.log(fmt.formatCredentialTable(credentials));
        console.log(chalk.gray(`\nTotal: ${credentials.length} credential(s)\n`));
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

listCmd
  .command('variables')
  .description('List all variables')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      const variables = await variableService.listVariables();

      if (options.json) {
        console.log(JSON.stringify(variables, null, 2));
      } else {
        console.log(fmt.header('Variables'));
        console.log(fmt.formatVariableTable(variables));
        console.log(chalk.gray(`\nTotal: ${variables.length} variable(s)\n`));
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

listCmd
  .command('tables')
  .description('List all data tables')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      const tables = await dataTableService.listTables();

      if (options.json) {
        console.log(JSON.stringify(tables, null, 2));
      } else {
        if (tables.length === 0) {
          console.log(fmt.info('No data tables found (or API not available)'));
        } else {
          console.log(fmt.header('Data Tables'));
          for (const table of tables) {
            console.log(`  ${chalk.bold(table.name)} (ID: ${table.id})`);
            console.log(chalk.gray(`    Rows: ${table.rowCount || 0}`));
          }
          console.log(chalk.gray(`\nTotal: ${tables.length} table(s)\n`));
        }
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

listCmd
  .command('executions')
  .description('List executions')
  .option('-l, --limit <number>', 'Maximum number of executions', '50')
  .option('-s, --status <status>', 'Filter by status (success, error, running)')
  .option('-w, --workflow <id>', 'Filter by workflow ID')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      const executions = await executionService.listExecutions({
        limit: parseInt(options.limit, 10),
        status: options.status,
        workflowId: options.workflow,
      });

      if (options.json) {
        console.log(JSON.stringify(executions, null, 2));
      } else {
        console.log(fmt.header('Executions'));
        console.log(fmt.formatExecutionTable(executions));
        console.log(chalk.gray(`\nShowing ${executions.length} execution(s)\n`));
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

listCmd
  .command('webhooks')
  .description('List all webhooks')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      const webhooks = await webhookService.findAllWebhooks();

      if (options.json) {
        console.log(JSON.stringify(webhooks, null, 2));
      } else {
        console.log(fmt.header('Webhooks'));
        if (webhooks.length === 0) {
          console.log(fmt.info('No webhooks found'));
        } else {
          for (const wh of webhooks) {
            console.log(fmt.formatWebhook(wh));
            console.log();
          }
          console.log(chalk.gray(`Total: ${webhooks.length} webhook(s)\n`));
        }
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

listCmd
  .command('templates')
  .description('List available workflow templates')
  .action(async () => {
    try {
      getConfig();
      const templates = await workflowService.listTemplates();

      console.log(fmt.header('Workflow Templates'));

      if (templates.length === 0) {
        console.log(fmt.info('No templates found in workflows/templates/'));
      } else {
        for (const tpl of templates) {
          console.log(`  ${chalk.bold(tpl.filename)}`);
          console.log(chalk.gray(`    Name: ${tpl.name}`));
          if (tpl.description) {
            console.log(chalk.gray(`    Description: ${tpl.description}`));
          }
          console.log(chalk.gray(`    Nodes: ${tpl.nodeCount}`));
          console.log();
        }
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

// ==================== Describe Commands ====================

const describeCmd = program
  .command('describe')
  .description('Show detailed information about a resource');

describeCmd
  .command('workflow <id>')
  .description('Show detailed workflow information')
  .option('--json', 'Output as JSON')
  .action(async (id, options) => {
    try {
      getConfig();
      const workflow = await workflowService.getWorkflowDetails(id);

      if (options.json) {
        console.log(JSON.stringify(workflow, null, 2));
      } else {
        console.log(fmt.header(`Workflow: ${workflow.name}`));
        console.log(fmt.formatWorkflow(workflow, true));
        console.log();

        if (workflow.webhooks && workflow.webhooks.length > 0) {
          console.log(chalk.bold('Webhooks:'));
          for (const wh of workflow.webhooks) {
            console.log(fmt.formatWebhook(wh));
          }
          console.log();
        }

        if (workflow.recentExecutions && workflow.recentExecutions.length > 0) {
          console.log(chalk.bold('Recent Executions:'));
          for (const exec of workflow.recentExecutions.slice(0, 5)) {
            const status = exec.status === 'success' || exec.finished === true
              ? chalk.green('✓')
              : chalk.red('✗');
            console.log(`  ${status} ${exec.id} - ${fmt.formatDate(exec.startedAt)}`);
          }
          console.log();
        }
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

describeCmd
  .command('execution <id>')
  .description('Show detailed execution information')
  .option('--json', 'Output as JSON')
  .action(async (id, options) => {
    try {
      getConfig();
      const execution = await executionService.getExecutionDetails(id);

      if (options.json) {
        console.log(JSON.stringify(execution, null, 2));
      } else {
        console.log(fmt.header(`Execution: ${id}`));
        console.log(fmt.formatExecution(execution, true));
        console.log();
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

describeCmd
  .command('credential <id>')
  .description('Show detailed credential information')
  .option('--json', 'Output as JSON')
  .action(async (id, options) => {
    try {
      getConfig();
      const credential = await credentialService.getCredentialDetails(id);

      if (options.json) {
        console.log(JSON.stringify(credential, null, 2));
      } else {
        console.log(fmt.header(`Credential: ${credential.name}`));
        console.log(fmt.formatCredential(credential));

        if (credential.usedInWorkflows && credential.usedInWorkflows.length > 0) {
          console.log(chalk.bold('\nUsed in Workflows:'));
          for (const wf of credential.usedInWorkflows) {
            const status = wf.active ? chalk.green('●') : chalk.gray('○');
            console.log(`  ${status} ${wf.name} (${wf.id})`);
          }
        }
        console.log();
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

describeCmd
  .command('table <id>')
  .description('Show detailed data table information')
  .option('-r, --rows <number>', 'Number of rows to preview', '10')
  .option('--json', 'Output as JSON')
  .action(async (id, options) => {
    try {
      getConfig();
      const table = await dataTableService.getTable(id);
      const rows = await dataTableService.previewTable(id, parseInt(options.rows, 10));

      if (options.json) {
        console.log(JSON.stringify({ table, rows }, null, 2));
      } else {
        console.log(fmt.header(`Data Table: ${table.name || id}`));
        console.log(`  ID: ${table.id}`);
        console.log(`  Rows: ${table.rowCount || 'Unknown'}`);

        if (rows.length > 0) {
          console.log(chalk.bold('\nPreview:'));
          console.log(JSON.stringify(rows, null, 2));
        }
        console.log();
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

// ==================== Workflow Commands ====================

program
  .command('create-workflow <name> <template>')
  .description('Create a workflow from a template')
  .action(async (name, template) => {
    try {
      getConfig();
      console.log(`Creating workflow "${name}" from template "${template}"...`);

      const workflow = await workflowService.createFromTemplate(name, template);

      console.log(fmt.success(`Workflow created: ${workflow.id}`));
      console.log(fmt.info(`Activate with: node src/cli/commands.js activate-workflow ${workflow.id}`));
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('activate-workflow <id>')
  .description('Activate a workflow')
  .action(async (id) => {
    try {
      getConfig();
      await workflowService.activateWorkflow(id);
      console.log(fmt.success(`Workflow ${id} activated`));
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('deactivate-workflow <id>')
  .description('Deactivate a workflow')
  .action(async (id) => {
    try {
      getConfig();
      await workflowService.deactivateWorkflow(id);
      console.log(fmt.success(`Workflow ${id} deactivated`));
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('backup-workflow <id>')
  .description('Backup a workflow to exports directory')
  .action(async (id) => {
    try {
      getConfig();
      const result = await workflowService.backupWorkflow(id);
      console.log(fmt.success(`Workflow backed up to: ${result.filename}`));
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('rollback-workflow <id> <version-file>')
  .description('Restore a workflow from a backup')
  .option('--overwrite', 'Overwrite existing workflow instead of creating new')
  .action(async (id, versionFile, options) => {
    try {
      getConfig();
      const workflow = await workflowService.rollbackWorkflow(versionFile, options.overwrite);
      console.log(fmt.success(`Workflow restored: ${workflow.id}`));
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('list-versions <workflow-id>')
  .description('List backup versions for a workflow')
  .action(async (workflowId) => {
    try {
      getConfig();
      const versions = await workflowService.listWorkflowVersions(workflowId);

      console.log(fmt.header(`Backup Versions for Workflow ${workflowId}`));

      if (versions.length === 0) {
        console.log(fmt.info('No backups found'));
      } else {
        for (const v of versions) {
          console.log(`  ${chalk.bold(v.filename)}`);
          console.log(chalk.gray(`    Created: ${fmt.formatDate(v.createdAt)}`));
          console.log(chalk.gray(`    Size: ${Math.round(v.size / 1024)}KB`));
        }
      }
      console.log();
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

// ==================== Test Commands ====================

program
  .command('test-workflow <id>')
  .description('Test a workflow webhook with sample data')
  .option('-d, --data <path>', 'Path to JSON file with test data')
  .action(async (id, options) => {
    try {
      getConfig();
      console.log(`Testing workflow ${id}...`);

      const webhooks = await webhookService.findWorkflowWebhooks(id);

      if (webhooks.length === 0) {
        console.log(fmt.warning('No webhooks found in this workflow'));
        return;
      }

      let payload = null;
      if (options.data) {
        const content = await fs.readFile(options.data, 'utf-8');
        payload = JSON.parse(content);
      }

      for (const wh of webhooks) {
        console.log(`\nTesting webhook: ${wh.nodeName} (${wh.httpMethod} ${wh.path})`);
        console.log(chalk.gray(`URL: ${wh.testUrl}`));

        const result = await webhookService.testWebhook(wh, payload, true);

        if (result.success) {
          console.log(fmt.success(`Response: ${result.status} ${result.statusText} (${result.duration}ms)`));
          if (result.data) {
            console.log(chalk.gray('Response data:'));
            console.log(JSON.stringify(result.data, null, 2));
          }
        } else {
          console.log(fmt.error(`Failed: ${result.error || result.status}`));
        }
      }
      console.log();
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

// ==================== Audit & Export Commands ====================

program
  .command('audit')
  .description('Run a comprehensive environment audit')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();

      if (options.json) {
        const report = await auditService.generateAuditReport({ export: false });
        console.log(JSON.stringify(report, null, 2));
      } else {
        const summary = await auditService.generateReadableSummary();
        console.log(summary);
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('health')
  .description('Quick health check')
  .action(async () => {
    try {
      getConfig();
      const result = await auditService.healthCheck();

      console.log(fmt.header('Health Check'));

      for (const check of result.checks) {
        const icon = check.passed ? chalk.green('✓') : chalk.red('✗');
        console.log(`  ${icon} ${check.name}: ${check.message}`);
      }

      console.log();
      console.log(result.healthy
        ? fmt.success('All checks passed')
        : fmt.error('Some checks failed')
      );
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('export-config')
  .description('Export complete environment configuration')
  .action(async () => {
    try {
      getConfig();
      console.log('Exporting environment configuration...');

      const result = await auditService.exportConfig();

      console.log(fmt.success(`Configuration exported to: ${result.filename}`));
      console.log(chalk.gray(`  Workflows: ${result.workflowCount}`));
      console.log(chalk.gray(`  Credentials: ${result.credentialCount}`));
      console.log(chalk.gray(`  Variables: ${result.variableCount}`));
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('export-tables')
  .description('Export all data tables to files')
  .option('-f, --format <format>', 'Export format (json, csv)', 'json')
  .action(async (options) => {
    try {
      getConfig();
      const tables = await dataTableService.listTables();

      if (tables.length === 0) {
        console.log(fmt.info('No data tables found'));
        return;
      }

      console.log(`Exporting ${tables.length} table(s)...`);

      for (const table of tables) {
        try {
          const result = options.format === 'csv'
            ? await dataTableService.exportToCSV(table.id)
            : await dataTableService.exportToJSON(table.id);

          console.log(fmt.success(`${table.name}: ${result.filename} (${result.rowCount} rows)`));
        } catch (err) {
          console.log(fmt.error(`${table.name}: ${err.message}`));
        }
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('export-credentials')
  .description('Export credential metadata (no secrets)')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    try {
      getConfig();
      console.log('Exporting credential metadata...');

      const credentials = await credentialService.listCredentials();
      const usage = await credentialService.getCredentialUsage();

      const exportData = {
        exportedAt: new Date().toISOString(),
        count: credentials.length,
        credentials: usage.map(c => ({
          id: c.id,
          name: c.name,
          type: c.type,
          usageCount: c.usageCount,
          workflows: c.workflows.map(w => ({ id: w.id, name: w.name })),
        })),
      };

      if (options.json) {
        console.log(JSON.stringify(exportData, null, 2));
      } else {
        const config = getConfig();
        const filename = `credentials-metadata-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        const filepath = path.join(config.paths.exports, filename);
        await fs.writeFile(filepath, JSON.stringify(exportData, null, 2));

        console.log(fmt.success(`Credential metadata exported to: ${filename}`));
        console.log(chalk.gray(`  Total credentials: ${credentials.length}`));

        const unused = usage.filter(c => c.usageCount === 0);
        if (unused.length > 0) {
          console.log(chalk.yellow(`  Unused credentials: ${unused.length}`));
        }
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

program
  .command('list-backups')
  .description('List all workflow backups')
  .action(async () => {
    try {
      const config = getConfig();
      const { listVersions } = await import('../utils/versioning.js');

      const versions = await listVersions(config.paths.exports);

      console.log(fmt.header('Workflow Backups'));

      if (versions.length === 0) {
        console.log(fmt.info('No backups found in workflows/exports/'));
      } else {
        // Group by workflow ID
        const byWorkflow = {};
        for (const v of versions) {
          const wfId = v.workflowId || 'unknown';
          if (!byWorkflow[wfId]) {
            byWorkflow[wfId] = [];
          }
          byWorkflow[wfId].push(v);
        }

        for (const [wfId, backups] of Object.entries(byWorkflow)) {
          console.log(chalk.bold(`\n  Workflow: ${wfId}`));
          for (const b of backups.slice(0, 5)) {
            console.log(chalk.gray(`    ${b.filename}`));
            console.log(chalk.gray(`      Created: ${fmt.formatDate(b.createdAt)} | Size: ${Math.round(b.size / 1024)}KB`));
          }
          if (backups.length > 5) {
            console.log(chalk.gray(`    ... and ${backups.length - 5} more`));
          }
        }

        console.log(chalk.gray(`\nTotal: ${versions.length} backup(s)\n`));
      }
    } catch (err) {
      console.error(fmt.error(err.message));
      process.exit(1);
    }
  });

// ==================== Interactive Mode ====================

program
  .command('interactive')
  .description('Start interactive mode')
  .action(async () => {
    const { runInteractive } = await import('./interactive.js');
    await runInteractive();
  });

// Parse and execute
program.parse();
