// Generates the TypeScript types from api/openapi.yaml, and the app's theme from design/system.
import { run } from './run.mjs';
import { generateTheme } from './theme.mjs';

await run('pnpm', ['exec', 'openapi-typescript', 'api/openapi.yaml', '-o', 'packages/api-client/src/schema.ts']);
await generateTheme();
