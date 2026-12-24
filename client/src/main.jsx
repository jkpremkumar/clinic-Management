import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ClerkProvider } from '@clerk/react';
import App from './App.jsx';
import { AiPanelProvider } from './features/ai-assistant/AiPanelContext.jsx';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import './styles/index.css';

// Google sign-in for the free demo runs through Clerk; without its (public) key the demo button is hidden.
const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const app = (
  <BrowserRouter>
    <AuthProvider><AiPanelProvider><App /></AiPanelProvider></AuthProvider>
  </BrowserRouter>
);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {clerkKey ? <ClerkProvider publishableKey={clerkKey}>{app}</ClerkProvider> : app}
  </React.StrictMode>,
);
