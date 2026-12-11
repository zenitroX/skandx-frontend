import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import StaffInvite from './views/StaffInvite';
import { isStaffInvitePage } from './lib/supabaseClient';
import { SiteSettingsProvider } from './hooks/useSiteSettings';
import { ThemeProvider } from './hooks/useTheme';
import { LanguageProvider } from './hooks/useLanguage';
import './index.css';

const CHUNK_RELOAD_KEY = 'skandx_chunk_reload';

function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk')
  );
}

function reloadOnceForStaleChunk() {
  try {
    if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return false;
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadOnceForStaleChunk();
});

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    const chunkError = isChunkLoadError(error);
    if (chunkError && reloadOnceForStaleChunk()) {
      return { hasError: false, isChunkError: true, errorMessage: '' };
    }
    return {
      hasError: true,
      isChunkError: chunkError,
      errorMessage: error?.message ? String(error.message) : '',
    };
  }

  componentDidCatch(error, info) {
    console.error('AppErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const title = this.state.isChunkError
        ? 'A newer version is available'
        : 'Something went wrong';
      const description = this.state.isChunkError
        ? 'Please reload the page to load the latest application assets.'
        : 'An unexpected error occurred while rendering this view.';
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '24px',
            textAlign: 'center',
            fontFamily: 'Inter, system-ui, sans-serif',
            background: '#0F172A',
            color: '#F8FAFC',
          }}
        >
          <h1 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>{title}</h1>
          <p style={{ fontSize: '14px', color: '#94A3B8', margin: 0, maxWidth: '420px' }}>
            {description}
          </p>
          {!this.state.isChunkError && this.state.errorMessage ? (
            <pre
              style={{
                fontSize: '12px',
                color: '#FCA5A5',
                background: 'rgba(255,255,255,0.06)',
                padding: '8px 12px',
                borderRadius: '6px',
                maxWidth: '520px',
                overflowX: 'auto',
                margin: 0,
              }}
            >
              {this.state.errorMessage}
            </pre>
          ) : null}
          <button
            type="button"
            onClick={() => {
              try {
                sessionStorage.removeItem(CHUNK_RELOAD_KEY);
              } catch {
                // Ignore storage errors
              }
              window.location.reload();
            }}
            style={{
              marginTop: '4px',
              padding: '10px 18px',
              borderRadius: '8px',
              border: 'none',
              background: '#2563EB',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
          <LanguageProvider>
          <SiteSettingsProvider>
            {isStaffInvitePage ? <StaffInvite /> : <App />}
          </SiteSettingsProvider>
          </LanguageProvider>
        </ThemeProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  </React.StrictMode>
);
