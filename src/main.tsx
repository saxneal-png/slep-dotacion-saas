import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ModuleErrorBoundary, intentarRecargaPorNuevaVersion } from './components/ModuleErrorBoundary';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    intentarRecargaPorNuevaVersion();
  });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ModuleErrorBoundary moduleName="Aplicación Principal">
      <App />
    </ModuleErrorBoundary>
  </React.StrictMode>
);
