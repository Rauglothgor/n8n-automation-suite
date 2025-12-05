import { config as dotenvConfig } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenvConfig({ path: join(__dirname, '..', '.env') });

/**
 * Configuration object for the n8n Automation Suite
 */
const config = {
  n8n: {
    url: null,
    apiKey: null,
  },
  environment: 'dev',
  logLevel: 'info',
  paths: {
    root: join(__dirname, '..'),
    logs: join(__dirname, '..', 'logs'),
    exports: join(__dirname, '..', 'workflows', 'exports'),
    templates: join(__dirname, '..', 'workflows', 'templates'),
    sampleData: join(__dirname, '..', 'tests', 'sample-data'),
  },
};

/**
 * Determine the n8n URL based on environment configuration
 * @returns {string} The n8n URL to use
 */
function resolveN8nUrl() {
  const env = process.env.ENVIRONMENT || 'dev';

  // Check for environment-specific URLs
  const envUrls = {
    dev: process.env.N8N_URL_DEV,
    staging: process.env.N8N_URL_STAGING,
    prod: process.env.N8N_URL_PROD,
  };

  // Priority: environment-specific URL > general N8N_URL > default
  if (envUrls[env]) {
    return envUrls[env];
  }

  return process.env.N8N_URL || 'http://192.168.160.215:5678';
}

/**
 * Validate the configuration and exit if required values are missing
 */
function validateConfig() {
  const errors = [];

  if (!config.n8n.apiKey || config.n8n.apiKey === 'your-api-key-here') {
    errors.push('N8N_API_KEY is required. Please set it in your .env file.');
  }

  if (!config.n8n.url) {
    errors.push('N8N_URL could not be determined.');
  }

  if (errors.length > 0) {
    console.error('\n❌ Configuration Error:\n');
    errors.forEach(err => console.error(`   • ${err}`));
    console.error('\n   Please check your .env file and try again.\n');
    process.exit(1);
  }
}

/**
 * Initialize the configuration
 */
function initConfig() {
  config.n8n.url = resolveN8nUrl();
  config.n8n.apiKey = process.env.N8N_API_KEY;
  config.environment = process.env.ENVIRONMENT || 'dev';
  config.logLevel = process.env.LOG_LEVEL || 'info';
}

/**
 * Get the configuration object
 * @param {boolean} validate - Whether to validate the config (default: true)
 * @returns {object} The configuration object
 */
export function getConfig(validate = true) {
  initConfig();

  if (validate) {
    validateConfig();
  }

  return Object.freeze({ ...config });
}

/**
 * Get configuration without validation (useful for initial checks)
 * @returns {object} The configuration object
 */
export function getConfigUnsafe() {
  return getConfig(false);
}

export default { getConfig, getConfigUnsafe };
