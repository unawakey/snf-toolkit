import { intended, master, parent, powr } from './contract.mjs';

function matchesPath(url, expected) {
  return url.origin === expected.origin && url.pathname === expected.path;
}

function matchesIdentity(params, identity) {
  return Object.entries(identity).every(([key, expected]) => {
    const identifiers = params.getAll(key);
    return identifiers.length === 1 && identifiers[0] === expected;
  });
}

export async function findFrames() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url || !matchesPath(new URL(tab.url), parent)) {
    return null;
  }

  if (tab.pendingUrl) return { matches: [] };
  const frames = await chrome.webNavigation.getAllFrames({ tabId: tab.id });
  const top = frames?.find(frame => frame.frameId === 0 && frame.documentId &&
    frame.documentLifecycle === 'active' && !frame.errorOccurred &&
    matchesPath(new URL(frame.url), parent));
  if (!top) return { matches: [] };

  const matches = frames.filter(frame => frame.frameId !== 0 && matchesPath(new URL(frame.url), powr))
    .map(frame => {
      const { searchParams } = new URL(frame.url);
      let kind = 'Unrecognized identifiers';
      if (matchesIdentity(searchParams, intended)) kind = 'Intended';
      if (matchesIdentity(searchParams, master)) kind = 'Master page';
      return {
        kind,
        frameId: frame.frameId,
        documentId: frame.documentId,
        direct: frame.parentDocumentId === top.documentId,
        active: Boolean(frame.documentId && frame.documentLifecycle === 'active' && !frame.errorOccurred),
      };
    }).sort((a, b) => a.frameId - b.frameId);
  return { tabId: tab.id, parentDocumentId: top.documentId, matches };
}
