import { Component, type ReactNode } from 'react';
import { reloadAppAfterError } from './AppErrorBoundary';
import { captureHandledError } from './issueReporting';

type Props = { children: ReactNode; onNavigate: () => void; navigationLabel: string };

export class ScreenErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    captureHandledError(error, 'A Ball Knower destination failed to render.');
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section role="alert" className="mx-auto my-8 max-w-lg px-4">
      <div className="rounded-2xl border border-white/10 bg-[#10151d] p-6">
        <h1 className="text-2xl font-black">This screen couldn’t open</h1>
        <p className="mt-3 text-sm text-zinc-300">Choose another screen or reload Ball Knower to try again.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={this.props.onNavigate} className="min-h-12 rounded-xl bg-[var(--bk-team-accent)] px-5 font-bold text-black">{this.props.navigationLabel}</button>
          <button type="button" onClick={reloadAppAfterError} className="min-h-12 rounded-xl border border-white/20 px-5 font-bold">Reload app</button>
        </div>
      </div>
    </section>;
  }
}
