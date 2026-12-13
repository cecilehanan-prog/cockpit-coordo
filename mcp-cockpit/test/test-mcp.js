// Test de bout en bout : lance le serveur empaqueté comme le fait Claude Desktop, sur des données factices.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { exportFactice } from './donnees-factices.js';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-'));
const dl = path.join(tmp, 'Downloads'); fs.mkdirSync(dl);
fs.writeFileSync(path.join(dl, 'cockpit-pas_2026-2027_2026-12-13.json'), JSON.stringify(exportFactice()));
const serveur = process.argv[2] || 'paquet/server/index.mjs';
const t = new StdioClientTransport({ command: 'node', args: [path.resolve(serveur)], env: { ...process.env, COCKPIT_EXPORTS: dl, COCKPIT_BASE: path.join(tmp, 'base') }, cwd: tmp });
const c = new Client({ name: 'test', version: '1' }); await c.connect(t);
const { tools } = await c.listTools(); console.log(tools.length, 'outils :', tools.map(x => x.name).join(', '));
assert(tools.every(x => x.annotations?.readOnlyHint));
const appel = async (name, args = {}) => (await c.callTool({ name, arguments: args })).content[0].text;
console.log(await appel('etat_base'));
assert(fs.existsSync(path.join(tmp, 'base', 'cockpit.sqlite')));
assert.match(await appel('verifier_edt', { aesh: 'Bruno' }), /trou/);
assert.match(await appel('requete_sql', { sql: 'SELECT aesh, jour, debut, eleve FROM edt_lisible ORDER BY num_jour LIMIT 3' }), /aesh \| jour/);
assert.match(await appel('requete_sql', { sql: 'DROP TABLE eleves' }), /Seules/);
// un export plus récent est pris tout seul
const S2 = exportFactice(); S2.aesh.push({ id: 'a9', nom: 'Nina NOUVELLE', site: 'Collège', quotite: 26, statut: 'Actif' });
await new Promise(r => setTimeout(r, 20));
fs.writeFileSync(path.join(dl, 'cockpit-pas_2026-2027_2026-12-14.json'), JSON.stringify(S2));
assert.match(await appel('chercher', { texte: 'nina' }), /Nina NOUVELLE/);
await c.close(); console.log('✓ MCP de bout en bout OK');
