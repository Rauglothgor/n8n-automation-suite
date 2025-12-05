# n8n Automation Suite - Troubleshooting Guide

## Connection Issues

### Error: "N8N_API_KEY is required"

**Cause:** The API key is missing or set to the default placeholder.

**Solution:**
1. Open your `.env` file
2. Set `N8N_API_KEY` to your actual n8n API key
3. Get your API key from: n8n → Settings → API Keys

```bash
# Check your .env
cat .env | grep N8N_API_KEY
```

### Error: "Connection refused" or "ECONNREFUSED"

**Cause:** Cannot reach the n8n server.

**Solutions:**
1. Verify n8n is running:
   ```bash
   curl http://your-n8n-url:5678/healthz
   ```

2. Check the URL in `.env`:
   ```bash
   cat .env | grep N8N_URL
   ```

3. Verify network connectivity:
   ```bash
   ping your-n8n-host
   ```

4. Check if port is open:
   ```bash
   nc -zv your-n8n-host 5678
   ```

### Error: "401 Unauthorized"

**Cause:** Invalid or expired API key.

**Solutions:**
1. Generate a new API key in n8n (Settings → API Keys)
2. Update `N8N_API_KEY` in `.env`
3. Verify the key is correctly copied (no extra spaces)

### Error: "403 Forbidden" for Variables/Data Tables

**Cause:** These features require n8n license.

**Note:** This is expected behavior for community edition. The suite handles this gracefully.

### Error: "405 Method Not Allowed" for Credentials

**Cause:** Different n8n versions use different API methods.

**Note:** Some credential operations may not be available via API in all n8n versions.

## CLI Issues

### Error: "command not found" or "node not found"

**Solution:**
1. Install Node.js (LTS version recommended)
2. Verify installation: `node --version`
3. Run with full path: `node src/cli/commands.js status`

### Error: "Cannot find module"

**Solution:**
```bash
# Reinstall dependencies
rm -rf node_modules
npm install
```

### Error: "SyntaxError: Unexpected token"

**Cause:** Node.js version too old.

**Solution:**
1. Check version: `node --version`
2. Upgrade to Node.js 18+ (LTS)

### Commands hang or timeout

**Solutions:**
1. Check n8n is responding: `curl http://your-n8n:5678/healthz`
2. Check for rate limiting in n8n logs
3. Increase timeout in code if needed

## Workflow Issues

### Error: "Template not found"

**Solution:**
1. List available templates:
   ```bash
   node src/cli/commands.js list templates
   ```

2. Verify template exists in `workflows/templates/`

3. Use correct filename:
   ```bash
   node src/cli/commands.js create-workflow "name" http-webhook-template.json
   ```

### Error: "Invalid workflow definition"

**Cause:** Template JSON is malformed.

**Solution:**
1. Validate JSON syntax:
   ```bash
   cat workflows/templates/your-template.json | python -m json.tool
   ```

2. Check for required fields: `name`, `nodes`, `connections`

### Workflow activation fails

**Possible causes:**
- Missing credentials referenced in nodes
- Invalid node configuration
- Webhook path conflicts

**Solutions:**
1. Check workflow in n8n UI for specific errors
2. Verify all credentials exist
3. Check n8n logs for details

## Backup/Restore Issues

### Error: "Backup file not found"

**Solution:**
1. List available backups:
   ```bash
   node src/cli/commands.js list-versions <workflow-id>
   ```

2. Check `workflows/exports/` directory

3. Use exact filename from listing

### Restore creates duplicate

**Note:** By default, restore creates a new workflow. Use `--overwrite` to replace:
```bash
node src/cli/commands.js rollback-workflow <id> <file> --overwrite
```

## Test Runner Issues

### Some tests fail with API errors

**Expected:** Some APIs (variables, data tables) may not be available in your n8n version.

**Verify core functionality works:**
- Connection test should pass
- Workflow list should work
- Template creation should work

### Test cleanup fails

If a test workflow isn't deleted:
1. Delete manually in n8n UI
2. Or via CLI: `node src/cli/commands.js list workflows` then delete in n8n

## Logging Issues

### Logs not appearing in files

**Solutions:**
1. Check `logs/` directory exists
2. Verify write permissions
3. Check `LOG_LEVEL` in `.env` (set to `debug` for more output)

### Logs contain sensitive data

**This should not happen.** The logger redacts sensitive patterns automatically.

If you see secrets in logs:
1. Report as a bug
2. Delete affected log files
3. Rotate API keys if exposed

## Git Issues

### Accidentally committed .env

**Solution:**
```bash
# Remove from tracking
git rm --cached .env

# Add to gitignore (should already be there)
echo ".env" >> .gitignore

# Commit the fix
git commit -m "Remove .env from tracking"

# Rotate your API key in n8n (it's exposed in git history)
```

### Large exports in git

**Prevention:** Exports directory is gitignored by default.

If already committed:
```bash
git rm -r --cached workflows/exports/
git commit -m "Remove exports from tracking"
```

## Performance Issues

### Commands are slow

**Possible causes:**
- Many workflows/executions to process
- Network latency to n8n server
- n8n under heavy load

**Solutions:**
1. Use `--limit` option to reduce data:
   ```bash
   node src/cli/commands.js list executions --limit 10
   ```

2. Run during lower usage periods

3. Check n8n server resources

### Audit takes too long

**Cause:** Audit queries all workflows and their executions.

**Solution:** For large installations, run audit during off-hours or use specific commands:
```bash
# Just check health
node src/cli/commands.js health

# Just list workflows
node src/cli/commands.js list workflows
```

## Getting Help

1. **Check logs:** `logs/n8n-suite-*.log`
2. **Run with debug:** Set `LOG_LEVEL=debug` in `.env`
3. **Check n8n logs:** n8n's own logs may have more details
4. **Test connectivity:** `node src/cli/commands.js status`

## Common Error Codes

| Code | Meaning | Common Fix |
|------|---------|------------|
| 401 | Unauthorized | Check API key |
| 403 | Forbidden | Feature requires license |
| 404 | Not found | Check ID/path |
| 405 | Method not allowed | API incompatibility |
| 429 | Rate limited | Wait and retry |
| 500 | Server error | Check n8n logs |
| ECONNREFUSED | Connection refused | n8n not running |
| ETIMEDOUT | Timeout | Network/server issue |
