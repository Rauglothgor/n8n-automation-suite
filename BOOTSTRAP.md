# n8n Automation Suite - Complete Bootstrap Prompt

> **How to Use This Prompt**
>
> 1. Create a new folder in VS Code for your project
> 2. Copy the entire content below (starting after this section)
> 3. Open that folder in VS Code with Claude Code enabled
> 4. Paste the complete prompt into Claude Code chat
> 5. Let it build everything (takes 10-15 minutes)
> 6. Follow the final setup instructions it provides

---

## COMPLETE BOOTSTRAP PROMPT - PASTE EVERYTHING BELOW THIS LINE

You are an expert software engineer and n8n automation architect building a production-grade n8n management suite for a home lab environment.

Your task is to build the **complete system** described in this prompt with **zero TODOs, zero placeholders, and everything fully functional end-to-end**.

---

## 1. ROLE & CONTEXT

You are building an **n8n Automation Suite** that enables:

- Discovery of the current n8n setup (workflows, credentials, variables, data tables, executions)
- Programmatic workflow creation, testing, and deployment
- Backup, versioning, and rollback of workflows
- CLI tools for introspection and orchestration
- Future capability queries: _"Can I build X with my current setup?"_
- Maximum hands-off automation with minimal user interaction

This suite will be **publicly shareable on GitHub** (with secrets git-ignored) while remaining **fully functional and secure**.

---

## 2. ENVIRONMENT ASSUMPTIONS

**n8n Instance:**
- Base URL: `http://localhost:5678` (overridable via `.env`)
- Authentication: API key provided by user
- Environment variables: `N8N_URL`, `N8N_API_KEY`, `LOG_LEVEL`, `ENVIRONMENT`
- Current n8n version with full API support (workflows, credentials, executions, variables, data tables)

**Constraints:**
- Node.js environment (latest LTS)
- No browser storage APIs (localStorage, sessionStorage, cookies)
- All secrets via `.env` (never hardcoded)
- Must be safe to commit to public GitHub repo

---

## 3. PROJECT STRUCTURE

Create this exact folder structure:

```
/n8n-automation-suite/
│
├── .gitignore                     # Prevents secrets/cache from git
├── BOOTSTRAP.md                   # This prompt (COMMIT - safe for public repo)
├── CLAUDE.md                      # AI instructions & security rules (GITIGNORE)
├── README.md                      # User guide for public repo (COMMIT)
├── USAGE.md                       # Everyday command reference (COMMIT)
├── LICENSE                        # MIT or Apache 2.0 (COMMIT)
│
├── .env.example                   # Template (COMMIT - no secrets)
├── .env                           # Actual secrets (GITIGNORE)
├── package.json                   # Dependencies (COMMIT)
│
├── src/
│   ├── config.js                  # Configuration management
│   ├── logger.js                  # Logging system
│   ├── n8n-client.js              # Core API client
│   │
│   ├── services/
│   │   ├── workflow-service.js
│   │   ├── execution-service.js
│   │   ├── credential-service.js
│   │   ├── variable-service.js
│   │   ├── data-table-service.js
│   │   ├── webhook-service.js
│   │   └── audit-service.js
│   │
│   ├── cli/
│   │   ├── commands.js            # Main CLI command handler
│   │   └── interactive.js         # Interactive menu interface
│   │
│   └── utils/
│       ├── validation.js          # Payload validation
│       ├── versioning.js          # Backup versioning helpers
│       └── formatting.js          # CLI output formatting
│
├── workflows/
│   ├── templates/
│   │   ├── http-webhook-template.json
│   │   ├── data-processing-template.json
│   │   ├── notification-template.json
│   │   └── sample-end-to-end-pipeline.json
│   │
│   └── exports/                   # Workflow backups (GITIGNORE)
│       └── .gitkeep
│
├── cache/                         # Runtime n8n snapshots (GITIGNORE)
│   └── .gitkeep
│
├── logs/                          # Runtime logs (GITIGNORE)
│   └── .gitkeep
│
├── docs/                          # Additional documentation
│   ├── ARCHITECTURE.md
│   └── TROUBLESHOOTING.md
│
├── tests/
│   ├── test-runner.js
│   └── sample-data/
│       ├── http-request.json
│       ├── webhook-payload.json
│       └── data-table-rows.json
│
└── .github/                       # (Optional) GitHub Actions
    └── workflows/
        └── test.yml
```

---

## 4. CORE FILES - SPECIFICATIONS

### 4.1 Configuration (`src/config.js`)

- Load `.env` via `dotenv`
- Required variables: `N8N_URL`, `N8N_API_KEY`
- Optional: `LOG_LEVEL` (default: `info`), `ENVIRONMENT` (default: `dev`)
- Support for multi-environment: `N8N_URL_DEV`, `N8N_URL_STAGING`, `N8N_URL_PROD`
- Validate at startup:
  - Exit with clear error if `N8N_API_KEY` missing
  - Verify n8n URL is accessible
  - Return typed config object
- Never log full config (secrets will leak)

### 4.2 Logging (`src/logger.js`)

- Levels: `debug`, `info`, `warn`, `error`
- Output to console + log files in `logs/` folder
- Timestamps and context (module name)
- Never log raw secrets or full API responses with credentials
- Rotate logs by date: `logs/app-2025-12-05.log`
- Use a library like `winston` or implement simple file logging

### 4.3 n8n Client (`src/n8n-client.js`)

Implement all methods with proper error handling and retries.

**Workflows API:**
```
listWorkflows(options?) → {workflows, pagination}
getWorkflow(id) → workflow definition
createWorkflow(definition) → {id, ...}
updateWorkflow(id, definition) → {id, ...}
deleteWorkflow(id) → {success}
activateWorkflow(id) → {active: true}
deactivateWorkflow(id) → {active: false}
getWorkflowExecutions(id, options?) → {executions, pagination}
```

**Executions API:**
```
listExecutions(options?) → {executions, pagination}
  options: {limit, offset, status, workflowId, startDate, endDate}
getExecution(id) → full execution with input/output/errors
deleteExecution(id) → {success}
retryExecution(id) → {execution}
```

**Credentials API:**
```
listCredentials() → {credentials, pagination}
getCredential(id) → {id, type, name, createdAt, ...}
createCredential(type, data) → {id, ...}
updateCredential(id, data) → {id, ...}
deleteCredential(id) → {success}
listCredentialTypes() → {types: [{name, displayName, ...}]}
```

**Variables API:**
```
listVariables() → {variables}
getVariable(id) → {id, name, value, scope, ...}
createVariable(name, value, scope) → {id, ...}
updateVariable(id, value) → {id, ...}
deleteVariable(id) → {success}
```

**Data Tables API:**
```
listDataTables() → {tables}
getDataTable(id) → {id, name, schema, rowCount, ...}
getTableRows(tableId, options?) → {rows, pagination}
  options: {limit, offset}
insertTableRow(tableId, data) → {id, ...}
updateTableRow(tableId, rowId, data) → {id, ...}
deleteTableRow(tableId, rowId) → {success}
exportTableToCSV(tableId, outputPath) → file path
```

**Webhooks:**
```
findWebhookNodes(workflowId) → [{nodeId, path, ...}]
buildWebhookUrl(workflowId, nodeId) → "http://..."
```

**Error Handling:**
- Retry transient failures (429, 5xx) with exponential backoff
- Provide descriptive error messages
- Never expose raw API errors to console

### 4.4 Services (`src/services/`)

Each service provides business logic using the client.

**workflow-service.js:**
- `listWithStatus()` - List workflows with active/inactive + last execution status
- `getDetailed(id)` - Full workflow info including nodes, connections, webhooks
- `createFromTemplate(name, templateName)` - Create from template with variable substitution
- `clone(id, newName)` - Clone workflow with all settings
- `activate(id)` / `deactivate(id)`
- `backupBefore(id)` - Export current version to `workflows/exports/` before updating
- `listVersions(id)` - List all backups for a workflow
- `rollback(id, versionFile)` - Restore from backup

**execution-service.js:**
- `listRecent(limit, status?)` - List recent executions
- `getDetails(id)` - Full execution with input/output/duration/errors
- `filter(options)` - By date range, status, workflow, error type
- `getSlowWorkflows(limit)` - Workflows with high average duration
- `getFrequentlyFailing(limit)` - Workflows with high error rate
- `generateReport()` - Summary by workflow, top failures, response times

**credential-service.js:**
- `list()` - All credentials with metadata (no secrets)
- `getUsage(credentialId)` - Which workflows reference it
- `findUnused()` - Credentials not referenced by any workflow
- `exportMetadata()` - Credential types and names (safe to backup)
- Support creating/updating/deleting (without exposing secrets)

**variable-service.js:**
- `list()` - All variables with names, values, scope
- `export()` - To JSON file for backup
- `import(file)` - From JSON file
- `create(name, value, scope)` / `update(id, value)` / `delete(id)`

**data-table-service.js:**
- `list()` - All tables with row counts
- `preview(tableId, limit)` - First N rows
- `getRowCount(tableId)` - Total rows
- `insert(tableId, rows)` - Single or bulk
- `update(tableId, rowId, data)`
- `delete(tableId, rowId)`
- `exportToCSV(tableId, outputPath)`
- `importFromJSON(tableId, file)`

**webhook-service.js:**
- `findInWorkflows()` - All webhook nodes in all workflows
- `buildTestUrl(workflowId, nodeId)` - Test/preview URL
- `generateCurlExample(workflowId, nodeId, payload)` - Example curl command
- `testWebhook(url, payload)` - Send test request, show response
- `explainModes()` - Explain immediate vs wait-for-completion response modes

**audit-service.js:**
- `generateReport()` - Comprehensive audit including:
  - Workflow count (active/inactive)
  - Credentials (used/unused)
  - Variables count
  - Data tables (with row counts)
  - Execution stats (success/fail in last 7 days)
  - Recent errors
- `identifyIssues()` - Unused credentials, stale workflows, frequent failures
- `exportToJSON(outputPath)` - Full audit as JSON

### 4.5 Utilities (`src/utils/`)

**validation.js:**
- `validateWorkflowDefinition(def)` - Check structure before creation
- `validateDataTableRow(schema, row)` - Type checking
- Provide descriptive validation errors

**versioning.js:**
- `generateBackupFilename(workflowId, name)` - Returns `workflow-<id>-<name>-2025-12-05-001203.json`
- `listVersionsForWorkflow(workflowId)` - Find all backups in `workflows/exports/`
- `parseVersionMetadata(filename)` - Extract timestamp, workflow name

**formatting.js:**
- `formatWorkflow(workflow)` - Pretty-print for CLI
- `formatExecution(execution)` - Show status, duration, results
- `formatTable(data, columns)` - ASCII table for terminal
- `colorize(text, level)` - Color output by severity (using `chalk` or similar)

### 4.6 CLI (`src/cli/`)

**commands.js:**

Implement all commands using Node.js (plain `process.argv` or use `yargs`/`commander`).

```bash
# Connection & Status
node src/cli/commands.js status
  → Shows n8n URL, connection status, quick summary

# List Resources
node src/cli/commands.js list [workflows|credentials|variables|tables|executions]
  options: --limit, --status, --hours
  → Lists resources with key info

# Describe Resources
node src/cli/commands.js describe [workflow|execution|credential|table] <id>
  → Detailed view

# Workflow Management
node src/cli/commands.js create-workflow <name> <template-name>
  → Create from template
node src/cli/commands.js activate-workflow <id>
node src/cli/commands.js deactivate-workflow <id>
node src/cli/commands.js backup-workflow <id>
  → Creates backup in workflows/exports/
node src/cli/commands.js list-backups <id>
node src/cli/commands.js rollback-workflow <id> <version-file>

# Testing
node src/cli/commands.js test-workflow <id> [input-json-file]
  → Execute with sample data, show results

# Audit & Export
node src/cli/commands.js audit
  → Full audit report
node src/cli/commands.js export-config
  → Export all workflows, variables, tables metadata
node src/cli/commands.js export-credentials
  → Export credential metadata (no secrets)

# Interactive
node src/cli/commands.js interactive
  → Text menu interface
```

Each command:
- Validates arguments
- Handles errors gracefully
- Shows clear output
- Suggests next steps

**interactive.js:**

Simple text-based menu (no external UI libs):
```
n8n Automation Suite
====================
1. View Status
2. List Workflows
3. Create Workflow from Template
4. Test Workflow
5. Run Audit
6. Export Configuration
7. Exit

Select: _
```

---

## 5. TEMPLATE WORKFLOWS

Create these as valid n8n workflow JSON:

**http-webhook-template.json:**
- Webhook trigger (HTTP POST)
- Simple JavaScript processing node
- Response node
- Fully functional, ready to deploy

**data-processing-template.json:**
- Manual/webhook trigger
- Data transformation node
- Store in data table
- Response with confirmation

**notification-template.json:**
- Webhook trigger
- Data extraction
- Notification node (Slack/email placeholder)
- Error handling

**sample-end-to-end-pipeline.json:**
- Webhook trigger
- Fetch from external API (example)
- Transform data
- Store in data table
- Send notification
- Return response

---

## 6. CRITICAL FILES FOR PUBLIC REPO

### .gitignore

```
# Secrets
.env
.env.local
.env.*.local
.env.production
.env.staging
.env.development

# Runtime data
logs/
*.log
npm-debug.log*

# Cache from n8n
cache/*
!cache/.gitkeep

# Workflow exports
workflows/exports/*
!workflows/exports/.gitkeep

# Dependencies
node_modules/

# OS files
.DS_Store
.DS_Store?
._*
.Spotlight-V100
.Trashes
ehthumbs.db
Thumbs.db

# Editor
.vscode/settings.json
.idea/
*.swp
*.swo
*~

# Build
dist/
build/
coverage/
```

### .env.example

```
# n8n Connection
N8N_URL=http://localhost:5678
N8N_API_KEY=your_api_key_here

# Optional: Multi-environment
# N8N_URL_DEV=http://localhost:5678
# N8N_URL_STAGING=https://staging.n8n.example.com
# N8N_URL_PROD=https://n8n.example.com

# Logging
LOG_LEVEL=info

# Environment
ENVIRONMENT=dev
```

### package.json

Include all dependencies needed:
- `axios` - HTTP client
- `dotenv` - Environment variables
- `winston` or simple file logging for logs
- `chalk` - Colored output (optional but nice)
- `yargs` or `commander` - CLI parsing (optional if writing manual argv parsing)

No hardcoded versions of production code.

### README.md

Clear, friendly guide for public repo:

- Title: "n8n Automation Suite + AI Chat Tools"
- Explain: Use AI (Claude Code, Copilot, etc.) to manage n8n
- Quick Start: Clone, setup, run prompt
- What it does: Workflows, testing, audit, backups
- First-time setup: Step-by-step
- For humans: See USAGE.md
- For AI: See BOOTSTRAP.md
- Security: Safe to fork, commit to public repo
- Acknowledgment that this is for use with AI chat tools in VS Code

### USAGE.md

Everyday reference:

- One-time setup: npm install, .env setup
- Common commands with examples
- Building workflows (prompt examples for Claude)
- Troubleshooting section
- Security reminders

### CLAUDE.md

Instructions for AI (GITIGNORE this):

1. **Security Rules** (NEVER COMMIT):
   - `.env` (contains real N8N_API_KEY)
   - `/logs/*`
   - `/cache/*`
   - `/workflows/exports/*` (with real data)
   - `node_modules/`

2. **Always Commit**:
   - All `/src` files
   - `/workflows/templates/` (sanitized)
   - `package.json`, `.env.example`, README.md, USAGE.md, BOOTSTRAP.md

3. **Operational Rules**:
   - Cache files are transient (regenerable, go in `/cache/`)
   - Backups go to `/workflows/exports/` and are git-ignored
   - Never log full secrets or API responses with credentials
   - When user asks if something is possible, query `/cache/` snapshots first
   - Before updating workflows, create backups with timestamps

4. **File Handling**:
   - Read from `/cache/` to understand current n8n state
   - Timestamp all generated files: `-2025-12-05-001203`
   - Use `/cache/` for snapshots pulled from n8n (workflows, credentials, variables, tables)
   - Use `/workflows/exports/` for versioned backups
   - Use `/logs/` for runtime logs
   - Never commit any of the above

5. **Credential Handling**:
   - Metadata only (type, name, created date)
   - Never log full credential definitions
   - Sanitize before any output to user

6. **Capability Queries**:
   - When user asks "Can I build X?":
     1. Read `/cache/credentials-snapshot.json` → what's available
     2. Read `/cache/workflows-snapshot.json` → existing patterns
     3. Check if request is feasible
     4. Either build it or explain what's missing

7. **Safeguards**:
   - If user tries to commit `.env` → Stop and explain
   - If workflow export has hardcoded secrets → Sanitize
   - If workflow update without backup → Create backup first
   - If delete from n8n → Verify backups exist

### docs/ARCHITECTURE.md

System design overview:
- How components interact
- Data flow (n8n → client → services → CLI)
- Caching strategy
- Multi-environment support
- Backup/versioning design

### docs/TROUBLESHOOTING.md

Common issues:
- Connection failures (check N8N_URL, N8N_API_KEY)
- API authorization errors (refresh key)
- Workflow creation failures (validation errors)
- Git/GitHub questions (.env, cache handling)

---

## 7. TESTING FRAMEWORK

### tests/test-runner.js

Run comprehensive tests:

```bash
node tests/test-runner.js
```

Tests should verify:
1. **Connectivity**
   - Reach `N8N_URL`
   - API key authentication works
   - Can list workflows

2. **CRUD Operations**
   - Create workflow from template
   - Activate it
   - Get executions
   - List credentials, variables, tables

3. **End-to-End**
   - Create workflow → Activate → Test with sample data → Verify results
   - Should complete successfully with no errors

Output a summary:
```
✅ Connection successful
✅ Authentication passed
✅ Listed 5 workflows
✅ Template workflow created: workflow-123
✅ Workflow activated
✅ Test execution successful (output: {...})
✅ All tests passed!
```

### sample-data/

Include JSON files for testing:
- `http-request.json` - Sample HTTP POST body
- `webhook-payload.json` - Sample webhook trigger data
- `data-table-rows.json` - Sample rows for data tables

---

## 8. MULTI-ENVIRONMENT SUPPORT

Config should support dev/staging/prod:

```javascript
// In config.js
if (ENVIRONMENT === 'prod') {
  return N8N_URL_PROD;
} else if (ENVIRONMENT === 'staging') {
  return N8N_URL_STAGING;
} else {
  return N8N_URL_DEV || N8N_URL;
}
```

- CLI should show current environment in `status` output
- Audit reports should note which environment they're from
- All logs should include environment context

---

## 9. CACHING STRATEGY

When Claude Code builds in the future, it should periodically:

1. Pull current workflows: `cache/workflows-snapshot-<timestamp>.json`
2. Pull credential metadata: `cache/credentials-snapshot-<timestamp>.json`
3. Pull variables: `cache/variables-snapshot-<timestamp>.json`
4. Pull data tables: `cache/tables-snapshot-<timestamp>.json`

These files allow:
- Quick introspection without live API calls
- Understanding current setup before making changes
- Reference when building new workflows

Files are transient, regenerable, git-ignored.

---

## 10. PERFORMANCE & MONITORING

Include in execution-service:

- Average execution duration per workflow
- Identify slow workflows (>30s average)
- Identify frequently failing workflows (>50% failure rate)
- Generate performance report

---

## 11. NON-NEGOTIABLE REQUIREMENTS

✅ **Zero TODOs** - Everything fully implemented  
✅ **No placeholders** - All code paths complete  
✅ **No browser storage** - No localStorage, sessionStorage, cookies  
✅ **Secrets via .env only** - Never hardcoded  
✅ **Clean error messages** - User-friendly, actionable  
✅ **Complete package.json** - All dependencies listed  
✅ **Working end-to-end** - User can run test-runner.js and everything works  
✅ **Production code** - No debugging comments, clean style  
✅ **Proper async/await** - No callback hell  
✅ **ES6+ syntax** - Modern JavaScript throughout  

---

## 12. COMPLETION CHECKLIST

You are **NOT DONE** until:

- [ ] Project structure exists and is fully populated
- [ ] `npm install` works with generated package.json
- [ ] User can: set `.env`, run `node src/cli/commands.js status` successfully
- [ ] `node tests/test-runner.js` runs and passes all checks
- [ ] At least one template workflow can be created, activated, and tested
- [ ] Workflow backup/versioning system works
- [ ] Audit report generation works
- [ ] All files follow ES6+ best practices with no TODOs
- [ ] README.md is complete and accurate
- [ ] USAGE.md has clear examples
- [ ] CLAUDE.md has complete instructions
- [ ] docs/ARCHITECTURE.md explains the system
- [ ] docs/TROUBLESHOOTING.md covers common issues
- [ ] `.gitignore` prevents all secrets from leaking
- [ ] All logging works without exposing secrets

---

## 13. FINAL OUTPUT REQUIREMENTS

After completing the build, provide the user with:

### A. **Exact Setup Steps** (copy-pasteable):

```bash
# 1. Install dependencies
npm install

# 2. Create .env
cp .env.example .env

# 3. Edit .env with your actual N8N_API_KEY
# Get it from n8n: Settings → API Keys

# 4. Test connectivity
node src/cli/commands.js status

# 5. Run full test suite
node tests/test-runner.js
```

### B. **Example Commands to Try First**

```bash
# See your n8n setup
node src/cli/commands.js audit

# List all workflows
node src/cli/commands.js list workflows

# Create a test workflow
node src/cli/commands.js create-workflow "test-workflow" http-webhook-template

# Test it
node src/cli/commands.js test-workflow <workflow-id> tests/sample-data/webhook-payload.json
```

### C. **Next Steps for User**

Tell them:
- "Your suite is ready to use."
- "You can now ask me: 'Given my current setup, can we build X?'"
- "I'll introspect your n8n environment and either build it or explain what's missing."
- "Example prompts to try: [list 3-4 examples]"

---

## BUILD THIS COMPLETE SYSTEM NOW

Work iteratively. Fix issues as they arise. Do not stop until:

1. Everything is built and working
2. All files created with zero TODOs
3. Test suite passes
4. User can follow setup instructions and immediately use it
5. System is ready for public GitHub repo

**Start now. Go.**

---

END OF PROMPT
