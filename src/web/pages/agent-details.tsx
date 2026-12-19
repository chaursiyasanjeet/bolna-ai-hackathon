import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import { useLocation, useParams } from 'wouter';
import { useAuth, useWebsites } from '@/lib/store';
import type { WebsiteStatus } from '@/lib/types';
import { callAgent, fetchWebsite } from '@/lib/api';
import { mapAPIStatus } from '@/lib/types';
import { toast } from 'sonner';
import AnimatedBackground from '@/components/animated-background';
import Vapi from '@vapi-ai/web';

// VAPI Public Key for authentication
const VAPI_PUBLIC_KEY = '919bbeaa-d657-4c72-a7b9-8772ac8ebd19';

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
    <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium ${bgClass}`}>
      {status === 'scraping' || status === 'pending' ? (
        <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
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

// Skeleton loader
const AgentDetailsSkeleton = () => (
  <div className="space-y-6 animate-pulse">
    <div className="glass-card gradient-border rounded-3xl p-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex-1">
          <div className="h-8 bg-orange-500/20 rounded w-1/2 mb-3" />
          <div className="h-4 bg-orange-500/10 rounded w-1/3" />
        </div>
        <div className="h-10 bg-orange-500/20 rounded-full w-24" />
      </div>
    </div>
    <div className="glass-card gradient-border rounded-3xl p-8">
      <div className="h-6 bg-orange-500/20 rounded w-32 mb-4" />
      <div className="h-32 bg-orange-500/10 rounded-xl" />
    </div>
  </div>
);

interface Agent {
  id: string;
  websiteId: string;
  websiteName: string;
  websiteUrl: string;
  status: WebsiteStatus;
  embedCode: string;
  vapiAgentId?: string;
  inboundNumber?: string;
}

// Call status types
type CallStatus = 'idle' | 'connecting' | 'connected' | 'speaking' | 'listening' | 'ended' | 'error';

// Voice Agent Demo Component using VAPI Web SDK
const VoiceAgentDemo = ({ agentId }: { agentId: string }) => {
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const vapiRef = useRef<Vapi | null>(null);
  const callStatusRef = useRef<CallStatus>('idle'); // Track status in ref for event handlers
  
  // Keep ref in sync with state
  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);
  
  // Initialize Vapi instance
  useEffect(() => {
    console.log('[VAPI] Initializing with public key...');
    vapiRef.current = new Vapi(VAPI_PUBLIC_KEY);
    
    const vapi = vapiRef.current;
    
    // Call started event
    vapi.on('call-start', () => {
      console.log('[VAPI] Event: call-start - Setting status to connected');
      setCallStatus('connected');
      setErrorMessage(null);
      toast.dismiss('vapi-connecting');
      toast.success('Call connected!', {
        description: 'You can now speak with your AI agent.',
        icon: '🎤',
      });
    });
    
    // Call ended event
    vapi.on('call-end', () => {
      console.log('[VAPI] Event: call-end');
      setCallStatus('ended');
      setTimeout(() => setCallStatus('idle'), 2000);
      toast.info('Call ended', {
        description: 'The voice session has been terminated.',
        icon: '📞',
      });
    });
    
    // Speech start event (AI is speaking)
    vapi.on('speech-start', () => {
      console.log('[VAPI] Event: speech-start - AI is speaking');
      setCallStatus('speaking');
    });
    
    // Speech end event (AI finished speaking)
    vapi.on('speech-end', () => {
      console.log('[VAPI] Event: speech-end - Now listening');
      setCallStatus('listening');
    });
    
    // Volume level event
    vapi.on('volume-level', (volume: number) => {
      setVolumeLevel(volume);
      // If we're receiving volume data and still showing 'connecting', force update to connected
      if (callStatusRef.current === 'connecting') {
        console.log('[VAPI] Volume received while connecting - forcing status to connected');
        setCallStatus('connected');
        toast.dismiss('vapi-connecting');
      }
    });
    
    // Error event
    vapi.on('error', (error: Error) => {
      console.error('[VAPI] Error:', error);
      setCallStatus('error');
      setErrorMessage(error.message || 'An error occurred during the call');
      toast.dismiss('vapi-connecting');
      toast.error('Call Error', {
        description: error.message || 'Failed to connect to voice agent',
        icon: '❌',
      });
    });
    
    // Message event for transcripts and function calls
    vapi.on('message', (message: unknown) => {
      console.log('[VAPI] Message:', message);
      // If we receive any message while connecting, we're likely connected
      if (callStatusRef.current === 'connecting') {
        console.log('[VAPI] Message received while connecting - forcing status to connected');
        setCallStatus('connected');
        toast.dismiss('vapi-connecting');
      }
    });
    
    // Cleanup on unmount
    return () => {
      console.log('[VAPI] Cleanup - stopping call');
      if (vapiRef.current) {
        vapiRef.current.stop();
      }
    };
  }, []);
  
  // Start call
  const handleStartCall = useCallback(async () => {
    if (!vapiRef.current || !agentId) {
      console.error('[VAPI] Cannot start call - missing vapi instance or agentId');
      return;
    }
    
    try {
      console.log('[VAPI] Starting call with agentId:', agentId);
      setCallStatus('connecting');
      setErrorMessage(null);
      toast.loading('Connecting to voice agent...', { id: 'vapi-connecting' });
      
      await vapiRef.current.start(agentId);
      console.log('[VAPI] start() promise resolved');
      
      // If status is still connecting after promise resolves, update to connected
      // The call-start event should have fired, but this is a fallback
      setTimeout(() => {
        if (callStatusRef.current === 'connecting') {
          console.log('[VAPI] Still connecting after start() resolved - forcing connected status');
          setCallStatus('connected');
          toast.dismiss('vapi-connecting');
          toast.success('Call connected!', {
            description: 'You can now speak with your AI agent.',
            icon: '🎤',
          });
        }
      }, 1000);
    } catch (error) {
      console.error('[VAPI] Failed to start call:', error);
      setCallStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to start call');
      toast.dismiss('vapi-connecting');
      toast.error('Connection failed', {
        description: 'Please check your microphone permissions and try again.',
        icon: '🔇',
      });
    }
  }, [agentId]);
  
  // End call
  const handleEndCall = useCallback(() => {
    if (vapiRef.current) {
      vapiRef.current.stop();
    }
  }, []);
  
  // Get status display info
  const getStatusInfo = () => {
    switch (callStatus) {
      case 'idle':
        return { label: 'Ready', subtitle: 'Click to start', color: 'text-gray-400', bgColor: 'bg-gray-500/20' };
      case 'connecting':
        return { label: 'Connecting...', subtitle: 'Please wait', color: 'text-amber-400', bgColor: 'bg-amber-500/20' };
      case 'connected':
        return { label: 'Connected', subtitle: 'Speak now', color: 'text-emerald-400', bgColor: 'bg-emerald-500/20' };
      case 'speaking':
        return { label: 'AI Speaking', subtitle: 'Listen...', color: 'text-orange-400', bgColor: 'bg-orange-500/20' };
      case 'listening':
        return { label: 'Listening', subtitle: 'Speak now', color: 'text-amber-400', bgColor: 'bg-amber-500/20' };
      case 'ended':
        return { label: 'Call Ended', subtitle: 'Session complete', color: 'text-gray-400', bgColor: 'bg-gray-500/20' };
      case 'error':
        return { label: 'Error', subtitle: 'Try again', color: 'text-rose-400', bgColor: 'bg-rose-500/20' };
      default:
        return { label: 'Unknown', subtitle: '', color: 'text-gray-400', bgColor: 'bg-gray-500/20' };
    }
  };
  
  const statusInfo = getStatusInfo();
  const isCallActive = ['connecting', 'connected', 'speaking', 'listening'].includes(callStatus);

  return (
    <div className="glass-card gradient-border rounded-3xl p-8 mt-6 animate-fade-in-up stagger-1 opacity-0 relative overflow-hidden">
      {/* Animated glow border effect */}
      <div className="absolute inset-0 rounded-3xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-rose-500/20 opacity-50 animate-pulse" style={{ animationDuration: '3s' }} />
      
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white font-display flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500/30 to-orange-500/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            Try Voice Agent
          </h2>
          
          {/* Status Badge */}
          <div className={`px-3 py-1.5 rounded-full text-xs font-medium ${statusInfo.bgColor} ${statusInfo.color} flex items-center gap-2`}>
            {isCallActive && (
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${statusInfo.bgColor} opacity-75`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${statusInfo.bgColor.replace('/20', '')}`} />
              </span>
            )}
            <span>{statusInfo.label}</span>
            {statusInfo.subtitle && <span className="opacity-70">• {statusInfo.subtitle}</span>}
          </div>
        </div>

        <p className="text-gray-400 text-sm mb-6">
          Test your AI voice agent directly in your browser. Click the button below to start a voice conversation.
        </p>

        {/* Voice Visualization */}
        {isCallActive && (
          <div className="mb-6 p-4 rounded-2xl bg-gradient-to-br from-orange-500/10 to-amber-500/10 border border-orange-500/20">
            <div className="flex items-center justify-center gap-1 h-16">
              {[...Array(20)].map((_, i) => (
                <div
                  key={i}
                  className="w-1 bg-gradient-to-t from-orange-500 to-amber-400 rounded-full transition-all duration-100"
                  style={{
                    height: `${Math.max(8, (callStatus === 'speaking' ? volumeLevel * 100 : (callStatus === 'listening' ? 30 + Math.random() * 20 : 10)) * (0.5 + Math.random() * 0.5))}%`,
                    opacity: isCallActive ? 0.8 : 0.3,
                  }}
                />
              ))}
            </div>
            <p className="text-center text-xs text-gray-500 mt-2">
              {callStatus === 'speaking' ? '🔊 AI is speaking...' : callStatus === 'listening' ? '🎤 Listening to you...' : '📞 Call in progress...'}
            </p>
          </div>
        )}

        {/* Error Message */}
        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30">
            <div className="flex items-start gap-3">
              <svg className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-rose-400 font-semibold text-sm">Connection Error</p>
                <p className="text-rose-400/70 text-xs mt-1">{errorMessage}</p>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-4">
          {!isCallActive ? (
            <button
              onClick={handleStartCall}
              disabled={callStatus === 'connecting'}
              className="flex-1 group relative px-6 py-4 rounded-2xl font-semibold text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed overflow-hidden"
              style={{
                background: 'linear-gradient(135deg, #f97316 0%, #f59e0b 100%)',
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-orange-600/50 to-amber-600/50 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative flex items-center justify-center gap-3">
                {callStatus === 'connecting' ? (
                  <>
                    <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                    <span>Start Voice Call</span>
                  </>
                )}
              </div>
            </button>
          ) : (
            <button
              onClick={handleEndCall}
              className="flex-1 group relative px-6 py-4 rounded-2xl font-semibold text-white transition-all duration-300 overflow-hidden bg-rose-500 hover:bg-rose-600"
            >
              <div className="relative flex items-center justify-center gap-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
                </svg>
                <span>End Call</span>
              </div>
            </button>
          )}
        </div>

        {/* Microphone Permission Note */}
        <div className="mt-6 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <div className="flex items-start gap-2">
            <svg className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-amber-400/80 text-xs">
              <strong>Note:</strong> Your browser will ask for microphone permission. Allow it to enable voice interaction with your AI agent.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const CallerAgentSection = ({ websiteId, inboundNumber }: { websiteId: string; inboundNumber?: string }) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isCalling, setIsCalling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCall = async (e: FormEvent) => {
    e.preventDefault();
    const number = phoneNumber.trim();
    if (!number) {
      toast.error('Enter a phone number to call');
      return;
    }

    setIsCalling(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await callAgent(websiteId, number);
      const dialedNumber = result.number || number;
      setStatusMessage(`Calling ${dialedNumber} — pick up!`);
      toast.success('Call started', {
        description: `The caller agent is ringing ${dialedNumber}.`,
        icon: '📞',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to start the call';
      setErrorMessage(message);
      toast.error('Call failed', {
        description: message,
        icon: '❌',
      });
    } finally {
      setIsCalling(false);
    }
  };

  return (
    <div className="glass-card gradient-border rounded-3xl p-8 mt-6 animate-fade-in-up stagger-1 opacity-0 relative overflow-hidden">
      <div className="absolute inset-0 rounded-3xl bg-gradient-to-r from-emerald-500/20 via-amber-500/20 to-orange-500/20 opacity-50 animate-pulse" style={{ animationDuration: '3.5s' }} />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white font-display flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/30 to-amber-500/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
            </div>
            Caller agent
          </h2>
        </div>

        <p className="text-gray-400 text-sm mb-6">
          Have this agent call a phone number, or share the inbound number so people can call the agent directly.
        </p>

        {inboundNumber && (
          <div className="mb-6 p-4 rounded-2xl bg-gradient-to-br from-emerald-500/10 to-amber-500/10 border border-emerald-500/20">
            <p className="text-xs text-gray-500 mb-1">Call this agent at</p>
            <a href={`tel:${inboundNumber}`} className="text-2xl font-bold text-emerald-400 font-display tracking-wide">
              {inboundNumber}
            </a>
          </div>
        )}

        <form onSubmit={handleCall} className="flex flex-col sm:flex-row gap-3">
          <input
            type="tel"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="Make it call: +9198xxxxxxxx"
            className="flex-1 bg-[rgba(60,32,18,0.3)] border border-[rgba(249,115,22,0.2)] text-white placeholder:text-gray-500 h-12 rounded-xl px-4 input-focus"
            disabled={isCalling}
          />
          <button
            type="submit"
            disabled={isCalling || !phoneNumber.trim()}
            className="px-6 py-3 rounded-xl font-semibold text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #f59e0b 100%)',
            }}
          >
            {isCalling ? 'Calling...' : 'Call now'}
          </button>
        </form>

        {statusMessage && (
          <p className="mt-4 text-sm text-emerald-400">{statusMessage}</p>
        )}

        {errorMessage && (
          <div className="mt-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30">
            <p className="text-rose-400 font-semibold text-sm">Could not start the call</p>
            <p className="text-rose-400/70 text-xs mt-1">{errorMessage}</p>
          </div>
        )}
      </div>
    </div>
  );
};

// Demo iframe component - renders VAPI widget in an isolated context (keeping for external page option)
const DemoPreview = ({ agentId }: { agentId: string }) => {
  const [copiedTestHtml, setCopiedTestHtml] = useState(false);
  const [downloadedTestHtml, setDownloadedTestHtml] = useState(false);

  // Generate test HTML that users can save and open (using VAPI official script tag method)
  // Uses only CDN URLs - no blob URLs - so it works when opened from local file system
  const generateTestHtml = () => {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Zukii Voice Agent Test</title>
    <style>
        * {
            box-sizing: border-box;
        }
        body {
            font-family: system-ui, -apple-system, sans-serif;
            background: linear-gradient(135deg, #140b07 0%, #1c120c 100%);
            color: white;
            min-height: 100vh;
            margin: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        h1 {
            font-size: 2rem;
            margin-bottom: 1rem;
            background: linear-gradient(135deg, #f97316, #f59e0b);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }
        p {
            color: #9ca3af;
            max-width: 400px;
            text-align: center;
            line-height: 1.6;
        }
        .hint {
            margin-top: 2rem;
            padding: 1rem 1.5rem;
            background: rgba(249, 115, 22, 0.1);
            border: 1px solid rgba(249, 115, 22, 0.3);
            border-radius: 12px;
            font-size: 0.875rem;
        }
        .status-text {
            position: fixed;
            bottom: 100px;
            right: 20px;
            background: rgba(0,0,0,0.8);
            padding: 8px 16px;
            border-radius: 20px;
            font-size: 12px;
            color: #fdba74;
            z-index: 9998;
            transition: opacity 0.3s ease;
        }
        .loading {
            margin-top: 2rem;
            color: #fdba74;
            font-size: 0.875rem;
        }
        .loading::after {
            content: '';
            animation: dots 1.5s steps(4, end) infinite;
        }
        @keyframes dots {
            0%, 20% { content: ''; }
            40% { content: '.'; }
            60% { content: '..'; }
            80%, 100% { content: '...'; }
        }
        @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
        }
        .connecting-status {
            animation: pulse 1s infinite;
        }
    </style>
</head>
<body>
    <h1>🎤 Zukii Voice Agent</h1>
    <p>The voice button will appear in the bottom-right corner. Click it to start talking to your AI assistant.</p>
    <div class="hint">
        💡 Tip: Allow microphone access when prompted to enable voice interaction.
    </div>
    <div id="loadingStatus" class="loading">Loading voice widget</div>
    <div id="statusText" class="status-text" style="display: none;">Ready</div>

    <!-- VAPI Official Widget Script Tag Method -->
    <script>
        var vapiInstance = null;
        const assistant = "${agentId}";
        const apiKey = "${VAPI_PUBLIC_KEY}";
        
        // Update status display
        function updateStatus(text, isConnectingState) {
            var statusEl = document.getElementById('statusText');
            if (statusEl) {
                statusEl.textContent = text;
                statusEl.style.display = 'block';
                if (isConnectingState) {
                    statusEl.classList.add('connecting-status');
                } else {
                    statusEl.classList.remove('connecting-status');
                }
            }
        }
        
        const buttonConfig = {
            position: "bottom-right",
            offset: "40px",
            width: "50px",
            height: "50px",
            idle: {
                color: "rgb(93, 254, 202)",
                type: "pill",
                title: "Talk to AI",
                subtitle: "Click to chat",
                icon: "https://unpkg.com/lucide-static@0.321.0/icons/phone.svg"
            },
            loading: {
                color: "rgb(93, 124, 202)",
                type: "pill",
                title: "Connecting",
                subtitle: "Please wait...",
                icon: "https://unpkg.com/lucide-static@0.321.0/icons/loader-2.svg"
            },
            active: {
                color: "rgb(255, 0, 0)",
                type: "pill",
                title: "Call Active",
                subtitle: "Click to end",
                icon: "https://unpkg.com/lucide-static@0.321.0/icons/phone-off.svg"
            }
        };

        (function (d, t) {
            var g = document.createElement(t),
                s = d.getElementsByTagName(t)[0];
            g.src = "https://cdn.jsdelivr.net/gh/VapiAI/html-script-tag@latest/dist/assets/index.js";
            g.defer = true;
            g.async = true;
            s.parentNode.insertBefore(g, s);

            g.onload = function () {
                document.getElementById('loadingStatus').style.display = 'none';
                if (window.vapiSDK) {
                    vapiInstance = window.vapiSDK.run({
                        apiKey: apiKey,
                        assistant: assistant,
                        config: buttonConfig
                    });
                    
                    // Listen for call events
                    if (vapiInstance && vapiInstance.on) {
                        vapiInstance.on('call-start', function() {
                            updateStatus('🎤 Call Connected', false);
                        });
                        
                        vapiInstance.on('call-end', function() {
                            updateStatus('📞 Call Ended', false);
                            setTimeout(function() {
                                updateStatus('Ready', false);
                            }, 2000);
                        });
                        
                        vapiInstance.on('error', function(error) {
                            updateStatus('❌ Error: ' + (error.message || 'Connection failed'), false);
                        });
                    }
                    
                    console.log('VAPI Widget initialized successfully');
                    updateStatus('Ready', false);
                } else {
                    document.getElementById('loadingStatus').textContent = 'Failed to initialize widget';
                    document.getElementById('loadingStatus').style.display = 'block';
                    console.error('vapiSDK not found on window');
                }
            };

            g.onerror = function () {
                document.getElementById('loadingStatus').textContent = 'Failed to load voice SDK';
                document.getElementById('loadingStatus').style.display = 'block';
                console.error('Failed to load VAPI script');
            };
        })(document, "script");
    </script>
</body>
</html>`;
  };

  const handleCopyTestHtml = async () => {
    try {
      await navigator.clipboard.writeText(generateTestHtml());
      setCopiedTestHtml(true);
      toast.success('Test HTML copied!', {
        description: 'Save as .html file and open in your browser',
        icon: '📋',
      });
      setTimeout(() => setCopiedTestHtml(false), 3000);
    } catch {
      toast.error('Failed to copy. Please try again.');
    }
  };

  const handleOpenTestPage = () => {
    const html = generateTestHtml();
    
    // Use window.open with about:blank first, then write HTML content
    // This approach avoids popup blocker issues with data URIs
    const newWindow = window.open('', '_blank', 'width=500,height=700,menubar=no,toolbar=no,scrollbars=yes');
    
    if (newWindow) {
      newWindow.document.open();
      newWindow.document.write(html);
      newWindow.document.close();
      toast.success('Test page opened!', {
        description: 'Allow microphone access to start talking',
        icon: '🎤',
      });
    } else {
      // Popup was blocked
      toast.error('Popup blocked!', {
        description: 'Please allow popups for this site and try again, or use the Download option instead.',
        icon: '🚫',
        duration: 5000,
      });
    }
  };

  const handleDownloadTestHtml = () => {
    try {
      const html = generateTestHtml();
      // Use data URI for download as well to avoid any blob issues
      const dataUri = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
      const link = document.createElement('a');
      link.href = dataUri;
      link.download = 'zukii-voice-agent-test.html';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadedTestHtml(true);
      toast.success('HTML file downloaded!', {
        description: 'Open the file in your browser to test the voice agent',
        icon: '⬇️',
      });
      setTimeout(() => setDownloadedTestHtml(false), 3000);
    } catch {
      toast.error('Failed to download. Please try again.');
    }
  };

  return (
    <div className="glass-card gradient-border rounded-3xl p-8 mt-6 animate-fade-in-up stagger-2 opacity-0 relative overflow-hidden">
      {/* Animated glow border effect */}
      <div className="absolute inset-0 rounded-3xl bg-gradient-to-r from-rose-500/20 via-orange-500/20 to-amber-500/20 opacity-50 animate-pulse" style={{ animationDuration: '4s' }} />
      
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white font-display flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-500/30 to-orange-500/30 flex items-center justify-center">
              <svg className="w-5 h-5 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </div>
            External Testing
          </h2>
        </div>

        <p className="text-gray-400 text-sm mb-6">
          Test your voice agent in a separate window or copy the HTML to host on your own server.
        </p>

        {/* Demo options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Option 1: Open in new window */}
          <button
            onClick={handleOpenTestPage}
            className="group relative p-4 rounded-2xl bg-gradient-to-br from-orange-500/10 to-amber-500/10 border border-orange-500/20 hover:border-orange-500/40 transition-all duration-300 text-left"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500/30 to-amber-500/30 flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold mb-1">Open Test Page</h3>
                <p className="text-gray-400 text-xs">Opens a new window with the voice widget</p>
              </div>
            </div>
          </button>

          {/* Option 2: Copy test HTML */}
          <button
            onClick={handleCopyTestHtml}
            className={`group relative p-4 rounded-2xl border transition-all duration-300 text-left ${
              copiedTestHtml 
                ? 'bg-emerald-500/10 border-emerald-500/40' 
                : 'bg-gradient-to-br from-orange-500/10 to-rose-500/10 border-orange-500/20 hover:border-orange-500/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform ${
                copiedTestHtml 
                  ? 'bg-emerald-500/30' 
                  : 'bg-gradient-to-br from-orange-500/30 to-rose-500/30'
              }`}>
                {copiedTestHtml ? (
                  <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                )}
              </div>
              <div>
                <h3 className={`font-semibold mb-1 ${copiedTestHtml ? 'text-emerald-400' : 'text-white'}`}>
                  {copiedTestHtml ? 'Copied!' : 'Copy Test HTML'}
                </h3>
                <p className="text-gray-400 text-xs">Copy a standalone HTML file to test locally</p>
              </div>
            </div>
          </button>

          {/* Option 3: Download test HTML */}
          <button
            onClick={handleDownloadTestHtml}
            className={`group relative p-4 rounded-2xl border transition-all duration-300 text-left ${
              downloadedTestHtml 
                ? 'bg-emerald-500/10 border-emerald-500/40' 
                : 'bg-gradient-to-br from-amber-500/10 to-orange-500/10 border-orange-500/20 hover:border-orange-500/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform ${
                downloadedTestHtml 
                  ? 'bg-emerald-500/30' 
                  : 'bg-gradient-to-br from-amber-500/30 to-orange-500/30'
              }`}>
                {downloadedTestHtml ? (
                  <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                )}
              </div>
              <div>
                <h3 className={`font-semibold mb-1 ${downloadedTestHtml ? 'text-emerald-400' : 'text-white'}`}>
                  {downloadedTestHtml ? 'Downloaded!' : 'Download Test HTML'}
                </h3>
                <p className="text-gray-400 text-xs">Save as .html file to test offline</p>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

const AgentDetails = () => {
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const { getAgent } = useWebsites();
  const [copied, setCopied] = useState(false);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setLocation('/login');
    }
  }, [isAuthenticated, setLocation]);

  // Fetch agent data
  useEffect(() => {
    const loadAgent = async () => {
      if (!params.id) return;
      
      setIsLoading(true);
      setError(null);
      
      try {
        // First try to get from local store
        const localAgent = getAgent(params.id);
        
        if (localAgent) {
          setAgent(localAgent);
          setIsLoading(false);
        }
        
        // Then fetch fresh data from API
        const apiWebsite = await fetchWebsite(params.id);
        const freshAgent: Agent = {
          id: `agent-${apiWebsite.id}`,
          websiteId: apiWebsite.id,
          websiteName: apiWebsite.name || new URL(apiWebsite.url).hostname,
          websiteUrl: apiWebsite.url,
          status: mapAPIStatus(apiWebsite.status),
          embedCode: apiWebsite.embed_code || `<script src="https://zukii.ai/embed.js" data-agent-id="${apiWebsite.vapi_agent_id || apiWebsite.id}"></script>`,
          vapiAgentId: apiWebsite.vapi_agent_id,
          inboundNumber: apiWebsite.inbound_number || undefined,
        };
        setAgent(freshAgent);
        setIsLoading(false);
      } catch (err) {
        console.error('Failed to fetch agent:', err);
        
        // Fall back to local store if API fails
        const localAgent = getAgent(params.id);
        if (localAgent) {
          setAgent(localAgent);
        } else {
          setError('Failed to load agent details');
        }
        setIsLoading(false);
      }
    };

    loadAgent();
  }, [params.id, getAgent]);

  // Poll for pending agents
  useEffect(() => {
    if (!agent || agent.status !== 'pending') return;

    const pollInterval = setInterval(async () => {
      try {
        const apiWebsite = await fetchWebsite(params.id || '');
        const freshStatus = mapAPIStatus(apiWebsite.status);
        
        if (freshStatus !== 'pending') {
          setAgent(prev => prev ? {
            ...prev,
            status: freshStatus,
            embedCode: apiWebsite.embed_code || prev.embedCode,
            vapiAgentId: apiWebsite.vapi_agent_id,
            inboundNumber: apiWebsite.inbound_number || prev.inboundNumber,
          } : null);
          
          if (freshStatus === 'ready') {
            toast.success('Your agent is ready!', {
              description: 'You can now embed it on your website.',
              icon: '🎉',
            });
          }
        }
      } catch (err) {
        console.error('Polling failed:', err);
      }
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [agent, params.id]);

  const handleCopyCode = async () => {
    if (!agent) return;
    
    try {
      await navigator.clipboard.writeText(agent.embedCode);
      setCopied(true);
      toast.success('Embed code copied to clipboard!', {
        description: 'Paste it into your website\'s HTML',
        icon: '✨',
      });
      setTimeout(() => setCopied(false), 3000);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = agent.embedCode;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        toast.success('Embed code copied to clipboard!', {
          description: 'Paste it into your website\'s HTML',
          icon: '✨',
        });
        setTimeout(() => setCopied(false), 3000);
      } catch {
        toast.error('Failed to copy code. Please copy manually.');
      }
      document.body.removeChild(textArea);
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  if (isLoading) {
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
            </div>
          </div>
        </nav>
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
          <div className="h-6 bg-orange-500/10 rounded w-40 mb-8 animate-pulse" />
          <AgentDetailsSkeleton />
        </main>
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="min-h-screen bg-[#140b07] flex items-center justify-center relative overflow-hidden">
        <AnimatedBackground />
        <div className="text-center relative z-10 glass-card gradient-border rounded-3xl p-12 max-w-md mx-4 animate-fade-in-up">
          <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-rose-500/20 to-orange-500/20 flex items-center justify-center">
            <svg className="w-8 h-8 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white mb-2 font-display">
            {error || 'Agent not found'}
          </h1>
          <p className="text-gray-400 mb-8">The agent you're looking for doesn't exist or couldn't be loaded.</p>
          <button
            onClick={() => setLocation('/dashboard')}
            className="btn-gradient px-6 py-3 rounded-xl text-white font-semibold inline-flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#140b07] relative overflow-hidden">
      <AnimatedBackground />

      {/* Navigation */}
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
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
        {/* Back Button */}
        <button
          onClick={() => setLocation('/dashboard')}
          className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors mb-8 animate-fade-in group"
        >
          <svg className="w-5 h-5 transition-transform group-hover:-translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Dashboard
        </button>

        {/* Agent Header */}
        <div className="glass-card gradient-border rounded-3xl p-8 animate-fade-in-up">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2 font-display">{agent.websiteName}</h1>
              <a 
                href={agent.websiteUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-gray-400 hover:text-orange-400 transition-colors text-sm inline-flex items-center gap-1 group"
              >
                {agent.websiteUrl}
                <svg className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            </div>
            <StatusBadge status={agent.status} />
          </div>

          {/* Agent ID Info */}
          {agent.vapiAgentId && (
            <div className="mt-4 pt-4 border-t border-orange-500/20">
              <p className="text-xs text-gray-500">
                Agent ID: <code className="text-orange-400 bg-orange-400/10 px-2 py-0.5 rounded">{agent.vapiAgentId}</code>
              </p>
            </div>
          )}
        </div>

        {/* Caller agent */}
        {agent.status === 'ready' && (
          <CallerAgentSection websiteId={agent.websiteId} inboundNumber={agent.inboundNumber} />
        )}

        {/* Embed Code Section */}
        <div className="glass-card gradient-border rounded-3xl p-8 mt-6 animate-fade-in-up stagger-1 opacity-0">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-white font-display flex items-center gap-2">
              <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
              Embed Code
            </h2>
            <button
              onClick={handleCopyCode}
              disabled={agent.status !== 'ready'}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                copied
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-glow'
                  : 'btn-secondary text-white hover:scale-105'
              }`}
            >
              {copied ? (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Copied!
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  Copy Code
                </>
              )}
            </button>
          </div>

          <p className="text-gray-400 text-sm mb-6">
            Add this code snippet to your website to embed the voice AI agent. Place it just before the closing <code className="text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded font-mono text-xs">&lt;/body&gt;</code> tag.
          </p>

          <div className="relative">
            <div className="code-block p-6 overflow-x-auto">
              <div className="flex items-center gap-2 mb-4 pb-4 border-b border-orange-500/10">
                <div className="w-3 h-3 rounded-full bg-rose-500/50" />
                <div className="w-3 h-3 rounded-full bg-amber-500/50" />
                <div className="w-3 h-3 rounded-full bg-emerald-500/50" />
                <span className="ml-2 text-xs text-gray-500 font-mono">embed-code.html</span>
              </div>
              <code className="text-sm font-mono text-orange-300 leading-relaxed block whitespace-pre-wrap break-all">
                {agent.embedCode}
              </code>
            </div>
            
            {agent.status === 'ready' && (
              <div 
                onClick={handleCopyCode}
                className="absolute inset-0 cursor-pointer opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center bg-orange-500/5 rounded-xl"
              >
                <div className="bg-orange-500/20 backdrop-blur-sm px-4 py-2 rounded-lg text-orange-300 text-sm font-medium flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  Click to copy
                </div>
              </div>
            )}
          </div>

          {agent.status !== 'ready' && (
            <div className="mt-6 bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 animate-scale-in">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div>
                  <p className="text-amber-400 font-semibold text-sm">Agent not ready</p>
                  <p className="text-amber-400/70 text-sm mt-1">
                    {agent.status === 'pending' 
                      ? 'Your agent is being prepared. This usually takes a few minutes. We\'ll update the status automatically.'
                      : 'There was an error processing your website. Please try again or contact support.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Demo Section - Only show when agent is ready */}
        {agent.status === 'ready' && agent.vapiAgentId && (
          <>
            <VoiceAgentDemo agentId={agent.vapiAgentId} />
            <DemoPreview agentId={agent.vapiAgentId} />
          </>
        )}

        {/* Instructions */}
        <div className="glass-card gradient-border rounded-3xl p-8 mt-6 animate-fade-in-up stagger-2 opacity-0">
          <h2 className="text-xl font-bold text-white mb-6 font-display flex items-center gap-2">
            <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
            Integration Instructions
          </h2>
          <ol className="space-y-5">
            {[
              { step: 1, text: 'Copy the embed code above by clicking the "Copy Code" button.' },
              { step: 2, text: 'Open your website\'s HTML file or template where you want to add the voice agent.' },
              { step: 3, text: <>Paste the code just before the closing <code className="text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded font-mono text-xs">&lt;/body&gt;</code> tag.</> },
              { step: 4, text: 'Save and publish your changes. The voice AI widget will appear on your website.' },
            ].map(({ step, text }) => (
              <li key={step} className="flex items-start gap-4 group">
                <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500/30 to-rose-500/30 text-white text-sm font-bold flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                  {step}
                </span>
                <span className="text-gray-300 text-sm pt-1">{text}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Help Section */}
        <div className="mt-6 text-center animate-fade-in-up stagger-3 opacity-0">
          <p className="text-gray-500 text-sm">
            Need help? Check out our{' '}
            <a href="#" className="text-orange-400 hover:text-orange-300 transition-colors">
              documentation
            </a>{' '}
            or{' '}
            <a href="#" className="text-orange-400 hover:text-orange-300 transition-colors">
              contact support
            </a>
            .
          </p>
        </div>
      </main>
    </div>
  );
};

export default AgentDetails;
