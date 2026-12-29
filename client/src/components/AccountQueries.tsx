import { Component, useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

class PageBoundary extends Component<{children: ReactNode}> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <section role="alert">Could not open this page. <button onClick={() => window.location.reload()}>Reload</button></section>
      : this.props.children
  }
}

// Remount on account change. In-flight mutations retain only the old cache.
export default function AccountQueries({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient())
  useEffect(() => () => client.clear(), [client])
  return <QueryClientProvider client={client}><PageBoundary>{children}</PageBoundary></QueryClientProvider>
}
