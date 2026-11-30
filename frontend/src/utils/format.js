import { createElement } from 'react';

export const formatCurrency = (value) => new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
}).format(Number(value) || 0);

export const renderNarrative = (text) => String(text || '')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/&lt;br\s*\/?&gt;/gi, '\n')
  .split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|\n)/g)
  .filter(Boolean)
  .map((part, index) => {
    if (part === '\n') {
      return createElement('br', { key: index });
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      const markerLength = part.startsWith('**') ? 2 : 1;
      return createElement('strong', { key: index }, part.slice(markerLength, -markerLength));
    }

    return part;
  });
