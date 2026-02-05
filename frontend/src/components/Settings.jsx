
import React, { useState, useEffect } from 'react';
import {
    Save,
    RefreshCw,
    HardDrive,
    Cpu,
    Coffee,
    Shield,
    Clock,
    Server,
    Globe,
    Download,
    Check,
    AlertTriangle,
    Sliders,
    TerminalSquare,
    Plus,
    Trash2
} from 'lucide-react';
import { apiFetch } from '../lib/api';

const COLOR_STYLES = {
    emerald: { bg: 'bg-emerald-500/10', icon: 'text-emerald-400' },
    blue: { bg: 'bg-blue-500/10', icon: 'text-blue-400' },
    purple: { bg: 'bg-purple-500/10', icon: 'text-purple-400' },
    amber: { bg: 'bg-amber-500/10', icon: 'text-amber-400' },
    green: { bg: 'bg-green-500/10', icon: 'text-green-400' }
};

const SettingCard = ({ icon: Icon, title, description, children, color = 'emerald' }) => {
    const styles = COLOR_STYLES[color] || COLOR_STYLES.emerald;
    return (
        <div className="bg-slate-800/30 backdrop-blur-sm rounded-xl border border-slate-700/50 overflow-hidden hover:border-slate-600/50 transition-all">
            <div className="p-5">
                <div className="flex items-start gap-4">
                    <div className={`p-2.5 rounded-xl ${styles.bg}`}>
                        <Icon size={20} className={styles.icon} />
                    </div>
                    <div className="flex-1">
                        <h3 className="text-white font-semibold mb-1">{title}</h3>
                        <p className="text-slate-400 text-sm mb-4">{description}</p>
                        {children}
                    </div>
                </div>
            </div>
        </div>
    );
};

const Settings = () => {
    const [config, setConfig] = useState({
        ram: '2G',
        autoStart: false,
        jarName: 'server.jar',
        version: '',
        crossPlay: false,
        serverType: 'paper',
        commandPresets: []
    });
    const [serverProps, setServerProps] = useState({
        motd: '',
        difficulty: 'normal',
        gamemode: 'survival',
        hardcore: 'false',
        pvp: 'true',
        'max-players': '20',
        'view-distance': '10',
        'simulation-distance': '10',
        'allow-flight': 'false',
        'spawn-protection': '16',
        'white-list': 'false',
        'online-mode': 'true'
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [gameplaySaving, setGameplaySaving] = useState(false);
    const [gameplaySaved, setGameplaySaved] = useState(false);
    const [javaStatus, setJavaStatus] = useState(null);
    const [installingJava, setInstallingJava] = useState(false);
    const [playerName, setPlayerName] = useState('');
    const [selectedPreset, setSelectedPreset] = useState('');
    const [customCommand, setCustomCommand] = useState('');
    const [newPresetName, setNewPresetName] = useState('');
    const [newPresetCmd, setNewPresetCmd] = useState('');

    useEffect(() => {
        Promise.all([
            apiFetch('/api/settings').then(res => res.json()),
            apiFetch('/api/setup/java-status').then(res => res.json()).catch(() => null),
            apiFetch('/api/server/properties').then(res => res.json()).catch(() => null)
        ])
            .then(([configData, javaData, props]) => {
                setConfig(configData);
                setJavaStatus(javaData);
                if (props) setServerProps(props);
            })
            .catch(() => { })
            .finally(() => setLoading(false));
    }, []);

    const handleChange = (key, value) => {
        setConfig(prev => ({ ...prev, [key]: value }));
        setSaved(false);
    };

    const handleSave = async () => {
        setSaving(true);
        await apiFetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });
        setSaving(false);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    const handleGameplaySave = async () => {
        setGameplaySaving(true);
        await apiFetch('/api/server/properties', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(serverProps)
        });
        setGameplaySaving(false);
        setGameplaySaved(true);
        setTimeout(() => setGameplaySaved(false), 3000);
    };

    const runCommand = async (raw) => {
        const name = playerName.trim();
        const cmd = raw.replace(/\{player\}/g, name || 'Player');
        if (!cmd.trim()) return;
        await apiFetch('/api/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cmd })
        });
    };

    const handleAddPreset = async () => {
        const name = newPresetName.trim();
        const cmd = newPresetCmd.trim();
        if (!name || !cmd) return;
        const updated = {
            ...config,
            commandPresets: [...(config.commandPresets || []), { name, cmd }]
        };
        setConfig(updated);
        setNewPresetName('');
        setNewPresetCmd('');
        setSelectedPreset('');
        await apiFetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updated)
        });
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    const handleRemovePreset = async (idx) => {
        const updated = {
            ...config,
            commandPresets: (config.commandPresets || []).filter((_, i) => i !== idx)
        };
        setConfig(updated);
        await apiFetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updated)
        });
    };

    const handleInstallJava = async () => {
        if (!confirm('Download and install Java 21 (64-bit)? This improves stability and allows higher RAM usage.')) return;
        setInstallingJava(true);
        try {
            await apiFetch('/api/setup/java', { method: 'POST' });
            const javaData = await apiFetch('/api/setup/java-status').then(res => res.json());
            setJavaStatus(javaData);
        } catch (e) {
            alert('Failed to install Java: ' + e.message);
        }
        setInstallingJava(false);
    };

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <RefreshCw size={24} className="text-emerald-500 animate-spin" />
            </div>
        );
    }

    const ramOptions = [
        { value: '1G', label: '1 GB', desc: 'Min' },
        { value: '2G', label: '2 GB', desc: 'Rec' },
        { value: '4G', label: '4 GB', desc: 'Med' },
        { value: '6G', label: '6 GB', desc: 'Lrg' },
        { value: '8G', label: '8 GB', desc: 'Max' },
    ];

    return (
        <div className="h-full overflow-y-auto p-6">
            <div className="max-w-3xl mx-auto space-y-6">
                <div className="flex items-center justify-between mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-white">Server Settings</h1>
                        <p className="text-slate-400 text-sm mt-1">Configure your Minecraft server</p>
                    </div>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold transition-all ${saved
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                            }`}
                    >
                        {saved ? (
                            <>
                                <Check size={18} />
                                Saved!
                            </>
                        ) : saving ? (
                            <>
                                <RefreshCw size={18} className="animate-spin" />
                                Saving...
                            </>
                        ) : (
                            <>
                                <Save size={18} />
                                Save Changes
                            </>
                        )}
                    </button>
                </div>

                {/* Server Info Banner */}
                <div className="bg-gradient-to-r from-emerald-600/10 to-blue-600/10 rounded-xl border border-emerald-500/20 p-5">
                    <div className="flex items-center gap-4">
                        <div className="p-3 rounded-xl bg-emerald-500/20">
                            <Globe size={24} className="text-emerald-400" />
                        </div>
                        <div className="flex-1">
                            <div className="flex items-center gap-3">
                                <span className="text-white font-semibold">dungviet224.pikamc.vn:26209</span>
                            </div>
                            <p className="text-slate-400 text-sm">PikaMC Server - MineReal Manager</p>
                        </div>
                    </div>
                </div>

                {config.version && (
                    <div className="bg-gradient-to-r from-emerald-600/10 to-blue-600/10 rounded-xl border border-emerald-500/20 p-5">
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-xl bg-emerald-500/20">
                                <Server size={24} className="text-emerald-400" />
                            </div>
                            <div className="flex-1">
                                <div className="flex items-center gap-3">
                                    <span className="text-white font-semibold">PaperMC {config.version}</span>
                                    {config.crossPlay && (
                                        <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-xs font-medium rounded-full flex items-center gap-1">
                                            <Globe size={12} />
                                            Cross-Play
                                        </span>
                                    )}
                                </div>
                                <p className="text-slate-400 text-sm">High-performance Minecraft server</p>
                            </div>
                        </div>
                    </div>
                )}

                <SettingCard
                    icon={HardDrive}
                    title="Memory Allocation"
                    description="Allocate RAM for your Minecraft server."
                >
                    <div className="grid grid-cols-5 gap-2">
                        {ramOptions.map(opt => (
                            <button
                                key={opt.value}
                                onClick={() => handleChange('ram', opt.value)}
                                className={`p-3 rounded-lg border transition-all ${config.ram === opt.value
                                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                                    : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-600'
                                    }`}
                            >
                                <div className="font-bold">{opt.label}</div>
                                <div className="text-[10px] opacity-60 mt-1">{opt.desc}</div>
                            </button>
                        ))}
                    </div>
                </SettingCard>

                <SettingCard
                    icon={Clock}
                    title="Auto-Start Server"
                    description="Automatically start the server when backend launches."
                    color="blue"
                >
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            checked={config.autoStart}
                            onChange={(e) => handleChange('autoStart', e.target.checked)}
                            className="sr-only peer"
                        />
                        <div className="w-14 h-7 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[4px] after:bg-white after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-emerald-600"></div>
                        <span className="ml-3 text-sm text-slate-300">
                            {config.autoStart ? 'Enabled' : 'Disabled'}
                        </span>
                    </label>
                </SettingCard>

                <SettingCard
                    icon={Cpu}
                    title="Server JAR File"
                    description="The main executable file."
                    color="purple"
                >
                    <input
                        type="text"
                        value={config.jarName}
                        onChange={(e) => handleChange('jarName', e.target.value)}
                        className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white font-mono text-sm focus:border-purple-500 focus:outline-none transition"
                        placeholder="server.jar"
                    />
                </SettingCard>

                <SettingCard
                    icon={Coffee}
                    title="Java Runtime"
                    description="Version 17+ is required."
                    color="amber"
                >
                    <div className="space-y-3">
                        {javaStatus && (
                            <div className={`flex items-center justify-between p-3 rounded-lg ${javaStatus.installed ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
                                <div className="flex items-center gap-3">
                                    {javaStatus.installed ? <Check size={18} className="text-emerald-400" /> : <AlertTriangle size={18} className="text-red-400" />}
                                    <div>
                                        <div className={javaStatus.installed ? 'text-emerald-400' : 'text-red-400'}>
                                            {javaStatus.installed ? `Java ${javaStatus.version} Installed` : 'Java Not Found'}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <button
                            onClick={handleInstallJava}
                            disabled={installingJava}
                            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-400 rounded-lg transition"
                        >
                            {installingJava ? <><RefreshCw size={16} className="animate-spin" /> Installing...</> : <><Download size={16} /> {javaStatus?.installed ? 'Re-install Java 21' : 'Install Java 21'}</>}
                        </button>
                    </div>
                </SettingCard>

                <SettingCard
                    icon={Shield}
                    title="Minecraft EULA"
                    description="Must be accepted."
                    color="green"
                >
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                        <Check size={18} className="text-emerald-400" />
                        <span className="text-emerald-400 font-medium">EULA Accepted</span>
                    </div>
                </SettingCard>

                <SettingCard
                    icon={Sliders}
                    title="Gameplay Settings"
                    description="Tune how the world behaves. Changes apply on next server start."
                    color="blue"
                >
                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <label className="text-xs text-slate-400">MOTD</label>
                            <input
                                type="text"
                                value={serverProps.motd || ''}
                                onChange={(e) => setServerProps(prev => ({ ...prev, motd: e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                                placeholder="Welcome to MineReal"
                            />
                        </div>

                        <div>
                            <label className="text-xs text-slate-400">Difficulty</label>
                            <select
                                value={serverProps.difficulty}
                                onChange={(e) => setServerProps(prev => ({ ...prev, difficulty: e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                            >
                                <option value="peaceful">Peaceful</option>
                                <option value="easy">Easy</option>
                                <option value="normal">Normal</option>
                                <option value="hard">Hard</option>
                            </select>
                        </div>

                        <div>
                            <label className="text-xs text-slate-400">Gamemode</label>
                            <select
                                value={serverProps.gamemode}
                                onChange={(e) => setServerProps(prev => ({ ...prev, gamemode: e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                            >
                                <option value="survival">Survival</option>
                                <option value="creative">Creative</option>
                                <option value="adventure">Adventure</option>
                                <option value="spectator">Spectator</option>
                            </select>
                        </div>

                        <div>
                            <label className="text-xs text-slate-400">Max Players</label>
                            <input
                                type="number"
                                min="1"
                                value={serverProps['max-players']}
                                onChange={(e) => setServerProps(prev => ({ ...prev, 'max-players': e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                            />
                        </div>

                        <div>
                            <label className="text-xs text-slate-400">View Distance</label>
                            <input
                                type="number"
                                min="2"
                                value={serverProps['view-distance']}
                                onChange={(e) => setServerProps(prev => ({ ...prev, 'view-distance': e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                            />
                        </div>

                        <div>
                            <label className="text-xs text-slate-400">Simulation Distance</label>
                            <input
                                type="number"
                                min="2"
                                value={serverProps['simulation-distance']}
                                onChange={(e) => setServerProps(prev => ({ ...prev, 'simulation-distance': e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                            />
                        </div>

                        <div>
                            <label className="text-xs text-slate-400">Spawn Protection</label>
                            <input
                                type="number"
                                min="0"
                                value={serverProps['spawn-protection']}
                                onChange={(e) => setServerProps(prev => ({ ...prev, 'spawn-protection': e.target.value }))}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-emerald-500 focus:outline-none transition"
                            />
                        </div>

                        <div className="col-span-2 grid grid-cols-3 gap-3">
                            {[
                                { key: 'pvp', label: 'PVP' },
                                { key: 'hardcore', label: 'Hardcore' },
                                { key: 'allow-flight', label: 'Allow Flight' },
                                { key: 'white-list', label: 'Whitelist' },
                                { key: 'online-mode', label: 'Online Mode' }
                            ].map((item) => (
                                <label key={item.key} className="flex items-center gap-2 text-sm text-slate-300">
                                    <input
                                        type="checkbox"
                                        checked={serverProps[item.key] === 'true'}
                                        onChange={(e) => setServerProps(prev => ({ ...prev, [item.key]: e.target.checked ? 'true' : 'false' }))}
                                        className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-emerald-500"
                                    />
                                    {item.label}
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className="mt-5 flex justify-end">
                        <button
                            onClick={handleGameplaySave}
                            disabled={gameplaySaving}
                            className={`flex items-center gap-2 px-5 py-2 rounded-lg font-semibold transition-all ${gameplaySaved
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                                }`}
                        >
                            {gameplaySaved ? <><Check size={16} /> Saved</> : gameplaySaving ? <><RefreshCw size={16} className="animate-spin" /> Saving...</> : <><Save size={16} /> Apply Gameplay</>}
                        </button>
                    </div>
                </SettingCard>

                <SettingCard
                    icon={TerminalSquare}
                    title="Player Commands"
                    description="Send commands with presets. Use {player} placeholder."
                    color="purple"
                >
                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <label className="text-xs text-slate-400">Player Name</label>
                            <input
                                type="text"
                                value={playerName}
                                onChange={(e) => setPlayerName(e.target.value)}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-purple-500 focus:outline-none transition"
                                placeholder="Steve"
                            />
                        </div>
                        <div>
                            <label className="text-xs text-slate-400">Preset</label>
                            <select
                                value={selectedPreset}
                                onChange={(e) => setSelectedPreset(e.target.value)}
                                className="w-full mt-2 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-purple-500 focus:outline-none transition"
                            >
                                <option value="">Choose preset</option>
                                {(config.commandPresets || []).map((p, i) => (
                                    <option key={`${p.name}-${i}`} value={p.cmd}>{p.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-end">
                            <button
                                onClick={() => selectedPreset && runCommand(selectedPreset)}
                                disabled={!selectedPreset}
                                className="w-full px-4 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg text-sm font-semibold transition"
                            >
                                Run Preset
                            </button>
                        </div>

                        <div className="col-span-2">
                            <label className="text-xs text-slate-400">Custom Command</label>
                            <div className="flex gap-3 mt-2">
                                <input
                                    type="text"
                                    value={customCommand}
                                    onChange={(e) => setCustomCommand(e.target.value)}
                                    className="flex-1 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white text-sm focus:border-purple-500 focus:outline-none transition"
                                    placeholder="give {player} minecraft:golden_apple 2"
                                />
                                <button
                                    onClick={() => runCommand(customCommand)}
                                    disabled={!customCommand.trim()}
                                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg text-sm font-semibold transition"
                                >
                                    Run
                                </button>
                            </div>
                        </div>

                        <div className="col-span-2 border-t border-slate-800 pt-4">
                            <div className="text-xs text-slate-500 mb-3">Manage Presets</div>
                            <div className="grid grid-cols-2 gap-3">
                                <input
                                    type="text"
                                    value={newPresetName}
                                    onChange={(e) => setNewPresetName(e.target.value)}
                                    className="bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none transition"
                                    placeholder="Preset name"
                                />
                                <input
                                    type="text"
                                    value={newPresetCmd}
                                    onChange={(e) => setNewPresetCmd(e.target.value)}
                                    className="bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none transition"
                                    placeholder="Command"
                                />
                            </div>
                            <button
                                onClick={handleAddPreset}
                                disabled={!newPresetName.trim() || !newPresetCmd.trim()}
                                className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-purple-600/20 hover:bg-purple-600/30 disabled:bg-slate-800 disabled:text-slate-500 border border-purple-500/30 text-purple-400 rounded-lg text-sm font-semibold transition"
                            >
                                <Plus size={16} /> Add Preset
                            </button>
                            {(config.commandPresets || []).length > 0 && (
                                <div className="mt-4 space-y-2">
                                    {(config.commandPresets || []).map((p, i) => (
                                        <div key={`preset-${i}`} className="flex items-center justify-between p-3 bg-slate-800/50 border border-slate-700/50 rounded-lg">
                                            <div>
                                                <div className="text-white text-sm font-medium">{p.name}</div>
                                                <div className="text-slate-500 text-xs font-mono truncate max-w-xs">{p.cmd}</div>
                                            </div>
                                            <button
                                                onClick={() => handleRemovePreset(i)}
                                                className="p-2 text-red-400 hover:bg-red-500/20 rounded-lg transition"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </SettingCard>
            </div>
        </div>
    );
};

export default Settings;
