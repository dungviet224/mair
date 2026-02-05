
import React, { useState, useEffect } from 'react';
import {
    Check,
    Layers,
    Smartphone,
    Coffee,
    RefreshCw,
    Server,
    Globe,
    ChevronDown,
    Sparkles,
    AlertTriangle
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { socket } from '../lib/socket';

const SetupWizard = ({ onComplete }) => {
    const [step, setStep] = useState(1);
    const [versions, setVersions] = useState([]);
    const [selectedVersion, setSelectedVersion] = useState('');
    const [crossPlay, setCrossPlay] = useState(false);
    const [installing, setInstalling] = useState(false);
    const [progress, setProgress] = useState({ percent: 0, message: '' });
    const [error, setError] = useState(null);

    useEffect(() => {
        apiFetch('/api/setup/versions')
            .then(res => res.json())
            .then(data => {
                setVersions(data);
                // Select a recent stable version by default
                const stable = data.find(v => v.startsWith('1.20') || v.startsWith('1.21')) || data[0];
                if (stable) setSelectedVersion(stable);
            });

        // Listen for install progress
        socket.on('install-progress', (data) => {
            setProgress(data);
        });

        return () => {
            socket.off('install-progress');
        };
    }, []);

    const handleInstall = async () => {
        setInstalling(true);
        setError(null);
        setProgress({ percent: 0, message: 'Starting installation...' });

        try {
            const res = await apiFetch('/api/setup/install', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    version: selectedVersion,
                    type: 'paper',
                    crossPlay: crossPlay
                })
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Installation failed');
            }

            setProgress({ percent: 100, message: 'Installation complete!' });
            setTimeout(() => onComplete(), 1000);
        } catch (e) {
            setError(e.message);
            setInstalling(false);
        }
    };

    const getRequiredJava = (version) => {
        if (!version) return 8;
        const parts = version.split('.');
        const major = parseInt(parts[0]) || 1;
        const minor = parseInt(parts[1]) || 0;
        const patch = parseInt(parts[2]) || 0;
        if (major > 1) return 21;
        if (major === 1 && minor > 20) return 21;
        if (major === 1 && minor === 20 && patch >= 5) return 21;
        if (major === 1 && minor >= 18) return 17;
        if (major === 1 && minor >= 17) return 16;
        return 8;
    };

    const requiredJava = getRequiredJava(selectedVersion);

    // Group versions by major.minor
    const versionGroups = versions.reduce((acc, v) => {
        const [major, minor] = v.split('.');
        const key = `${major}.${minor}`;
        if (!acc[key]) acc[key] = [];
        acc[key].push(v);
        return acc;
    }, {});

    return (
        <div className="min-h-screen w-screen bg-slate-950 flex items-center justify-center p-4 overflow-y-auto">
            {/* Background decoration */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl" />
                <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
            </div>

            <div className="relative w-full max-w-2xl">
                {/* Logo */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center gap-3 mb-4">
                        <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 p-3 rounded-2xl shadow-lg shadow-emerald-500/30">
                            <Server size={32} className="text-white" />
                        </div>
                    </div>
                    <h1 className="text-3xl font-bold text-white mb-2">Welcome to MineReal</h1>
                    <p className="text-slate-400">Let's set up your Minecraft server</p>
                </div>

                {/* Main Card */}
                <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
                    {/* Progress Bar (when installing) */}
                    {installing && (
                        <div className="h-1 bg-slate-800">
                            <div
                                className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-500"
                                style={{ width: `${progress.percent}%` }}
                            />
                        </div>
                    )}

                    <div className="p-8 space-y-8">
                        {/* Step 1: Version Selection */}
                        <div>
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold text-sm">
                                    1
                                </div>
                                <h2 className="text-white font-semibold">Select Minecraft Version</h2>
                            </div>

                            <div className="relative">
                                <select
                                    value={selectedVersion}
                                    onChange={(e) => setSelectedVersion(e.target.value)}
                                    disabled={installing}
                                    className="w-full appearance-none bg-slate-800/50 border border-slate-700 text-white p-4 pr-12 rounded-xl font-mono text-lg focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition disabled:opacity-50"
                                >
                                    {Object.entries(versionGroups).map(([group, vers]) => (
                                        <optgroup key={group} label={`Minecraft ${group}.x`}>
                                            {vers.map(v => (
                                                <option key={v} value={v}>{v}</option>
                                            ))}
                                        </optgroup>
                                    ))}
                                </select>
                                <ChevronDown size={20} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            </div>

                            {requiredJava >= 17 && (
                                <div className="mt-3 flex items-center gap-2 text-amber-400 text-sm bg-amber-500/10 px-4 py-2 rounded-lg border border-amber-500/20">
                                    <Coffee size={16} />
                                    <span>Minecraft {selectedVersion} requires Java {requiredJava}+. Make sure Java is installed on the server.</span>
                                </div>
                            )}
                        </div>

                        {/* Step 2: Server Type */}
                        <div>
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold text-sm">
                                    2
                                </div>
                                <h2 className="text-white font-semibold">Server Type & Features</h2>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                {/* PaperMC - Always selected */}
                                <div className="relative p-5 rounded-xl bg-gradient-to-br from-emerald-500/10 to-emerald-600/5 border border-emerald-500/30">
                                    <div className="absolute top-3 right-3">
                                        <Check size={18} className="text-emerald-400" />
                                    </div>
                                    <Layers size={28} className="text-emerald-400 mb-3" />
                                    <h3 className="text-white font-bold mb-1">PaperMC</h3>
                                    <p className="text-slate-400 text-sm">High-performance server with plugin support</p>
                                    <div className="mt-3 flex items-center gap-2">
                                        <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-xs rounded-full">Included</span>
                                    </div>
                                </div>

                                {/* Cross-Play Toggle */}
                                <button
                                    onClick={() => !installing && setCrossPlay(!crossPlay)}
                                    disabled={installing}
                                    className={`relative p-5 rounded-xl text-left transition-all ${crossPlay
                                            ? 'bg-gradient-to-br from-blue-500/10 to-blue-600/5 border border-blue-500/30'
                                            : 'bg-slate-800/30 border border-slate-700 hover:border-slate-600'
                                        } ${installing ? 'opacity-50 cursor-not-allowed' : ''}`}
                                >
                                    {crossPlay && (
                                        <div className="absolute top-3 right-3">
                                            <Check size={18} className="text-blue-400" />
                                        </div>
                                    )}
                                    <Globe size={28} className={`${crossPlay ? 'text-blue-400' : 'text-slate-500'} mb-3`} />
                                    <h3 className={`font-bold mb-1 ${crossPlay ? 'text-white' : 'text-slate-400'}`}>Cross-Play</h3>
                                    <p className="text-slate-500 text-sm">Allow Bedrock/Mobile players</p>
                                    <div className="mt-3 flex items-center gap-2">
                                        <span className={`px-2 py-0.5 ${crossPlay ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-700 text-slate-400'} text-xs rounded-full`}>
                                            {crossPlay ? 'Enabled' : 'Optional'}
                                        </span>
                                    </div>
                                </button>
                            </div>

                            {crossPlay && (
                                <div className="mt-3 flex items-center gap-2 text-blue-400 text-sm bg-blue-500/10 px-4 py-2 rounded-lg border border-blue-500/20">
                                    <Smartphone size={16} />
                                    <span>GeyserMC and Floodgate will be installed for cross-platform support</span>
                                </div>
                            )}
                        </div>

                        {/* Error Message */}
                        {error && (
                            <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400">
                                <AlertTriangle size={20} />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Installing Status */}
                        {installing && (
                            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700">
                                <div className="flex items-center gap-3 mb-3">
                                    <RefreshCw size={20} className="text-emerald-400 animate-spin" />
                                    <span className="text-white font-medium">{progress.message}</span>
                                </div>
                                <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-300"
                                        style={{ width: `${progress.percent}%` }}
                                    />
                                </div>
                                <div className="text-right text-sm text-slate-400 mt-2">{progress.percent}%</div>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="p-6 bg-slate-950/50 border-t border-slate-800 flex justify-between items-center">
                        <div className="text-slate-500 text-sm">
                            {!installing && (
                                <span>Ready to install PaperMC {selectedVersion}</span>
                            )}
                        </div>
                        <button
                            onClick={handleInstall}
                            disabled={installing || !selectedVersion}
                            className={`flex items-center gap-2 px-8 py-3 rounded-xl font-bold transition-all ${installing
                                    ? 'bg-slate-700 text-slate-400 cursor-wait'
                                    : 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-lg shadow-emerald-500/30 hover:scale-105 active:scale-95'
                                }`}
                        >
                            {installing ? (
                                <>
                                    <RefreshCw size={18} className="animate-spin" />
                                    Installing...
                                </>
                            ) : (
                                <>
                                    <Sparkles size={18} />
                                    Start Installation
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Footer Info */}
                <div className="text-center mt-6 text-slate-600 text-sm">
                    MineReal will download server files automatically
                </div>
            </div>
        </div>
    );
};

export default SetupWizard;
