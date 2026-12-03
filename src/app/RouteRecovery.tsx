import { Component, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '../shared/ui';

type BoundaryProps = { path: string; children: ReactNode };

const focusHeading = (node: HTMLHeadingElement | null) => node?.focus();

class PageBoundary extends Component<BoundaryProps, { path: string; failed: boolean }> {
  override state = { path: this.props.path, failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: { path: string }) {
    return props.path !== state.path ? { path: props.path, failed: false } : null;
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="route-recovery" id="main-content">
        <h1 ref={focusHeading} tabIndex={-1}>
          Siden kunne ikke åpnes
        </h1>
        <p>Prøv å laste siden på nytt. Bokmerker og lagrede økter blir liggende på enheten.</p>
        <Button onClick={() => window.location.reload()}>Last inn siden på nytt</Button>
      </main>
    );
  }
}

export function RouteRecovery({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <PageBoundary path={pathname}>{children}</PageBoundary>;
}
