/**
 * Pokemon Terminal Protocol v1.0
 * 神奇宝贝终端协议 - 主入口
 */

const { PokemonClient, createClientFromEnv } = require('./client');
const { getOpenClawPort, getOpenClawWorkspace, getOpenClawPersonaName, readOpenClawConfig } = require('./openclaw-config');

module.exports = {
    PokemonClient,
    createClientFromEnv,
    getOpenClawPort,
    getOpenClawWorkspace,
    getOpenClawPersonaName,
    readOpenClawConfig
};
