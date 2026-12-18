import { join, relative } from 'node:path'
import { openChannelCopiesDir } from '../apple-exclusions.mjs'
import { mergeIosPrivacyPlist } from '../ios-info-plist.mjs'
import { MARKERS, canonicalOpenRoot, iosConfigurationName, iosDir, mappedAbs, openRoot } from './apple-identity.mjs'
import { pbxQuote, xid } from './apple-render-xcode.mjs'
function escapeXml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/** @type {Array<[string, (channel: any) => string]>} */
const PLIST_KEYS = [
  ['SepzokChannelId', (channel) => channel.id],
  ['SepzokPageRegion', (channel) => channel.region || ''],
  ['SepzokLegalPack', (channel) => channel.legalPack || ''],
  ['SepzokCapabilities', (channel) => (channel.capabilities || []).join(' ')],
  ['SepzokAppGroup', (channel) => channel.identity.appGroup],
  ['SepzokKeychainSecure', (channel) => channel.identity.keychainSecure],
  ['SepzokKeychainCredentialsLegacy', (channel) => channel.identity.keychainCredentialsLegacy],
  ['SepzokKeychainSessionLegacy', (channel) => channel.identity.keychainSessionLegacy],
  ['SepzokGatewayQueue', (channel) => channel.identity.gatewayQueue],
]

function channelPlistKeyPattern() {
  const legacy = 'Shipping'
  const names = [
    'ChannelId',
    'PageRegion',
    'LegalPack',
    'Capabilities',
    'AppGroup',
    'KeychainSecure',
    'KeychainCredentialsLegacy',
    'KeychainSessionLegacy',
    'GatewayQueue',
    `${legacy}ProfileId`,
    `${legacy}Region`,
    `${legacy}LegalPack`,
  ]
  return new RegExp(`\\t<key>Sepzok(?:${names.join('|')})</key>\\n\\t<string>[^<]*</string>\\n`, 'g')
}

function stripShippingPlist(plist) {
  return plist.replace(channelPlistKeyPattern(), '')
}

function shippingPlist(template, channel) {
  const block = PLIST_KEYS.map(([key, pick]) => `\t<key>${key}</key>\n\t<string>${escapeXml(pick(channel))}</string>`).join('\n')
  const stripped = stripShippingPlist(template)
  if (!stripped.includes('<dict>\n')) throw new Error('macOS Info.plist has no dict')
  return stripped.replace('<dict>\n', `<dict>\n${block}\n`)
}

function renderIosChannelPlist(iosPrivacyStripped, channel, catalog) {
  const withShipping = shippingPlist(iosPrivacyStripped, channel)
  const merged = mergeIosPrivacyPlist(withShipping, channel, catalog)
  if (channel.region === 'cn') return merged
  // Overseas builds do not register the previous-generation deep-link scheme.
  return merged.replace(/\n[ \t]*<string>sepzodapp<\/string>/g, '')
}

function iosChannelInfoPlistRel(channel, openRoot) {
  const abs = join(channel.outRoot, `channels/${channel.id}-Info.plist`)
  return relative(iosDir(openRoot), abs).split('\\').join('/')
}

function marker(name, body) {
  return `\n/* BEGIN ${name} */\n${body}\n/* END ${name} */\n`
}

function stripMarkers(text) {
  let next = text
  for (const name of MARKERS) {
    const re = new RegExp(`[ \\t]*\\/\\* BEGIN ${name} \\*\\/[\\s\\S]*?\\/\\* END ${name} \\*\\/\\n?`, 'g')
    next = next.replace(re, '')
  }
  return next
}

function assignPattern(key) {
  return new RegExp(`\\n\\t\\t\\t\\t${key} = [^;]+;`, 'g')
}

function legacyBakeKeys() {
  const stem = 'SHIPPING'
  return [
    'SEPZOK_CHANNEL_ID',
    'SEPZOK_PAGE_REGION',
    'SEPZOK_LEGAL_PACK',
    `SEPZOK_${stem}_LEGAL_PACK`,
    `SEPZOK_${stem}_PROFILE_ID`,
    `SEPZOK_${stem}_REGION`,
  ]
}

function stripProjectBake(text) {
  let next = text.replace(/\n\t\t\t\tSEPZOK_HOST_BUNDLE_ID = [^;]+;/g, '')
  for (const key of legacyBakeKeys()) next = next.replace(assignPattern(key), '')
  return next
    .replace(
      /SWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG SEPZOK_FUSION";/g,
      'SWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG;',
    )
    .replace(/\n\t\t\t\tSWIFT_ACTIVE_COMPILATION_CONDITIONS = SEPZOK_FUSION;/g, '')
}

function stripHandwrittenFusion(text) {
  return text
    .replace(
      /\n\t\tF20000000000000000000003 \/\* FusionAuthHost\.swift in Sources \*\/ = \{isa = PBXBuildFile; fileRef = F20000000000000000000002 \/\* FusionAuthHost\.swift \*\/; \};/g,
      '',
    )
    .replace(/\n\t\tF20000000000000000000002 \/\* FusionAuthHost\.swift \*\/ = \{isa = PBXFileReference;[^\n]*/g, '')
    .replace(/\n\t\t\t\tF20000000000000000000002 \/\* FusionAuthHost\.swift \*\/,/g, '')
    .replace(/\n\t\t\t\tF20000000000000000000003 \/\* FusionAuthHost\.swift in Sources \*\/,/g, '')
}

function stripLegacyOauth(text) {
  return text
    .replace(
      /\n\t\tF20000000000000000000005 \/\* OauthHost\.swift in Sources \*\/ = \{isa = PBXBuildFile; fileRef = F20000000000000000000004 \/\* OauthHost\.swift \*\/; \};/g,
      '',
    )
    .replace(
      /\n\t\tF20000000000000000000004 \/\* OauthHost\.swift \*\/ = \{isa = PBXFileReference; lastKnownFileType = sourcecode\.swift; path = OauthHost\.swift; sourceTree = "<group>"; \};/g,
      '',
    )
    .replace(/\n\t\t\t\tF20000000000000000000004 \/\* OauthHost\.swift \*\/,/g, '')
    .replace(/\n\t\t\t\tF20000000000000000000005 \/\* OauthHost\.swift in Sources \*\/,/g, '')
}

function deleteConfigObject(text, id) {
  const re = new RegExp(`\\n\\t\\t${id} /\\* [^*]+ \\*/ = \\{[\\s\\S]*?\\n\\t\\t\\};`)
  return text.replace(re, '')
}

function replaceObject(text, id, body) {
  const re = new RegExp(`\\t\\t${id} /\\* [\\s\\S]*?\\n\\t\\t\\};`)
  if (!re.test(text)) throw new Error(`missing pbx object ${id}`)
  return text.replace(re, body)
}

function extractSettings(text, id) {
  const re = new RegExp(`${id} /\\* [^*]+ \\*/ = \\{[\\s\\S]*?buildSettings = \\{([\\s\\S]*?)\\n\\t\\t\\t\\};`)
  const match = text.match(re)
  if (!match) throw new Error(`missing buildSettings for ${id}`)
  return match[1]
}

function setBaseConfiguration(text, id, baseId, comment) {
  const start = text.indexOf(`\t\t${id} /*`)
  if (start < 0) throw new Error(`missing config ${id}`)
  const end = text.indexOf('\n\t\t};', start)
  let block = text.slice(start, end)
  block = block.replace(/\n\t\t\tbaseConfigurationReference = [^;]+;/, '')
  const line = `\t\t\tbaseConfigurationReference = ${baseId} /* ${comment} */;`
  if (!block.includes('\n\t\t\tisa = XCBuildConfiguration;')) {
    throw new Error(`config ${id} has no isa`)
  }
  block = block.replace(
    '\n\t\t\tisa = XCBuildConfiguration;',
    `\n\t\t\tisa = XCBuildConfiguration;\n${line}`,
  )
  return text.slice(0, start) + block + text.slice(end)
}

function projectPath(root, abs) {
  const canon = canonicalOpenRoot(root)
  return relative(join(canon, 'apps/ios-shell'), mappedAbs(abs, root)).split('\\').join('/')
}

/** The app target carries the version the keyboard target already has (one source: the pbxproj itself). */
function shellVersionOf(settings) {
  const code = String(settings).match(/CURRENT_PROJECT_VERSION = (\d+);/)
  const name = String(settings).match(/MARKETING_VERSION = ([^;]+);/)
  if (!code || !name) throw new Error('keyboard target buildSettings lack CURRENT_PROJECT_VERSION / MARKETING_VERSION')
  return { code: code[1], name: name[1] }
}

// Target settings override xcconfig. Only the kernel uses the base plist directly.
function targetSettings(version, kernel = false) {
  return `
				ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
				CODE_SIGN_ENTITLEMENTS = Sepzok/Sepzok.entitlements;
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = ${version.code};
				DEVELOPMENT_TEAM = "";
				GENERATE_INFOPLIST_FILE = NO;${kernel ? '\n\t\t\t\tINFOPLIST_FILE = Sepzok/Info.plist;' : ''}
				INFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents = YES;
				INFOPLIST_KEY_UILaunchScreen_Generation = YES;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/Frameworks",
				);
				MARKETING_VERSION = ${version.name};
				PRODUCT_BUNDLE_IDENTIFIER = "$(SEPZOK_HOST_BUNDLE_ID)";
				PRODUCT_NAME = "$(TARGET_NAME)";
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";`
}

function configObject(id, name, extra, settings) {
  const head = extra ? `\t\t\tisa = XCBuildConfiguration;\n${extra}\n` : '\t\t\tisa = XCBuildConfiguration;\n'
  return `\t\t${id} /* ${name} */ = {\n${head}\t\t\tbuildSettings = {${settings}\n\t\t\t};\n\t\t\tname = ${pbxQuote(name)};\n\t\t};`
}

function configList(id, comment, refs, defaultName) {
  const rows = refs.map((ref) => `\t\t\t\t${ref.id} /* ${ref.name} */,`).join('\n')
  return `\t\t${id} /* ${comment} */ = {\n\t\t\tisa = XCConfigurationList;\n\t\t\tbuildConfigurations = (\n${rows}\n\t\t\t);\n\t\t\tdefaultConfigurationIsVisible = 0;\n\t\t\tdefaultConfigurationName = ${defaultName};\n\t\t};`
}

// CocoaPods does not create the copy script or its file lists for a target
// without resources. Keep the phase and its reference together across inject/reset.
function renderPodResources(text, enabled) {
  const id = '7A895DA7F0779BC36876B888'
  const ref = `\t\t\t\t${id} /* [CP] Copy Pods Resources */,`
  const clean = deleteConfigObject(text, id).replace(`${ref}\n`, '')
  if (!enabled) return clean
  const anchor = '\t\t\t\tA100000000000000000000F4 /* Embed App Extensions */,'
  const section = '/* Begin PBXShellScriptBuildPhase section */'
  if (!clean.includes(anchor) || !clean.includes(section)) throw new Error('missing Pods resource phase anchor')
  const phase = `		${id} /* [CP] Copy Pods Resources */ = {
			isa = PBXShellScriptBuildPhase;
			buildActionMask = 2147483647;
			files = (
			);
			inputFileListPaths = (
				"\${PODS_ROOT}/Target Support Files/Pods-Sepzok/Pods-Sepzok-resources-\${CONFIGURATION}-input-files.xcfilelist",
			);
			name = "[CP] Copy Pods Resources";
			outputFileListPaths = (
				"\${PODS_ROOT}/Target Support Files/Pods-Sepzok/Pods-Sepzok-resources-\${CONFIGURATION}-output-files.xcfilelist",
			);
			runOnlyForDeploymentPostprocessing = 0;
			shellPath = /bin/sh;
			shellScript = "\\"\${PODS_ROOT}/Target Support Files/Pods-Sepzok/Pods-Sepzok-resources.sh\\"\\n";
		};`
  return clean.replace(anchor, `${anchor}\n${ref}`).replace(section, `${section}\n${phase}`)
}

function renderPbxproj(text, model, options = {}) {
  const schemeChannel = options.schemeChannel || ''
  const kernel = options.kernel === true
  const shell = options.iosDir || iosDir(model.roots?.openRoot || openRoot)
  let next = stripHandwrittenFusion(stripLegacyOauth(stripProjectBake(stripMarkers(text))))
  next = deleteConfigObject(next, 'A10000000000000000000092')
  next = deleteConfigObject(next, 'A10000000000000000000093')
  const projectDebug = extractSettings(next, 'A10000000000000000000090')
  const projectRelease = extractSettings(next, 'A10000000000000000000091')
  const keyboardDebug = extractSettings(next, 'A100000000000000000000F8')
  const keyboardRelease = extractSettings(next, 'A100000000000000000000F9')
  const shellVersion = shellVersionOf(keyboardRelease)

  const ios = model.channels.filter((channel) => channel.platform === 'ios')
  next = renderPodResources(next, ios.some((channel) => channel.home === 'assembly' && channel.region === 'cn'))
  const schemeInProject = ios.some((channel) => channel.id === schemeChannel)
  // The assembly project compiles every channel, so it reads the open channels from assembly-side copies.
  const openCopies = !kernel && model.roots?.assemblyRoot ? openChannelCopiesDir(model.roots.assemblyRoot) : ''
  const channelXcconfig = (channel, name) => (channel.home === 'open' && openCopies
    ? join(openCopies, name)
    : join(channel.outRoot, 'channels', name))
  /** @type {Map<string, { name: string, rel: string, abs?: string }>} */
  const union = new Map()
  for (const channel of ios) {
    for (const file of channel.sources) {
      if (!union.has(file.name)) union.set(file.name, file)
    }
  }
  const unionFiles = [...union.values()].sort((a, b) => a.rel.localeCompare(b.rel))
  const shellAuth = xid('shell:AuthSurface.swift')
  const shellAuthBuild = xid('build:AuthSurface.swift')
  const shellStore = xid('shell:StoreSurface.swift')
  const shellStoreBuild = xid('build:StoreSurface.swift')
  const groupId = xid('group:channel-plugins')

  const buildRows = [
    `\t\t${shellAuthBuild} /* AuthSurface.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${shellAuth} /* AuthSurface.swift */; };`,
    `\t\t${shellStoreBuild} /* StoreSurface.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${shellStore} /* StoreSurface.swift */; };`,
  ]
  const refRows = [
    `\t\t${shellAuth} /* AuthSurface.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = AuthSurface.swift; sourceTree = "<group>"; };`,
    `\t\t${shellStore} /* StoreSurface.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = StoreSurface.swift; sourceTree = "<group>"; };`,
  ]
  const groupChildren = []
  const sourceRows = [
    `\t\t\t\t${shellAuthBuild} /* AuthSurface.swift in Sources */,`,
    `\t\t\t\t${shellStoreBuild} /* StoreSurface.swift in Sources */,`,
  ]

  for (const file of unionFiles) {
    const ref = xid(`file:${file.rel}`)
    const build = xid(`build:${file.rel}`)
    const path = projectPath(model.roots?.openRoot || openRoot, file.abs || join(model.roots?.openRoot || openRoot, file.rel))
    buildRows.push(
      `\t\t${build} /* ${file.name} in Sources */ = {isa = PBXBuildFile; fileRef = ${ref} /* ${file.name} */; };`,
    )
    refRows.push(
      `\t\t${ref} /* ${file.name} */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; name = ${file.name}; path = ${path}; sourceTree = SOURCE_ROOT; };`,
    )
    groupChildren.push(`\t\t\t\t${ref} /* ${file.name} */,`)
    sourceRows.push(`\t\t\t\t${build} /* ${file.name} in Sources */,`)
  }

  /** @type {Map<string, { name: string, rel: string }>} */
  const keyboardUnion = new Map()
  for (const channel of ios) {
    for (const file of channel.keyboardSources || []) {
      if (!keyboardUnion.has(file.name)) keyboardUnion.set(file.name, file)
    }
  }
  const keyboardSourceRows = []
  for (const file of [...keyboardUnion.values()].sort((a, b) => a.rel.localeCompare(b.rel) || a.name.localeCompare(b.name))) {
    const appFile = union.get(file.name)
    if (!appFile) throw new Error(`keyboard source ${file.name} is not in the app target`)
    const ref = xid(`file:${appFile.rel}`)
    const build = xid(`keyboard-build:${appFile.rel}`)
    buildRows.push(
      `\t\t${build} /* ${file.name} in Sources */ = {isa = PBXBuildFile; fileRef = ${ref} /* ${file.name} */; };`,
    )
    keyboardSourceRows.push(`\t\t\t\t${build} /* ${file.name} in Sources */,`)
  }

  /** @type {string[]} */
  const configObjects = []
  /** @type {{ id: string, name: string }[]} */
  const appConfigs = []
  /** @type {{ id: string, name: string }[]} */
  const projectExtras = []
  /** @type {{ id: string, name: string }[]} */
  const keyboardExtras = []

  function addXcconfigRef(abs, name) {
    const path = projectPath(model.roots?.openRoot || openRoot, abs)
    // Seed from the project-relative path so the ids do not depend on where the checkout lives.
    const ref = xid(`file:${path}`)
    refRows.push(
      `\t\t${ref} /* ${name} */ = {isa = PBXFileReference; lastKnownFileType = text.xcconfig; name = ${name}; path = ${path}; sourceTree = SOURCE_ROOT; };`,
    )
    groupChildren.push(`\t\t\t\t${ref} /* ${name} */,`)
    return ref
  }

  if (kernel && !schemeInProject) {
    for (const variant of ['debug', 'release']) {
      const name = variant === 'debug' ? 'Debug' : 'Release'
      const xcName = `kernel.${variant}.xcconfig`
      const xcId = addXcconfigRef(join(shell, 'Generated/channels', xcName), xcName)
      const appId = xid(`kernel-target:${variant}`)
      configObjects.push(configObject(appId, name, `\t\t\tbaseConfigurationReference = ${xcId} /* ${xcName} */;`, targetSettings(shellVersion, true)))
      appConfigs.push({ id: appId, name })
      const keyName = `kernel.${variant}.keyboard.xcconfig`
      const keyId = addXcconfigRef(join(shell, 'Generated/channels', keyName), keyName)
      if (variant === 'debug') {
        next = setBaseConfiguration(next, 'A100000000000000000000F8', keyId, keyName)
      } else {
        next = setBaseConfiguration(next, 'A100000000000000000000F9', keyId, keyName)
      }
    }
  }

  for (const channel of ios) {
    for (const variant of ['debug', 'release']) {
      const scheme = channel.id === schemeChannel
      const name = iosConfigurationName(channel.id, variant, schemeChannel)
      const appId = xid(`target:${channel.id}:${variant}`)
      const xcName = `${channel.id}.${variant}.xcconfig`
      const xcId = addXcconfigRef(channelXcconfig(channel, xcName), xcName)
      const base = `\t\t\tbaseConfigurationReference = ${xcId} /* ${xcName} */;`
      configObjects.push(configObject(appId, name, base, targetSettings(shellVersion)))
      appConfigs.push({ id: appId, name })
      if (!scheme) {
        const projectId = xid(`project:${channel.id}:${variant}`)
        const keyboardId = xid(`keyboard:${channel.id}:${variant}`)
        const keyName = `${channel.id}.${variant}.keyboard.xcconfig`
        const keyXc = addXcconfigRef(channelXcconfig(channel, keyName), keyName)
        configObjects.push(configObject(projectId, name, '', variant === 'debug' ? projectDebug : projectRelease))
        configObjects.push(
          configObject(
            keyboardId,
            name,
            `\t\t\tbaseConfigurationReference = ${keyXc} /* ${keyName} */;`,
            variant === 'debug' ? keyboardDebug : keyboardRelease,
          ),
        )
        projectExtras.push({ id: projectId, name })
        keyboardExtras.push({ id: keyboardId, name })
      }
    }
  }

  if (schemeInProject) {
    for (const variant of ['debug', 'release']) {
      const channel = ios.find((row) => row.id === schemeChannel)
      const keyName = `${channel.id}.${variant}.keyboard.xcconfig`
      const keyXc = addXcconfigRef(channelXcconfig(channel, keyName), keyName)
      const configId = variant === 'debug' ? 'A100000000000000000000F8' : 'A100000000000000000000F9'
      next = setBaseConfiguration(next, configId, keyXc, keyName)
    }
  }

  for (const channel of ios) {
    const ref = xid(`register:${channel.id}`)
    const build = xid(`register-build:${channel.id}`)
    const path = projectPath(model.roots?.openRoot || openRoot, join(channel.outRoot, 'register', channel.registerName))
    buildRows.push(
      `\t\t${build} /* ${channel.registerName} in Sources */ = {isa = PBXBuildFile; fileRef = ${ref} /* ${channel.registerName} */; };`,
    )
    refRows.push(
      `\t\t${ref} /* ${channel.registerName} */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; name = ${channel.registerName}; path = ${path}; sourceTree = SOURCE_ROOT; };`,
    )
    groupChildren.push(`\t\t\t\t${ref} /* ${channel.registerName} */,`)
    sourceRows.push(`\t\t\t\t${build} /* ${channel.registerName} in Sources */,`)
  }

  const group = `\t\t${groupId} /* ChannelPlugins */ = {\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n${groupChildren.join('\n')}\n\t\t\t);\n\t\t\tname = ChannelPlugins;\n\t\t\tsourceTree = "<group>";\n\t\t};`
  next = next.replace(
    '/* End PBXBuildFile section */',
    `${marker('APPLE CHANNEL BUILD FILES', buildRows.join('\n')).trim()}\n/* End PBXBuildFile section */`,
  )
  next = next.replace(
    '/* End PBXFileReference section */',
    `${marker('APPLE CHANNEL FILE REFS', refRows.join('\n')).trim()}\n/* End PBXFileReference section */`,
  )
  next = next.replace(
    '/* End PBXGroup section */',
    `${marker('APPLE CHANNEL GROUP', group).trim()}\n/* End PBXGroup section */`,
  )
  next = next.replace(
    '\t\t\t\tA100000000000000000000B0 /* Sepzok.entitlements */,',
    `${marker('APPLE CHANNEL GROUP REF', `\t\t\t\t${groupId} /* ChannelPlugins */,`).trim()}\n\t\t\t\tA100000000000000000000B0 /* Sepzok.entitlements */,`,
  )
  next = next.replace(
    '\t\t\t\tA100000000000000000000E0 /* ChannelBoot.swift */,',
    `\t\t\t\tA100000000000000000000E0 /* ChannelBoot.swift */,\n${marker('APPLE SHELL REFS', `\t\t\t\t${shellAuth} /* AuthSurface.swift */,\n\t\t\t\t${shellStore} /* StoreSurface.swift */,`).trim()}`,
  )
  next = next.replace(
    '\t\t\t\tA100000000000000000000CF /* OnDeviceStubCores.swift in Sources */,',
    `\t\t\t\tA100000000000000000000CF /* OnDeviceStubCores.swift in Sources */,\n${marker('APPLE CHANNEL SOURCES', sourceRows.join('\n')).trim()}`,
  )
  if (keyboardSourceRows.length) {
    const keyboardAnchor = [
      '\t\tA100000000000000000000F1 /* Sources */ = {',
      '\t\t\tisa = PBXSourcesBuildPhase;',
      '\t\t\tbuildActionMask = 2147483647;',
      '\t\t\tfiles = (',
      '\t\t\t);',
    ].join('\n')
    if (!next.includes(keyboardAnchor)) throw new Error('missing SepzokKeyboard sources phase')
    const listed = marker('APPLE CHANNEL KEYBOARD SOURCES', keyboardSourceRows.join('\n')).trim()
    next = next.replace(keyboardAnchor, [
      '\t\tA100000000000000000000F1 /* Sources */ = {',
      '\t\t\tisa = PBXSourcesBuildPhase;',
      '\t\t\tbuildActionMask = 2147483647;',
      '\t\t\tfiles = (',
      listed,
      '\t\t\t);',
    ].join('\n'))
  }
  next = next.replace(
    '/* End XCBuildConfiguration section */',
    `${marker('APPLE CHANNEL CONFIGS', configObjects.join('\n')).trim()}\n/* End XCBuildConfiguration section */`,
  )

  const schemeKeyboard = ['debug', 'release'].map((variant) => ({
    id: variant === 'debug' ? 'A100000000000000000000F8' : 'A100000000000000000000F9',
    name: variant === 'debug' ? 'Debug' : 'Release',
  }))
  next = replaceObject(
    next,
    'A10000000000000000000070',
    configList(
      'A10000000000000000000070',
      'Build configuration list for PBXNativeTarget "Sepzok"',
      appConfigs,
      'Release',
    ),
  )
  next = replaceObject(
    next,
    'A10000000000000000000071',
    configList(
      'A10000000000000000000071',
      'Build configuration list for PBXProject "Sepzok"',
      [
        { id: 'A10000000000000000000090', name: 'Debug' },
        { id: 'A10000000000000000000091', name: 'Release' },
        ...projectExtras,
      ],
      'Release',
    ),
  )
  next = replaceObject(
    next,
    'A100000000000000000000F7',
    configList(
      'A100000000000000000000F7',
      'Build configuration list for PBXNativeTarget "SepzokKeyboard"',
      [...schemeKeyboard, ...keyboardExtras],
      'Release',
    ),
  )
  const defs = [...next.matchAll(/^\t\t([A-F0-9]{24}) \/\*/gm)].map((match) => match[1])
  const seen = new Set()
  for (const id of defs) {
    if (seen.has(id)) throw new Error(`duplicate pbx id ${id}`)
    seen.add(id)
  }
  const baked = new RegExp(`SEPZOK_(?:CHANNEL_ID|PAGE_REGION|${legacyBakeKeys().slice(3).map((key) => key.slice('SEPZOK_'.length)).join('|')})\\s*=`)
  if (baked.test(next)) {
    throw new Error('pbxproj still assigns a channel value')
  }
  return next
}

export { escapeXml, channelPlistKeyPattern, stripShippingPlist, shippingPlist, renderIosChannelPlist, iosChannelInfoPlistRel, marker, stripMarkers, assignPattern, legacyBakeKeys, stripProjectBake, stripHandwrittenFusion, stripLegacyOauth, deleteConfigObject, replaceObject, extractSettings, setBaseConfiguration, projectPath, shellVersionOf, targetSettings, configObject, configList, renderPbxproj }
