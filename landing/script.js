const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function setupCopyButtons() {
  for (const button of document.querySelectorAll('[data-copy]')) {
    const source = document.getElementById(button.dataset.copy)
    const status = button.closest('[data-install]').querySelector('[data-copy-status]')
    let resetTimer

    const showCopied = (isCopied) => {
      button.dataset.active = String(isCopied)
    }

    button.addEventListener('click', async () => {
      clearTimeout(resetTimer)
      try {
        await navigator.clipboard.writeText(source.textContent)
        showCopied(true)
        status.textContent = 'Copied. Run them on the host, then open localhost:8080.'
      } catch {
        getSelection().selectAllChildren(source)
        status.textContent = 'Copying was blocked. The commands are selected: press Ctrl+C or ⌘C.'
      }
      resetTimer = setTimeout(() => {
        showCopied(false)
        status.textContent = ''
      }, 4000)
    })
  }
}

function setupTabs() {
  const tablist = document.querySelector('[data-tabs]')
  if (!tablist) return
  const tabs = [...tablist.querySelectorAll('[role="tab"]')]
  const glider = tablist.querySelector('.tabs__glider')
  let selectedTab = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') ?? tabs[0]

  // The indicator spans the whole strip and is clipped to the selected tab, so
  // moving it animates clip-path only and never the layout.
  const placeGlider = () => {
    const width = tablist.scrollWidth
    const height = tablist.clientHeight
    const top = selectedTab.offsetTop
    const left = selectedTab.offsetLeft
    const right = width - left - selectedTab.offsetWidth
    const bottom = height - top - selectedTab.offsetHeight
    glider.style.setProperty('--glider-width', `${width}px`)
    glider.style.setProperty('--glider-clip', `inset(${top}px ${right}px ${bottom}px ${left}px round var(--radius-chip))`)
  }

  const select = (tab, shouldFocus) => {
    selectedTab = tab
    for (const candidate of tabs) {
      const isSelected = candidate === tab
      candidate.setAttribute('aria-selected', String(isSelected))
      candidate.tabIndex = isSelected ? 0 : -1
      document.getElementById(candidate.getAttribute('aria-controls')).toggleAttribute('data-active', isSelected)
    }
    placeGlider()
    if (shouldFocus) tab.focus()
  }

  tablist.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]')
    if (tab) select(tab, false)
  })

  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(document.activeElement)
    if (index === -1) return
    const lastIndex = tabs.length - 1
    const targetIndex = {
      ArrowRight: index === lastIndex ? 0 : index + 1,
      ArrowLeft: index === 0 ? lastIndex : index - 1,
      Home: 0,
      End: lastIndex,
    }[event.key]
    if (targetIndex === undefined) return
    event.preventDefault()
    select(tabs[targetIndex], true)
  })

  // Resizes and late font loads move the tabs; the indicator follows without gliding.
  const placeWithoutGliding = () => {
    tablist.classList.remove('is-gliding')
    placeGlider()
    requestAnimationFrame(() => requestAnimationFrame(() => tablist.classList.add('is-gliding')))
  }
  new ResizeObserver(placeWithoutGliding).observe(tablist)
  document.fonts?.ready.then(placeWithoutGliding)

  select(selectedTab, false)
}

// Each recording loops past five seconds, so it carries a pause button (WCAG
// 2.2.2), plays only while on screen (and, in the showcase, while its tab is
// selected), and never starts on its own under reduced motion.
function setupFilms() {
  for (const figure of document.querySelectorAll('[data-film]')) {
    const video = figure.querySelector('video')
    const toggle = figure.querySelector('[data-film-toggle]')
    const isTabPanel = figure.getAttribute('role') === 'tabpanel'
    const state = { isVisible: false, isHeld: reducedMotion.matches, hasStarted: false }

    video.removeAttribute('controls')

    const sync = () => {
      const isSelected = !isTabPanel || figure.hasAttribute('data-active')
      const shouldPlay = state.isVisible && isSelected && !state.isHeld
      if (shouldPlay) {
        // The first time it is seen, the recording starts from its beginning.
        if (!state.hasStarted) video.currentTime = 0
        state.hasStarted = true
        video.play().catch(() => {})
      } else {
        video.pause()
      }
      toggle.dataset.active = String(state.isHeld)
      toggle.setAttribute('aria-label', state.isHeld ? 'Play the recording' : 'Pause the recording')
    }

    toggle.addEventListener('click', () => {
      state.isHeld = !state.isHeld
      sync()
    })
    new IntersectionObserver(
      ([entry]) => {
        state.isVisible = entry.isIntersecting
        sync()
      },
      { threshold: 0.35 },
    ).observe(figure)
    if (isTabPanel) new MutationObserver(sync).observe(figure, { attributeFilter: ['data-active'] })
  }
}

function setupReveal() {
  const sections = document.querySelectorAll('[data-reveal]')
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        observer.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -15% 0px' },
  )
  for (const section of sections) observer.observe(section)
}

setupCopyButtons()
setupTabs()
setupFilms()
setupReveal()
