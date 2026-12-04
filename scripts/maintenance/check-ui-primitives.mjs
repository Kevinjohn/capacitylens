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
    '405da2fe3f6a0b21073629eb346de9a09c44e6f3d34e7e1dc128e0affd47b300',
  'apps/frontend/src/components/ui/alert.tsx':
    '15a85246687a7873c0852c5301a095e6551f58c0812ec7dbe57f762faa51d6bd',
  'apps/frontend/src/components/ui/avatar.tsx':
    '42f9bc07e6e040cdb175d7edd74ebfe7e3db691328bac61b762a4dfd12f100d5',
  'apps/frontend/src/components/ui/badge.tsx':
    'b854d041510041c8927b6bef71dad6fb91a015e0b650a53dadb3aeda374fc57e',
  'apps/frontend/src/components/ui/button.tsx':
    '1d3f68bba3ec922840dabab7b4dd05502df9650ba036347aa43c3eb59c88a673',
  'apps/frontend/src/components/ui/dialog.tsx':
    'c4de919561286b3cfd7e77e7a89d4c4345952463195e5fbaf067a4d7df31bce8',
  'apps/frontend/src/components/ui/empty.tsx':
    '47e92681544bd611fce2b8667899e09ab2c32d07ffc4222d709ac658a4638dc9',
  'apps/frontend/src/components/ui/item.tsx':
    '36d6d43b1b1b7b431ed557d234bc7ee19c22388d2b77992a975f5ee85085c377',
  'apps/frontend/src/components/ui/popover.tsx':
    'fe1ccc102bcd8b9561eaa305aace5543e8a921f210579040b8e77b658fc59c05',
  'apps/frontend/src/components/ui/select.tsx':
    'c04c33434971275df855b683c32a3a472425fea023ca72ae767152f1c5c1de2b',
  'apps/frontend/src/components/ui/sheet.tsx':
    'dc1a6b130ef56d7bf7b593fab9dcdc2e5228366155874c0b3600a0485eb18412',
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
