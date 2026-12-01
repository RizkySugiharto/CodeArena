// ============================================================================
// CodeArena Instant Page-Aware Skeleton Loader
// Renders immediately before async API fetches resolve for perceived instant UX.
// ============================================================================
(function (global) {
  function headerSkeleton() {
    return `
      <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
        <div class="max-w-7xl mx-auto px-page-margin h-14 flex items-center justify-between gap-gutter-md animate-pulse">
          <div class="flex items-center gap-gutter-lg">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline"></div>
              <div class="h-4 w-24 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            </div>
            <div class="hidden md:flex items-center gap-2">
              <div class="h-7 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-7 w-20 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-7 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-7 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <div class="hidden sm:block h-8 w-28 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-8 w-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-8 w-28 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
          </div>
        </div>
      </header>
    `;
  }

  function arenaSkeleton() {
    return `
      <div class="min-h-screen lg:h-screen lg:overflow-hidden relative flex flex-col z-10 animate-pulse" aria-busy="true" aria-label="Loading Code Arena">
        <header class="shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-gutter-md h-14 flex items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-3">
            <div class="h-7 w-24 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-5 w-48 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-6 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
          </div>
          <div class="flex items-center gap-2">
            <div class="h-8 w-28 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-8 w-32 rounded bg-light-primary/40 dark:bg-dark-primary/40"></div>
          </div>
        </header>
        <main class="flex-1 min-h-0 flex flex-col lg:flex-row">
          <section class="w-full lg:w-[28%] border-r border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container p-gutter-md flex flex-col gap-3">
            <div class="flex gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
              <div class="h-6 w-14 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-6 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-6 w-14 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            </div>
            ${Array.from({ length: 4 }, () => `
              <div class="h-14 rounded-md bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/70 border border-light-outline dark:border-dark-outline"></div>
            `).join('')}
          </section>
          <section class="flex-1 flex flex-col min-w-0">
            <div class="h-[56%] border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-col gap-3">
              <div class="h-7 w-full rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="flex-1 grid grid-cols-12 gap-3">
                <div class="col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex flex-col gap-2">
                  <div class="h-3 w-2/3 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-3 w-5/6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-3 w-3/4 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-3 w-1/2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                </div>
                <div class="col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3 flex flex-col gap-2">
                  <div class="h-3 w-1/2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-3 w-3/4 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-3 w-2/3 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-3 w-5/6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                </div>
              </div>
            </div>
            <div class="flex-1 bg-light-surface dark:bg-dark-surface p-gutter-md flex flex-col gap-3">
              <div class="h-9 w-72 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-24 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline"></div>
              <div class="flex-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline"></div>
            </div>
          </section>
        </main>
        <footer class="shrink-0 border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container h-14 px-gutter-md flex items-center gap-4">
          <div class="h-8 w-44 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
          <div class="flex-1 h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
          <div class="h-7 w-20 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
        </footer>
      </div>
    `;
  }

  function cardsDirectorySkeleton(cols = 3) {
    return `
      <div class="min-h-screen relative flex flex-col z-10" aria-busy="true" aria-label="Loading page">
        ${headerSkeleton()}
        <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
          <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col lg:flex-row justify-between gap-6">
            <div class="flex-1 flex flex-col gap-3">
              <div class="h-5 w-44 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-8 w-2/3 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-4 w-5/6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="flex gap-2 pt-1">
                <div class="h-9 w-36 rounded bg-light-primary/40 dark:bg-dark-primary/40"></div>
                <div class="h-9 w-28 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              </div>
            </div>
            <div class="h-28 w-full lg:w-72 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline"></div>
          </div>
          <div class="flex flex-wrap gap-2">
            <div class="h-9 w-64 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-9 w-32 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
            <div class="h-9 w-32 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-${cols} gap-gutter-md">
            ${Array.from({ length: 6 }, () => `
              <div class="h-48 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between">
                <div class="flex flex-col gap-3">
                  <div class="flex justify-between">
                    <div class="h-4 w-24 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                    <div class="h-4 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  </div>
                  <div class="h-5 w-3/4 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="flex gap-1.5">
                    <div class="h-5 w-16 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                    <div class="h-5 w-14 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  </div>
                </div>
                <div class="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-between items-center">
                  <div class="h-4 w-28 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
                  <div class="h-7 w-24 rounded bg-light-primary/40 dark:bg-dark-primary/40"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </main>
      </div>
    `;
  }

  function detailSplitSkeleton() {
    return `
      <div class="min-h-screen relative flex flex-col z-10" aria-busy="true" aria-label="Loading details">
        ${headerSkeleton()}
        <main class="flex-1 max-w-6xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
          <div class="h-5 w-36 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <div class="lg:col-span-8 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-4">
              <div class="h-6 w-32 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-9 w-3/4 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-4 w-full rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-4 w-5/6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-32 w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline mt-2"></div>
            </div>
            <div class="lg:col-span-4 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-4">
              <div class="h-5 w-1/2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-10 w-full rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"></div>
              <div class="h-10 w-full rounded bg-light-primary/40 dark:bg-dark-primary/40"></div>
            </div>
          </div>
        </main>
      </div>
    `;
  }

  function mount(page) {
    const root = document.getElementById('app-root');
    if (!root) return;
    if (page === 'arena' || page === 'lesson-display' || page === 'shared-trace') {
      root.innerHTML = arenaSkeleton();
    } else if (
      page === 'case-overview' ||
      page === 'lesson-overview' ||
      page === 'party-lobby' ||
      page === 'party-hub' ||
      page === 'settings' ||
      page === 'auth' ||
      page === 'invite-gate'
    ) {
      root.innerHTML = detailSplitSkeleton();
    } else {
      root.innerHTML = cardsDirectorySkeleton(3);
    }
  }

  global.CodeArenaSkeleton = { mount };
})(window);
