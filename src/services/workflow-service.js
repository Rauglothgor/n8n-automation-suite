import { n8nClient } from '../n8n-client.js';
import { createLogger } from '../logger.js';
import { getConfig } from '../config.js';
import { createVersionedFilename, listVersions, parseVersionFilename } from '../utils/versioning.js';
import { validateWorkflowDefinition } from '../utils/validation.js';
import fs from 'fs/promises';
import path from 'path';

const logger = createLogger('workflow-service');

/**
 * Workflow Service - High-level operations for workflow management
 */
class WorkflowService {
  /**
   * List all workflows with summary info
   */
  async listWorkflows(options = {}) {
    logger.info('Listing workflows', 'listWorkflows');

    const result = await n8nClient.listWorkflows(options);
    const workflows = result.data || [];

    // Enhance with summary info
    const enhanced = await Promise.all(
      workflows.map(async (wf) => {
        try {
          const executions = await n8nClient.listExecutions({
            workflowId: wf.id,
            limit: 10,
          });

          const executionData = executions.data || [];
          const errorCount = executionData.filter(e => e.status === 'error' || e.finished === false).length;
          const lastExecution = executionData[0] || null;

          return {
            id: wf.id,
            name: wf.name,
            active: wf.active,
            createdAt: wf.createdAt,
            updatedAt: wf.updatedAt,
            tags: wf.tags || [],
            lastExecution: lastExecution?.startedAt || null,
            lastExecutionStatus: lastExecution?.status || lastExecution?.finished ? 'success' : null,
            recentErrorCount: errorCount,
          };
        } catch {
          return {
            id: wf.id,
            name: wf.name,
            active: wf.active,
            createdAt: wf.createdAt,
            updatedAt: wf.updatedAt,
            tags: wf.tags || [],
            lastExecution: null,
            lastExecutionStatus: null,
            recentErrorCount: 0,
          };
        }
      })
    );

    return enhanced;
  }

  /**
   * Get detailed workflow info including nodes and webhooks
   */
  async getWorkflowDetails(id) {
    logger.info(`Getting workflow details: ${id}`, 'getWorkflowDetails');

    const workflow = await n8nClient.getWorkflow(id);

    // Extract webhook nodes
    const webhookNodes = (workflow.nodes || []).filter(
      node => node.type === 'n8n-nodes-base.webhook'
    );

    // Build webhook URLs
    const config = getConfig();
    const webhooks = webhookNodes.map(node => ({
      name: node.name,
      path: node.parameters?.path || '',
      httpMethod: node.parameters?.httpMethod || 'GET',
      testUrl: `${config.n8n.url}/webhook-test/${node.parameters?.path || ''}`,
      productionUrl: `${config.n8n.url}/webhook/${node.parameters?.path || ''}`,
      responseMode: node.parameters?.responseMode || 'onReceived',
    }));

    // Get recent executions
    const executionsResult = await n8nClient.listExecutions({
      workflowId: id,
      limit: 10,
    });

    return {
      ...workflow,
      webhooks,
      recentExecutions: executionsResult.data || [],
      nodeCount: (workflow.nodes || []).length,
      connectionCount: Object.keys(workflow.connections || {}).length,
    };
  }

  /**
   * Create a workflow from a template
   * @param {string} name - Name for the new workflow
   * @param {string} templateName - Template filename (without path)
   */
  async createFromTemplate(name, templateName) {
    logger.info(`Creating workflow from template: ${templateName}`, 'createFromTemplate');

    const config = getConfig();
    const templatePath = path.join(config.paths.templates, templateName);

    // Read template
    let templateContent;
    try {
      templateContent = await fs.readFile(templatePath, 'utf-8');
    } catch (error) {
      throw new Error(`Template not found: ${templateName}`);
    }

    const template = JSON.parse(templateContent);

    // Prepare workflow definition
    const definition = {
      name,
      nodes: template.nodes || [],
      connections: template.connections || {},
      settings: template.settings || {},
      staticData: template.staticData || null,
    };

    // Validate
    const validation = validateWorkflowDefinition(definition);
    if (!validation.valid) {
      throw new Error(`Invalid workflow definition: ${validation.errors.join(', ')}`);
    }

    // Create
    const created = await n8nClient.createWorkflow(definition);
    logger.info(`Created workflow: ${created.id}`, 'createFromTemplate');

    return created;
  }

  /**
   * Clone an existing workflow
   * @param {string} id - Source workflow ID
   * @param {string} nameSuffix - Suffix for the new workflow name
   */
  async cloneWorkflow(id, nameSuffix = ' (Copy)') {
    logger.info(`Cloning workflow: ${id}`, 'cloneWorkflow');

    const source = await n8nClient.getWorkflow(id);

    const definition = {
      name: `${source.name}${nameSuffix}`,
      nodes: source.nodes || [],
      connections: source.connections || {},
      settings: source.settings || {},
      staticData: null,
    };

    const created = await n8nClient.createWorkflow(definition);
    logger.info(`Cloned workflow to: ${created.id}`, 'cloneWorkflow');

    return created;
  }

  /**
   * Activate a workflow
   * @param {string} id - Workflow ID
   */
  async activateWorkflow(id) {
    logger.info(`Activating workflow: ${id}`, 'activateWorkflow');
    return await n8nClient.activateWorkflow(id);
  }

  /**
   * Deactivate a workflow
   * @param {string} id - Workflow ID
   */
  async deactivateWorkflow(id) {
    logger.info(`Deactivating workflow: ${id}`, 'deactivateWorkflow');
    return await n8nClient.deactivateWorkflow(id);
  }

  /**
   * Backup a workflow to exports directory
   * @param {string} id - Workflow ID
   */
  async backupWorkflow(id) {
    logger.info(`Backing up workflow: ${id}`, 'backupWorkflow');

    const workflow = await n8nClient.getWorkflow(id);
    const config = getConfig();

    const filename = createVersionedFilename(id, workflow.name);
    const filepath = path.join(config.paths.exports, filename);

    await fs.writeFile(filepath, JSON.stringify(workflow, null, 2));
    logger.info(`Workflow backed up to: ${filename}`, 'backupWorkflow');

    return { filename, filepath };
  }

  /**
   * List available backup versions for a workflow
   * @param {string} workflowId - Workflow ID
   */
  async listWorkflowVersions(workflowId) {
    const config = getConfig();
    return await listVersions(config.paths.exports, workflowId);
  }

  /**
   * Restore a workflow from a backup file
   * @param {string} versionFile - Backup filename
   * @param {boolean} overwrite - Whether to overwrite existing workflow
   */
  async rollbackWorkflow(versionFile, overwrite = false) {
    logger.info(`Restoring workflow from: ${versionFile}`, 'rollbackWorkflow');

    const config = getConfig();
    const filepath = path.join(config.paths.exports, versionFile);

    const content = await fs.readFile(filepath, 'utf-8');
    const backup = JSON.parse(content);

    const versionInfo = parseVersionFilename(versionFile);

    if (overwrite && versionInfo.workflowId) {
      // Backup current version first
      try {
        await this.backupWorkflow(versionInfo.workflowId);
      } catch {
        // Workflow may not exist anymore
      }

      // Update existing workflow
      const updated = await n8nClient.updateWorkflow(versionInfo.workflowId, {
        name: backup.name,
        nodes: backup.nodes,
        connections: backup.connections,
        settings: backup.settings,
      });

      logger.info(`Workflow restored (overwritten): ${updated.id}`, 'rollbackWorkflow');
      return updated;
    } else {
      // Create as new workflow
      const definition = {
        name: `${backup.name} (Restored)`,
        nodes: backup.nodes || [],
        connections: backup.connections || {},
        settings: backup.settings || {},
        staticData: null,
      };

      const created = await n8nClient.createWorkflow(definition);
      logger.info(`Workflow restored as new: ${created.id}`, 'rollbackWorkflow');
      return created;
    }
  }

  /**
   * Export all workflows to a single file
   */
  async exportAllWorkflows() {
    logger.info('Exporting all workflows', 'exportAllWorkflows');

    const result = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = result.data || [];

    const fullWorkflows = await Promise.all(
      workflows.map(wf => n8nClient.getWorkflow(wf.id))
    );

    const config = getConfig();
    const filename = `all-workflows-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const filepath = path.join(config.paths.exports, filename);

    await fs.writeFile(filepath, JSON.stringify(fullWorkflows, null, 2));
    logger.info(`All workflows exported to: ${filename}`, 'exportAllWorkflows');

    return { filename, filepath, count: fullWorkflows.length };
  }

  /**
   * List available templates
   */
  async listTemplates() {
    const config = getConfig();

    try {
      const files = await fs.readdir(config.paths.templates);
      const templates = [];

      for (const file of files) {
        if (file.endsWith('.json')) {
          try {
            const content = await fs.readFile(
              path.join(config.paths.templates, file),
              'utf-8'
            );
            const template = JSON.parse(content);
            templates.push({
              filename: file,
              name: template.name || file.replace('.json', ''),
              description: template.description || '',
              nodeCount: (template.nodes || []).length,
            });
          } catch {
            templates.push({
              filename: file,
              name: file.replace('.json', ''),
              description: 'Unable to parse template',
              nodeCount: 0,
            });
          }
        }
      }

      return templates;
    } catch {
      return [];
    }
  }
}

export const workflowService = new WorkflowService();
export default workflowService;
