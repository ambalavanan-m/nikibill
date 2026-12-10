import React from 'react';
import ReactDOM from 'react-dom/client';
import '@astryxdesign/theme-neutral/theme.css';
import './styles/app.css';
import { App } from './App';
import { DialogProvider } from './components/DialogProvider';
import { ErrorBoundary } from './components/ErrorBoundary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <DialogProvider>
        <App />
      </DialogProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
