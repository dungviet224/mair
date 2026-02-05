
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import os from 'os';
import { processManager } from './core/process_manager.js';
import { getConfig, saveConfig } from './core/config_manager.js';
import { pluginState } from './core/plugin_state.js';
import { getServerProperties, saveServerProperties } from './core/server_properties.js';
import { getPaperVersions, installServer, installJava, checkJavaInstalled, getRequiredJavaVersion } from './core/installer.js';
import fs from 'fs';
import path from 'path';

import filesRouter from './routes/files.js';
import modsRouter from './routes/mods.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/files', filesRouter);
app.use('/api/mods', modsRouter);

// Log buffer for history
const logBuffer = [];
const MAX_LOGS = 200;

function addLog(msg) {
    const timestamp = new Date().toLocaleTimeString();
    pluginState.ingestLog(msg);
    const logEntry = `[${timestamp}] ${msg}`;
    console.log(logEntry); // Log to terminal
    logBuffer.push(logEntry);
    if (logBuffer.length > MAX_LOGS) logBuffer.shift();
    io.emit('log', logEntry);
}

// ==================== PROCESS MANAGER EVENTS ====================

processManager.on('log', (data) => {
    const lines = data.toString().split('\n');
    lines.forEach(line => {
        if (line.trim()) addLog(line);
    });
});

processManager.on('status', (status) => {
    io.emit('server-status', status);
    if (status === 'running') {
        pluginState.reset(processManager.getStartTime());
    }
    if (status === 'stopped') {
        pluginState.reset(0);
    }
});

processManager.on('stats', (stats) => {
    io.emit('server-stats', stats);
});

// ==================== API ROUTES ====================

// Status & Control
app.get('/api/status', (req, res) => {
    const serverStatus = processManager.getStatus();
    const config = getConfig();

    res.json({
        server: serverStatus,
        config: {
            version: config.version,
            crossPlay: config.crossPlay,
            ram: config.ram
        }
    });
});

app.post('/api/start', async (req, res) => {
    try {
        const config = getConfig();
        const success = await processManager.startServer(config.ram, config.jarName);
        res.json({ success });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/stop', (req, res) => {
    processManager.stopServer();
    res.json({ success: true });
});

app.post('/api/restart', async (req, res) => {
    try {
        processManager.stopServer();
        const startWait = Date.now();
        const interval = setInterval(async () => {
            if (processManager.getStatus() === 'stopped') {
                clearInterval(interval);
                const config = getConfig();
                await processManager.startServer(config.ram, config.jarName);
            }
            if (Date.now() - startWait > 30000) {
                clearInterval(interval);
            }
        }, 1000);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/kill', (req, res) => {
    processManager.killServer();
    res.json({ success: true });
});

app.post('/api/command', (req, res) => {
    const { cmd } = req.body;
    if (!cmd) {
        return res.status(400).json({ error: 'Command required' });
    }
    processManager.sendCommand(cmd);
    res.json({ success: true });
});

// Settings
app.get('/api/settings', (req, res) => {
    res.json(getConfig());
});

app.post('/api/settings', (req, res) => {
    const updated = saveConfig(req.body);
    res.json(updated);
});

// Logs
app.get('/api/logs', (req, res) => {
    const contains = (req.query.contains || '').toLowerCase();
    const limit = Math.min(parseInt(req.query.limit || '200', 10), 500);
    let logs = logBuffer;
    if (contains) {
        logs = logs.filter(l => l.toLowerCase().includes(contains));
    }
    res.json({ lines: logs.slice(-limit) });
});

// Server Properties
app.get('/api/server/properties', (req, res) => {
    res.json(getServerProperties());
});

app.post('/api/server/properties', (req, res) => {
    const updated = saveServerProperties(req.body);
    res.json(updated);
});

// Setup & Installation
app.get('/api/setup/versions', async (req, res) => {
    try {
        const versions = await getPaperVersions();
        res.json(versions);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/setup/java-status', (req, res) => {
    const status = checkJavaInstalled();
    res.json(status);
});

// GET handler - returns info about Java installation
app.get('/api/setup/java', (req, res) => {
    const status = checkJavaInstalled();
    res.json({
        ...status,
        message: 'Use POST method to install Java 17',
        endpoint: 'POST /api/setup/java'
    });
});

app.post('/api/setup/java', async (req, res) => {
    try {
        const result = await installJava((percent, message) => {
            io.emit('install-progress', { percent, message, type: 'java' });
        });
        res.json(result);
    } catch (e) {
        console.error('Java install error:', e);
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/setup/install', async (req, res) => {
    const { version, type, crossPlay } = req.body;
    try {
        // Check if Java needs to be installed first
        const javaStatus = checkJavaInstalled();
        const requiredJava = getRequiredJavaVersion(version);

        if (!javaStatus.installed || javaStatus.version < requiredJava) {
            io.emit('install-progress', { percent: 0, message: 'Installing required Java version...', type: 'server' });
            await installJava((percent, message) => {
                io.emit('install-progress', { percent: Math.round(percent * 0.3), message, type: 'server' });
            });
        }

        await installServer(version, type, crossPlay, (percent, message) => {
            // Scale progress from 30-100%
            const scaledPercent = 30 + Math.round(percent * 0.7);
            io.emit('install-progress', { percent: scaledPercent, message, type: 'server' });
        });

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// File listing (root level)
app.get('/api/files', (req, res) => {
    const dir = path.resolve('storage/minecraft_server');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const files = fs.readdirSync(dir).map(f => {
        const stats = fs.statSync(path.join(dir, f));
        return {
            name: f,
            isDirectory: stats.isDirectory(),
            size: stats.size
        };
    });
    res.json(files);
});

// ==================== SOCKET.IO ====================

io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Send initial state
    socket.emit('log-history', logBuffer);
    socket.emit('server-status', processManager.getStatus());

    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
    });
});

// ==================== START SERVER ====================

const HOST = process.env.HOST || '0.0.0.0';
const PORT = process.env.PORT || 26209;

httpServer.listen(PORT, HOST, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║                    MineReal Backend                       ║
║         Running on ${HOST}:${PORT}                        ║
║         Access: http://dungviet224.pikamc.vn:${PORT}       ║
╚══════════════════════════════════════════════════════════╝
    `);

    addLog('[System] MineReal Backend started.');

    // Auto-start server if configured
    const config = getConfig();
    if (config.autoStart) {
        addLog('[System] Cleaning up old processes before auto-start...');
        try {
            if (process.platform === 'win32') {
                import('child_process').then(cp => {
                    cp.exec('taskkill /F /IM java.exe /T 2>nul & taskkill /F /IM javaw.exe /T 2>nul', () => {
                        addLog('[System] Auto-starting Minecraft server...');
                        processManager.startServer(config.ram, config.jarName);
                    });
                });
            } else {
                processManager.startServer(config.ram, config.jarName);
            }
        } catch (e) {
            processManager.startServer(config.ram, config.jarName);
        }
    }
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down...');
    processManager.killServer();
    process.exit(0);
});

process.on('SIGTERM', () => {
    processManager.killServer();
    process.exit(0);
});
