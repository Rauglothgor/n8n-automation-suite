# n8n Automation Suite - Usage Guide

Quick reference for everyday commands and operations.

## One-Time Setup

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env

# 3. Edit .env with your n8n API key
# Get it from: n8n → Settings → API Keys

# 4. Verify connection
node src/cli/commands.js status
```

## Common Commands

### Check Status
```bash
node src/cli/commands.js status
```
Shows connection status, environment, and quick stats.

### List Resources

```bash
# All workflows
node src/cli/commands.js list workflows

# Active workflows only
node src/cli/commands.js list workflows --active

# Inactive workflows only
node src/cli/commands.js list workflows --inactive

# Credentials
node src/cli/commands.js list credentials

# Variables
node src/cli/commands.js list variables

# Data tables
node src/cli/commands.js list tables

# Recent executions
node src/cli/commands.js list executions --limit 20

# Failed executions
node src/cli/commands.js list executions --status error

# Webhooks
node src/cli/commands.js list webhooks

# Available templates
node src/cli/commands.js list templates
```

### View Details

```bash
# Workflow details
node src/cli/commands.js describe workflow <workflow-id>

# Execution details
node src/cli/commands.js describe execution <execution-id>

# Credential info (metadata only)
node src/cli/commands.js describe credential <credential-id>

# Data table preview
node src/cli/commands.js describe table <table-id> --rows 20
```

### Workflow Management

```bash
# Create from template
node src/cli/commands.js create-workflow "My Workflow" http-webhook-template.json

# Activate
node src/cli/commands.js activate-workflow <id>

# Deactivate
node src/cli/commands.js deactivate-workflow <id>

# Backup
node src/cli/commands.js backup-workflow <id>

# List backups
node src/cli/commands.js list-versions <id>

# Restore from backup
node src/cli/commands.js rollback-workflow <id> <backup-filename>
```

### Testing

```bash
# Test workflow webhooks
node src/cli/commands.js test-workflow <id>

# Test with custom data
node src/cli/commands.js test-workflow <id> --data tests/sample-data/webhook-payload.json
```

### Audit & Export

```bash
# Full environment audit
node src/cli/commands.js audit

# Quick health check
node src/cli/commands.js health

# Export all configuration
node src/cli/commands.js export-config

# Export data tables
node src/cli/commands.js export-tables --format json
node src/cli/commands.js export-tables --format csv
```

### Interactive Mode

```bash
node src/cli/commands.js interactive
# or
npm run interactive
```

## NPM Scripts

```bash
npm start              # Show CLI help
npm run status         # Check connection
npm run interactive    # Interactive menu
npm test               # Run test suite
npm run audit          # Environment audit
```

## Output Formats

Add `--json` to most commands for JSON output:

```bash
node src/cli/commands.js list workflows --json
node src/cli/commands.js describe workflow <id> --json
node src/cli/commands.js audit --json
```

## Available Templates

| Template | Description |
|----------|-------------|
| `http-webhook-template.json` | Simple webhook with processing |
| `data-processing-template.json` | Data transformation pipeline |
| `notification-template.json` | Notification workflow |
| `sample-end-to-end-pipeline.json` | Complete trigger→process→store→notify |

## Working with AI (Claude Code)

After setup, you can ask Claude Code:

```
"Given my current n8n setup, can we build a workflow that..."

"What integrations are available with my current credentials?"

"Create a workflow that processes incoming webhooks and stores data"

"Show me the structure of my Telegram Chatbot workflow"
```

## File Locations

| Path | Purpose |
|------|---------|
| `.env` | Your configuration (never commit) |
| `workflows/templates/` | Workflow templates |
| `workflows/exports/` | Backups (auto-generated) |
| `logs/` | Runtime logs |
| `cache/` | n8n state snapshots |
| `tests/sample-data/` | Test payloads |

## Troubleshooting

### Connection Failed
```bash
# Check your .env file
cat .env | grep N8N

# Verify n8n is running
curl http://your-n8n-url:5678/healthz
```

### API Key Error (401)
1. Generate new API key in n8n (Settings → API)
2. Update `N8N_API_KEY` in `.env`
3. Test again: `node src/cli/commands.js status`

### Command Not Found
```bash
# Make sure dependencies are installed
npm install
```

## Security Reminders

- Never commit `.env` (contains your API key)
- Workflow exports may contain sensitive data
- Credential secrets are never logged or exported
- Check `.gitignore` before pushing to git

---

For detailed documentation, see [README.md](README.md).
