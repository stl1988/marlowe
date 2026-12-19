import { describe, it, expect } from 'vitest';
import { userMessageAttachments, userMessageText } from './messageText';

/**
 * The queue keeps messages as `content` values, and the UI and the persistence
 * layer both read them through these two helpers. They are what makes a queued
 * message render as "the text the user typed" rather than as raw content parts.
 */
describe('queued message text', () => {
  it('returns plain string content unchanged', () => {
    expect(userMessageText('Please add a button')).toBe('Please add a button');
  });

  it('joins text parts and drops the attachment notes', () => {
    // "Added file:" is Marlowe's own marker for an attachment, not something
    // the user typed — a queued message should read as what they wrote.
    const content = [
      { type: 'text' as const, text: 'Can you use this logo?' },
      { type: 'text' as const, text: 'Added file: /tmp/logo.svg' },
    ];

    expect(userMessageText(content)).toBe('Can you use this logo?');
  });

  it('counts attachments separately', () => {
    const content = [
      { type: 'text' as const, text: 'Can you use this logo?' },
      { type: 'text' as const, text: 'Added file: /tmp/logo.svg' },
      { type: 'text' as const, text: 'Added file: /tmp/style.css' },
    ];

    expect(userMessageAttachments(content)).toBe(2);
  });

  it('reports no attachments for a plain string', () => {
    expect(userMessageAttachments('just text')).toBe(0);
  });

  it('treats an image-only message as having no text', () => {
    const content = [
      { type: 'image_url' as const, image_url: { url: 'data:image/png;base64,AAAA' } },
    ];

    expect(userMessageText(content)).toBe('');
    expect(userMessageAttachments(content)).toBe(0);
  });
});
