import axios from 'axios';
import { getConfig } from './config.js';
import { createLogger } from './logger.js';

const logger = createLogger('n8n-client');

/**
 * Create an axios instance configured for n8n API access
 * @returns {import('axios').AxiosInstance}
 */
function createApiClient() {
  const config = getConfig();

  const client = axios.create({
    baseURL: config.n8n.url,
    headers: {
      'X-N8N-API-KEY': config.n8n.apiKey,
      'Content-Type': 'application/json',
    },
    timeout: 30000,
  });

  // Request interceptor for logging
  client.interceptors.request.use(
    (reqConfig) => {
      logger.debug(`${reqConfig.method?.toUpperCase()} ${reqConfig.url}`, 'request');
      return reqConfig;
    },
    (error) => {
      logger.error('Request error', 'request', { error: error.message });
      return Promise.reject(error);
    }
  );

  // Response interceptor for logging and error handling
  client.interceptors.response.use(
    (response) => {
      logger.debug(`Response ${response.status}`, 'response');
      return response;
    },
    (error) => {
      const errorInfo = {
        status: error.response?.status,
        message: error.response?.data?.message || error.message,
        url: error.config?.url,
      };
      logger.error('API error', 'response', errorInfo);
      return Promise.reject(error);
    }
  );

  return client;
}

/**
 * Retry logic for transient failures
 */
async function withRetry(fn, maxRetries = 3, baseDelay = 1000) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = error.response?.status;

      // Only retry on transient errors
      if (status === 429 || (status >= 500 && status < 600)) {
        if (attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt - 1);
          logger.warn(`Retrying after ${delay}ms (attempt ${attempt}/${maxRetries})`, 'retry');
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
      }

      throw error;
    }
  }

  throw lastError;
}

/**
 * n8n API Client
 */
class N8nClient {
  constructor() {
    this.api = null;
  }

  /**
   * Initialize the API client
   */
  init() {
    if (!this.api) {
      this.api = createApiClient();
    }
    return this;
  }

  /**
   * Get the API client, initializing if needed
   */
  getApi() {
    if (!this.api) {
      this.init();
    }
    return this.api;
  }

  // ==================== Workflows ====================

  /**
   * List all workflows
   * @param {object} options - Query options (limit, cursor, active, tags)
   */
  async listWorkflows(options = {}) {
    return withRetry(async () => {
      const params = new URLSearchParams();
      if (options.limit) params.append('limit', options.limit);
      if (options.cursor) params.append('cursor', options.cursor);
      if (options.active !== undefined) params.append('active', options.active);
      if (options.tags) params.append('tags', options.tags);

      const response = await this.getApi().get(`/api/v1/workflows?${params}`);
      return response.data;
    });
  }

  /**
   * Get a workflow by ID
   * @param {string} id - Workflow ID
   */
  async getWorkflow(id) {
    return withRetry(async () => {
      const response = await this.getApi().get(`/api/v1/workflows/${id}`);
      return response.data;
    });
  }

  /**
   * Create a new workflow
   * @param {object} definition - Workflow definition
   */
  async createWorkflow(definition) {
    return withRetry(async () => {
      const response = await this.getApi().post('/api/v1/workflows', definition);
      return response.data;
    });
  }

  /**
   * Update a workflow
   * @param {string} id - Workflow ID
   * @param {object} definition - Updated workflow definition
   */
  async updateWorkflow(id, definition) {
    return withRetry(async () => {
      const response = await this.getApi().put(`/api/v1/workflows/${id}`, definition);
      return response.data;
    });
  }

  /**
   * Delete a workflow
   * @param {string} id - Workflow ID
   */
  async deleteWorkflow(id) {
    return withRetry(async () => {
      const response = await this.getApi().delete(`/api/v1/workflows/${id}`);
      return response.data;
    });
  }

  /**
   * Activate a workflow
   * @param {string} id - Workflow ID
   */
  async activateWorkflow(id) {
    return withRetry(async () => {
      const response = await this.getApi().post(`/api/v1/workflows/${id}/activate`);
      return response.data;
    });
  }

  /**
   * Deactivate a workflow
   * @param {string} id - Workflow ID
   */
  async deactivateWorkflow(id) {
    return withRetry(async () => {
      const response = await this.getApi().post(`/api/v1/workflows/${id}/deactivate`);
      return response.data;
    });
  }

  // ==================== Executions ====================

  /**
   * List executions
   * @param {object} options - Query options
   */
  async listExecutions(options = {}) {
    return withRetry(async () => {
      const params = new URLSearchParams();
      if (options.limit) params.append('limit', options.limit);
      if (options.cursor) params.append('cursor', options.cursor);
      if (options.status) params.append('status', options.status);
      if (options.workflowId) params.append('workflowId', options.workflowId);
      if (options.includeData !== undefined) params.append('includeData', options.includeData);

      const response = await this.getApi().get(`/api/v1/executions?${params}`);
      return response.data;
    });
  }

  /**
   * Get an execution by ID
   * @param {string} id - Execution ID
   */
  async getExecution(id) {
    return withRetry(async () => {
      const response = await this.getApi().get(`/api/v1/executions/${id}`);
      return response.data;
    });
  }

  /**
   * Delete an execution
   * @param {string} id - Execution ID
   */
  async deleteExecution(id) {
    return withRetry(async () => {
      const response = await this.getApi().delete(`/api/v1/executions/${id}`);
      return response.data;
    });
  }

  // ==================== Credentials ====================

  /**
   * List all credentials
   */
  async listCredentials() {
    return withRetry(async () => {
      const response = await this.getApi().get('/api/v1/credentials');
      return response.data;
    });
  }

  /**
   * Get a credential by ID
   * @param {string} id - Credential ID
   */
  async getCredential(id) {
    return withRetry(async () => {
      const response = await this.getApi().get(`/api/v1/credentials/${id}`);
      return response.data;
    });
  }

  /**
   * Create a credential
   * @param {object} data - Credential data (type, name, data)
   */
  async createCredential(data) {
    return withRetry(async () => {
      const response = await this.getApi().post('/api/v1/credentials', data);
      return response.data;
    });
  }

  /**
   * Update a credential
   * @param {string} id - Credential ID
   * @param {object} data - Updated credential data
   */
  async updateCredential(id, data) {
    return withRetry(async () => {
      const response = await this.getApi().patch(`/api/v1/credentials/${id}`, data);
      return response.data;
    });
  }

  /**
   * Delete a credential
   * @param {string} id - Credential ID
   */
  async deleteCredential(id) {
    return withRetry(async () => {
      const response = await this.getApi().delete(`/api/v1/credentials/${id}`);
      return response.data;
    });
  }

  /**
   * Get credential schema/types
   */
  async listCredentialTypes() {
    return withRetry(async () => {
      const response = await this.getApi().get('/api/v1/credentials/schema');
      return response.data;
    });
  }

  // ==================== Variables ====================

  /**
   * List all variables
   */
  async listVariables() {
    return withRetry(async () => {
      const response = await this.getApi().get('/api/v1/variables');
      return response.data;
    });
  }

  /**
   * Get a variable by ID
   * @param {string} id - Variable ID
   */
  async getVariable(id) {
    return withRetry(async () => {
      const response = await this.getApi().get(`/api/v1/variables/${id}`);
      return response.data;
    });
  }

  /**
   * Create a variable
   * @param {string} key - Variable key/name
   * @param {string} value - Variable value
   */
  async createVariable(key, value) {
    return withRetry(async () => {
      const response = await this.getApi().post('/api/v1/variables', { key, value });
      return response.data;
    });
  }

  /**
   * Update a variable
   * @param {string} id - Variable ID
   * @param {string} value - New value
   */
  async updateVariable(id, value) {
    return withRetry(async () => {
      const response = await this.getApi().patch(`/api/v1/variables/${id}`, { value });
      return response.data;
    });
  }

  /**
   * Delete a variable
   * @param {string} id - Variable ID
   */
  async deleteVariable(id) {
    return withRetry(async () => {
      const response = await this.getApi().delete(`/api/v1/variables/${id}`);
      return response.data;
    });
  }

  // ==================== Tags ====================

  /**
   * List all tags
   */
  async listTags() {
    return withRetry(async () => {
      const response = await this.getApi().get('/api/v1/tags');
      return response.data;
    });
  }

  // ==================== Health/Status ====================

  /**
   * Check n8n instance health
   */
  async healthCheck() {
    try {
      const response = await this.getApi().get('/healthz');
      return { healthy: true, status: response.status };
    } catch (error) {
      return { healthy: false, error: error.message };
    }
  }

  /**
   * Test API connectivity
   */
  async testConnection() {
    try {
      await this.listWorkflows({ limit: 1 });
      return { connected: true };
    } catch (error) {
      return {
        connected: false,
        error: error.response?.data?.message || error.message,
        status: error.response?.status,
      };
    }
  }
}

// Export a singleton instance
const client = new N8nClient();

export { client as n8nClient, N8nClient };
export default client;
