const config = require('./lab-builder.cjs');
module.exports = { ...config, directories: { output: config.directories.output + '/next' } };
