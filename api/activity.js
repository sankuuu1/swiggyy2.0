'use strict';
const { activityHandler, redisStore } = require('../lib/activity.cjs');
module.exports = activityHandler(redisStore(process.env));
