import { Component, type ErrorInfo, type ReactNode } from "react";
import type { Logger } from "../core/logger";

interface Props {
  readonly logger: Logger;
  readonly children: ReactNode;
}

interface State {
  readonly message: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { message: null };

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.logger.error("UI crashed", { error: error.message, stack: info.componentStack });
  }

  render(): ReactNode {
    if (this.state.message === null) return this.props.children;
    return (
      <div className="auth">
        <div className="card">
          <div className="label">Something went wrong</div>
          <p className="notice error">{this.state.message}</p>
          <button type="button" onClick={() => this.setState({ message: null })}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
