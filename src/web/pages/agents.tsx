import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useAuth, useWebsites } from '@/lib/store';
import type { WebsiteStatus } from '@/lib/types';
import { fetchBolnaAgents, type BolnaAgentSummary } from '@/lib/api';
import AnimatedBackground from '@/components/animated-background';

const agentCapabilities = [
  {
    step: '1',
    title: 'Scrape the website',
    description:
      'The agent visits the site you added and reads the pages, products, FAQs, and other public content.',
  },
  {
    step: '2',
    title: 'Gather the information',
    description:
      'It collects that content into knowledge about the website, so answers stay tied to what the site actually says.',
  },
  {
    step: '3',
    title: 'Call the agent',
    description:
      'Once the agent is ready, a person can call it and ask anything about that website. The agent answers from the information it gathered.',
  },
];

const StatusBadge = ({ status }: { status: WebsiteStatus }) => {
  const config = {
    pending: {
      label: 'Pending',
      bgClass: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
    },
    scraping: {
      label: 'Scraping',
      bgClass: 'bg-orange-500/10 border-orange-500/30 text-orange-400',
    },
    ready: {
      label: 'Ready',
      bgClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
    },
    error: {
      label: 'Error',
      bgClass: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
    },
  };

  const { label, bgClass } = config[status];

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${bgClass}`}>
      {label}
    </div>
  );
};

const Agents = () => {
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const { websites, isLoading, error, fetchAllWebsites } = useWebsites();
  const [bolnaAgents, setBolnaAgents] = useState<BolnaAgentSummary[]>([]);
  const [bolnaError, setBolnaError] = useState<string | null>(null);
  const [bolnaLoading, setBolnaLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation('/login');
    }
  }, [isAuthenticated, setLocation]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchAllWebsites();
    }
  }, [isAuthenticated, fetchAllWebsites]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    setBolnaLoading(true);
    setBolnaError(null);
    fetchBolnaAgents()
      .then((agents) => {
        setBolnaAgents(agents);
      })
      .catch((err: unknown) => {
        setBolnaAgents([]);
        setBolnaError(err instanceof Error ? err.message : 'Failed to list Bolna agents');
      })
      .finally(() => {
        setBolnaLoading(false);
      });
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#140b07] relative overflow-hidden">
      <AnimatedBackground />

      <nav className="nav-glass sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-24">
            <div className="flex items-center cursor-pointer" onClick={() => setLocation('/')}>
              <img
                src="/zukii-brand-logo.png"
                alt="Zukii"
                className="h-20 md:h-[85px] w-auto"
                style={{ filter: 'drop-shadow(0 0 15px rgba(249, 115, 22, 0.5))' }}
              />
            </div>
            <div className="flex items-center gap-4 text-sm">
              <button
                onClick={() => setLocation('/dashboard')}
                className="text-gray-400 hover:text-white transition-colors"
              >
                Dashboard
              </button>
              <button
                onClick={() => setLocation('/agents')}
                className="text-white font-medium"
              >
                AI agent
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
        <div className="mb-10 animate-fade-in-up">
          <h1 className="text-4xl font-bold text-white mb-2 font-display">AI agent</h1>
          <p className="text-gray-400 max-w-3xl">
            Each agent scrapes a website, gathers its information, and then takes calls.
            A person can call the agent and ask anything about that website.
          </p>
        </div>

        <section className="mb-10 animate-fade-in-up">
          <h2 className="text-xl font-bold text-white mb-2 font-display">What this agent can do</h2>
          <p className="text-gray-400 text-sm mb-6 max-w-3xl">
            Add a website, let the agent learn it, then share the number so callers can ask about the site.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {agentCapabilities.map((item) => (
              <div key={item.step} className="glass-card gradient-border rounded-2xl p-6">
                <div className="w-8 h-8 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-300 text-sm font-semibold flex items-center justify-center mb-4">
                  {item.step}
                </div>
                <h3 className="text-lg font-bold text-white mb-2 font-display">{item.title}</h3>
                <p className="text-sm text-gray-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-10 animate-fade-in-up">
          <h2 className="text-xl font-bold text-white mb-2 font-display">Bolna MCP agents</h2>
          <p className="text-gray-400 text-sm mb-6 max-w-3xl">
            These agents are loaded from your Bolna account through the Bolna MCP server.
          </p>
          {bolnaError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
              {bolnaError}
            </div>
          )}
          {bolnaLoading ? (
            <div className="website-card p-6 animate-pulse">
              <div className="h-5 bg-orange-500/20 rounded w-1/3 mb-2" />
              <div className="h-4 bg-orange-500/10 rounded w-1/4" />
            </div>
          ) : bolnaAgents.length === 0 && !bolnaError ? (
            <div className="glass-card gradient-border rounded-2xl p-6 text-gray-400 text-sm">
              No Bolna agents found on this account.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {bolnaAgents.map((agent) => (
                <div key={agent.id} className="website-card p-6">
                  <h3 className="text-lg font-bold text-white mb-1 font-display truncate">{agent.name}</h3>
                  <p className="text-sm text-gray-400 truncate mb-2">{agent.id}</p>
                  <p className="text-xs text-orange-300">{agent.status}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
            {error}
          </div>
        )}

        {isLoading && websites.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="website-card p-6 animate-pulse">
                <div className="h-5 bg-orange-500/20 rounded w-3/4 mb-2" />
                <div className="h-4 bg-orange-500/10 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : websites.length === 0 ? (
          <div className="glass-card gradient-border rounded-3xl p-12 text-center">
            <h2 className="text-2xl font-bold text-white mb-3 font-display">No AI agents yet</h2>
            <p className="text-gray-400 mb-8 max-w-xl mx-auto">
              Add a website from the dashboard. The agent will scrape it, gather the information,
              and then be ready for calls where people can ask anything about that site.
            </p>
            <button
              onClick={() => setLocation('/dashboard')}
              className="btn-gradient px-6 py-3 rounded-xl text-white font-semibold"
            >
              Go to Dashboard
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {websites.map((website) => (
              <div key={website.id} className="website-card p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-bold text-white truncate mb-1 font-display">
                      {website.name}
                    </h2>
                    <p className="text-sm text-gray-400 truncate">{website.url}</p>
                  </div>
                  <StatusBadge status={website.status} />
                </div>
                <p className="text-sm text-gray-400 mb-4">
                  Scrapes this website, gathers its information, then answers questions about it on a call.
                </p>
                <button
                  onClick={() => setLocation(`/agents/${website.id}`)}
                  disabled={website.status !== 'ready'}
                  className="w-full py-2.5 px-4 btn-gradient text-white text-sm font-medium rounded-xl disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {website.status === 'ready' ? 'Open AI agent' : 'Agent not ready'}
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Agents;
