import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('Kora ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F7F7F5',
          color: '#111317',
          fontFamily: 'Inter, sans-serif',
          padding: '32px',
          textAlign: 'center',
          gap: '16px',
        }}>
          <div style={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#C85A32', fontWeight: 700 }}>
            KORA — RUNTIME ERROR
          </div>
          <h1 style={{ fontFamily: 'Georgia, serif', fontSize: 32, fontWeight: 700, margin: 0 }}>
            Something went wrong
          </h1>
          <pre style={{
            background: '#111317',
            color: '#F7F7F5',
            borderRadius: 12,
            padding: '16px 20px',
            fontSize: 12,
            maxWidth: 640,
            overflowX: 'auto',
            textAlign: 'left',
            lineHeight: 1.6,
          }}>
            {this.state.error?.message}
            {'\n'}
            {this.state.error?.stack?.split('\n').slice(0, 6).join('\n')}
          </pre>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            style={{
              padding: '12px 28px',
              borderRadius: 999,
              background: '#111317',
              color: '#F7F7F5',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            Reload Kora
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
