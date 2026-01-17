import React from 'react';
import { render, screen } from '@testing-library/react';
import MessageBubble from '../renderer/components/MessageBubble';
import { sanitizeViewerHtml } from '../services/local-server.service';
import type { Message } from '../shared/types';

describe('sanitization', () => {
  it('sanitizes renderer message HTML', () => {
    const message: Message = {
      id: '1',
      role: 'assistant',
      content: 'Hello<script>alert("xss")</script>**bold**',
      timestamp: new Date().toISOString(),
    };

    const { container } = render(<MessageBubble message={message} />);
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('Hello')).toBeInTheDocument();
    expect(container.querySelector('strong')).toBeInTheDocument();
  });

  it('sanitizes viewer HTML output', () => {
    const dirtyHtml = '<p>Safe</p><script>alert("xss")</script>';
    const sanitized = sanitizeViewerHtml(dirtyHtml);

    expect(sanitized).toContain('<p>Safe</p>');
    expect(sanitized).not.toContain('<script>');
  });
});
