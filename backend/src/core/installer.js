
import fs from 'fs';
import path from 'path';
import { execSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { saveConfig } from './config_manager.js';
import { download } from './download_manager.js';
import axios from 'axios';

// Get absolute path to storage relative to this module
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storageRoot = path.resolve(__dirname, '../../storage');
const serverRoot = path.join(storageRoot, 'minecraft_server');
const runtimeRoot = path.join(storageRoot, 'java-runtime');
const isWin = process.platform === 'win32';

const parseJavaMajor = (output) => {
    const line = (output || '').split('\n')[0] || '';
    const match = line.match(/version "([^"]+)"/i);
    if (!match) return 0;
    const version = match[1];
    const parts = version.split('.');
    if (parts[0] === '1' && parts[1]) {
        return parseInt(parts[1], 10) || 0;
    }
    return parseInt(parts[0], 10) || 0;
};

const checkJavaExecutable = (javaCmd) => {
    try {
        const result = spawnSync(javaCmd, ['-version'], {
            encoding: 'utf8',
            timeout: 10000,
            windowsHide: true
        });

        if (result.error) {
            return { installed: false, reason: result.error.message };
        }

        const output = result.stderr || result.stdout || '';
        const majorVersion = parseJavaMajor(output);

        if (majorVersion > 0) {
            return {
                installed: true,
                version: majorVersion,
                path: javaCmd,
                fullVersion: output.split('\n')[0]
            };
        }
        return { installed: false, reason: 'Could not determine Java version' };
    } catch (e) {
        return { installed: false, reason: e.message };
    }
};

/**
 * Get available Minecraft versions from PaperMC API
 */
export const getPaperVersions = async () => {
    try {
        const res = await axios.get('https://api.papermc.io/v2/projects/paper');
        return res.data.versions.reverse();
    } catch (e) {
        console.error('Failed to fetch Paper versions:', e.message);
        return [];
    }
};

/**
 * Check if bundled Java exists and is functional
 */
export const checkJavaInstalled = () => {
    const javaExe = path.join(runtimeRoot, 'bin', isWin ? 'java.exe' : 'java');
    console.log('[Installer] Checking Java at:', javaExe);

    if (fs.existsSync(javaExe)) {
        return checkJavaExecutable(javaExe);
    }

    if (!isWin) {
        console.log('[Installer] Bundled Java not found, checking system Java');
        return checkJavaExecutable('java');
    }

    console.log('[Installer] Java executable not found');
    return { installed: false, reason: 'Java not found' };
};

/**
 * Download and install Java 17 (Adoptium Temurin)
 * Uses Python downloader for robust download with progress
 */
export const installJava = async (onProgress = () => { }) => {
    if (!isWin) {
        const msg = 'Auto-install Java is only supported on Windows. Please install Java 21 manually.';
        onProgress(0, msg);
        throw new Error(msg);
    }

    // Check if already installed
    const existing = checkJavaInstalled();
    if (existing.installed && existing.version >= 21) {
        onProgress(100, `Java ${existing.version} already installed`);
        return { success: true, skipped: true, version: existing.version };
    }

    onProgress(5, 'Preparing Java download...');

    // Download Windows x64 JDK 21 from Adoptium (Minecraft 1.21+ requires Java 21)
    const url = 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse';
    const zipPath = path.join(storageRoot, 'java-runtime.zip');

    // Ensure storage directory exists
    if (!fs.existsSync(path.dirname(zipPath))) {
        fs.mkdirSync(path.dirname(zipPath), { recursive: true });
    }

    try {
    onProgress(10, 'Downloading Java 21 from Adoptium...');

        // Use download manager with extraction
        await download(url, zipPath, {
            extract: true,
            extractTo: runtimeRoot,
            onProgress: (status, data) => {
                if (status === 'progress') {
                    const scaledPercent = 10 + Math.round(data.percent * 0.5);
                    onProgress(scaledPercent, `Downloading: ${data.speed || 'calculating...'}`);
                } else if (status === 'extracting') {
                    onProgress(65, 'Extracting Java...');
                } else if (status === 'extracting_progress') {
                    const scaledPercent = 65 + Math.round(data.percent * 0.3);
                    onProgress(scaledPercent, 'Extracting files...');
                }
            }
        });

        onProgress(95, 'Verifying installation...');

        // Verify installation
        const verify = checkJavaInstalled();

        if (verify.installed) {
            onProgress(100, `Java ${verify.version} installed successfully!`);
            return { success: true, version: verify.version };
        } else {
            throw new Error('Java installation verification failed');
        }

    } catch (e) {
        // Cleanup on error
        try {
            if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
        } catch (err) { }
        throw e;
    }
};

/**
 * Install Minecraft server (PaperMC)
 */
export const installServer = async (version, type = 'paper', downloadGeyser = false, onProgress = () => { }) => {
    onProgress(5, 'Preparing server directory...');

    // 1. Prepare Directory
    if (!fs.existsSync(serverRoot)) {
        fs.mkdirSync(serverRoot, { recursive: true });
    }

    // 2. Download Core jar
    if (type === 'paper') {
        onProgress(10, `Fetching PaperMC ${version} build info...`);

        const buildsRes = await axios.get(`https://api.papermc.io/v2/projects/paper/versions/${version}`);
        const latestBuild = buildsRes.data.builds[buildsRes.data.builds.length - 1];
        const jarName = `paper-${version}-${latestBuild}.jar`;
        const downloadUrl = `https://api.papermc.io/v2/projects/paper/versions/${version}/builds/${latestBuild}/downloads/${jarName}`;

        onProgress(15, `Downloading ${jarName}...`);

        await download(downloadUrl, path.join(serverRoot, 'server.jar'), {
            onProgress: (status, data) => {
                if (status === 'progress') {
                    const scaledPercent = 15 + Math.round(data.percent * 0.45);
                    onProgress(scaledPercent, `Downloading: ${data.speed || ''}`);
                }
            }
        });

        onProgress(60, 'Server core downloaded.');
    }

    // 3. Install Geyser/Floodgate for cross-play
    if (downloadGeyser) {
        onProgress(65, 'Installing Geyser for cross-play...');

        const pluginsDir = path.join(serverRoot, 'plugins');
        if (!fs.existsSync(pluginsDir)) fs.mkdirSync(pluginsDir);

        const geyserUrl = 'https://download.geysermc.org/v2/projects/geyser/versions/latest/builds/latest/downloads/spigot';
        const floodgateUrl = 'https://download.geysermc.org/v2/projects/floodgate/versions/latest/builds/latest/downloads/spigot';

        onProgress(70, 'Downloading Geyser...');
        await download(geyserUrl, path.join(pluginsDir, 'Geyser-Spigot.jar'));

        onProgress(80, 'Downloading Floodgate...');
        await download(floodgateUrl, path.join(pluginsDir, 'floodgate-spigot.jar'));

        onProgress(85, 'Cross-play plugins installed.');
    }

    onProgress(90, 'Finalizing configuration...');

    // 4. Update Config
    saveConfig({
        isSetup: true,
        version: version,
        serverType: type,
        crossPlay: downloadGeyser,
        jarName: 'server.jar',
        ram: '2G'
    });

    // 5. Accept EULA
    fs.writeFileSync(path.join(serverRoot, 'eula.txt'), 'eula=true');

    onProgress(100, 'Server installation complete!');

    return true;
};

/**
 * Check which Java version is required for a Minecraft version
 */
export const getRequiredJavaVersion = (mcVersion) => {
    if (!mcVersion) return 8;

    const parts = mcVersion.split('.');
    const major = parseInt(parts[0]) || 1;
    const minor = parseInt(parts[1]) || 0;
    const patch = parseInt(parts[2]) || 0;

    // Minecraft version requirements:
    // 1.17+ requires Java 16+
    // 1.18+ requires Java 17+
    // 1.20.5+ requires Java 21+

    if (major > 1) return 21;
    if (major === 1 && minor > 20) return 21;
    if (major === 1 && minor === 20 && patch >= 5) return 21;
    if (major === 1 && minor >= 18) return 17;
    if (major === 1 && minor >= 17) return 16;
    return 8;
};
