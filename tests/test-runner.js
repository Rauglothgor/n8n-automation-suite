#!/usr/bin/env node

/**
 * n8n Automation Suite Test Runner
 *
 * Runs connectivity and functionality tests against the n8n instance.
 */

import chalk from 'chalk';
import { getConfig, getConfigUnsafe } from '../src/config.js';
import { n8nClient } from '../src/n8n-client.js';
import { workflowService } from '../src/services/workflow-service.js';
import { webhookService } from '../src/services/webhook-service.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Test results tracking
const results = {
  passed: 0,
  failed: 0,
  skipped: 0,
  tests: [],
};

/**
 * Run a single test
 */
async function runTest(name, testFn) {
  const startTime = Date.now();

  try {
    await testFn();
    const duration = Date.now() - startTime;
    results.passed++;
    results.tests.push({ name, status: 'passed', duration });
    console.log(`  ${chalk.green('✓')} ${name} ${chalk.gray(`(${duration}ms)`)}`);
    return true;
  } catch (error) {
    const duration = Date.now() - startTime;
    results.failed++;
    results.tests.push({ name, status: 'failed', duration, error: error.message });
    console.log(`  ${chalk.red('✗')} ${name} ${chalk.gray(`(${duration}ms)`)}`);
    console.log(`    ${chalk.red(error.message)}`);
    return false;
  }
}

/**
 * Skip a test
 */
function skipTest(name, reason) {
  results.skipped++;
  results.tests.push({ name, status: 'skipped', reason });
  console.log(`  ${chalk.yellow('○')} ${name} ${chalk.gray(`(skipped: ${reason})`)}`);
}

/**
 * Assert helper
 */
function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

// ==================== Tests ====================

/**
 * Connectivity Tests
 */
async function runConnectivityTests() {
  console.log(chalk.bold('\nConnectivity Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  // Test: Configuration loads
  await runTest('Configuration loads correctly', async () => {
    const config = getConfigUnsafe();
    assert(config.n8n.url, 'N8N_URL should be set');
    assert(config.n8n.apiKey, 'N8N_API_KEY should be set');
  });

  // Test: API is reachable
  await runTest('n8n API is reachable', async () => {
    n8nClient.init();
    const result = await n8nClient.testConnection();
    assert(result.connected, `Connection failed: ${result.error || 'Unknown error'}`);
  });
}

/**
 * Workflow Tests
 */
async function runWorkflowTests() {
  console.log(chalk.bold('\nWorkflow Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  let workflows = [];

  // Test: List workflows
  await runTest('Can list workflows', async () => {
    workflows = await workflowService.listWorkflows();
    assert(Array.isArray(workflows), 'Workflows should be an array');
  });

  // Test: Get workflow details (if workflows exist)
  if (workflows.length > 0) {
    await runTest('Can get workflow details', async () => {
      const details = await workflowService.getWorkflowDetails(workflows[0].id);
      assert(details.id, 'Workflow should have an ID');
      assert(details.name, 'Workflow should have a name');
      assert(Array.isArray(details.nodes), 'Workflow should have nodes array');
    });
  } else {
    skipTest('Can get workflow details', 'No workflows exist');
  }

  // Test: List templates
  await runTest('Can list workflow templates', async () => {
    const templates = await workflowService.listTemplates();
    assert(Array.isArray(templates), 'Templates should be an array');
    assert(templates.length > 0, 'Should have at least one template');
  });
}

/**
 * Credential Tests
 */
async function runCredentialTests() {
  console.log(chalk.bold('\nCredential Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  // Test: List credentials
  await runTest('Can list credentials', async () => {
    const creds = await n8nClient.listCredentials();
    assert(creds.data !== undefined || Array.isArray(creds), 'Should return credentials data');
  });
}

/**
 * Variable Tests
 */
async function runVariableTests() {
  console.log(chalk.bold('\nVariable Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  // Test: List variables
  await runTest('Can list variables', async () => {
    const vars = await n8nClient.listVariables();
    assert(vars.data !== undefined || Array.isArray(vars), 'Should return variables data');
  });
}

/**
 * Execution Tests
 */
async function runExecutionTests() {
  console.log(chalk.bold('\nExecution Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  // Test: List executions
  await runTest('Can list executions', async () => {
    const executions = await n8nClient.listExecutions({ limit: 10 });
    assert(executions.data !== undefined || Array.isArray(executions), 'Should return executions data');
  });
}

/**
 * Webhook Tests
 */
async function runWebhookTests() {
  console.log(chalk.bold('\nWebhook Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  // Test: Find webhooks
  await runTest('Can find webhooks in workflows', async () => {
    const webhooks = await webhookService.findAllWebhooks();
    assert(Array.isArray(webhooks), 'Webhooks should be an array');
  });

  // Test: Webhook summary
  await runTest('Can generate webhook summary', async () => {
    const summary = await webhookService.getWebhookSummary();
    assert(typeof summary.total === 'number', 'Summary should have total count');
  });
}

/**
 * Template Workflow Test
 */
async function runTemplateWorkflowTest() {
  console.log(chalk.bold('\nTemplate Workflow Test'));
  console.log(chalk.gray('─'.repeat(40)));

  let createdWorkflow = null;

  // Test: Create workflow from template
  const passed = await runTest('Can create workflow from template', async () => {
    const testName = `Test Workflow ${Date.now()}`;
    createdWorkflow = await workflowService.createFromTemplate(
      testName,
      'http-webhook-template.json'
    );
    assert(createdWorkflow.id, 'Created workflow should have an ID');
    assert(createdWorkflow.name === testName, 'Workflow name should match');
  });

  if (!passed || !createdWorkflow) {
    skipTest('Can activate workflow', 'Workflow creation failed');
    skipTest('Can deactivate workflow', 'Workflow creation failed');
    skipTest('Can backup workflow', 'Workflow creation failed');
    skipTest('Can delete test workflow', 'Workflow creation failed');
    return;
  }

  // Test: Activate workflow
  await runTest('Can activate workflow', async () => {
    const activated = await workflowService.activateWorkflow(createdWorkflow.id);
    assert(activated, 'Activation should return a result');
  });

  // Test: Deactivate workflow
  await runTest('Can deactivate workflow', async () => {
    const deactivated = await workflowService.deactivateWorkflow(createdWorkflow.id);
    assert(deactivated, 'Deactivation should return a result');
  });

  // Test: Backup workflow
  await runTest('Can backup workflow', async () => {
    const backup = await workflowService.backupWorkflow(createdWorkflow.id);
    assert(backup.filename, 'Backup should have a filename');

    // Verify file exists
    const config = getConfig();
    const filepath = path.join(config.paths.exports, backup.filename);
    await fs.access(filepath);
  });

  // Cleanup: Delete test workflow
  await runTest('Can delete test workflow', async () => {
    await n8nClient.deleteWorkflow(createdWorkflow.id);
  });
}

/**
 * Sample Data Tests
 */
async function runSampleDataTests() {
  console.log(chalk.bold('\nSample Data Tests'));
  console.log(chalk.gray('─'.repeat(40)));

  const sampleDataDir = path.join(__dirname, 'sample-data');

  // Test: Sample data files exist
  await runTest('Sample data files exist', async () => {
    const files = await fs.readdir(sampleDataDir);
    assert(files.length > 0, 'Sample data directory should have files');
  });

  // Test: Sample data files are valid JSON
  await runTest('Sample data files are valid JSON', async () => {
    const files = await fs.readdir(sampleDataDir);
    for (const file of files) {
      if (file.endsWith('.json')) {
        const content = await fs.readFile(path.join(sampleDataDir, file), 'utf-8');
        JSON.parse(content); // Will throw if invalid
      }
    }
  });
}

// ==================== Main ====================

async function main() {
  console.log(chalk.bold('\n═══════════════════════════════════════════════════════'));
  console.log(chalk.bold('          n8n Automation Suite Test Runner'));
  console.log(chalk.bold('═══════════════════════════════════════════════════════\n'));

  const startTime = Date.now();

  try {
    // Run all test suites
    await runConnectivityTests();
    await runWorkflowTests();
    await runCredentialTests();
    await runVariableTests();
    await runExecutionTests();
    await runWebhookTests();
    await runTemplateWorkflowTest();
    await runSampleDataTests();
  } catch (error) {
    console.log(chalk.red(`\nTest suite error: ${error.message}`));
    results.failed++;
  }

  const duration = Date.now() - startTime;

  // Print summary
  console.log(chalk.bold('\n═══════════════════════════════════════════════════════'));
  console.log(chalk.bold('                     Test Summary'));
  console.log(chalk.bold('═══════════════════════════════════════════════════════\n'));

  console.log(`  ${chalk.green('Passed:')}  ${results.passed}`);
  console.log(`  ${chalk.red('Failed:')}  ${results.failed}`);
  console.log(`  ${chalk.yellow('Skipped:')} ${results.skipped}`);
  console.log(`  ${chalk.gray('Duration:')} ${duration}ms`);
  console.log();

  if (results.failed > 0) {
    console.log(chalk.red('Some tests failed. Please check the errors above.\n'));
    process.exit(1);
  } else {
    console.log(chalk.green('All tests passed!\n'));
    process.exit(0);
  }
}

main().catch((error) => {
  console.error(chalk.red(`\nFatal error: ${error.message}`));
  process.exit(1);
});
