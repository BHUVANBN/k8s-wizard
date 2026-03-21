import fs from 'fs';
import path from 'path';
import https from 'https';

const SCHEMA_URL = 'https://raw.githubusercontent.com/kubernetes/kubernetes/master/api/openapi-spec/swagger.json';
const OUTPUT_PATH = path.join(process.cwd(), 'schema', 'k8s-swagger.json');

async function downloadSchema() {
  console.log(`Downloading Kubernetes schema from ${SCHEMA_URL}...`);
  
  return new Promise<void>((resolve, reject) => {
    https.get(SCHEMA_URL, (res: any) => {
      if (res.statusCode !== 200) {
        reject(new Error(`Failed to download schema: ${res.statusCode}`));
        return;
      }

      const file = fs.createWriteStream(OUTPUT_PATH);
      res.pipe(file);

      file.on('finish', () => {
        file.close();
        console.log(`Schema downloaded and saved to ${OUTPUT_PATH}`);
        resolve();
      });

      file.on('error', (err: Error) => {
        fs.unlink(OUTPUT_PATH, () => {});
        reject(err);
      });
    }).on('error', (err: Error) => {
      reject(err);
    });
  });
}

downloadSchema().catch((err) => {
  console.error('Error downloading schema:', err);
  process.exit(1);
});
