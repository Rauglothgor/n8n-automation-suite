import { n8nClient } from '../n8n-client.js';
import { createLogger } from '../logger.js';

const logger = createLogger('credential-service');

/**
 * Credential Service - High-level operations for credential management
 */
class CredentialService {
  /**
   * List all credentials with metadata
   */
  async listCredentials() {
    logger.info('Listing credentials', 'listCredentials');

    const result = await n8nClient.listCredentials();
    const credentials = result.data || [];

    return credentials.map(cred => ({
      id: cred.id,
      name: cred.name,
      type: cred.type,
      createdAt: cred.createdAt,
      updatedAt: cred.updatedAt,
    }));
  }

  /**
   * Get credential details (without secret data)
   */
  async getCredentialDetails(id) {
    logger.info(`Getting credential details: ${id}`, 'getCredentialDetails');

    const credential = await n8nClient.getCredential(id);

    // Find which workflows use this credential
    const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = workflowsResult.data || [];

    const usedInWorkflows = [];

    for (const wf of workflows) {
      try {
        const fullWorkflow = await n8nClient.getWorkflow(wf.id);
        const usesCredential = (fullWorkflow.nodes || []).some(node => {
          const creds = node.credentials || {};
          return Object.values(creds).some(c => c.id === id);
        });

        if (usesCredential) {
          usedInWorkflows.push({
            id: wf.id,
            name: wf.name,
            active: wf.active,
          });
        }
      } catch {
        // Skip workflows we can't access
      }
    }

    return {
      id: credential.id,
      name: credential.name,
      type: credential.type,
      createdAt: credential.createdAt,
      updatedAt: credential.updatedAt,
      usedInWorkflows,
      usageCount: usedInWorkflows.length,
    };
  }

  /**
   * Find credentials used in workflows
   */
  async getCredentialUsage() {
    logger.info('Analyzing credential usage', 'getCredentialUsage');

    const credentialsResult = await n8nClient.listCredentials();
    const credentials = credentialsResult.data || [];

    const workflowsResult = await n8nClient.listWorkflows({ limit: 250 });
    const workflows = workflowsResult.data || [];

    // Map credential ID to usage info
    const usageMap = new Map();

    for (const cred of credentials) {
      usageMap.set(cred.id, {
        id: cred.id,
        name: cred.name,
        type: cred.type,
        workflows: [],
      });
    }

    // Check each workflow for credential usage
    for (const wf of workflows) {
      try {
        const fullWorkflow = await n8nClient.getWorkflow(wf.id);

        for (const node of fullWorkflow.nodes || []) {
          const creds = node.credentials || {};

          for (const credRef of Object.values(creds)) {
            if (credRef.id && usageMap.has(credRef.id)) {
              const usage = usageMap.get(credRef.id);
              if (!usage.workflows.some(w => w.id === wf.id)) {
                usage.workflows.push({
                  id: wf.id,
                  name: wf.name,
                  active: wf.active,
                  nodeName: node.name,
                });
              }
            }
          }
        }
      } catch {
        // Skip workflows we can't access
      }
    }

    return Array.from(usageMap.values()).map(u => ({
      ...u,
      usageCount: u.workflows.length,
    }));
  }

  /**
   * Find unused credentials
   */
  async findUnusedCredentials() {
    logger.info('Finding unused credentials', 'findUnusedCredentials');

    const usage = await this.getCredentialUsage();
    return usage.filter(cred => cred.usageCount === 0);
  }

  /**
   * Create a credential
   */
  async createCredential(type, name, data) {
    logger.info(`Creating credential: ${name} (${type})`, 'createCredential');

    const created = await n8nClient.createCredential({
      type,
      name,
      data,
    });

    return created;
  }

  /**
   * Update a credential
   */
  async updateCredential(id, data) {
    logger.info(`Updating credential: ${id}`, 'updateCredential');

    const updated = await n8nClient.updateCredential(id, data);
    return updated;
  }

  /**
   * Delete a credential
   */
  async deleteCredential(id) {
    logger.info(`Deleting credential: ${id}`, 'deleteCredential');

    // Check if credential is in use
    const details = await this.getCredentialDetails(id);

    if (details.usageCount > 0) {
      throw new Error(
        `Credential is used in ${details.usageCount} workflow(s): ${details.usedInWorkflows.map(w => w.name).join(', ')}`
      );
    }

    return await n8nClient.deleteCredential(id);
  }

  /**
   * Get credential types (schema)
   */
  async listCredentialTypes() {
    logger.info('Listing credential types', 'listCredentialTypes');

    try {
      const result = await n8nClient.listCredentialTypes();
      return result.data || result || [];
    } catch {
      // This endpoint may not be available in all n8n versions
      return [];
    }
  }

  /**
   * Get summary of credentials by type
   */
  async getCredentialSummary() {
    logger.info('Getting credential summary', 'getCredentialSummary');

    const credentials = await this.listCredentials();

    const byType = {};
    for (const cred of credentials) {
      if (!byType[cred.type]) {
        byType[cred.type] = [];
      }
      byType[cred.type].push(cred);
    }

    return {
      total: credentials.length,
      byType: Object.entries(byType).map(([type, creds]) => ({
        type,
        count: creds.length,
        credentials: creds,
      })),
    };
  }
}

export const credentialService = new CredentialService();
export default credentialService;
