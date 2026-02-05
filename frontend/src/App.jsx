
import React, { useState, useEffect, useCallback } from 'react';
import {
  Terminal as TerminalIcon,
  FolderOpen,
  Package,
  Settings as SettingsIcon,
  Play,
  Square,
  Cpu,
  MemoryStick,
  Users,
  Activity,
  AlertTriangle,
  Server,
  Clock,
  Zap,
  RefreshCw,
  Copy,
  Check,
  X,
  HardDrive,
  Globe
} from 'lucide-react';

import Terminal from './components/Terminal';
import Files from './components/Files';
import Mods from './components/Mods';
import Settings from './components/Settings';
import SetupWizard from './components/SetupWizard';
import { apiFetch } from './lib/api';
import { socket } from './lib/socket';

// Toast Notification Component
const Toast = ({ message, type, onClose }) => {
  const bgColors = {
    error: 'bg-gradient-to-r from-red-900/95 to-red-800/95 border-red-500/50',
    success: 'bg-gradient-to-r from-emerald-900/95 to-emerald-800/95 border-emerald-500/50',
    warning: 'bg-gradient-to-r from-amber-900/95 to-amber-800/95 border-amber-500/50',
    info: 'bg-gradient-to-r from-blue-900/95 to-blue-800/95 border-blue-500/50'
  };

  const icons = {
    error: <AlertTriangle className="text-red-400" />,
    success: <Check className="text-emerald-400" />,
    warning: <AlertTriangle className="text-amber-400" />,
    info: <Activity className="text-blue-400" />
  };

  useEffect(() => {
    const timer = setTimeout(onClose, 5000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border backdrop-blur-lg shadow-2xl animate-slide-in ${bgColors[type]}`}>
      {icons[type]}
      <span className="text-white text-sm font-medium">{message}</span>
      <button onClick={onClose} className="ml-2 opacity-60 hover:opacity-100 transition">
        <X size={16} />
      </button>
    </div>
  );
};

// Stats Card Component
const StatsCard = ({ icon: Icon, label, value, unit, color, trend }) => (
  <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl border border-slate-700/50 p-4 hover:border-slate-600/50 transition-all duration-300 hover:shadow-lg hover:shadow-slate-900/20">
    <div className="flex items-center justify-between mb-2">
      <div className={`p-2 rounded-lg bg-gradient-to-br ${color}`}>
        <Icon size={18} className="text-white" />
      </div>
      {trend !== undefined && (
        <span className={`text-xs font-medium ${trend > 0 ? 'text-emerald-400' : trend < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
          {trend > 0 ? 'up' : trend < 0 ? 'down' : 'flat'} {Math.abs(trend)}%
        </span>
      )}
    </div>
    <div className="mt-2">
      <div className="text-2xl font-bold text-white">{value}<span className="text-sm font-normal text-slate-400 ml-1">{unit}</span></div>
      <div className="text-xs text-slate-400 mt-1">{label}</div>
    </div>
  </div>
);

// Connection Info Card
const ConnectionCard = ({ title, ip, port, icon: Icon, color, onCopy, copyValue }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const text = copyValue || (port ? `${ip}:${port}` : ip);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    onCopy?.();
  };

  return (
    <div className={`bg-gradient-to-br ${color} rounded-xl p-4 border border-white/10`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Icon size={18} className="text-white/80" />
          <span className="text-white/80 text-sm font-medium">{title}</span>
        </div>
        <button
          onClick={handleCopy}
          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition"
        >
          {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} className="text-white/60" />}
        </button>
      </div>
      <div className="font-mono text-white font-bold">
        {ip}{port && <span className="text-white/60">:{port}</span>}
      </div>
    </div>
  );
};

function App() {
  const adminOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const adminHost = adminOrigin ? new URL(adminOrigin).hostname : '';
  const adminPort = adminOrigin ? new URL(adminOrigin).port : '';
  const adminUrl = adminOrigin;
  const gameHost = import.meta.env.VITE_GAME_HOST || (typeof window !== 'undefined' ? window.location.hostname : adminHost);
  const gamePort = import.meta.env.VITE_GAME_PORT || '';

  const [status, setStatus] = useState('stopped');
  const [activeTab, setActiveTab] = useState('console');
  const [toasts, setToasts] = useState([]);
  const [setupRequired, setSetupRequired] = useState(null);

  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({
    cpu: 0,
    memory: 0,
    uptime: 0,
    players: 0
  });

  const [serverConfig, setServerConfig] = useState({
    version: '',
    crossPlay: false,
    ram: '2G'
  });

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => {
    // Initial status check
    apiFetch('/api/status')
      .then(res => res.json())
      .then(data => {
        setStatus(data.server);
        if (data.config) setServerConfig(data.config);
      })
      .catch(() => { });

    // Check setup status
    apiFetch('/api/settings')
      .then(res => res.json())
      .then(config => {
        setSetupRequired(!config.isSetup);
        setServerConfig({
          version: config.version || '',
          crossPlay: config.crossPlay || false,
          ram: config.ram || '2G'
        });
      })
      .catch(() => setSetupRequired(true));

    // Socket listeners
    socket.on('server-status', (s) => {
      setStatus(s);
      if (s === 'running') addToast('Server started successfully', 'success');
      if (s === 'stopped') addToast('Server stopped', 'info');
      if (s === 'error') addToast('Server encountered an error', 'error');
    });

    socket.on('server-stats', (s) => {
      setStats(prev => ({
        ...prev,
        cpu: s.cpu || 0,
        memory: s.memory || 0,
        uptime: s.uptime || 0,
        players: s.players || 0
      }));
    });

    socket.on('log', (line) => {
      setLogs(prev => [...prev.slice(-1000), line]);
      if (line.includes('Error') || line.includes('Exception')) {
        addToast(line.substring(0, 80) + '...', 'error');
      }
    });
    socket.on('log-history', (history) => setLogs(history));

    return () => {
      socket.off('server-status');
      socket.off('server-stats');
      socket.off('log');
      socket.off('log-history');
    };
  }, [addToast]);

  const handleStart = async () => {
    addToast('Starting server...', 'info');
    try {
      await apiFetch('/api/start', { method: 'POST' });
    } catch {
      addToast('Failed to start server', 'error');
    }
  };

  const handleStop = async () => {
    addToast('Stopping server...', 'info');
    try {
      await apiFetch('/api/stop', { method: 'POST' });
    } catch {
      addToast('Failed to stop server', 'error');
    }
  };

  const handleForceKill = async () => {
    if (confirm('Force kill the server? This may cause data loss.')) {
      try {
        await apiFetch('/api/kill', { method: 'POST' });
        addToast('Server force killed', 'warning');
      } catch {
        addToast('Failed to force kill server', 'error');
      }
    }
  };

  const formatUptime = (seconds) => {
    if (!seconds) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  };

  if (setupRequired === true) {
    return <SetupWizard onComplete={() => setSetupRequired(false)} />;
  }

  if (setupRequired === null) {
    return (
      <div className="h-screen w-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw size={40} className="text-emerald-500 animate-spin" />
          <span className="text-slate-400">Loading MineReal...</span>
        </div>
      </div>
    );
  }

  const NavItem = ({ id, label, icon: Icon, badge }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 group ${activeTab === id
        ? 'bg-gradient-to-r from-emerald-600/20 to-emerald-500/10 text-emerald-400 border border-emerald-500/30 shadow-lg shadow-emerald-500/5'
        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-transparent'
        }`}
    >
      <div className="flex items-center gap-3">
        <Icon size={20} className={activeTab === id ? 'text-emerald-400' : 'group-hover:text-white'} />
        <span className="font-medium">{label}</span>
      </div>
      {badge && (
        <span className="px-2 py-0.5 text-xs font-bold bg-emerald-500/20 text-emerald-400 rounded-full">
          {badge}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex h-screen w-screen bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {/* Toast Container */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2">
        {toasts.map(toast => (
          <Toast key={toast.id} {...toast} onClose={() => removeToast(toast.id)} />
        ))}
      </div>

      {/* Sidebar */}
      <div className="w-72 bg-slate-900/50 backdrop-blur-xl border-r border-slate-800/50 flex flex-col p-5">
        {/* Logo */}
        <div className="mb-8 flex items-center gap-3">
          <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 p-2.5 rounded-xl shadow-lg shadow-emerald-500/20">
            <Server size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">MineReal</h1>
            <span className="text-xs text-slate-500">Server Manager</span>
          </div>
        </div>

        {/* Server Status Badge */}
        <div className={`mb-6 p-4 rounded-xl border ${status === 'running'
          ? 'bg-emerald-500/10 border-emerald-500/30'
          : status === 'stopping'
            ? 'bg-amber-500/10 border-amber-500/30'
            : 'bg-slate-800/50 border-slate-700/50'
          }`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${status === 'running' ? 'bg-emerald-500 animate-pulse' :
                status === 'stopping' ? 'bg-amber-500 animate-pulse' : 'bg-slate-500'
                }`} />
              <span className="text-sm font-semibold uppercase tracking-wider">
                {status === 'running' ? 'Online' : status === 'stopping' ? 'Stopping' : 'Offline'}
              </span>
            </div>
            {status === 'running' && (
              <span className="text-xs text-emerald-400">{formatUptime(stats.uptime)}</span>
            )}
          </div>

          {serverConfig.version && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Package size={12} />
              <span>Paper {serverConfig.version}</span>
              {serverConfig.crossPlay && (
                <span className="px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded text-[10px]">Cross-Play</span>
              )}
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-2">
          <NavItem id="console" label="Console" icon={TerminalIcon} />
          <NavItem id="files" label="File Manager" icon={FolderOpen} />
          <NavItem id="mods" label="Plugins & Mods" icon={Package} />
          <NavItem id="settings" label="Settings" icon={SettingsIcon} />
        </nav>

        {/* Footer */}
        <div className="mt-auto pt-4 border-t border-slate-800/50">
          <div className="text-center text-[10px] text-slate-600 mt-2">
            v1.2.0 | MineReal | PikaMC
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-20 bg-slate-900/30 backdrop-blur-xl border-b border-slate-800/50 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            {/* Control Buttons */}
            {status === 'stopped' || status === 'error' ? (
              <button
                onClick={handleStart}
                className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all hover:scale-105 active:scale-95"
              >
                <Play size={18} fill="currentColor" />
                <span>START SERVER</span>
              </button>
            ) : status === 'stopping' ? (
              <button
                onClick={handleForceKill}
                className="flex items-center gap-2 bg-gradient-to-r from-amber-600 to-amber-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg"
              >
                <Zap size={18} />
                <span>FORCE KILL</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleStop}
                  className="flex items-center gap-2 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-rose-500/25 transition-all hover:scale-105 active:scale-95"
                >
                  <Square size={16} fill="currentColor" />
                  <span>STOP</span>
                </button>
                <button
                  onClick={handleForceKill}
                  className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl transition text-slate-400 hover:text-white"
                  title="Force Kill"
                >
                  <Zap size={18} />
                </button>
              </div>
            )}
          </div>

          {/* Quick Stats */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-sm">
              <Users size={16} className="text-blue-400" />
              <span className="text-slate-300">{stats.players}</span>
              <span className="text-slate-500">players</span>
            </div>
            <div className="h-6 w-px bg-slate-700/50" />
            <div className="flex items-center gap-2 text-sm">
              <Cpu size={16} className="text-purple-400" />
              <span className="text-slate-300">{stats.cpu}%</span>
            </div>
            <div className="h-6 w-px bg-slate-700/50" />
            <div className="flex items-center gap-2 text-sm">
              <MemoryStick size={16} className="text-amber-400" />
              <span className="text-slate-300">{stats.memory}</span>
              <span className="text-slate-500">MB</span>
            </div>
            <div className="h-6 w-px bg-slate-700/50" />
            <div className="flex items-center gap-2 text-sm">
              <Clock size={16} className="text-emerald-400" />
              <span className="text-slate-300">{formatUptime(stats.uptime)}</span>
            </div>
          </div>
        </header>

        {/* Dashboard Stats (shown on Console tab) */}
        {activeTab === 'console' && status === 'running' && (
          <div className="px-6 pt-6">
            <div className="grid grid-cols-4 gap-4 mb-4">
              <StatsCard
                icon={Cpu}
                label="CPU Usage"
                value={stats.cpu}
                unit="%"
                color="from-purple-600 to-purple-500"
              />
              <StatsCard
                icon={MemoryStick}
                label="Memory Usage"
                value={stats.memory}
                unit="MB"
                color="from-amber-600 to-amber-500"
              />
              <StatsCard
                icon={Users}
                label="Players Online"
                value={stats.players}
                unit=""
                color="from-blue-600 to-blue-500"
              />
              <StatsCard
                icon={Clock}
                label="Uptime"
                value={formatUptime(stats.uptime)}
                unit=""
                color="from-emerald-600 to-emerald-500"
              />
            </div>

            {/* Connection Info */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              {/* Server Address */}
              <ConnectionCard
                title="Admin Panel"
                ip={adminHost || 'localhost'}
                port={adminPort || ''}
                icon={Globe}
                color="from-emerald-600/20 to-emerald-500/10"
                copyValue={adminUrl}
                onCopy={() => addToast('Server address copied!', 'success')}
              />

              {/* Minecraft Port */}
              <ConnectionCard
                title="Game (Java)"
                ip={gameHost || 'localhost'}
                port={gamePort || ''}
                icon={HardDrive}
                color="from-blue-600/20 to-blue-500/10"
                onCopy={() => addToast('Minecraft IP copied!', 'success')}
              />

              {/* Local Access */}
              <ConnectionCard
                title="Local Access"
                ip="localhost"
                port="25565"
                icon={HardDrive}
                color="from-slate-600/20 to-slate-500/10"
                onCopy={() => addToast('Local IP copied!', 'success')}
              />

              {/* Bedrock (if crossplay) */}
              {serverConfig.crossPlay && (
                <ConnectionCard
                  title="Bedrock"
                  ip={gameHost || 'localhost'}
                  port="19132"
                  icon={Globe}
                  color="from-purple-600/20 to-purple-500/10"
                  onCopy={() => addToast('Bedrock IP copied!', 'success')}
                />
              )}
            </div>
          </div>
        )}

        {/* Content Area */}
        <div className={`flex-1 overflow-hidden p-6 ${activeTab === 'console' && status === 'running' ? 'pt-0' : ''}`}>
          <div className="w-full h-full bg-slate-900/30 backdrop-blur-sm rounded-2xl border border-slate-800/50 shadow-inner overflow-hidden">
            {activeTab === 'console' ? (
              <Terminal
                socket={socket}
                logs={logs}
                onClear={() => setLogs([])}
              />
            ) :
              activeTab === 'files' ? <Files /> :
                activeTab === 'mods' ? <Mods /> :
                  <Settings />
            }
          </div>
        </div>
      </div>

      <style>{`
        @keyframes slide-in {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        .animate-slide-in {
          animation: slide-in 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}

export default App;
