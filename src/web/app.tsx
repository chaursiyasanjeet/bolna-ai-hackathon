import { useState, useEffect } from 'react';
import { Route, Switch, useLocation } from "wouter";
import Index from "./pages/index";
import Dashboard from "./pages/dashboard";
import Agents from "./pages/agents";
import AgentDetails from "./pages/agent-details";
import { Provider } from "./components/provider";
import { Toaster } from "@/components/ui/sonner";
import SplashScreen from "./components/splash-screen";

const Fallback = () => {
        const [, setLocation] = useLocation();
        useEffect(() => {
                setLocation('/');
        }, [setLocation]);
        return null;
};

function App() {
        const [showSplash, setShowSplash] = useState(true);
        const [appReady, setAppReady] = useState(false);

        // Check if we've shown splash this session
        useEffect(() => {
                const hasSeenSplash = sessionStorage.getItem('zukii-splash-shown');
                if (hasSeenSplash) {
                        setShowSplash(false);
                        setAppReady(true);
                }
        }, []);

        const handleSplashComplete = () => {
                sessionStorage.setItem('zukii-splash-shown', 'true');
                setShowSplash(false);
                // Small delay to ensure smooth transition
                setTimeout(() => setAppReady(true), 100);
        };

        return (
                <Provider>
                        {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
                        
                        <div className={`transition-opacity duration-500 ${appReady ? 'opacity-100' : 'opacity-0'}`}>
                                <Switch>
                                        <Route path="/" component={Index} />
                                        <Route path="/dashboard" component={Dashboard} />
                                        <Route path="/agents" component={Agents} />
                                        <Route path="/agents/:id" component={AgentDetails} />
                                        <Route component={Fallback} />
                                </Switch>
                        </div>
                        
                        <Toaster
                                theme="dark"
                                position="top-right"
                                toastOptions={{
                                        style: {
                                                background: '#1c120c',
                                                border: '1px solid #3a2418',
                                                color: '#ffffff',
                                        },
                                }}
                        />
                </Provider>
        );
}

export default App;
