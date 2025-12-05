# n8n Automation Suite

**Talk to your n8n instance using AI chat in VS Code.**

This project lets you manage your n8n workflows through natural conversation with Claude Code (or other AI assistants). Instead of clicking through the n8n UI or writing API calls manually, just ask:

> *"What workflows do I have?"*
> *"Create a webhook that processes incoming data"*
> *"Show me which credentials aren't being used"*

## How It Works

1. **Open this folder in VS Code** with Claude Code enabled
2. **Set up your n8n connection** (one-time setup below)
3. **Start chatting** - ask Claude to explore, create, or manage your workflows

The suite gives Claude the tools to understand and interact with your n8n instance through its API.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy the example config
cp .env.example .env

# 3. Edit .env with your n8n details:
#    - N8N_URL=http://your-n8n-server:5678
#    - N8N_API_KEY=your-api-key (get this from n8n → Settings → API)

# 4. Test the connection
node src/cli/commands.js status
```

That's it! Now you can chat with Claude about your n8n setup.

## Example Conversations

Once set up, try asking Claude things like:

**Exploring your setup:**
- *"What's in my n8n instance?"*
- *"List all my workflows"*
- *"Show me the Telegram Chatbot workflow"*
- *"Which credentials do I have?"*

**Building workflows:**
- *"Create a simple webhook workflow"*
- *"Can I build a workflow that sends Slack notifications?"*
- *"Make a data processing pipeline from the template"*

**Managing workflows:**
- *"Activate the Hacker News workflow"*
- *"Back up all my workflows"*
- *"Test the webhook on workflow X"*

**Troubleshooting:**
- *"Which workflows have been failing?"*
- *"Run an audit of my n8n setup"*
- *"Are any credentials unused?"*

## What Claude Can Do

With this suite, Claude can:

| Action | What it does |
|--------|--------------|
| **Discover** | See all your workflows, credentials, variables, webhooks |
| **Create** | Build new workflows from templates or scratch |
| **Test** | Send test data to webhooks and show results |
| **Monitor** | Check execution history, find failures |
| **Backup** | Save workflow versions, restore old ones |
| **Audit** | Generate reports on your entire n8n setup |

## Prerequisites

- **Node.js 18+** - [Download here](https://nodejs.org/)
- **n8n instance** - Running and accessible from your machine
- **n8n API key** - Get it from n8n → Settings → API Keys
- **VS Code with Claude Code** - Or any AI chat that can run commands

## Configuration

Edit `.env` with your settings:

```env
# Your n8n server URL
N8N_URL=http://localhost:5678

# Your API key (required)
N8N_API_KEY=your-api-key-here

# Optional
LOG_LEVEL=info
ENVIRONMENT=dev
```

## CLI Commands (For Reference)

While Claude handles most of this for you, here are the direct commands:

```bash
# Check connection
node src/cli/commands.js status

# List things
node src/cli/commands.js list workflows
node src/cli/commands.js list credentials
node src/cli/commands.js list webhooks

# Get details
node src/cli/commands.js describe workflow <id>

# Create from template
node src/cli/commands.js create-workflow "My Workflow" http-webhook-template.json

# Run audit
node src/cli/commands.js audit

# Interactive menu
node src/cli/commands.js interactive
```

See [USAGE.md](USAGE.md) for the complete command reference.

## Workflow Templates

Ready-to-use templates in `workflows/templates/`:

| Template | What it does |
|----------|--------------|
| `http-webhook-template.json` | Simple webhook → process → respond |
| `data-processing-template.json` | Transform and filter incoming data |
| `notification-template.json` | Send formatted notifications |
| `sample-end-to-end-pipeline.json` | Full pipeline: trigger → fetch → transform → store → notify |

## Project Structure

```
n8n-automation-suite/
├── .env                 # Your config (gitignored)
├── src/                 # The code Claude uses
├── workflows/
│   ├── templates/       # Workflow templates
│   └── exports/         # Your backups (gitignored)
├── tests/               # Test suite
└── docs/                # More documentation
```

## Troubleshooting

**"N8N_API_KEY is required"**
→ Make sure you created `.env` and added your API key

**"Connection refused"**
→ Check that n8n is running and the URL in `.env` is correct

**"401 Unauthorized"**
→ Your API key might be wrong or expired - generate a new one in n8n

See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) for more help.

## Security

- `.env` is gitignored - your API key stays local
- Credential secrets are never logged or exported
- Workflow exports may contain configuration data - treat them carefully

## More Documentation

- [USAGE.md](USAGE.md) - All CLI commands
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - How it's built
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) - Common issues
- [BOOTSTRAP.md](BOOTSTRAP.md) - The prompt that built this

## License

MIT

---

**Built for home lab automation.** Just open VS Code, start chatting, and let AI help you build n8n workflows.
