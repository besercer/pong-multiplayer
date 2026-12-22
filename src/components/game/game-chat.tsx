"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// ─── Types ──────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

interface GameChatProps {
  playerId: string;
  onSend: (text: string) => void;
  messages: ChatMessage[];
}

// ─── Component ──────────────────────────────────────────────

export function GameChat({ playerId, onSend, messages }: GameChatProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [lastSeenCount, setLastSeenCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const t = useTranslations("game.chat");

  // Compute unread from the difference between total messages and last seen
  const unread = isOpen
    ? 0
    : messages.slice(lastSeenCount).filter((m) => m.senderId !== playerId).length;

  // Auto-scroll when chat is open and new messages arrive
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  const handleOpen = useCallback(() => {
    setLastSeenCount(messages.length);
    setIsOpen(true);
  }, [messages.length]);

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text) return;
    onSend(text);
    setInput("");
    inputRef.current?.focus();
  }, [input, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Prevent game controls from firing while typing
      e.stopPropagation();

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    },
    [handleSend],
  );

  // Toggle button (always visible)
  if (!isOpen) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="relative h-11 gap-2 sm:h-auto"
        onClick={handleOpen}
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        {t("chat")}
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col rounded-xl border border-border bg-card shadow-lg sm:w-80">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <span className="text-sm font-medium">{t("title")}</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-11 w-11 p-0 sm:h-7 sm:w-7"
          onClick={() => setIsOpen(false)}
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">{t("close")}</span>
        </Button>
      </div>

      {/* Messages */}
      <div className="flex h-48 flex-col gap-1 overflow-y-auto px-3 py-2">
        {messages.length === 0 && (
          <p className="py-4 text-center text-xs text-muted-foreground">
            {t("noMessages")}
          </p>
        )}
        {messages.map((msg) => {
          const isMe = msg.senderId === playerId;
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
            >
              {!isMe && (
                <span className="mb-0.5 text-[10px] text-muted-foreground">
                  {msg.senderName}
                </span>
              )}
              <div
                className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm ${
                  isMe
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground"
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="flex gap-2 border-t border-border p-2">
        <Input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t("placeholder")}
          maxLength={200}
          className="h-8 text-sm"
        />
        <Button
          size="sm"
          className="h-8 w-8 shrink-0 p-0"
          onClick={handleSend}
          disabled={!input.trim()}
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only">{t("send")}</span>
        </Button>
      </div>
    </div>
  );
}

export type { ChatMessage };
