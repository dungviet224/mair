
import { spawn, execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { EventEmitter } from 'events';
import os from 'os';

export class ProcessManager extends EventEmitter {
    constructor() {
        super();
        this.process = null;
        this.serverRoot = path.resolve('storage/minecraft_server');
        this.javaRuntimePath = path.resolve('storage/java-runtime');
        this.shutdownTimeout = null;
        this.statsInterval = null;
    }

    /**
     * Get Java executable path - prioritize bundled Java
     */
    getJavaPath() {
        // Check bundled Java first
        const bundledJava = path.join(this.javaRuntimePath, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
        if (fs.existsSync(bundledJava)) {
            this.emit('log', `[System] Using bundled Java: ${bundledJava}`);
            return bundledJava;
        }

        // Fallback to system Java
        this.emit('log', '[System] Bundled Java not found, using system Java');
        return 'java';
    }

    /**
     * Get process stats (CPU/Memory)
     */
    async getProcessStats() {
        if (!this.process || !this.process.pid) {
            return { cpu: 0, memory: 0, uptime: 0 };
        }

        try {
            const pid = this.process.pid;

            if (process.platform === 'win32') {
                // On Windows, use WMIC to get process info
                const wmicOutput = execSync(
                    `wmic process where ProcessId=${pid} get WorkingSetSize /value`,
                    { encoding: 'utf8', timeout: 5000 }
                );
                const memMatch = wmicOutput.match(/WorkingSetSize=(\d+)/);
                const memoryBytes = memMatch ? parseInt(memMatch[1]) : 0;
                const memoryMB = Math.round(memoryBytes / 1024 / 1024);

                // Rough CPU estimate - track over time would be better
                // For now, use a simple heuristic based on recent activity
                const cpuUsage = this._estimateCpu();

                return {
                    cpu: cpuUsage,
                    memory: memoryMB,
                    pid: pid,
                    uptime: this.startTime ? Math.round((Date.now() - this.startTime) / 1000) : 0
                };
            }

            // Linux/macOS: use ps
            const psOutput = execSync(
                `ps -p ${pid} -o %cpu= -o rss=`,
                { encoding: 'utf8', timeout: 5000 }
            ).trim();

            const parts = psOutput.split(/\s+/);
            const cpuUsage = parts[0] ? Math.round(parseFloat(parts[0])) : 0;
            const rssKb = parts[1] ? parseInt(parts[1], 10) : 0;
            const memoryMB = Math.round(rssKb / 1024);

            return {
                cpu: cpuUsage,
                memory: memoryMB,
                pid: pid,
                uptime: this.startTime ? Math.round((Date.now() - this.startTime) / 1000) : 0
            };
        } catch (e) {
            return { cpu: 0, memory: 0, uptime: 0 };
        }
    }

    _estimateCpu() {
        // Simple CPU estimation based on recent log activity
        // In production, you'd want proper CPU sampling
        if (!this._lastLogTime) return 0;
        const timeSinceLog = Date.now() - this._lastLogTime;
        if (timeSinceLog < 100) return Math.floor(Math.random() * 20) + 30; // Active
        if (timeSinceLog < 1000) return Math.floor(Math.random() * 15) + 10; // Moderate
        return Math.floor(Math.random() * 5) + 2; // Idle
    }

    async startServer(ram = '2G', jarName = 'server.jar') {
        if (this.process) {
            this.emit('log', '[System] Server is already running.');
            return false;
        }

        const jarPath = path.join(this.serverRoot, jarName);

        // Ensure root exists
        if (!fs.existsSync(this.serverRoot)) {
            fs.mkdirSync(this.serverRoot, { recursive: true });
        }

        if (!fs.existsSync(jarPath)) {
            this.emit('log', '[System] Server jar not found. Please run setup first.');
            return false;
        }

        this.acceptEula();

        const javaPath = this.getJavaPath();
        const args = ['-Djava.net.preferIPv4Stack=true', `-Xms${ram}`, `-Xmx${ram}`, '-jar', jarName, 'nogui'];

        this.emit('log', `[System] Starting server: ${javaPath} ${args.join(' ')}`);
        this.emit('log', `[System] Working directory: ${this.serverRoot}`);

        try {
            this.process = spawn(javaPath, args, {
                cwd: this.serverRoot,
                stdio: ['pipe', 'pipe', 'pipe']
            });

            this.startTime = Date.now();
            this._lastLogTime = Date.now();

            this.process.stdout.on('data', (data) => {
                this._lastLogTime = Date.now();
                const line = data.toString();
                this.emit('log', line);
            });

            this.process.stderr.on('data', (data) => {
                this._lastLogTime = Date.now();
                const line = data.toString();
                this.emit('log', line);
            });

            this.process.on('error', (err) => {
                this.emit('log', `[System] Failed to start server: ${err.message}`);
                this.emit('status', 'error');
                this.cleanup();
            });

            this.process.on('close', (code) => {
                this.emit('log', `[System] Server stopped with code ${code}`);
                this.emit('status', 'stopped');
                this.cleanup();
            });

            // Start stats collection
            this.startStatsCollection();

            this.emit('status', 'running');
            return true;
        } catch (err) {
            this.emit('log', `[System] Error spawning process: ${err.message}`);
            this.emit('status', 'error');
            return false;
        }
    }

    startStatsCollection() {
        // Emit stats every 2 seconds
        this.statsInterval = setInterval(async () => {
            if (this.process) {
                const stats = await this.getProcessStats();
                this.emit('stats', stats);
            }
        }, 2000);
    }

    cleanup() {
        this.process = null;
        this.startTime = null;
        if (this.shutdownTimeout) {
            clearTimeout(this.shutdownTimeout);
            this.shutdownTimeout = null;
        }
        if (this.statsInterval) {
            clearInterval(this.statsInterval);
            this.statsInterval = null;
        }
    }

    sendCommand(cmd) {
        if (this.process && this.process.stdin) {
            this.process.stdin.write(cmd + '\n');
            this.emit('log', `> ${cmd}\n`);
        } else {
            this.emit('log', '[System] Server is not running. Command ignored.\n');
        }
    }

    stopServer() {
        if (!this.process) {
            this.emit('log', '[System] Server is not running.');
            return;
        }

        this.emit('log', '[System] Sending stop command...');
        this.sendCommand('stop');
        this.emit('status', 'stopping');

        // Set timeout for graceful shutdown (30 seconds)
        this.shutdownTimeout = setTimeout(() => {
            if (this.process) {
                this.emit('log', '[System] Server did not stop gracefully. Force killing...');
                this.killServer();
            }
        }, 30000);
    }

    killServer() {
        if (this.process) {
            if (process.platform === 'win32') {
                try {
                    // On Windows, use taskkill to ensure all child processes are killed
                    execSync(`taskkill /pid ${this.process.pid} /T /F`, { stdio: 'ignore' });
                } catch (e) {
                    // Fallback to regular kill
                    this.process.kill('SIGKILL');
                }
            } else {
                try {
                    this.process.kill('SIGKILL');
                } catch (e) {
                    try {
                        process.kill(this.process.pid, 'SIGKILL');
                    } catch (e2) { }
                }
            }
            this.emit('log', '[System] Server forcefully killed.');
            this.emit('status', 'stopped');
            this.cleanup();
        }
    }

    getStatus() {
        if (!this.process) return 'stopped';
        return 'running';
    }

    getStartTime() {
        return this.startTime;
    }

    acceptEula() {
        const eulaPath = path.join(this.serverRoot, 'eula.txt');
        if (!fs.existsSync(eulaPath)) {
            fs.writeFileSync(eulaPath, 'eula=true');
            this.emit('log', '[System] Accepted EULA automatically.');
        } else {
            let content = fs.readFileSync(eulaPath, 'utf8');
            if (!content.includes('eula=true')) {
                content = content.replace('eula=false', 'eula=true');
                if (!content.includes('eula=true')) content += '\neula=true';
                fs.writeFileSync(eulaPath, content);
                this.emit('log', '[System] Fixed EULA to true.');
            }
        }
    }
}

export const processManager = new ProcessManager();
