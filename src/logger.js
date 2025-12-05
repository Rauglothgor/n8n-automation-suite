import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const logsDir = join(__dirname, '..', 'logs');

// Custom format to filter out sensitive data
const sensitiveFilter = winston.format((info) => {
  const sensitivePatterns = [
    /api[_-]?key/i,
    /password/i,
    /secret/i,
    /token/i,
    /authorization/i,
    /credential/i,
  ];

  const sanitize = (obj) => {
    if (typeof obj !== 'object' || obj === null) {
      return obj;
    }

    const sanitized = Array.isArray(obj) ? [] : {};

    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const isSensitive = sensitivePatterns.some(pattern => pattern.test(key));

        if (isSensitive) {
          sanitized[key] = '[REDACTED]';
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          sanitized[key] = sanitize(obj[key]);
        } else {
          sanitized[key] = obj[key];
        }
      }
    }

    return sanitized;
  };

  if (info.meta) {
    info.meta = sanitize(info.meta);
  }

  return info;
});

// Console format for human-readable output
const consoleFormat = winston.format.combine(
  sensitiveFilter(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ level, message, timestamp, module, operation, ...meta }) => {
    let context = '';
    if (module) {
      context += `[${module}]`;
    }
    if (operation) {
      context += `[${operation}]`;
    }
    if (context) {
      context += ' ';
    }

    let metaStr = '';
    if (Object.keys(meta).length > 0 && meta.meta) {
      metaStr = ` ${JSON.stringify(meta.meta)}`;
    }

    return `${timestamp} ${level}: ${context}${message}${metaStr}`;
  })
);

// File format for structured logging
const fileFormat = winston.format.combine(
  sensitiveFilter(),
  winston.format.timestamp(),
  winston.format.json()
);

// Create the logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  transports: [
    // Console transport
    new winston.transports.Console({
      format: consoleFormat,
    }),

    // Daily rotate file for all logs
    new DailyRotateFile({
      filename: join(logsDir, 'n8n-suite-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      format: fileFormat,
    }),

    // Separate file for errors
    new DailyRotateFile({
      filename: join(logsDir, 'n8n-suite-error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '30d',
      level: 'error',
      format: fileFormat,
    }),
  ],
});

/**
 * Create a child logger with module context
 * @param {string} moduleName - The name of the module
 * @returns {object} A logger instance with module context
 */
export function createLogger(moduleName) {
  return {
    debug: (message, operation = null, meta = null) => {
      logger.debug(message, { module: moduleName, operation, meta });
    },

    info: (message, operation = null, meta = null) => {
      logger.info(message, { module: moduleName, operation, meta });
    },

    warn: (message, operation = null, meta = null) => {
      logger.warn(message, { module: moduleName, operation, meta });
    },

    error: (message, operation = null, meta = null) => {
      logger.error(message, { module: moduleName, operation, meta });
    },
  };
}

export default logger;
