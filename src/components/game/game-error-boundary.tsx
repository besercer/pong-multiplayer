"use client";

import { Component } from "react";
import type { ReactNode, ErrorInfo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

// Error UI extracted as function component so the parent can pass translated strings
function GameErrorFallback({ title, message, action }: { title: string; message: string; action: string }) {
  return (
    <Card className="border-destructive/30">
      <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-lg font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{message}</p>
        <Button
          variant="secondary"
          onClick={() => {
            window.location.href = "/lobby";
          }}
        >
          {action}
        </Button>
      </CardContent>
    </Card>
  );
}

interface Props {
  children: ReactNode;
  errorTitle?: string;
  errorMessage?: string;
  errorAction?: string;
}

interface State {
  hasError: boolean;
}

export class GameErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    if (process.env.NODE_ENV === "development") {
      console.error("[GameErrorBoundary] Canvas error:", error, errorInfo);
    }
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <GameErrorFallback
          title={this.props.errorTitle ?? "Something went wrong"}
          message={this.props.errorMessage ?? "The game canvas encountered an error. Please return to the lobby and try again."}
          action={this.props.errorAction ?? "Return to Lobby"}
        />
      );
    }

    return this.props.children;
  }
}
