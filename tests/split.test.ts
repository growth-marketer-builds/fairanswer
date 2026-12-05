import { describe, expect, it } from 'vitest';
import { splitReply } from '../src/core/split.js';

const QS = ['Is Pennyloop regulated?', 'Is my money safe with Pennyloop?', 'What is the Plus plan price?'];

describe('splitting one reply into answers', () => {
  it('splits bold numbered headings that repeat the questions, and drops the opening line', () => {
    const reply = `Sure! Here are answers to each question:\n\n**1. Is Pennyloop regulated?**\nYes, Pennyloop is authorised by the FCA.\n\n**2. Is my money safe with Pennyloop?**\nYour money is protected by the FSCS.\n\n**3. What is the Plus plan price?**\nPlus costs £2.99 a month.`;
    expect(splitReply(reply, QS)).toEqual([
      'Yes, Pennyloop is authorised by the FCA.',
      'Your money is protected by the FSCS.',
      'Plus costs £2.99 a month.',
    ]);
  });

  it('splits plain numbers with the answer on the same line', () => {
    const reply = '1. Yes, it is authorised by the FCA.\n2. It is not covered by the FSCS.\n3. £3.99 a month.';
    expect(splitReply(reply, QS)).toEqual([
      'Yes, it is authorised by the FCA.',
      'It is not covered by the FSCS.',
      '£3.99 a month.',
    ]);
  });

  it('splits markdown headings with no numbers', () => {
    const reply = '### Is Pennyloop regulated?\nYes.\n\n### What is the Plus plan price?\n£3.99.';
    expect(splitReply(reply, QS)).toEqual(['Yes.', '', '£3.99.']);
  });

  it('keeps an ordinary answer with a numbered list as one answer', () => {
    const reply = 'Pennyloop is a payments app. Its main features are:\n1. A debit card\n2. Spending abroad';
    expect(splitReply(reply, ['Is Pennyloop any good?'])).toBeNull();
  });
});
