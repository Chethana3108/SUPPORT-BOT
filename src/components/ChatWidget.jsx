import { useState, useRef, useEffect, useCallback } from 'react';
import { streamChatMessage } from '../services/api';
import { BotIcon, UserIcon, SendIcon, CloseIcon, LinkIcon, AlertIcon } from './Icons';
import './ChatWidget.css';

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [userId, setUserId] = useState(() => {
    let stored = localStorage.getItem('mng_user_id');
    if (!stored) {
      stored = 'user_' + crypto.randomUUID();
      localStorage.setItem('mng_user_id', stored);
    }
    return stored;
  });

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Auto-scroll to bottom on new messages
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 350);
    }
  }, [isOpen]);

  const toggleChat = () => {
    if (isOpen) {
      setIsClosing(true);
      setTimeout(() => {
        setIsOpen(false);
        setIsClosing(false);
      }, 250);
    } else {
      setIsOpen(true);
    }
  };

  const formatTime = () => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleSend = async (messageText) => {
    const text = (messageText || inputValue).trim();
    if (!text || isLoading) return;

    setError(null);
    setInputValue('');

    // Add user message
    const userMsg = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      time: formatTime(),
    };
    setMessages(prev => [...prev, userMsg]);

    // Add placeholder for assistant reply
    const assistantId = crypto.randomUUID();
    const assistantMsg = {
      id: assistantId,
      role: 'assistant',
      content: '',
      time: null,
      sources: [],
      isStreaming: true,
    };
    setMessages(prev => [...prev, assistantMsg]);
    setIsLoading(true);

    // Cancel previous stream if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    await streamChatMessage({
      message: text,
      sessionId,
      userId,
      signal: controller.signal,

      onContent: (chunk) => {
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? { ...m, content: m.content + chunk }
              : m
          )
        );
      },

      onMetadata: (meta) => {
        if (meta.session_id) setSessionId(meta.session_id);
        if (meta.user_id) setUserId(meta.user_id);

        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? {
                  ...m,
                  isStreaming: false,
                  time: formatTime(),
                  sources: meta.sources || [],
                }
              : m
          )
        );
        setIsLoading(false);
      },

      onError: (err) => {
        setError(err.message || 'Something went wrong. Please try again.');
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? { ...m, isStreaming: false, content: m.content || 'Sorry, I encountered an error. Please try again.' }
              : m
          )
        );
        setIsLoading(false);
      },
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleRetry = () => {
    setError(null);
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    if (lastUserMsg) {
      // Remove the last assistant message (error response) and resend
      setMessages(prev => prev.filter(m => m.id !== prev[prev.length - 1]?.id));
      handleSend(lastUserMsg.content);
    }
  };

  const handleTextareaInput = (e) => {
    setInputValue(e.target.value);
    // Auto-resize
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
  };

  return (
    <>
      {/* Floating Toggle Button */}
      <button
        id="chat-toggle-button"
        className={`chat-toggle-btn ${isOpen ? 'open' : ''}`}
        onClick={toggleChat}
        aria-label={isOpen ? 'Close chat' : 'Open chat'}
        title={isOpen ? 'Close assistant' : 'Chat with Support Assistant'}
      >
        {isOpen ? (
          <CloseIcon />
        ) : (
          <>
            <BotIcon />
            <span className="online-dot" />
          </>
        )}
      </button>

      {/* Chat Window */}
      {isOpen && (
        <div
          id="chat-window"
          className={`chat-window ${isClosing ? 'closing' : ''}`}
          role="dialog"
          aria-label="Support Assistant chat"
        >
          {/* Header */}
          <div className="chat-header">
            <div className="header-icon">
              <BotIcon />
            </div>
            <span className="header-title">Support Assistant</span>
            <button
              id="chat-close-button"
              className="header-close-btn"
              onClick={toggleChat}
              aria-label="Close chat"
            >
              <CloseIcon />
            </button>
          </div>

          {/* Messages */}
          <div className="chat-messages" role="log" aria-live="polite">
            {messages.length === 0 ? (
              <WelcomeState />
            ) : (
              messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))
            )}


            {error && (
              <div className="error-message">
                <AlertIcon />
                <span>{error}</span>
                <button className="error-retry-btn" onClick={handleRetry}>
                  Retry
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="chat-input-area">
            <form
              className="chat-input-form"
              onSubmit={(e) => { e.preventDefault(); handleSend(); }}
            >
              <textarea
                id="chat-input"
                ref={inputRef}
                className="chat-input"
                value={inputValue}
                onChange={handleTextareaInput}
                onKeyDown={handleKeyDown}
                placeholder="Ask Support Assistant..."
                rows={1}
                disabled={isLoading}
                aria-label="Type your message"
              />
              <button
                id="chat-send-button"
                type="submit"
                className="chat-send-btn"
                disabled={!inputValue.trim() || isLoading}
                aria-label="Send message"
              >
                <SendIcon />
              </button>
            </form>
          </div>

          {/* Footer */}
          <div className="chat-footer">
            Powered by <a href="https://biztechnosys.com" target="_blank" rel="noopener noreferrer">Biztechnosys</a>
          </div>
        </div>
      )}
    </>
  );
}

/* ── Sub-components ── */

function WelcomeState() {
  return (
    <div className="welcome-state">
      <div className="welcome-icon">
        <BotIcon />
      </div>
      <div className="welcome-text-container">
        <h1 className="welcome-greeting">
          <span className="welcome-emoji">👋</span> Hi there!
        </h1>
        <p className="welcome-subtitle">
          I'm here to understand your needs and suggest the <span className="welcome-highlight">best services</span> we offer.
        </p>
        <div className="welcome-cta-container">
          <span className="welcome-cta">How can I help you today?</span>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }) {
  const { role, content, time, sources, isStreaming } = message;
  const showTypingDots = role === 'assistant' && isStreaming && !content;

  return (
    <div className={`message-row ${role}`}>
      <div className="message-avatar">
        {role === 'assistant' ? <BotIcon /> : <UserIcon />}
      </div>
      <div className="message-content-wrapper">
        <span className="message-role-label">
          {role === 'assistant' ? 'Assistant' : 'You'}
        </span>
        <div className="message-bubble">
          {showTypingDots ? (
            <div className="typing-dots-inline">
              <span />
              <span />
              <span />
            </div>
          ) : (
            <>
              {content || '\u00A0'}
              {role === 'assistant' && isStreaming && content && (
                <span className="streaming-cursor">▋</span>
              )}
            </>
          )}
        </div>
        {time && <span className="message-time">{time}</span>}
        {sources && sources.length > 0 && (
          <div className="message-sources">
            {sources.map((s, i) => (
              <a
                key={i}
                className="source-tag"
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                title={s.title}
              >
                <LinkIcon />
                {s.title}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
