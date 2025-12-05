import { n8nClient } from '../n8n-client.js';
import { createLogger } from '../logger.js';
import { getConfig } from '../config.js';
import fs from 'fs/promises';
import path from 'path';

const logger = createLogger('data-table-service');

/**
 * Data Table Service - High-level operations for n8n data tables
 * Note: Data tables API may vary by n8n version. This implementation
 * provides a framework that can be adapted as needed.
 */
class DataTableService {
  constructor() {
    this.api = null;
  }

  /**
   * Get the API client
   */
  getApi() {
    if (!this.api) {
      this.api = n8nClient.getApi();
    }
    return this.api;
  }

  /**
   * List all data tables
   */
  async listTables() {
    logger.info('Listing data tables', 'listTables');

    try {
      // Try the data tables endpoint (may not exist in all versions)
      const response = await this.getApi().get('/api/v1/data-tables');
      const tables = response.data?.data || response.data || [];

      return tables.map(t => ({
        id: t.id,
        name: t.name,
        description: t.description || '',
        rowCount: t.rowCount || 0,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      }));
    } catch (error) {
      if (error.response?.status === 404) {
        logger.warn('Data tables API not available in this n8n version', 'listTables');
        return [];
      }
      throw error;
    }
  }

  /**
   * Get a data table by ID
   */
  async getTable(id) {
    logger.info(`Getting data table: ${id}`, 'getTable');

    try {
      const response = await this.getApi().get(`/api/v1/data-tables/${id}`);
      return response.data;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Data table not found: ${id}`);
      }
      throw error;
    }
  }

  /**
   * Get rows from a data table
   */
  async getTableRows(tableId, options = {}) {
    logger.info(`Getting rows from table: ${tableId}`, 'getTableRows');

    const params = new URLSearchParams();
    if (options.limit) params.append('limit', options.limit);
    if (options.offset) params.append('offset', options.offset);

    try {
      const response = await this.getApi().get(
        `/api/v1/data-tables/${tableId}/rows?${params}`
      );

      const rows = response.data?.data || response.data || [];

      // Warn if table is large
      if (rows.length >= (options.limit || 100)) {
        logger.warn(
          `Table may contain more rows than returned. Consider using pagination.`,
          'getTableRows'
        );
      }

      return rows;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Data table not found: ${tableId}`);
      }
      throw error;
    }
  }

  /**
   * Preview table data (first N rows)
   */
  async previewTable(tableId, limit = 10) {
    logger.info(`Previewing table: ${tableId}`, 'previewTable');
    return this.getTableRows(tableId, { limit });
  }

  /**
   * Insert a row into a data table
   */
  async insertRow(tableId, data) {
    logger.info(`Inserting row into table: ${tableId}`, 'insertRow');

    try {
      const response = await this.getApi().post(
        `/api/v1/data-tables/${tableId}/rows`,
        data
      );
      return response.data;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Data table not found: ${tableId}`);
      }
      throw error;
    }
  }

  /**
   * Update a row in a data table
   */
  async updateRow(tableId, rowId, data) {
    logger.info(`Updating row ${rowId} in table: ${tableId}`, 'updateRow');

    try {
      const response = await this.getApi().patch(
        `/api/v1/data-tables/${tableId}/rows/${rowId}`,
        data
      );
      return response.data;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Row or table not found: ${tableId}/${rowId}`);
      }
      throw error;
    }
  }

  /**
   * Delete a row from a data table
   */
  async deleteRow(tableId, rowId) {
    logger.info(`Deleting row ${rowId} from table: ${tableId}`, 'deleteRow');

    try {
      const response = await this.getApi().delete(
        `/api/v1/data-tables/${tableId}/rows/${rowId}`
      );
      return response.data;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Row or table not found: ${tableId}/${rowId}`);
      }
      throw error;
    }
  }

  /**
   * Export a table to CSV
   */
  async exportToCSV(tableId, outputPath = null) {
    logger.info(`Exporting table ${tableId} to CSV`, 'exportToCSV');

    const table = await this.getTable(tableId);
    const rows = await this.getTableRows(tableId, { limit: 10000 });

    if (rows.length === 0) {
      throw new Error('No rows to export');
    }

    // Get headers from first row
    const headers = Object.keys(rows[0]);

    // Build CSV content
    const csvLines = [
      headers.join(','),
      ...rows.map(row =>
        headers.map(h => {
          const val = row[h];
          if (val === null || val === undefined) return '';
          const str = String(val);
          // Escape quotes and wrap in quotes if contains comma or newline
          if (str.includes(',') || str.includes('\n') || str.includes('"')) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        }).join(',')
      ),
    ];

    const csvContent = csvLines.join('\n');

    // Write to file
    const config = getConfig();
    const filename = outputPath || `table-${tableId}-${table.name || 'export'}-${Date.now()}.csv`;
    const filepath = path.join(config.paths.exports, filename);

    await fs.writeFile(filepath, csvContent, 'utf-8');
    logger.info(`Table exported to: ${filename}`, 'exportToCSV');

    return { filename, filepath, rowCount: rows.length };
  }

  /**
   * Export a table to JSON
   */
  async exportToJSON(tableId, outputPath = null) {
    logger.info(`Exporting table ${tableId} to JSON`, 'exportToJSON');

    const table = await this.getTable(tableId);
    const rows = await this.getTableRows(tableId, { limit: 10000 });

    const exportData = {
      exportedAt: new Date().toISOString(),
      table: {
        id: table.id,
        name: table.name,
        description: table.description,
      },
      rowCount: rows.length,
      rows,
    };

    const config = getConfig();
    const filename = outputPath || `table-${tableId}-${table.name || 'export'}-${Date.now()}.json`;
    const filepath = path.join(config.paths.exports, filename);

    await fs.writeFile(filepath, JSON.stringify(exportData, null, 2));
    logger.info(`Table exported to: ${filename}`, 'exportToJSON');

    return { filename, filepath, rowCount: rows.length };
  }

  /**
   * Import data from JSON file into a table
   */
  async importFromJSON(tableId, filename) {
    logger.info(`Importing into table ${tableId} from: ${filename}`, 'importFromJSON');

    const config = getConfig();
    const filepath = path.join(config.paths.exports, filename);

    const content = await fs.readFile(filepath, 'utf-8');
    const data = JSON.parse(content);

    const rows = data.rows || data;

    const results = {
      success: 0,
      errors: [],
    };

    for (const row of rows) {
      try {
        await this.insertRow(tableId, row);
        results.success++;
      } catch (error) {
        results.errors.push({ row, error: error.message });
      }
    }

    logger.info(
      `Import complete: ${results.success} rows inserted, ${results.errors.length} errors`,
      'importFromJSON'
    );

    return results;
  }

  /**
   * Get summary of all tables
   */
  async getTableSummary() {
    logger.info('Getting table summary', 'getTableSummary');

    const tables = await this.listTables();

    return {
      total: tables.length,
      totalRows: tables.reduce((sum, t) => sum + (t.rowCount || 0), 0),
      tables: tables.map(t => ({
        id: t.id,
        name: t.name,
        rowCount: t.rowCount || 0,
      })),
    };
  }
}

export const dataTableService = new DataTableService();
export default dataTableService;
