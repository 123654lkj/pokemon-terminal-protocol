/**
 * PTP 使用示例
 * 
 * 启动一个协调者和三个神奇宝贝客户端
 */

const { spawn } = require('child_process');
const path = require('path');

// 启动协调者
console.log('🌟 启动妙蛙种子 (Coordinator)...');
const coordinator = spawn('node', [
    path.join(__dirname, '../src/coordinator.js')
], {
    env: {
        ...process.env,
        PTP_PORT: '3000',
        PTP_DATA_DIR: './data'
    },
    stdio: 'inherit'
});

// 等待协调者启动
setTimeout(() => {
    // 启动皮卡丘
    console.log('⚡ 启动皮卡丘...');
    spawn('node', [
        path.join(__dirname, '../src/client.js')
    ], {
        env: {
            ...process.env,
            POKEMON_ID: 'pikachu-001',
            POKEMON_NAME: '皮卡丘',
            POKEMON_PORT: '18001',
            POKEMON_WORKSPACE: './workspace/pikachu',
            POKEMON_COORDINATOR_URL: 'http://localhost:3000',
            POKEMON_CAPABILITIES: 'chat,tools,browser'
        },
        stdio: 'inherit'
    });

    // 启动杰尼龟
    setTimeout(() => {
        console.log('💧 启动杰尼龟...');
        spawn('node', [
            path.join(__dirname, '../src/client.js')
        ], {
            env: {
                ...process.env,
                POKEMON_ID: 'squirtle-001',
                POKEMON_NAME: '杰尼龟',
                POKEMON_PORT: '18002',
                POKEMON_WORKSPACE: './workspace/squirtle',
                POKEMON_COORDINATOR_URL: 'http://localhost:3000',
                POKEMON_CAPABILITIES: 'chat,image'
            },
            stdio: 'inherit'
        });
    }, 2000);

    // 启动小火龙
    setTimeout(() => {
        console.log('🔥 启动小火龙...');
        spawn('node', [
            path.join(__dirname, '../src/client.js')
        ], {
            env: {
                ...process.env,
                POKEMON_ID: 'charmander-001',
                POKEMON_NAME: '小火龙',
                POKEMON_PORT: '18003',
                POKEMON_WORKSPACE: './workspace/charmander',
                POKEMON_COORDINATOR_URL: 'http://localhost:3000',
                POKEMON_CAPABILITIES: 'chat,code'
            },
            stdio: 'inherit'
        });
    }, 4000);

}, 2000);

// 优雅退出
process.on('SIGINT', () => {
    console.log('\n👋 停止所有服务...');
    coordinator.kill();
    process.exit(0);
});
