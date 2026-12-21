import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ModuleErrorBoundary } from './components/ModuleErrorBoundary';
import './index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ModuleErrorBoundary moduleName="Aplicación Principal">
      <App />
    </ModuleErrorBoundary>
  </React.StrictMode>
);
