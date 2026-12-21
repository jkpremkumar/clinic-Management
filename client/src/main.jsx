import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AiPanelProvider } from './features/ai-assistant/AiPanelContext.jsx';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import './styles/index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider><AiPanelProvider><App /></AiPanelProvider></AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
