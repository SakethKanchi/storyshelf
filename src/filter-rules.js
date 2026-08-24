(() => {
  'use strict';

  function normalizeTagToken(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/^#\s*/, '')
      .replace(/-novel$/i, '')
      .replace(/[_./]+/g, ' ')
      .replace(/-/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function compactTag(value) {
    return normalizeTagToken(value).replace(/[\s_-]+/g, '');
  }

  function keywordMatches(text, target) {
    const cleanTarget = normalizeTagToken(target);
    if (!cleanTarget) return false;
    const normalizedText = String(text || '').toLowerCase();
    const escaped = cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(normalizedText)) return true;
    } catch {}
    const compactTarget = compactTag(cleanTarget);
    if (compactTarget.length >= 4) {
      const compactText = normalizedText.replace(/[\s_\-./]+/g, '');
      if (compactText.includes(compactTarget)) return true;
    }
    return false;
  }

  function cardMatches(card, target) {
    if (Array.isArray(card.tags) && card.tags.length > 0) {
      return card.tags.some((tag) => keywordMatches(tag, target));
    }
    return keywordMatches(card.text, target) || keywordMatches(card.pageTag, target);
  }

  function cleanTags(tags) {
    return Array.isArray(tags)
      ? tags.map(normalizeTagToken).filter(Boolean)
      : [];
  }

  function numberOrNull(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function evaluate(input, rawSettings) {
    const settings = rawSettings || {};
    const card = input || {};
    const pageTag = String(card.pageTag || '');
    const reasons = [];

    if (settings.enabled === false || settings.filtersEnabled === false) {
      return { hidden: false, reasons };
    }

    const excludedTags = cleanTags(settings.excludedTags);
    const includedTags = cleanTags(settings.includedTags);
    if (excludedTags.some((tag) => cardMatches(card, tag) || keywordMatches(pageTag, tag))) {
      reasons.push('excluded-tag');
    }
    if (
      includedTags.length > 0 &&
      !includedTags.every((tag) => cardMatches(card, tag) || keywordMatches(pageTag, tag))
    ) {
      reasons.push('missing-tag');
    }

    const thresholds = [
      ['rating', Number(settings.minRating) || 0, numberOrNull(card.rating)],
      ['chapters', Number(settings.minChapters) || 0, numberOrNull(card.chapters)],
      ['stones', Number(settings.minStones) || 0, numberOrNull(card.stones)],
    ];
    thresholds.forEach(([name, minimum, actual]) => {
      if (minimum <= 0) return;
      if (actual == null) {
        if (settings.showUnrated === false) reasons.push(`unknown-${name}`);
        return;
      }
      if (actual < minimum) reasons.push(`low-${name}`);
    });

    if (card.blocked === true && settings.showBlocked !== true) reasons.push('blocked');
    if (settings.hideLibraryBooks === true && card.inLibrary === true) reasons.push('in-library');

    return { hidden: reasons.length > 0, reasons };
  }

  globalThis.WebnovelFilterRules = Object.freeze({ evaluate });
})();
