import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'wouter';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuth, useWebsites } from '@/lib/store';
import type { WebsiteStatus } from '@/lib/types';
import { toast } from 'sonner';
import AnimatedBackground from '@/components/animated-background';

const StatusBadge = ({ status }: { status: WebsiteStatus }) => {
  const config = {
    pending: { 
      label: 'Pending', 
      dotClass: 'status-dot-pending',
      bgClass: 'bg-amber-500/10 border-amber-500/30 text-amber-400' 
    },
    scraping: { 
      label: 'Scraping', 
      dotClass: 'status-dot-scraping',
      bgClass: 'bg-orange-500/10 border-orange-500/30 text-orange-400' 
    },
    ready: { 
      label: 'Ready', 
      dotClass: 'status-dot-ready',
      bgClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
    },
    error: { 
      label: 'Error', 
      dotClass: 'status-dot-error',
      bgClass: 'bg-rose-500/10 border-rose-500/30 text-rose-400' 
    },
  };

  const { label, dotClass, bgClass } = config[status];

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${bgClass}`}>
      {status === 'scraping' || status === 'pending' ? (
        <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      ) : (
        <span className={`status-dot ${dotClass}`} />
      )}
      {label}
    </div>
  );
};

// Skeleton loader for website cards
const WebsiteCardSkeleton = () => (
  <div className="website-card p-6 animate-pulse">
    <div className="absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-orange-500/20 to-transparent" />
    <div className="flex items-start justify-between mb-4">
      <div className="flex-1 min-w-0">
        <div className="h-5 bg-orange-500/20 rounded w-3/4 mb-2" />
        <div className="h-4 bg-orange-500/10 rounded w-1/2" />
      </div>
      <div className="h-7 bg-orange-500/20 rounded-full w-20" />
    </div>
    <div className="flex gap-3 mt-6">
      <div className="flex-1 h-10 bg-orange-500/10 rounded-xl" />
      <div className="h-10 w-10 bg-orange-500/10 rounded-xl" />
    </div>
  </div>
);

interface ProfileDropdownProps {
  user: { name: string; email: string; avatar?: string } | null;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

const ProfileDropdown = ({ user, onLogout, onNavigate }: ProfileDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const userInitial = user?.name?.charAt(0).toUpperCase() || 'U';

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative group focus:outline-none"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-500 via-rose-500 to-amber-500 p-[2px] cursor-pointer transition-transform hover:scale-105">
          <div className="w-full h-full rounded-full bg-[#1c120c] flex items-center justify-center text-white font-bold text-sm">
            {user?.avatar ? (
              <img src={user.avatar} alt="" className="w-full h-full rounded-full object-cover" />
            ) : (
              userInitial
            )}
          </div>
        </div>
        <div className="absolute inset-0 rounded-full bg-gradient-to-br from-orange-500 via-rose-500 to-amber-500 blur-md opacity-0 group-hover:opacity-50 transition-opacity duration-300" />
      </button>

      <div
        className={`
          absolute right-0 mt-2 w-72 origin-top-right
          transition-all duration-200 ease-out
          ${isOpen 
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto' 
            : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
          }
        `}
      >
        <div className="bg-[rgba(28,18,12,0.95)] backdrop-blur-xl border border-[rgba(249,115,22,0.3)] rounded-2xl shadow-2xl shadow-orange-500/10 overflow-hidden">
          <div className="px-4 py-4 border-b border-[rgba(249,115,22,0.2)]">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-500 via-rose-500 to-amber-500 p-[2px] flex-shrink-0">
                <div className="w-full h-full rounded-full bg-[#1c120c] flex items-center justify-center text-white font-bold text-lg">
                  {user?.avatar ? (
                    <img src={user.avatar} alt="" className="w-full h-full rounded-full object-cover" />
                  ) : (
                    userInitial
                  )}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-white font-semibold truncate">{user?.name}</p>
                <p className="text-gray-400 text-sm truncate">{user?.email}</p>
              </div>
            </div>
          </div>

          <div className="py-2">
            <button
              onClick={() => {
                setIsOpen(false);
                onNavigate('/profile');
              }}
              className="w-full px-4 py-3 flex items-center gap-3 text-gray-300 hover:text-white hover:bg-orange-500/10 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-orange-500/20 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <span className="font-medium">My Profile</span>
            </button>

            <button
              onClick={() => {
                setIsOpen(false);
                onNavigate('/profile');
              }}
              className="w-full px-4 py-3 flex items-center gap-3 text-gray-300 hover:text-white hover:bg-orange-500/10 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <span className="font-medium">Settings</span>
            </button>
          </div>

          <div className="border-t border-[rgba(249,115,22,0.2)] py-2">
            <button
              onClick={() => {
                setIsOpen(false);
                onLogout();
              }}
              className="w-full px-4 py-3 flex items-center gap-3 text-gray-300 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-rose-500/20 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </div>
              <span className="font-medium">Logout</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const [, setLocation] = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const { websites, isLoading, error, fetchAllWebsites, addWebsite, refreshWebsite, removeWebsite, clearError } = useWebsites();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [websiteName, setWebsiteName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setLocation('/login');
    }
  }, [isAuthenticated, setLocation]);

  // Fetch websites on mount
  useEffect(() => {
    if (isAuthenticated) {
      fetchAllWebsites();
    }
  }, [isAuthenticated, fetchAllWebsites]);

  // Poll for pending websites
  useEffect(() => {
    const pendingWebsites = websites.filter(w => w.status === 'pending');
    
    if (pendingWebsites.length === 0) return;

    const pollInterval = setInterval(() => {
      pendingWebsites.forEach(website => {
        refreshWebsite(website.id);
      });
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [websites, refreshWebsite]);

  // Show error toast
  useEffect(() => {
    if (error) {
      toast.error(error);
      clearError();
    }
  }, [error, clearError]);

  const handleAddWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    
    const result = await addWebsite(websiteName, websiteUrl);
    
    if (result) {
      toast.success('Website added successfully!', {
        description: 'We are now scraping your website content.',
        icon: '🎉',
      });
      setWebsiteName('');
      setWebsiteUrl('');
      setIsModalOpen(false);
    }
    
    setIsAdding(false);
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchAllWebsites();
    setIsRefreshing(false);
    toast.success('Websites refreshed!');
  }, [fetchAllWebsites]);

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this website?')) {
      await removeWebsite(id);
      toast.success('Website deleted');
    }
  };

  const handleLogout = () => {
    logout();
    setLocation('/');
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#140b07] relative overflow-hidden">
      <AnimatedBackground />

      {/* Navigation */}
      <nav className="nav-glass sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-24">
            {/* Logo */}
            <div className="flex items-center cursor-pointer" onClick={() => setLocation('/')}>
              <img
                src="/zukii-brand-logo.png"
                alt="Zukii"
                className="h-20 md:h-[85px] w-auto"
                style={{ filter: 'drop-shadow(0 0 15px rgba(249, 115, 22, 0.5))' }}
              />
            </div>

            {/* User Menu */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setLocation('/dashboard')}
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                Dashboard
              </button>
              <button
                onClick={() => setLocation('/agents')}
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                AI agent
              </button>
              <div className="hidden sm:flex items-center gap-2 text-sm text-gray-400">
                <span>{user?.email}</span>
              </div>
              <ProfileDropdown 
                user={user}
                onLogout={handleLogout}
                onNavigate={setLocation}
              />
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-10 animate-fade-in-up">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2 font-display">
              Welcome back, <span className="gradient-text">{user?.name}</span>
            </h1>
            <p className="text-gray-400 flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-status-pulse" />
              Manage your voice AI agents
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="py-3 px-4 btn-secondary text-white font-medium rounded-xl flex items-center gap-2 disabled:opacity-50"
            >
              <svg className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Refresh
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="btn-gradient px-6 py-3 rounded-xl text-white font-semibold flex items-center gap-2 whitespace-nowrap group"
            >
              <svg className="w-5 h-5 transition-transform group-hover:rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Add Website
            </button>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && websites.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
              <WebsiteCardSkeleton key={i} />
            ))}
          </div>
        ) : websites.length === 0 ? (
          /* Empty State */
          <div className="animate-fade-in-up stagger-1 opacity-0">
            <div className="glass-card gradient-border rounded-3xl p-12 text-center relative overflow-hidden">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-gradient-to-b from-orange-500/10 to-transparent blur-3xl" />
              
              <div className="empty-state-icon w-24 h-24 mx-auto mb-8 rounded-2xl bg-gradient-to-br from-orange-500/20 to-amber-500/20 flex items-center justify-center relative">
                <svg className="w-12 h-12 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                </svg>
              </div>
              
              <h2 className="text-2xl font-bold text-white mb-3 font-display">No websites yet</h2>
              <p className="text-gray-400 mb-8 max-w-md mx-auto">
                Add your first website to create a voice AI agent that can answer questions about your content.
              </p>
              
              <button
                onClick={() => setIsModalOpen(true)}
                className="btn-gradient px-8 py-4 rounded-xl text-white font-semibold inline-flex items-center gap-3 text-lg group"
              >
                <svg className="w-6 h-6 transition-transform group-hover:rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Add Your First Website
              </button>

              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-2">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="w-1.5 h-1.5 rounded-full bg-orange-500/30" />
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Websites Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {websites.map((website, index) => (
              <div
                key={website.id}
                className={`website-card p-6 animate-fade-in-up opacity-0 stagger-${Math.min(index + 1, 6)}`}
              >
                <div className="absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-orange-500/50 to-transparent" />
                
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-white truncate mb-1 font-display">
                      {website.name}
                    </h3>
                    <p className="text-sm text-gray-400 truncate flex items-center gap-1.5">
                      <svg className="w-3.5 h-3.5 flex-shrink-0 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                      {website.url}
                    </p>
                  </div>
                  <StatusBadge status={website.status} />
                </div>

                <div className="flex gap-3 mt-6">
                  {website.status === 'ready' ? (
                    <button
                      onClick={() => setLocation(`/agents/${website.id}`)}
                      className="flex-1 py-2.5 px-4 btn-gradient text-white text-sm font-medium rounded-xl transition-all flex items-center justify-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                      View Agent
                    </button>
                  ) : website.status === 'error' ? (
                    <button
                      onClick={() => handleDelete(website.id)}
                      className="flex-1 py-2.5 px-4 bg-rose-500/20 border border-rose-500/30 text-rose-400 text-sm font-medium rounded-xl transition-all hover:bg-rose-500/30 flex items-center justify-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Delete
                    </button>
                  ) : (
                    <button
                      disabled
                      className="flex-1 py-2.5 px-4 btn-secondary text-white text-sm font-medium rounded-xl transition-all opacity-40 cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Processing...
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(website.id)}
                    className="py-2.5 px-4 btn-icon rounded-xl hover:bg-rose-500/20 hover:border-rose-500/30 group"
                    title="Delete website"
                  >
                    <svg className="w-4 h-4 text-gray-400 group-hover:text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Add Website Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="bg-[rgba(28,18,12,0.95)] backdrop-blur-xl border-[rgba(249,115,22,0.2)] text-white sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold font-display">
              Add New <span className="gradient-text">Website</span>
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddWebsite} className="space-y-5 mt-4">
            <div className="space-y-2">
              <label htmlFor="modal-name" className="text-sm font-medium text-gray-300 flex items-center gap-2">
                <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                </svg>
                Website Name
              </label>
              <Input
                id="modal-name"
                type="text"
                value={websiteName}
                onChange={(e) => setWebsiteName(e.target.value)}
                placeholder="My Company"
                required
                className="bg-[rgba(60,32,18,0.3)] border-[rgba(249,115,22,0.2)] text-white placeholder:text-gray-500 h-12 rounded-xl input-focus"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="modal-url" className="text-sm font-medium text-gray-300 flex items-center gap-2">
                <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                Website URL
              </label>
              <Input
                id="modal-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                required
                className="bg-[rgba(60,32,18,0.3)] border-[rgba(249,115,22,0.2)] text-white placeholder:text-gray-500 h-12 rounded-xl input-focus"
              />
            </div>
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="flex-1 py-3 px-4 btn-secondary text-white font-medium rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isAdding}
                className="flex-1 py-3 px-4 btn-gradient text-white font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isAdding ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Adding...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                    Add Website
                  </>
                )}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Dashboard;
