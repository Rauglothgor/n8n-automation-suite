import { n8nClient } from '../n8n-client.js';
import { createLogger } from '../logger.js';
import { getConfig } from '../config.js';
import axios from 'axios';

const logger = createLogger('webhook-service');

/**
 * Webhook Service - Discovery and testing of webhook nodes in workflows
 */
class WebhookService {
  /**
   * Find all webhook nodes across all workflows
   */
  async findAllWebhooks() {
    logger.info('Finding all webhooks', 'findAllWebhooks');

    const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = workflowsResult.data || [];

    const webhooks = [];

    for (const wf of workflows) {
      try {
        const fullWorkflow = await n8nClient.getWorkflow(wf.id);
        const webhookNodes = (fullWorkflow.nodes || []).filter(
          node => node.type === 'n8n-nodes-base.webhook'
        );

        for (const node of webhookNodes) {
          webhooks.push(this.buildWebhookInfo(wf, node));
        }
      } catch {
        // Skip workflows we can't access
      }
    }

    return webhooks;
  }

  /**
   * Find webhooks in a specific workflow
   */
  async findWorkflowWebhooks(workflowId) {
    logger.info(`Finding webhooks in workflow: ${workflowId}`, 'findWorkflowWebhooks');

    const workflow = await n8nClient.getWorkflow(workflowId);
    const webhookNodes = (workflow.nodes || []).filter(
      node => node.type === 'n8n-nodes-base.webhook'
    );

    return webhookNodes.map(node => this.buildWebhookInfo(workflow, node));
  }

  /**
   * Build webhook info object
   */
  buildWebhookInfo(workflow, node) {
    const config = getConfig();
    const webhookPath = node.parameters?.path || '';

    // Determine URL format based on n8n configuration
    const baseUrl = config.n8n.url.replace(/\/$/, '');

    return {
      workflowId: workflow.id,
      workflowName: workflow.name,
      workflowActive: workflow.active,
      nodeName: node.name,
      nodeId: node.id,
      path: webhookPath,
      httpMethod: node.parameters?.httpMethod || 'GET',
      testUrl: `${baseUrl}/webhook-test/${webhookPath}`,
      productionUrl: `${baseUrl}/webhook/${webhookPath}`,
      responseMode: node.parameters?.responseMode || 'onReceived',
      responseData: node.parameters?.responseData || 'firstEntryJson',
      responseCode: node.parameters?.responseCode || 200,
      rawBody: node.parameters?.rawBody || false,
      binaryData: node.parameters?.options?.binaryData || false,
      authentication: node.parameters?.authentication || 'none',
    };
  }

  /**
   * Generate a curl command for testing a webhook
   */
  generateCurlCommand(webhook, payload = null, useTestUrl = true) {
    const url = useTestUrl ? webhook.testUrl : webhook.productionUrl;
    const method = webhook.httpMethod;

    let curlParts = [`curl -X ${method}`];

    if (payload) {
      curlParts.push(`-H "Content-Type: application/json"`);
      curlParts.push(`-d '${JSON.stringify(payload)}'`);
    }

    curlParts.push(`"${url}"`);

    return curlParts.join(' \\\n  ');
  }

  /**
   * Test a webhook with a payload
   */
  async testWebhook(webhook, payload = null, useTestUrl = true) {
    logger.info(`Testing webhook: ${webhook.nodeName}`, 'testWebhook');

    const url = useTestUrl ? webhook.testUrl : webhook.productionUrl;
    const method = webhook.httpMethod.toLowerCase();

    const config = {
      method,
      url,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
      validateStatus: () => true, // Accept any status
    };

    if (payload && ['post', 'put', 'patch'].includes(method)) {
      config.data = payload;
    }

    try {
      const startTime = Date.now();
      const response = await axios(config);
      const duration = Date.now() - startTime;

      return {
        success: response.status >= 200 && response.status < 400,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        data: response.data,
        duration,
        url,
        method: webhook.httpMethod,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        url,
        method: webhook.httpMethod,
      };
    }
  }

  /**
   * Test all webhooks in a workflow
   */
  async testWorkflowWebhooks(workflowId, payloads = {}) {
    logger.info(`Testing webhooks in workflow: ${workflowId}`, 'testWorkflowWebhooks');

    const webhooks = await this.findWorkflowWebhooks(workflowId);
    const results = [];

    for (const webhook of webhooks) {
      const payload = payloads[webhook.nodeName] || payloads.default || null;
      const result = await this.testWebhook(webhook, payload, true);
      results.push({
        webhook,
        result,
      });
    }

    return results;
  }

  /**
   * Get summary of all webhooks grouped by workflow
   */
  async getWebhookSummary() {
    logger.info('Getting webhook summary', 'getWebhookSummary');

    const webhooks = await this.findAllWebhooks();

    // Group by workflow
    const byWorkflow = {};
    for (const wh of webhooks) {
      if (!byWorkflow[wh.workflowId]) {
        byWorkflow[wh.workflowId] = {
          workflowId: wh.workflowId,
          workflowName: wh.workflowName,
          workflowActive: wh.workflowActive,
          webhooks: [],
        };
      }
      byWorkflow[wh.workflowId].webhooks.push(wh);
    }

    // Group by HTTP method
    const byMethod = {};
    for (const wh of webhooks) {
      const method = wh.httpMethod;
      if (!byMethod[method]) {
        byMethod[method] = [];
      }
      byMethod[method].push(wh);
    }

    return {
      total: webhooks.length,
      activeWorkflows: Object.values(byWorkflow).filter(w => w.workflowActive).length,
      byWorkflow: Object.values(byWorkflow),
      byMethod: Object.entries(byMethod).map(([method, whs]) => ({
        method,
        count: whs.length,
      })),
    };
  }

  /**
   * Generate documentation for a webhook
   */
  generateWebhookDocs(webhook) {
    const lines = [
      `# Webhook: ${webhook.nodeName}`,
      '',
      `**Workflow:** ${webhook.workflowName} (${webhook.workflowActive ? 'Active' : 'Inactive'})`,
      '',
      '## Endpoints',
      '',
      `- **Test URL:** \`${webhook.testUrl}\``,
      `- **Production URL:** \`${webhook.productionUrl}\``,
      '',
      '## Configuration',
      '',
      `- **HTTP Method:** ${webhook.httpMethod}`,
      `- **Path:** /${webhook.path}`,
      `- **Response Mode:** ${webhook.responseMode}`,
      `- **Authentication:** ${webhook.authentication}`,
      '',
      '## Example Request',
      '',
      '```bash',
      this.generateCurlCommand(webhook, { example: 'data' }, true),
      '```',
      '',
    ];

    return lines.join('\n');
  }

  /**
   * Get response mode explanation
   */
  explainResponseMode(mode) {
    const explanations = {
      onReceived: 'Responds immediately when webhook is called, before workflow execution completes.',
      lastNode: 'Waits for entire workflow to execute and returns data from the last node.',
      responseNode: 'Waits for a specific "Respond to Webhook" node in the workflow.',
    };

    return explanations[mode] || 'Unknown response mode';
  }
}

export const webhookService = new WebhookService();
export default webhookService;
