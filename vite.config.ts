import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export default defineConfig({
  base: './',
  plugins: [{
    name:'local-balance-manifest',
    apply:'serve',
    transform(code,id){
      if(!id.endsWith('/dev/balance/stand.ts'))return;
      const bytes=readFileSync('PARAMS.json');
      this.addWatchFile(resolve('PARAMS.json'));
      const manifest={
        buildVersion:JSON.parse(readFileSync('package.json','utf8')).version,
        paramsSchemaVersion:JSON.parse(bytes.toString('utf8')).schemaVersion,
        paramsSha256:createHash('sha256').update(bytes).digest('hex')
      };
      return code.replace('...__BALANCE_MANIFEST__','...'+JSON.stringify(manifest));
    }
  }],
  server: {
    watch: {
      ignored: ['**/dist/**']
    }
  }
});
