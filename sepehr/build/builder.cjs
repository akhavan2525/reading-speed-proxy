module.exports = {
  appId: 'ir.sepehr.game', productName: 'Sepehr', directories: { output: 'release', buildResources: 'build' },
  files: ['dist/main.cjs', 'dist/preload.cjs', 'dist/icon.png', 'dist/app/**', 'package.json', '!node_modules/**'], asar: true, compression: 'maximum', electronLanguages: ['en-US', 'fa'],
  win: { target: [{ target: 'nsis', arch: ['x64'] }, { target: 'portable', arch: ['x64'] }], icon: 'build/icon.png' },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: 'always', shortcutName: 'سپهر', deleteAppDataOnUninstall: false, artifactName: 'Sepehr-Setup-${version}.${ext}', installerLanguages: ['en_US'] },
  portable: { artifactName: 'Sepehr-Portable-${version}.${ext}' },
  electronFuses: { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true },
};
