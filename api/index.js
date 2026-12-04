// Função serverless da Vercel: encaminha /api/* para o NestJS compilado em backend/dist.
module.exports = require('../backend/dist/src/serverless').default;
