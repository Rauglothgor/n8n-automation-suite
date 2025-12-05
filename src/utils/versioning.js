import fs from 'fs/promises';
import path from 'path';
import { sanitizeFilename } from './validation.js';

/**
 * Create a timestamped filename for workflow backups
 * @param {string} workflowId - Workflow ID
 * @param {string} workflowName - Workflow name (optional)
 * @returns {string} Formatted filename
 */
export function createVersionedFilename(workflowId, workflowName = null) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeName = workflowName ? sanitizeFilename(workflowName) : 'workflow';

  return `workflow-${workflowId}-${safeName}-${timestamp}.json`;
}

/**
 * Parse version metadata from a backup filename
 * @param {string} filename - Backup filename
 * @returns {object} Parsed metadata { workflowId, name, timestamp, date }
 */
export function parseVersionFilename(filename) {
  // Expected format: workflow-{id}-{name}-{timestamp}.json
  const match = filename.match(/^workflow-([^-]+)-(.+)-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)\.json$/);

  if (!match) {
    return {
      workflowId: null,
      name: filename.replace('.json', ''),
      timestamp: null,
      date: null,
    };
  }

  const [, workflowId, name, timestamp] = match;
  const isoTimestamp = timestamp.replace(/-(\d{2})-(\d{2})-(\d{3})Z$/, ':$1:$2.$3Z');

  return {
    workflowId,
    name,
    timestamp,
    date: new Date(isoTimestamp),
  };
}

/**
 * List available backup versions for a workflow
 * @param {string} exportsDir - Path to exports directory
 * @param {string} workflowId - Workflow ID to filter by (optional)
 * @returns {Promise<object[]>} List of version info
 */
export async function listVersions(exportsDir, workflowId = null) {
  try {
    const files = await fs.readdir(exportsDir);
    const versions = [];

    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      if (!file.startsWith('workflow-')) continue;

      const info = parseVersionFilename(file);

      // Filter by workflow ID if provided
      if (workflowId && info.workflowId !== workflowId) continue;

      try {
        const stat = await fs.stat(path.join(exportsDir, file));
        versions.push({
          filename: file,
          ...info,
          size: stat.size,
          createdAt: stat.mtime,
        });
      } catch {
        // Skip files we can't stat
      }
    }

    // Sort by date, newest first
    versions.sort((a, b) => {
      if (a.date && b.date) {
        return b.date.getTime() - a.date.getTime();
      }
      return 0;
    });

    return versions;
  } catch {
    return [];
  }
}

/**
 * Get the latest backup version for a workflow
 * @param {string} exportsDir - Path to exports directory
 * @param {string} workflowId - Workflow ID
 * @returns {Promise<object|null>} Latest version info or null
 */
export async function getLatestVersion(exportsDir, workflowId) {
  const versions = await listVersions(exportsDir, workflowId);
  return versions.length > 0 ? versions[0] : null;
}

/**
 * Clean up old versions, keeping only the N most recent
 * @param {string} exportsDir - Path to exports directory
 * @param {string} workflowId - Workflow ID
 * @param {number} keepCount - Number of versions to keep
 * @returns {Promise<string[]>} List of deleted filenames
 */
export async function cleanupOldVersions(exportsDir, workflowId, keepCount = 10) {
  const versions = await listVersions(exportsDir, workflowId);

  if (versions.length <= keepCount) {
    return [];
  }

  const toDelete = versions.slice(keepCount);
  const deleted = [];

  for (const version of toDelete) {
    try {
      await fs.unlink(path.join(exportsDir, version.filename));
      deleted.push(version.filename);
    } catch {
      // Ignore delete errors
    }
  }

  return deleted;
}

/**
 * Compare two workflow versions
 * @param {string} exportsDir - Path to exports directory
 * @param {string} file1 - First version filename
 * @param {string} file2 - Second version filename
 * @returns {Promise<object>} Comparison result
 */
export async function compareVersions(exportsDir, file1, file2) {
  const content1 = await fs.readFile(path.join(exportsDir, file1), 'utf-8');
  const content2 = await fs.readFile(path.join(exportsDir, file2), 'utf-8');

  const wf1 = JSON.parse(content1);
  const wf2 = JSON.parse(content2);

  const changes = [];

  // Compare name
  if (wf1.name !== wf2.name) {
    changes.push({ field: 'name', from: wf1.name, to: wf2.name });
  }

  // Compare node count
  const nodeCount1 = (wf1.nodes || []).length;
  const nodeCount2 = (wf2.nodes || []).length;
  if (nodeCount1 !== nodeCount2) {
    changes.push({ field: 'nodeCount', from: nodeCount1, to: nodeCount2 });
  }

  // Compare active status
  if (wf1.active !== wf2.active) {
    changes.push({ field: 'active', from: wf1.active, to: wf2.active });
  }

  // Compare node types
  const types1 = new Set((wf1.nodes || []).map(n => n.type));
  const types2 = new Set((wf2.nodes || []).map(n => n.type));

  const addedTypes = [...types2].filter(t => !types1.has(t));
  const removedTypes = [...types1].filter(t => !types2.has(t));

  if (addedTypes.length > 0) {
    changes.push({ field: 'nodeTypes', action: 'added', types: addedTypes });
  }
  if (removedTypes.length > 0) {
    changes.push({ field: 'nodeTypes', action: 'removed', types: removedTypes });
  }

  return {
    file1: { filename: file1, ...parseVersionFilename(file1) },
    file2: { filename: file2, ...parseVersionFilename(file2) },
    changes,
    identical: changes.length === 0,
  };
}

export default {
  createVersionedFilename,
  parseVersionFilename,
  listVersions,
  getLatestVersion,
  cleanupOldVersions,
  compareVersions,
};
