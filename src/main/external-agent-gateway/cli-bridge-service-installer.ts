export function renderCliBridgeServiceInstallerSnippet(): string {
  return `function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

function buildServiceArgs(opts) {
  const out = [
    opts.scriptPath,
    '--base-url', opts.baseUrl,
    '--platform', opts.platform,
    '--name', opts.name,
    '--runner', opts.runner,
    '--sandbox', opts.sandbox,
    '--state-file', opts.stateFile,
    '--cwd', opts.cwd
  ]
  if (opts.customCmd) out.push('--cmd', opts.customCmd)
  return out
}

function serviceIds(opts) {
  const key = \`\${opts.platform}-\${opts.slug}\`
  return {
    key,
    launchdLabel: \`app.coseat.bridge.\${key}\`,
    systemdUnit: \`coseat-bridge-\${key}.service\`,
    winTask: \`CoseatBridge-\${key}\`,
    logFile: path.join(opts.stateDir, \`\${key}.log\`)
  }
}

function uninstallUserService(opts, quiet = false) {
  const ids = serviceIds(opts)
  try {
    if (process.platform === 'darwin') {
      const domain = \`gui/\${typeof process.getuid === 'function' ? process.getuid() : 501}\`
      const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', \`\${ids.launchdLabel}.plist\`)
      spawnSync('launchctl', ['bootout', \`\${domain}/\${ids.launchdLabel}\`], { stdio: 'ignore' })
      fs.rmSync(plistPath, { force: true })
      if (!quiet) console.log(\`[coseat-bridge] Uninstalled macOS LaunchAgent: \${ids.launchdLabel}\`)
      return
    }
    if (process.platform === 'linux') {
      const unitPath = path.join(os.homedir(), '.config', 'systemd', 'user', ids.systemdUnit)
      spawnSync('systemctl', ['--user', 'disable', '--now', ids.systemdUnit], { stdio: 'ignore' })
      fs.rmSync(unitPath, { force: true })
      spawnSync('systemctl', ['--user', 'daemon-reload'], { stdio: 'ignore' })
      if (!quiet) console.log(\`[coseat-bridge] Uninstalled systemd user service: \${ids.systemdUnit}\`)
      return
    }
    if (process.platform === 'win32') {
      const cmdPath = path.join(opts.stateDir, \`\${ids.key}.cmd\`)
      spawnSync('schtasks', ['/Delete', '/F', '/TN', ids.winTask], { stdio: 'ignore' })
      fs.rmSync(cmdPath, { force: true })
      if (!quiet) console.log(\`[coseat-bridge] Uninstalled Windows scheduled task: \${ids.winTask}\`)
    }
  } catch (err) {
    if (!quiet) console.error('[coseat-bridge] Uninstall warning:', err instanceof Error ? err.message : String(err))
  }
}

function installUserService(opts) {
  const ids = serviceIds(opts)
  const svcArgs = buildServiceArgs(opts)
  const pathEnv = process.env.PATH || '/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin'
  fs.mkdirSync(opts.stateDir, { recursive: true, mode: 0o700 })

  if (process.platform === 'darwin') {
    const domain = \`gui/\${typeof process.getuid === 'function' ? process.getuid() : 501}\`
    const plistDir = path.join(os.homedir(), 'Library', 'LaunchAgents')
    const plistPath = path.join(plistDir, \`\${ids.launchdLabel}.plist\`)
    fs.mkdirSync(plistDir, { recursive: true })
    const progArgs = [process.execPath, ...svcArgs].map((a) => \`    <string>\${escXml(a)}</string>\`).join('\\n')
    const plist = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0"><dict>',
      \`  <key>Label</key><string>\${escXml(ids.launchdLabel)}</string>\`,
      '  <key>ProgramArguments</key><array>',
      progArgs,
      '  </array>',
      \`  <key>WorkingDirectory</key><string>\${escXml(opts.cwd)}</string>\`,
      \`  <key>EnvironmentVariables</key><dict><key>PATH</key><string>\${escXml(pathEnv)}</string></dict>\`,
      '  <key>RunAtLoad</key><true/>',
      '  <key>KeepAlive</key><true/>',
      \`  <key>StandardOutPath</key><string>\${escXml(ids.logFile)}</string>\`,
      \`  <key>StandardErrorPath</key><string>\${escXml(ids.logFile)}</string>\`,
      '</dict></plist>'
    ].join('\\n')
    fs.writeFileSync(plistPath, plist + '\\n', { mode: 0o644 })
    spawnSync('launchctl', ['bootout', \`\${domain}/\${ids.launchdLabel}\`], { stdio: 'ignore' })
    const boot = spawnSync('launchctl', ['bootstrap', domain, plistPath], { encoding: 'utf8' })
    if (boot.status !== 0) {
      console.error(\`[coseat-bridge] Wrote \${plistPath} but launchctl bootstrap failed: \${(boot.stderr || '').trim()}\`)
      console.error(\`[coseat-bridge] Load manually with: launchctl bootstrap \${domain} "\${plistPath}"\`)
      process.exit(1)
    }
    spawnSync('launchctl', ['kickstart', '-k', \`\${domain}/\${ids.launchdLabel}\`], { stdio: 'ignore' })
    console.log(\`[coseat-bridge] Installed & started macOS LaunchAgent: \${ids.launchdLabel}\`)
    console.log(\`[coseat-bridge] Log file: \${ids.logFile}\`)
    return
  }

  if (process.platform === 'linux') {
    const unitDir = path.join(os.homedir(), '.config', 'systemd', 'user')
    const unitPath = path.join(unitDir, ids.systemdUnit)
    fs.mkdirSync(unitDir, { recursive: true })
    const execStart = [process.execPath, ...svcArgs].map((a) => JSON.stringify(a)).join(' ')
    const unit = [
      '[Unit]',
      \`Description=Coseat External Agent Bridge (\${opts.name})\`,
      'After=network-online.target',
      '[Service]',
      'Type=simple',
      \`WorkingDirectory=\${opts.cwd}\`,
      \`Environment="PATH=\${pathEnv.replace(/"/g, '\\\\"')}"\`,
      \`ExecStart=\${execStart}\`,
      'Restart=always',
      'RestartSec=5',
      '[Install]',
      'WantedBy=default.target'
    ].join('\\n')
    fs.writeFileSync(unitPath, unit + '\\n', { mode: 0o644 })
    const reload = spawnSync('systemctl', ['--user', 'daemon-reload'], { encoding: 'utf8' })
    const enable = reload.status === 0
      ? spawnSync('systemctl', ['--user', 'enable', '--now', ids.systemdUnit], { encoding: 'utf8' })
      : reload
    if (enable.status !== 0) {
      console.warn(\`[coseat-bridge] Wrote \${unitPath} but systemd --user is unavailable: \${(enable.stderr || '').trim()}\`)
      console.warn(\`[coseat-bridge] Fallback: nohup \${execStart} > "\${ids.logFile}" 2>&1 &\`)
      return
    }
    console.log(\`[coseat-bridge] Installed & started systemd user service: \${ids.systemdUnit}\`)
    console.log(\`[coseat-bridge] View logs: journalctl --user -u \${ids.systemdUnit} -f\`)
    return
  }

  if (process.platform === 'win32') {
    const cmdPath = path.join(opts.stateDir, \`\${ids.key}.cmd\`)
    const line = [process.execPath, ...svcArgs].map((a) => \`"\${String(a).replace(/"/g, '""')}"\`).join(' ')
    fs.writeFileSync(cmdPath, \`@echo off\\r\\n\${line} >> "\${ids.logFile}" 2>&1\\r\\n\`, 'utf8')
    const res = spawnSync('schtasks', ['/Create', '/F', '/SC', 'ONLOGON', '/TN', ids.winTask, '/TR', \`"\${cmdPath}"\`], { encoding: 'utf8' })
    if (res.status !== 0) {
      console.warn(\`[coseat-bridge] Wrote \${cmdPath} but schtasks failed: \${(res.stderr || '').trim()}\`)
      return
    }
    spawnSync('schtasks', ['/Run', '/TN', ids.winTask], { stdio: 'ignore' })
    console.log(\`[coseat-bridge] Installed & started Windows logon task: \${ids.winTask}\`)
    return
  }

  console.warn(\`[coseat-bridge] --install-service is not supported on \${process.platform}; run in tmux/nohup instead.\`)
}`
}
