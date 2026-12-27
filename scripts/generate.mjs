// Generates the TypeScript client types and the Go types from api/openapi.yaml.
import { run } from './run.mjs';

await run('npx', ['openapi-typescript', 'api/openapi.yaml', '-o', 'packages/api-client/src/schema.ts']);
await run('go', ['generate', './...'], { cwd: 'server' });
