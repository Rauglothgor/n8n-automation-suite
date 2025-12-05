import inquirer from 'inquirer';
import chalk from 'chalk';
import { getConfig } from '../config.js';
import { n8nClient } from '../n8n-client.js';
import { workflowService } from '../services/workflow-service.js';
import { executionService } from '../services/execution-service.js';
import { credentialService } from '../services/credential-service.js';
import { variableService } from '../services/variable-service.js';
import { webhookService } from '../services/webhook-service.js';
import { auditService } from '../services/audit-service.js';
import * as fmt from '../utils/formatting.js';

/**
 * Main menu options
 */
const mainMenuChoices = [
  { name: '📊 View Status', value: 'status' },
  { name: '📋 List Workflows', value: 'list-workflows' },
  { name: '🔑 List Credentials', value: 'list-credentials' },
  { name: '📝 List Variables', value: 'list-variables' },
  { name: '🌐 List Webhooks', value: 'list-webhooks' },
  new inquirer.Separator(),
  { name: '➕ Create Workflow from Template', value: 'create-workflow' },
  { name: '🧪 Test Workflow', value: 'test-workflow' },
  { name: '💾 Backup Workflow', value: 'backup-workflow' },
  new inquirer.Separator(),
  { name: '📈 Run Audit', value: 'audit' },
  { name: '❤️ Health Check', value: 'health' },
  { name: '📤 Export Configuration', value: 'export-config' },
  new inquirer.Separator(),
  { name: '🚪 Exit', value: 'exit' },
];

/**
 * Run the interactive CLI
 */
export async function runInteractive() {
  console.log(chalk.bold('\n═══════════════════════════════════════════════════════'));
  console.log(chalk.bold('         n8n Automation Suite - Interactive Mode'));
  console.log(chalk.bold('═══════════════════════════════════════════════════════\n'));

  try {
    getConfig();
    n8nClient.init();

    // Test connection
    const connection = await n8nClient.testConnection();
    if (!connection.connected) {
      console.log(fmt.error(`Cannot connect to n8n: ${connection.error}`));
      console.log(fmt.warning('Please check your .env configuration\n'));
      return;
    }

    console.log(fmt.success('Connected to n8n\n'));
  } catch (err) {
    console.log(fmt.error(err.message));
    return;
  }

  // Main loop
  let running = true;
  while (running) {
    try {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'What would you like to do?',
          choices: mainMenuChoices,
          pageSize: 15,
        },
      ]);

      console.log();

      switch (action) {
        case 'status':
          await showStatus();
          break;
        case 'list-workflows':
          await listWorkflows();
          break;
        case 'list-credentials':
          await listCredentials();
          break;
        case 'list-variables':
          await listVariables();
          break;
        case 'list-webhooks':
          await listWebhooks();
          break;
        case 'create-workflow':
          await createWorkflow();
          break;
        case 'test-workflow':
          await testWorkflow();
          break;
        case 'backup-workflow':
          await backupWorkflow();
          break;
        case 'audit':
          await runAudit();
          break;
        case 'health':
          await runHealthCheck();
          break;
        case 'export-config':
          await exportConfig();
          break;
        case 'exit':
          running = false;
          console.log(chalk.gray('Goodbye!\n'));
          break;
      }
    } catch (err) {
      if (err.name === 'ExitPromptError') {
        running = false;
        console.log(chalk.gray('\nGoodbye!\n'));
      } else {
        console.log(fmt.error(err.message));
      }
    }
  }
}

/**
 * Show status
 */
async function showStatus() {
  const config = getConfig();

  console.log(fmt.header('Status'));
  console.log(`  Environment: ${chalk.cyan(config.environment)}`);
  console.log(`  n8n URL:     ${chalk.cyan(config.n8n.url)}`);

  const workflows = await n8nClient.listWorkflows({ limit: 250 });
  const workflowCount = (workflows.data || []).length;
  const activeCount = (workflows.data || []).filter(w => w.active).length;

  console.log(`  Workflows:   ${workflowCount} (${activeCount} active)`);

  try {
    const creds = await n8nClient.listCredentials();
    console.log(`  Credentials: ${(creds.data || []).length}`);
  } catch {
    // Ignore
  }

  try {
    const vars = await n8nClient.listVariables();
    console.log(`  Variables:   ${(vars.data || []).length}`);
  } catch {
    // Ignore
  }

  console.log();
  await pause();
}

/**
 * List workflows
 */
async function listWorkflows() {
  const workflows = await workflowService.listWorkflows();

  console.log(fmt.header('Workflows'));
  console.log(fmt.formatWorkflowTable(workflows));
  console.log(chalk.gray(`\nTotal: ${workflows.length} workflow(s)\n`));

  const { action } = await inquirer.prompt([
    {
      type: 'list',
      name: 'action',
      message: 'Actions:',
      choices: [
        { name: 'View workflow details', value: 'details' },
        { name: 'Back to menu', value: 'back' },
      ],
    },
  ]);

  if (action === 'details' && workflows.length > 0) {
    const { workflowId } = await inquirer.prompt([
      {
        type: 'list',
        name: 'workflowId',
        message: 'Select workflow:',
        choices: workflows.map(w => ({
          name: `${w.name} (${w.id})`,
          value: w.id,
        })),
      },
    ]);

    const details = await workflowService.getWorkflowDetails(workflowId);
    console.log(fmt.formatWorkflow(details, true));
    console.log();
    await pause();
  }
}

/**
 * List credentials
 */
async function listCredentials() {
  const credentials = await credentialService.listCredentials();

  console.log(fmt.header('Credentials'));
  console.log(fmt.formatCredentialTable(credentials));
  console.log(chalk.gray(`\nTotal: ${credentials.length} credential(s)\n`));

  await pause();
}

/**
 * List variables
 */
async function listVariables() {
  const variables = await variableService.listVariables();

  console.log(fmt.header('Variables'));
  console.log(fmt.formatVariableTable(variables));
  console.log(chalk.gray(`\nTotal: ${variables.length} variable(s)\n`));

  await pause();
}

/**
 * List webhooks
 */
async function listWebhooks() {
  const webhooks = await webhookService.findAllWebhooks();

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

  await pause();
}

/**
 * Create workflow from template
 */
async function createWorkflow() {
  const templates = await workflowService.listTemplates();

  if (templates.length === 0) {
    console.log(fmt.warning('No templates found in workflows/templates/'));
    console.log(fmt.info('Add .json template files to that directory first.\n'));
    await pause();
    return;
  }

  const { templateFile, workflowName } = await inquirer.prompt([
    {
      type: 'list',
      name: 'templateFile',
      message: 'Select template:',
      choices: templates.map(t => ({
        name: `${t.name} (${t.nodeCount} nodes)`,
        value: t.filename,
      })),
    },
    {
      type: 'input',
      name: 'workflowName',
      message: 'Workflow name:',
      validate: (input) => input.trim().length > 0 || 'Name is required',
    },
  ]);

  console.log(`\nCreating workflow "${workflowName}"...`);

  const workflow = await workflowService.createFromTemplate(workflowName, templateFile);

  console.log(fmt.success(`Workflow created: ${workflow.id}`));

  const { activate } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'activate',
      message: 'Activate the workflow now?',
      default: false,
    },
  ]);

  if (activate) {
    await workflowService.activateWorkflow(workflow.id);
    console.log(fmt.success('Workflow activated'));
  }

  console.log();
}

/**
 * Test workflow
 */
async function testWorkflow() {
  const workflows = await workflowService.listWorkflows();

  if (workflows.length === 0) {
    console.log(fmt.info('No workflows found'));
    await pause();
    return;
  }

  const { workflowId } = await inquirer.prompt([
    {
      type: 'list',
      name: 'workflowId',
      message: 'Select workflow to test:',
      choices: workflows.map(w => ({
        name: `${w.name} (${w.id}) ${w.active ? chalk.green('●') : chalk.gray('○')}`,
        value: w.id,
      })),
    },
  ]);

  const webhooks = await webhookService.findWorkflowWebhooks(workflowId);

  if (webhooks.length === 0) {
    console.log(fmt.warning('No webhooks found in this workflow'));
    await pause();
    return;
  }

  console.log(`\nFound ${webhooks.length} webhook(s). Testing...\n`);

  for (const wh of webhooks) {
    console.log(`Testing: ${wh.nodeName} (${wh.httpMethod} ${wh.path})`);
    console.log(chalk.gray(`URL: ${wh.testUrl}`));

    const result = await webhookService.testWebhook(wh, { test: true }, true);

    if (result.success) {
      console.log(fmt.success(`${result.status} ${result.statusText} (${result.duration}ms)`));
    } else {
      console.log(fmt.error(`Failed: ${result.error || result.status}`));
    }
    console.log();
  }

  await pause();
}

/**
 * Backup workflow
 */
async function backupWorkflow() {
  const workflows = await workflowService.listWorkflows();

  if (workflows.length === 0) {
    console.log(fmt.info('No workflows found'));
    await pause();
    return;
  }

  const { workflowId } = await inquirer.prompt([
    {
      type: 'list',
      name: 'workflowId',
      message: 'Select workflow to backup:',
      choices: workflows.map(w => ({
        name: `${w.name} (${w.id})`,
        value: w.id,
      })),
    },
  ]);

  console.log('Creating backup...');

  const result = await workflowService.backupWorkflow(workflowId);

  console.log(fmt.success(`Backup created: ${result.filename}\n`));
  await pause();
}

/**
 * Run audit
 */
async function runAudit() {
  console.log('Running audit... (this may take a moment)\n');

  const summary = await auditService.generateReadableSummary();
  console.log(summary);

  await pause();
}

/**
 * Run health check
 */
async function runHealthCheck() {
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
  console.log();

  await pause();
}

/**
 * Export configuration
 */
async function exportConfig() {
  console.log('Exporting configuration...\n');

  const result = await auditService.exportConfig();

  console.log(fmt.success(`Exported to: ${result.filename}`));
  console.log(chalk.gray(`  Workflows: ${result.workflowCount}`));
  console.log(chalk.gray(`  Credentials: ${result.credentialCount}`));
  console.log(chalk.gray(`  Variables: ${result.variableCount}`));
  console.log();

  await pause();
}

/**
 * Pause and wait for user input
 */
async function pause() {
  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: chalk.gray('Press Enter to continue...'),
    },
  ]);
}

export default { runInteractive };
