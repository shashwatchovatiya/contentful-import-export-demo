    const contentfulImport = require('contentful-import');
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
require('dotenv').config();

const spaceId = process.env.CONTENTFUL_SPACE_ID;
const managementToken = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
const environmentId = process.env.CONTENTFUL_ENVIRONMENT || 'master';
const backupsDir = path.join(__dirname, '../backups');

if (!spaceId || !managementToken) {
  console.error('Error: CONTENTFUL_SPACE_ID and CONTENTFUL_MANAGEMENT_TOKEN must be provided.');
  process.exit(1);
}

// Function to find the latest backup
const getLatestBackup = () => {
  if (!fs.existsSync(backupsDir)) return null;
  try {
    const files = fs
      .readdirSync(backupsDir)
      .filter(f => f.endsWith('.json') && f.includes('contentful-backup-'))
      .map(f => ({ name: f, time: fs.statSync(path.join(backupsDir, f)).mtime.getTime() }))
      .sort((a, b) => b.time - a.time);

    return files.length > 0 ? path.join(backupsDir, files[0].name) : null;
  } catch (error) {
    console.error('Error reading backup directory:', error);
    return null;
  }
};

const runImport = async fileToImport => {
  let contentFile = fileToImport;

  // If path is relative, resolve it
  if (contentFile && !path.isAbsolute(contentFile)) {
    contentFile = path.resolve(process.cwd(), contentFile);
  }

  if (!contentFile) {
    console.log('No file specified. Looking for latest backup in ./backups...');
    contentFile = getLatestBackup();
  }

  if (!contentFile || !fs.existsSync(contentFile)) {
    console.error(`Error: Backup file not found: ${contentFile || 'No backup files found'}`);
    return;
  }

  console.log(
    `Starting Contentful import to space ${spaceId} (env: ${environmentId}) from ${contentFile}...`,
  );

  const options = {
    contentFile: contentFile,
    spaceId: spaceId,
    managementToken: managementToken,
    environmentId: environmentId,
  };

  try {
    await contentfulImport(options);
    console.log('Import completed successfully.');
  } catch (err) {
    console.error('Error during import:', err);
  }
};

// Check for arguments
const args = process.argv.slice(2);
const scheduleFlagIndex = args.indexOf('--schedule');
// Find an argument that isn't a flag (starts with --) and isn't the value of a flag if we had value flags (simplification here)
const fileIndex = args.findIndex(
  (arg, index) => !arg.startsWith('--') && args[index - 1] !== '--schedule',
);

// Check if --schedule is present
if (scheduleFlagIndex !== -1) {
  // Scheduled mode
  // Optional: Allow --schedule "cron_expression"
  let cronExpression = '0 3 * * *'; // Default: Daily at 3:00 AM

  // check if next arg is a corn expression (basic check)
  const potentialCron = args[scheduleFlagIndex + 1];
  if (potentialCron && !potentialCron.startsWith('--')) {
    if (cron.validate(potentialCron)) {
      cronExpression = potentialCron;
    } else {
      console.warn(
        `Invalid cron expression provided: "${potentialCron}". Using default "${cronExpression}".`,
      );
    }
  }

  console.log(`Starting scheduled import mode.`);
  console.log(`Schedule: ${cronExpression}`);
  console.log(`Target Space: ${spaceId}, Environment: ${environmentId}`);

  cron.schedule(cronExpression, () => {
    console.log(`[${new Date().toISOString()}] Triggering scheduled import...`);
    runImport(); // Imports latest by default
  });

  console.log('Scheduler is running. Press Ctrl+C to stop.');
} else {
  // Manual mode
  const textFile = fileIndex !== -1 ? args[fileIndex] : null;
  runImport(textFile);
}
