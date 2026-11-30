module.exports = ({ config }) => ({
  ...config,
  web: {
    ...config.web,
    output: process.env.PAWFINDER_EXPO_HOSTING === '1' ? 'server' : config.web.output,
  },
});
