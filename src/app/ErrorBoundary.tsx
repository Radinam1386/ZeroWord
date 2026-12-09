import { Component, type ReactNode } from 'react';
import { Button } from '../ui/components';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    const fa = document.documentElement.lang === 'fa';
    return <main className="app-failure" role="alert">
      <h1>{fa ? 'فضای کاری باز نشد' : 'The workspace could not open'}</h1>
      <p>{fa ? 'برای تلاش دوباره صفحه را بارگذاری کنید.' : 'Reload the page to try again.'}</p>
      <Button className="primary" onClick={() => location.reload()}>{fa ? 'بارگذاری دوباره' : 'Reload ZeroWord'}</Button>
    </main>;
  }
}
