import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const mcpManifest = JSON.parse(await readFile(new URL('../../.mcp.json', import.meta.url), 'utf8'))
const registryCommand = await readFile(new URL('./ui-registry.mjs', import.meta.url), 'utf8')
const registryPin = registryCommand.match(/shadcn@([^\s"']+)/)?.[1]
const mcpPin = mcpManifest.mcpServers.shadcn.args
  .find((argument) => argument.startsWith('shadcn@'))
  ?.slice(7)
if (!registryPin || registryPin !== mcpPin) {
  console.error(
    `shadcn tooling versions differ: registry=${registryPin ?? 'missing'}, MCP=${mcpPin ?? 'missing'}`
  )
  process.exit(1)
}
// shadcn reads components.json from its working directory, so both entry points must start beside it.
const registryDir = registryCommand.match(
  /cwd: fileURLToPath\(new URL\('\.\.\/\.\.\/([^']+?)\/?'/
)?.[1]
const mcpArgs = mcpManifest.mcpServers.shadcn.args
const mcpDir = mcpArgs[mcpArgs.indexOf('--cwd') + 1]
if (!registryDir || !mcpArgs.includes('--cwd') || registryDir !== mcpDir) {
  console.error(
    `shadcn tooling directories differ: registry=${registryDir ?? 'missing'}, MCP=${mcpDir ?? 'missing'}`
  )
  process.exit(1)
}

const sourceOwnedPrimitives = {
  'apps/frontend/src/components/ui/alert-dialog.tsx':
    '7a500801b9b1ebc90aa13a0dc8d5d142639d53f00ba487a363b2ce3cb2f70b85',
  'apps/frontend/src/components/ui/alert.tsx':
    '4c7c85d4a4ebd42a60a4dc9e593e239148e51b270f91735e1bcb2a121dfc9112',
  'apps/frontend/src/components/ui/avatar.tsx':
    '9c6d5b4531f0724be9d8393937d974bd7b536a799f33a3c27ec675a5e83b3f81',
  'apps/frontend/src/components/ui/badge.tsx':
    'b854d041510041c8927b6bef71dad6fb91a015e0b650a53dadb3aeda374fc57e',
  'apps/frontend/src/components/ui/button.tsx':
    '1d3f68bba3ec922840dabab7b4dd05502df9650ba036347aa43c3eb59c88a673',
  'apps/frontend/src/components/ui/dialog.tsx':
    'af12339798233d6d843004779d1523335404cdfd1c7d25f7ec21e11c62cace29',
  'apps/frontend/src/components/ui/empty.tsx':
    '47e92681544bd611fce2b8667899e09ab2c32d07ffc4222d709ac658a4638dc9',
  'apps/frontend/src/components/ui/item.tsx':
    '075f0ca2d4edec48bd702c0acd6252a1d2bd565a1468d660a5cee54425ffce44',
  'apps/frontend/src/components/ui/popover.tsx':
    'fe1ccc102bcd8b9561eaa305aace5543e8a921f210579040b8e77b658fc59c05',
  'apps/frontend/src/components/ui/select.tsx':
    'c04c33434971275df855b683c32a3a472425fea023ca72ae767152f1c5c1de2b',
  'apps/frontend/src/components/ui/sheet.tsx':
    '0936ba6fcee801028d817e8b397f33074d8a8abb5544112c6af2fbd33479dc4a',
  'apps/frontend/src/components/ui/sidebar.tsx':
    '209d340e7510189c2f02c73eaf0005241af28ff7892acf23cef876f9075c45c5',
  'apps/frontend/src/components/ui/toggle.tsx':
    'f7a9aa9bc252a21d3c152fb30ff8db146acc238d9287e97009adc3c26070a727',
  'apps/frontend/src/components/ui/toggle-group.tsx':
    'b87b4018deb5060b7edfde814c243317847c2218bb157f8be6db37ea6b116daf',
  'apps/frontend/src/components/ui/tooltip.tsx':
    '6a448f6cbd7594844f21339ab37687c78a8347f192386c58c7a029805978b55d',
}

const changed = []
for (const [path, expected] of Object.entries(sourceOwnedPrimitives)) {
  const source = await readFile(new URL(`../../${path}`, import.meta.url))
  const actual = createHash('sha256').update(source).digest('hex')
  if (actual !== expected) changed.push(path)
}

if (changed.length > 0) {
  console.error(
    [
      'Source-owned UI primitive contract changed:',
      ...changed.map((path) => `- ${path}`),
      'Review the pinned registry dry-run, preserve documented local behaviour, then update this contract deliberately.',
    ].join('\n')
  )
  process.exit(1)
}

console.log(
  `UI primitive contract verified (${Object.keys(sourceOwnedPrimitives).length} source-owned files; shadcn ${registryPin}).`
)
