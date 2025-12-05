/**
 * Validation utilities for n8n workflow definitions and data
 */

/**
 * Validate a workflow definition
 * @param {object} definition - Workflow definition to validate
 * @returns {object} Validation result { valid: boolean, errors: string[] }
 */
export function validateWorkflowDefinition(definition) {
  const errors = [];

  // Check required fields
  if (!definition) {
    errors.push('Workflow definition is required');
    return { valid: false, errors };
  }

  if (!definition.name || typeof definition.name !== 'string') {
    errors.push('Workflow name is required and must be a string');
  }

  if (definition.name && definition.name.length > 128) {
    errors.push('Workflow name must be 128 characters or less');
  }

  // Validate nodes
  if (!definition.nodes) {
    errors.push('Workflow must have a nodes array');
  } else if (!Array.isArray(definition.nodes)) {
    errors.push('Nodes must be an array');
  } else {
    // Validate each node
    const nodeNames = new Set();

    for (let i = 0; i < definition.nodes.length; i++) {
      const node = definition.nodes[i];
      const nodePrefix = `Node[${i}]`;

      if (!node.name) {
        errors.push(`${nodePrefix}: name is required`);
      } else {
        if (nodeNames.has(node.name)) {
          errors.push(`${nodePrefix}: duplicate node name "${node.name}"`);
        }
        nodeNames.add(node.name);
      }

      if (!node.type) {
        errors.push(`${nodePrefix}: type is required`);
      }

      if (node.position) {
        if (!Array.isArray(node.position) || node.position.length !== 2) {
          errors.push(`${nodePrefix}: position must be an array of [x, y]`);
        }
      }
    }
  }

  // Validate connections
  if (definition.connections && typeof definition.connections !== 'object') {
    errors.push('Connections must be an object');
  }

  // Validate settings
  if (definition.settings && typeof definition.settings !== 'object') {
    errors.push('Settings must be an object');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate a data table row against a schema
 * @param {object} schema - Schema definition { field: type }
 * @param {object} row - Row data to validate
 * @returns {object} Validation result { valid: boolean, errors: string[] }
 */
export function validateDataTableRow(schema, row) {
  const errors = [];

  if (!row || typeof row !== 'object') {
    errors.push('Row data is required and must be an object');
    return { valid: false, errors };
  }

  for (const [field, expectedType] of Object.entries(schema)) {
    const value = row[field];

    if (value === undefined && expectedType.includes('required')) {
      errors.push(`Field "${field}" is required`);
      continue;
    }

    if (value !== undefined && value !== null) {
      const actualType = typeof value;
      const baseType = expectedType.replace('required', '').trim();

      if (baseType === 'number' && actualType !== 'number') {
        errors.push(`Field "${field}" must be a number`);
      } else if (baseType === 'string' && actualType !== 'string') {
        errors.push(`Field "${field}" must be a string`);
      } else if (baseType === 'boolean' && actualType !== 'boolean') {
        errors.push(`Field "${field}" must be a boolean`);
      } else if (baseType === 'date' && isNaN(Date.parse(value))) {
        errors.push(`Field "${field}" must be a valid date`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate a variable definition
 * @param {object} variable - Variable to validate { key, value }
 * @returns {object} Validation result { valid: boolean, errors: string[] }
 */
export function validateVariable(variable) {
  const errors = [];

  if (!variable) {
    errors.push('Variable is required');
    return { valid: false, errors };
  }

  if (!variable.key || typeof variable.key !== 'string') {
    errors.push('Variable key is required and must be a string');
  }

  if (variable.key) {
    if (variable.key.length > 128) {
      errors.push('Variable key must be 128 characters or less');
    }

    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(variable.key)) {
      errors.push('Variable key must start with a letter or underscore and contain only alphanumeric characters and underscores');
    }
  }

  if (variable.value === undefined) {
    errors.push('Variable value is required');
  } else if (typeof variable.value !== 'string') {
    errors.push('Variable value must be a string');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate a credential definition
 * @param {object} credential - Credential to validate
 * @returns {object} Validation result { valid: boolean, errors: string[] }
 */
export function validateCredential(credential) {
  const errors = [];

  if (!credential) {
    errors.push('Credential is required');
    return { valid: false, errors };
  }

  if (!credential.type || typeof credential.type !== 'string') {
    errors.push('Credential type is required and must be a string');
  }

  if (!credential.name || typeof credential.name !== 'string') {
    errors.push('Credential name is required and must be a string');
  }

  if (!credential.data || typeof credential.data !== 'object') {
    errors.push('Credential data is required and must be an object');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate an execution filter
 * @param {object} filter - Filter options to validate
 * @returns {object} Validation result { valid: boolean, errors: string[], sanitized: object }
 */
export function validateExecutionFilter(filter) {
  const errors = [];
  const sanitized = {};

  if (filter.limit !== undefined) {
    const limit = parseInt(filter.limit, 10);
    if (isNaN(limit) || limit < 1 || limit > 250) {
      errors.push('Limit must be a number between 1 and 250');
    } else {
      sanitized.limit = limit;
    }
  }

  if (filter.status !== undefined) {
    const validStatuses = ['success', 'error', 'running', 'waiting', 'crashed'];
    if (!validStatuses.includes(filter.status)) {
      errors.push(`Status must be one of: ${validStatuses.join(', ')}`);
    } else {
      sanitized.status = filter.status;
    }
  }

  if (filter.workflowId !== undefined) {
    sanitized.workflowId = String(filter.workflowId);
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

/**
 * Sanitize a string for safe use in filenames
 * @param {string} str - String to sanitize
 * @returns {string} Sanitized string
 */
export function sanitizeFilename(str) {
  if (!str) return 'unnamed';

  return str
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}

export default {
  validateWorkflowDefinition,
  validateDataTableRow,
  validateVariable,
  validateCredential,
  validateExecutionFilter,
  sanitizeFilename,
};
