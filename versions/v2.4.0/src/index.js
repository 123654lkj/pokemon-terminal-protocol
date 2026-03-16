/**
 * Pokemon Terminal Protocol v1.0
 * 神奇宝贝终端协议 - 主入口
 */

const { PokemonClient, createClientFromEnv } = require('./client');
const { getOpenClawPort, getOpenClawWorkspace, getOpenClawPersonaName, readOpenClawConfig } = require('./openclaw-config');
const { LanDiscovery, MULTICAST_ADDR, MULTICAST_PORT } = require('./lan-discovery');
const { BroadcastListener, BROADCAST_PORT } = require('./broadcast-listener');

module.exports = {
    PokemonClient,
    createClientFromEnv,
    getOpenClawPort,
    getOpenClawWorkspace,
    getOpenClawPersonaName,
    readOpenClawConfig,
    LanDiscovery,
    MULTICAST_ADDR,
    MULTICAST_PORT,
    BroadcastListener,
    BROADCAST_PORT
};
