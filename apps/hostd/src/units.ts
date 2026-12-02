export function renderSystemdUserUnit(opts = { socketPath: '/run/flotilla/hostd.sock' }): string {
  return `[Unit]\nDescription=Flotilla host compute helper\n\n[Service]\nType=simple\nExecStart=%h/.local/bin/flotilla-hostd\nRestart=on-failure\nNoNewPrivileges=true\nPrivateTmp=true\nEnvironment=FLOTILLA_HOSTD_SOCKET=${opts.socketPath}\n\n[Install]\nWantedBy=default.target\n`;
}
export function renderLaunchdAgent(label = 'ai.flotilla.hostd'): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array><string>flotilla-hostd</string></array><key>RunAtLoad</key><true/><key>KeepAlive</key><true/></dict></plist>\n`;
}
