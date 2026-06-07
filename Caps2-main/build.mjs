import { execSync } from 'child_process';
import fs from 'fs';
try {
  execSync('npm run build', { stdio: 'pipe', encoding: 'utf-8' });
  console.log("Success");
} catch (e) {
  fs.writeFileSync('build_err_utf8.txt', e.stdout + '\n' + e.stderr, 'utf-8');
  console.log("Wrote error to build_err_utf8.txt");
}
