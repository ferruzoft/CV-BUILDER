import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initI18n } from './i18n';
import { App } from './App';
import { PreviewWindowApp } from './preview/PreviewWindowApp';
import { ManualApp } from './manual/ManualApp';
import './styles/global.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

void initI18n().then(() => {
  createRoot(container).render(
    <StrictMode>
      {/* The same page serves the preview window (ADR 0025), which has its own minimal bridge. */}
      {window.location.hash === '#preview' ? (
        <PreviewWindowApp />
      ) : window.location.hash === '#manual' ? (
        <ManualApp />
      ) : (
        <App />
      )}
    </StrictMode>,
  );
});
