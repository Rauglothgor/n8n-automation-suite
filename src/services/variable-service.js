import { n8nClient } from '../n8n-client.js';
import { createLogger } from '../logger.js';
import { getConfig } from '../config.js';
import fs from 'fs/promises';
import path from 'path';

const logger = createLogger('variable-service');

/**
 * Variable Service - High-level operations for variable management
 */
class VariableService {
  /**
   * List all variables
   */
  async listVariables() {
    logger.info('Listing variables', 'listVariables');

    const result = await n8nClient.listVariables();
    const variables = result.data || [];

    return variables.map(v => ({
      id: v.id,
      key: v.key,
      value: v.value,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    }));
  }

  /**
   * Get a variable by ID
   */
  async getVariable(id) {
    logger.info(`Getting variable: ${id}`, 'getVariable');
    return await n8nClient.getVariable(id);
  }

  /**
   * Find a variable by key
   */
  async findByKey(key) {
    logger.info(`Finding variable by key: ${key}`, 'findByKey');

    const variables = await this.listVariables();
    return variables.find(v => v.key === key) || null;
  }

  /**
   * Create a variable
   */
  async createVariable(key, value) {
    logger.info(`Creating variable: ${key}`, 'createVariable');

    // Check if variable with this key already exists
    const existing = await this.findByKey(key);
    if (existing) {
      throw new Error(`Variable with key "${key}" already exists`);
    }

    return await n8nClient.createVariable(key, value);
  }

  /**
   * Update a variable by ID
   */
  async updateVariable(id, value) {
    logger.info(`Updating variable: ${id}`, 'updateVariable');
    return await n8nClient.updateVariable(id, value);
  }

  /**
   * Update a variable by key (create if doesn't exist)
   */
  async upsertVariable(key, value) {
    logger.info(`Upserting variable: ${key}`, 'upsertVariable');

    const existing = await this.findByKey(key);

    if (existing) {
      return await this.updateVariable(existing.id, value);
    } else {
      return await this.createVariable(key, value);
    }
  }

  /**
   * Delete a variable
   */
  async deleteVariable(id) {
    logger.info(`Deleting variable: ${id}`, 'deleteVariable');
    return await n8nClient.deleteVariable(id);
  }

  /**
   * Delete a variable by key
   */
  async deleteByKey(key) {
    logger.info(`Deleting variable by key: ${key}`, 'deleteByKey');

    const variable = await this.findByKey(key);
    if (!variable) {
      throw new Error(`Variable with key "${key}" not found`);
    }

    return await this.deleteVariable(variable.id);
  }

  /**
   * Export all variables to a JSON file
   */
  async exportVariables(filename = null) {
    logger.info('Exporting variables', 'exportVariables');

    const variables = await this.listVariables();
    const config = getConfig();

    const exportData = {
      exportedAt: new Date().toISOString(),
      count: variables.length,
      variables: variables.map(v => ({
        key: v.key,
        value: v.value,
      })),
    };

    const fname = filename || `variables-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const filepath = path.join(config.paths.exports, fname);

    await fs.writeFile(filepath, JSON.stringify(exportData, null, 2));
    logger.info(`Variables exported to: ${fname}`, 'exportVariables');

    return { filename: fname, filepath, count: variables.length };
  }

  /**
   * Import variables from a JSON file
   */
  async importVariables(filename, overwrite = false) {
    logger.info(`Importing variables from: ${filename}`, 'importVariables');

    const config = getConfig();
    const filepath = path.join(config.paths.exports, filename);

    const content = await fs.readFile(filepath, 'utf-8');
    const data = JSON.parse(content);

    const results = {
      imported: [],
      skipped: [],
      errors: [],
    };

    for (const variable of data.variables || []) {
      try {
        const existing = await this.findByKey(variable.key);

        if (existing) {
          if (overwrite) {
            await this.updateVariable(existing.id, variable.value);
            results.imported.push({ key: variable.key, action: 'updated' });
          } else {
            results.skipped.push({ key: variable.key, reason: 'exists' });
          }
        } else {
          await this.createVariable(variable.key, variable.value);
          results.imported.push({ key: variable.key, action: 'created' });
        }
      } catch (error) {
        results.errors.push({ key: variable.key, error: error.message });
      }
    }

    logger.info(
      `Import complete: ${results.imported.length} imported, ${results.skipped.length} skipped, ${results.errors.length} errors`,
      'importVariables'
    );

    return results;
  }

  /**
   * Bulk set multiple variables
   */
  async setVariables(variables) {
    logger.info(`Setting ${Object.keys(variables).length} variables`, 'setVariables');

    const results = {
      success: [],
      errors: [],
    };

    for (const [key, value] of Object.entries(variables)) {
      try {
        await this.upsertVariable(key, value);
        results.success.push(key);
      } catch (error) {
        results.errors.push({ key, error: error.message });
      }
    }

    return results;
  }

  /**
   * Get variable summary
   */
  async getVariableSummary() {
    logger.info('Getting variable summary', 'getVariableSummary');

    const variables = await this.listVariables();

    return {
      total: variables.length,
      variables: variables.map(v => ({
        key: v.key,
        valueLength: v.value?.length || 0,
        updatedAt: v.updatedAt,
      })),
    };
  }
}

export const variableService = new VariableService();
export default variableService;
