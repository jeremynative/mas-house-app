// Adds the build number to app.json. The release workflow sets VERSION_CODE and VERSION_NAME.
module.exports = ({ config }) => ({
  ...config,
  version: process.env.VERSION_NAME || config.version,
  android: { ...config.android, versionCode: Number(process.env.VERSION_CODE) || 1 },
});
