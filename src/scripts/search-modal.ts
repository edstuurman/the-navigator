interface PagefindSubResult {
  title: string;
  url: string;
  excerpt: string;
}

interface PagefindResultData {
  url: string;
  excerpt: string;
  meta?: {
    title?: string;
    category?: string;
    [key: string]: string | undefined;
  };
  sub_results?: PagefindSubResult[];
}

interface PagefindSearchResult {
  id: string;
  data: () => Promise<PagefindResultData>;
}

interface PagefindSearchResponse {
  results: PagefindSearchResult[];
}

interface PagefindModule {
  init?: () => Promise<void>;
  search: (query: string) => Promise<PagefindSearchResponse>;
}

const SEARCH_DEBOUNCE_MS = 120;
const MAX_RESULTS = 10;

let pagefindPromise: Promise<PagefindModule | null> | null = null;
let globalListenersBound = false;

function isApplePlatform(): boolean {
  const platform = navigator.platform || navigator.userAgent || '';
  return /Mac|iPhone|iPad|iPod/i.test(platform);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function loadPagefind(): Promise<PagefindModule | null> {
  if (!pagefindPromise) {
    pagefindPromise = (async () => {
      try {
        const pagefindUrl = '/pagefind/pagefind.js';
        const mod = (await import(/* @vite-ignore */ pagefindUrl)) as unknown as PagefindModule;
        if (!mod || typeof mod.search !== 'function') {
          return null;
        }
        if (typeof mod.init === 'function') {
          await mod.init();
        }
        return mod;
      } catch {
        return null;
      }
    })();
  }
  return pagefindPromise;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSiteTitleSuffixPattern(siteTitle?: string): RegExp | null {
  const trimmed = siteTitle?.trim();
  if (!trimmed) return null;
  return new RegExp(`\\s+[—–|-]\\s+${escapeRegExp(trimmed)}\\s*$`, 'i');
}

function cleanResultTitle(rawTitle: string, siteTitlePattern: RegExp | null): string {
  const cleaned = (siteTitlePattern ? rawTitle.replace(siteTitlePattern, '') : rawTitle).trim();
  return cleaned || 'Untitled';
}

function cleanPathname(rawUrl: string): { pathname: string; href: string } {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    return {
      pathname: parsed.pathname,
      href: `${parsed.pathname}${parsed.hash}`,
    };
  } catch {
    return {
      pathname: rawUrl,
      href: rawUrl,
    };
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (match, code: string) => {
      const codePoint = Number(code);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    })
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
      const codePoint = Number.parseInt(hex, 16);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    })
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (match, entity: string) => {
      switch (entity.toLowerCase()) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
        case '#39':
          return "'";
        case 'nbsp':
          return ' ';
        default:
          return match;
      }
    });
}

function appendSanitizedExcerpt(container: HTMLElement, rawExcerpt: string): void {
  const tokens = rawExcerpt.split(/(<\/?mark>)/gi);
  let activeMark: HTMLElement | null = null;

  for (const token of tokens) {
    if (!token) continue;
    const normalized = token.toLowerCase();

    if (normalized === '<mark>') {
      if (!activeMark) {
        activeMark = document.createElement('mark');
        container.appendChild(activeMark);
      }
      continue;
    }

    if (normalized === '</mark>') {
      activeMark = null;
      continue;
    }

    const decodedText = decodeHtmlEntities(token);
    const target = activeMark ?? container;
    target.appendChild(document.createTextNode(decodedText));
  }
}

function updateShortcutLabels(): void {
  if (isApplePlatform()) return;

  document.querySelectorAll<HTMLElement>('[data-search-kbd]').forEach((el) => {
    el.textContent = 'Ctrl K';
  });

  const trigger = document.getElementById('site-search-trigger');
  if (trigger) {
    trigger.setAttribute('title', 'Search site (Ctrl+K)');
  }
}

function initSearchModal(): void {
  updateShortcutLabels();

  const modalEl = document.getElementById('site-search-modal');
  const inputEl = document.getElementById('site-search-input');
  const clearBtnEl = document.getElementById('site-search-clear');
  const closeBtnEl = document.getElementById('site-search-close');
  const emptyEl = document.getElementById('site-search-empty');
  const resultsEl = document.getElementById('site-search-results');
  const statusEl = document.getElementById('site-search-status');

  if (
    !(modalEl instanceof HTMLDialogElement) ||
    !(inputEl instanceof HTMLInputElement) ||
    !(clearBtnEl instanceof HTMLButtonElement) ||
    !(closeBtnEl instanceof HTMLButtonElement) ||
    !(emptyEl instanceof HTMLElement) ||
    !(resultsEl instanceof HTMLElement) ||
    !(statusEl instanceof HTMLElement)
  ) {
    return;
  }

  if (modalEl.dataset.bound === 'true') {
    return;
  }
  modalEl.dataset.bound = 'true';

  const siteTitlePattern = buildSiteTitleSuffixPattern(modalEl.dataset.siteTitle);
  let searchTimer: number | undefined;
  let requestCounter = 0;
  let activeIndex = -1;

  const getResultOptions = (): HTMLAnchorElement[] =>
    Array.from(resultsEl.querySelectorAll<HTMLAnchorElement>('[data-search-result]'));

  const setActiveOption = (nextIndex: number): void => {
    const options = getResultOptions();
    if (options.length === 0) {
      activeIndex = -1;
      inputEl.removeAttribute('aria-activedescendant');
      return;
    }

    const clamped = ((nextIndex % options.length) + options.length) % options.length;
    activeIndex = clamped;

    options.forEach((opt, idx) => {
      const selected = idx === clamped;
      opt.setAttribute('aria-selected', selected ? 'true' : 'false');
    });

    const activeOption = options[clamped];
    if (activeOption) {
      inputEl.setAttribute('aria-activedescendant', activeOption.id);
      activeOption.scrollIntoView({ block: 'nearest' });
    }
  };

  const syncClearButton = (value: string): void => {
    const isEmpty = value.length === 0;
    clearBtnEl.hidden = isEmpty;
    clearBtnEl.classList.toggle('hidden', isEmpty);
    clearBtnEl.classList.toggle('inline-flex', !isEmpty);
  };

  const showEmptyState = (): void => {
    activeIndex = -1;
    inputEl.removeAttribute('aria-activedescendant');
    resultsEl.replaceChildren();
    resultsEl.hidden = true;
    resultsEl.classList.add('hidden');
    emptyEl.hidden = false;
    emptyEl.classList.remove('hidden');
    statusEl.textContent = 'Type to search';
  };

  const showResultsContainer = (): void => {
    emptyEl.hidden = true;
    emptyEl.classList.add('hidden');
    resultsEl.hidden = false;
    resultsEl.classList.remove('hidden');
  };

  const renderMessage = (message: string, detail?: string): void => {
    activeIndex = -1;
    inputEl.removeAttribute('aria-activedescendant');
    showResultsContainer();

    const wrapper = document.createElement('div');
    wrapper.className = 'px-3 py-8 text-center';

    const title = document.createElement('p');
    title.className = 'text-sm font-medium text-gray-700 dark:text-gray-300';
    title.textContent = message;
    wrapper.appendChild(title);

    if (detail) {
      const sub = document.createElement('p');
      sub.className = 'mt-1 text-xs text-gray-500 dark:text-gray-400';
      sub.textContent = detail;
      wrapper.appendChild(sub);
    }

    resultsEl.replaceChildren(wrapper);
  };

  const renderResults = (
    items: PagefindResultData[],
    totalCount: number,
    query: string,
  ): void => {
    activeIndex = -1;
    inputEl.removeAttribute('aria-activedescendant');

    if (items.length === 0) {
      statusEl.textContent = `0 results for "${query}"`;
      renderMessage(`No matches found for "${query}"`, 'Try a different keyword or select a quick topic.');
      return;
    }

    showResultsContainer();

    const fragment = document.createDocumentFragment();

    items.forEach((data, index) => {
      const { pathname, href } = cleanPathname(data.url);
      const rawTitle = data.meta?.title || data.sub_results?.[0]?.title || pathname;
      const title = cleanResultTitle(rawTitle, siteTitlePattern);
      const category = data.meta?.category?.trim() || 'Page';

      const link = document.createElement('a');
      link.id = `site-search-result-${index}`;
      link.href = href;
      link.setAttribute('role', 'option');
      link.setAttribute('aria-selected', 'false');
      link.setAttribute('data-search-result', 'true');
      link.className =
        'group block rounded-xl border border-transparent px-3.5 py-3 transition-colors hover:border-amber-300/70 hover:bg-amber-50/50 focus:outline-none focus-visible:border-amber-500 focus-visible:bg-amber-50/70 dark:hover:border-amber-500/30 dark:hover:bg-amber-950/30 dark:focus-visible:border-amber-400 dark:focus-visible:bg-amber-950/40';

      const headerRow = document.createElement('div');
      headerRow.className = 'flex items-center justify-between gap-2';

      const titleSpan = document.createElement('span');
      titleSpan.className =
        'truncate text-sm font-semibold text-gray-900 group-hover:text-amber-700 dark:text-gray-100 dark:group-hover:text-amber-400';
      titleSpan.textContent = title;

      const categorySpan = document.createElement('span');
      categorySpan.className =
        'shrink-0 rounded-full border border-gray-200/90 bg-gray-100/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300';
      categorySpan.textContent = category;

      headerRow.appendChild(titleSpan);
      headerRow.appendChild(categorySpan);

      const urlSpan = document.createElement('span');
      urlSpan.className = 'mt-0.5 block truncate font-mono text-[11px] text-gray-400 dark:text-gray-500';
      urlSpan.textContent = pathname;

      link.appendChild(headerRow);
      link.appendChild(urlSpan);

      if (data.excerpt) {
        const excerptP = document.createElement('p');
        excerptP.className = 'mt-1.5 line-clamp-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400';
        appendSanitizedExcerpt(excerptP, data.excerpt);
        link.appendChild(excerptP);
      }

      link.addEventListener('click', () => {
        modalEl.close();
      });

      fragment.appendChild(link);
    });

    resultsEl.replaceChildren(fragment);

    statusEl.textContent =
      totalCount > items.length
        ? `Showing top ${items.length} of ${totalCount} results`
        : `${totalCount} ${totalCount === 1 ? 'result' : 'results'}`;
  };

  const runSearch = async (query: string): Promise<void> => {
    const requestId = ++requestCounter;
    statusEl.textContent = 'Searching…';

    const pagefind = await loadPagefind();
    if (requestId !== requestCounter) return;

    if (!pagefind) {
      statusEl.textContent = 'Search index unavailable';
      renderMessage(
        'Search index unavailable',
        'Run a production build (npm run build) so Pagefind generates /pagefind/pagefind.js.',
      );
      return;
    }

    try {
      const response = await pagefind.search(query);
      if (requestId !== requestCounter) return;

      const totalCount = response.results.length;
      const topData = await Promise.all(
        response.results.slice(0, MAX_RESULTS).map((result) => result.data()),
      );
      if (requestId !== requestCounter) return;

      renderResults(topData, totalCount, query);
    } catch {
      if (requestId !== requestCounter) return;
      statusEl.textContent = 'Search error';
      renderMessage('Unable to complete search', 'Please try again.');
    }
  };

  const openModal = (): void => {
    if (!modalEl.open) {
      modalEl.showModal();
    }
    void loadPagefind();
    requestAnimationFrame(() => {
      inputEl.focus();
      if (inputEl.value.length > 0) {
        inputEl.select();
      }
    });
  };

  const closeModal = (): void => {
    if (modalEl.open) {
      modalEl.close();
    }
  };

  const toggleModal = (): void => {
    if (modalEl.open) {
      closeModal();
    } else {
      openModal();
    }
  };

  const resetSearch = (): void => {
    if (searchTimer !== undefined) {
      window.clearTimeout(searchTimer);
      searchTimer = undefined;
    }
    requestCounter += 1;
    inputEl.value = '';
    syncClearButton('');
    showEmptyState();
    inputEl.focus();
  };

  // Trigger buttons ([data-search-open])
  document.querySelectorAll<HTMLElement>('[data-search-open]').forEach((trigger) => {
    if (trigger.dataset.searchOpenBound === 'true') return;
    trigger.dataset.searchOpenBound = 'true';
    trigger.addEventListener('click', () => {
      openModal();
    });
  });

  // Close & clear buttons
  closeBtnEl.addEventListener('click', closeModal);
  clearBtnEl.addEventListener('click', resetSearch);

  // Backdrop click-to-close
  modalEl.addEventListener('click', (event: MouseEvent) => {
    if (event.target === modalEl) {
      closeModal();
    }
  });

  // Quick-search suggestion chips
  modalEl.querySelectorAll<HTMLButtonElement>('[data-search-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const term = chip.dataset.searchChip?.trim();
      if (!term) return;

      if (searchTimer !== undefined) {
        window.clearTimeout(searchTimer);
        searchTimer = undefined;
      }

      inputEl.value = term;
      syncClearButton(term);
      inputEl.focus();
      void runSearch(term);
    });
  });

  // Debounced input search
  inputEl.addEventListener('input', () => {
    const rawValue = inputEl.value;
    syncClearButton(rawValue);

    const trimmed = rawValue.trim();
    if (searchTimer !== undefined) {
      window.clearTimeout(searchTimer);
      searchTimer = undefined;
    }

    if (!trimmed) {
      requestCounter += 1;
      showEmptyState();
      return;
    }

    searchTimer = window.setTimeout(() => {
      searchTimer = undefined;
      void runSearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);
  });

  // Modal keyboard navigation
  modalEl.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }

    if (event.key === 'ArrowDown') {
      const options = getResultOptions();
      if (options.length === 0) return;
      event.preventDefault();
      setActiveOption(activeIndex < 0 ? 0 : activeIndex + 1);
      return;
    }

    if (event.key === 'ArrowUp') {
      const options = getResultOptions();
      if (options.length === 0) return;
      event.preventDefault();
      setActiveOption(activeIndex <= 0 ? options.length - 1 : activeIndex - 1);
      return;
    }

    if (event.key === 'Enter' && document.activeElement === inputEl) {
      const options = getResultOptions();
      if (options.length === 0) return;
      event.preventDefault();
      const targetLink = options[activeIndex >= 0 ? activeIndex : 0];
      if (targetLink) {
        closeModal();
        window.location.assign(targetLink.href);
      }
    }
  });

  // Global keyboard shortcuts (Cmd+K / Ctrl+K toggle, '/' open)
  if (!globalListenersBound) {
    globalListenersBound = true;
    document.addEventListener('keydown', (event: KeyboardEvent) => {
      const isModifierK =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === 'k';

      if (isModifierK) {
        event.preventDefault();
        toggleModal();
        return;
      }

      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !modalEl.open &&
        !isEditableElement(document.activeElement) &&
        !isEditableElement(event.target)
      ) {
        event.preventDefault();
        openModal();
      }
    });
  }
}

initSearchModal();
