# n8n Automation Suite - Architecture

## Overview

The n8n Automation Suite is a Node.js application that provides programmatic access to n8n workflow management through a layered architecture.

```
┌─────────────────────────────────────────────────────────┐
│                      CLI Layer                          │
│   commands.js │ interactive.js                          │
├─────────────────────────────────────────────────────────┤
│                    Service Layer                        │
│  workflow │ execution │ credential │ variable │ etc.    │
├─────────────────────────────────────────────────────────┤
│                    Client Layer                         │
│                   n8n-client.js                         │
├─────────────────────────────────────────────────────────┤
│                    Core Layer                           │
│              config.js │ logger.js                      │
├─────────────────────────────────────────────────────────┤
│                   n8n REST API                          │
└─────────────────────────────────────────────────────────┘
```

## Component Breakdown

### 1. Core Layer (`src/`)

#### config.js
- Loads environment variables from `.env`
- Validates required configuration
- Supports multi-environment setups (dev/staging/prod)
- Exports `getConfig()` function

#### logger.js
- Winston-based logging
- Console + file output
- Automatic secret redaction
- Daily log rotation

### 2. Client Layer (`src/n8n-client.js`)

The API client provides:
- Direct mapping to n8n REST API endpoints
- Automatic retry with exponential backoff
- Request/response logging
- Error normalization

**Supported APIs:**
- Workflows (CRUD, activate/deactivate)
- Executions (list, get, delete)
- Credentials (metadata only)
- Variables (CRUD)
- Tags

### 3. Service Layer (`src/services/`)

Business logic layer that uses the client:

| Service | Responsibilities |
|---------|-----------------|
| `workflow-service` | Create from templates, clone, backup, versioning |
| `execution-service` | Statistics, reporting, slow/failing detection |
| `credential-service` | Usage tracking, unused detection |
| `variable-service` | CRUD, import/export |
| `data-table-service` | Row operations, CSV/JSON export |
| `webhook-service` | Discovery, URL building, testing |
| `audit-service` | Comprehensive environment audits |

### 4. CLI Layer (`src/cli/`)

#### commands.js
- Commander.js-based CLI
- All major operations exposed as commands
- JSON output option for scripting
- Error handling and user feedback

#### interactive.js
- Inquirer.js-based menu system
- Guided workflows for common tasks
- Minimal typing required

### 5. Utilities (`src/utils/`)

| Utility | Purpose |
|---------|---------|
| `validation.js` | Payload validation |
| `versioning.js` | Backup filename handling |
| `formatting.js` | CLI output formatting with chalk |

## Data Flow

### Reading Data
```
User Command → CLI → Service → Client → n8n API
                                           │
User Output ← CLI ← Service ← Client ← Response
```

### Creating Workflows
```
Template File → Service.createFromTemplate()
                        │
                        ├─ Read template JSON
                        ├─ Validate definition
                        ├─ Client.createWorkflow()
                        └─ Return created workflow
```

### Backup Flow
```
backup-workflow <id>
        │
        ├─ Client.getWorkflow(id)
        ├─ Generate versioned filename
        ├─ Write to workflows/exports/
        └─ Return backup info
```

## Directory Structure

```
/n8n-automation-suite/
│
├── src/                    # Application code
│   ├── config.js           # Configuration
│   ├── logger.js           # Logging
│   ├── n8n-client.js       # API client
│   ├── services/           # Business logic
│   ├── cli/                # Command interface
│   └── utils/              # Helpers
│
├── workflows/
│   ├── templates/          # Workflow templates (committed)
│   └── exports/            # Backups (gitignored)
│
├── cache/                  # n8n snapshots (gitignored)
├── logs/                   # Runtime logs (gitignored)
├── tests/                  # Test suite
└── docs/                   # Documentation
```

## Multi-Environment Support

Configuration supports multiple n8n instances:

```env
ENVIRONMENT=dev

N8N_URL_DEV=http://localhost:5678
N8N_URL_STAGING=http://staging:5678
N8N_URL_PROD=http://prod:5678
```

The `ENVIRONMENT` variable selects which URL to use.

## Caching Strategy

The `/cache/` directory stores n8n state snapshots:

- `workflows-snapshot-<timestamp>.json`
- `credentials-snapshot-<timestamp>.json`
- `variables-snapshot-<timestamp>.json`

These are:
- Regenerable from n8n API
- Git-ignored (contain real data)
- Used for AI introspection

## Backup & Versioning

Workflow backups follow this pattern:

```
workflow-<id>-<sanitized-name>-<ISO-timestamp>.json
```

Example:
```
workflow-abc123-My-Workflow-2025-12-05T06-30-00-000Z.json
```

Features:
- Automatic backup before updates
- Version listing per workflow
- Rollback to any version

## Error Handling

1. **Client Layer**: Catches HTTP errors, retries transient failures
2. **Service Layer**: Adds context, validates inputs
3. **CLI Layer**: User-friendly messages, exit codes

Sensitive data is never logged:
- API keys
- Credential values
- Authorization headers

## Security Considerations

1. **Secrets**: Only via `.env`, never hardcoded
2. **Credentials**: Metadata only, secrets never exposed
3. **Logging**: Automatic redaction of sensitive patterns
4. **Git**: Comprehensive `.gitignore` for all sensitive paths

## Extension Points

To add new functionality:

1. **New API endpoint**: Add method to `n8n-client.js`
2. **New business logic**: Create or extend service
3. **New CLI command**: Add to `commands.js`
4. **New template**: Add JSON to `workflows/templates/`

## Testing

The test runner (`tests/test-runner.js`) verifies:

1. Configuration loads correctly
2. API connection works
3. Basic CRUD operations succeed
4. Template workflow can be created and activated
5. Sample data files are valid
