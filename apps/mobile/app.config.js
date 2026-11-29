// Extends app.json. EXPO_BASE_URL is set only for the hosted web demo, which is served from
// a sub-path (https://<user>.github.io/bitelens). Native builds and local runs ignore it.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
